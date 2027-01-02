import asyncio
from types import SimpleNamespace

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

import api.guard as guard
from api.guard import QueryGuardMiddleware


def create_app(
    enabled=True,
    requests_per_minute=10,
    requests_per_day=100,
    max_concurrent=2,
):
    app = FastAPI()

    app.add_middleware(
        QueryGuardMiddleware,
        enabled=enabled,
        requests_per_minute=requests_per_minute,
        requests_per_day=requests_per_day,
        max_concurrent=max_concurrent,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health():
        return {"status": "healthy"}

    @app.post("/query")
    async def query():
        return {"answer": "Verified financial answer"}

    @app.post("/query/stream")
    async def query_stream():

        async def generate():
            yield 'data: {"type":"done"}\n\n'

        return StreamingResponse(
            generate(),
            media_type="text/event-stream",
        )

    return app


def test_disabled_guard_allows_local_development():
    app = create_app(
        enabled=False,
        requests_per_minute=1,
        requests_per_day=1,
    )

    with TestClient(app) as client:
        for _ in range(5):
            response = client.post("/query")

            assert response.status_code == 200


def test_guard_allows_requests_within_limit():
    app = create_app(requests_per_minute=3)

    with TestClient(app) as client:
        for _ in range(3):
            response = client.post("/query")

            assert response.status_code == 200


def test_minute_rate_limit():
    app = create_app(requests_per_minute=2)

    with TestClient(app) as client:

        assert client.post("/query").status_code == 200
        assert client.post("/query").status_code == 200

        response = client.post("/query")

        assert response.status_code == 429
        assert "Too many" in response.json()["detail"]
        assert int(response.headers["Retry-After"]) > 0
        assert response.headers["Cache-Control"] == "no-store"


def test_daily_rate_limit():
    app = create_app(
        requests_per_minute=10,
        requests_per_day=2,
    )

    with TestClient(app) as client:

        assert client.post("/query").status_code == 200
        assert client.post("/query").status_code == 200

        response = client.post("/query")

        assert response.status_code == 429
        assert "Daily" in response.json()["detail"]


def test_query_and_stream_share_the_same_quota():
    app = create_app(requests_per_minute=2)

    with TestClient(app) as client:

        assert client.post("/query").status_code == 200
        assert client.post("/query/stream").status_code == 200

        response = client.post("/query/stream")

        assert response.status_code == 429


def test_health_endpoint_is_not_rate_limited():
    app = create_app(requests_per_minute=1)

    with TestClient(app) as client:

        assert client.post("/query").status_code == 200
        assert client.post("/query").status_code == 429

        for _ in range(5):
            response = client.get("/health")

            assert response.status_code == 200
            assert response.json()["status"] == "healthy"


def test_rate_limit_response_preserves_cors():
    app = create_app(requests_per_minute=1)

    headers = {
        "Origin": "http://localhost:3000"
    }

    with TestClient(app) as client:

        assert client.post(
            "/query",
            headers=headers,
        ).status_code == 200

        response = client.post(
            "/query",
            headers=headers,
        )

        assert response.status_code == 429

        assert (
            response.headers["access-control-allow-origin"]
            == "http://localhost:3000"
        )


def test_minute_limit_expires(monkeypatch):
    clock = [1000.0]

    monkeypatch.setattr(
        guard,
        "time",
        SimpleNamespace(
            monotonic=lambda: clock[0]
        ),
    )

    app = create_app(
        requests_per_minute=1,
        requests_per_day=100,
    )

    with TestClient(app) as client:

        assert client.post("/query").status_code == 200
        assert client.post("/query").status_code == 429

        clock[0] += 61

        assert client.post("/query").status_code == 200


def test_daily_limit_expires(monkeypatch):
    clock = [1000.0]

    monkeypatch.setattr(
        guard,
        "time",
        SimpleNamespace(
            monotonic=lambda: clock[0]
        ),
    )

    app = create_app(
        requests_per_minute=10,
        requests_per_day=1,
    )

    with TestClient(app) as client:

        assert client.post("/query").status_code == 200
        assert client.post("/query").status_code == 429

        clock[0] += 86401

        assert client.post("/query").status_code == 200


def test_concurrent_limit_holds_until_stream_finishes():

    async def run_test():
        started = asyncio.Event()
        release = asyncio.Event()

        app = FastAPI()

        app.add_middleware(
            QueryGuardMiddleware,
            enabled=True,
            requests_per_minute=10,
            requests_per_day=100,
            max_concurrent=1,
        )

        @app.post("/query")
        async def query():
            return {"answer": "Financial answer"}

        @app.post("/query/stream")
        async def query_stream():

            async def generate():
                started.set()

                await release.wait()

                yield 'data: {"type":"done"}\n\n'

            return StreamingResponse(
                generate(),
                media_type="text/event-stream",
            )

        transport = httpx.ASGITransport(app=app)

        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://test",
        ) as client:

            task = asyncio.create_task(
                client.post("/query/stream")
            )

            try:
                await asyncio.wait_for(
                    started.wait(),
                    timeout=5,
                )

                response = await client.post("/query")

                assert response.status_code == 429
                assert "busy" in response.json()["detail"]

            finally:
                release.set()

                stream_response = await asyncio.wait_for(
                    task,
                    timeout=5,
                )

            assert stream_response.status_code == 200

            response = await client.post("/query")

            assert response.status_code == 200

    asyncio.run(run_test())


def test_concurrent_slot_released_after_exception():
    app = FastAPI()

    app.add_middleware(
        QueryGuardMiddleware,
        enabled=True,
        max_concurrent=1,
        requests_per_minute=10,
        requests_per_day=100,
    )

    calls = 0

    @app.post("/query")
    async def query():
        nonlocal calls

        calls += 1

        if calls == 1:
            raise RuntimeError("Simulated backend failure")

        return {"answer": "Recovered"}

    with TestClient(
        app,
        raise_server_exceptions=False,
    ) as client:

        assert client.post("/query").status_code == 500

        response = client.post("/query")

        assert response.status_code == 200
        assert response.json()["answer"] == "Recovered"