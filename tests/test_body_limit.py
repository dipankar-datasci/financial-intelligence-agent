import asyncio

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

from api.body_limit import RequestBodyLimitMiddleware

def create_app(
    max_body_bytes=1024,
    body_timeout_seconds=15,
):
    app = FastAPI()

    app.add_middleware(
        RequestBodyLimitMiddleware,
        max_body_bytes=max_body_bytes,
        body_timeout_seconds=body_timeout_seconds,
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
    async def query(request: Request):
        body = await request.body()

        return {
            "received_bytes": len(body)
        }

    @app.post("/query/stream")
    async def query_stream(request: Request):

        body = await request.body()

        async def generate():
            yield f"data: {len(body)}\n\n"
            yield 'data: {"type":"done"}\n\n'

        return StreamingResponse(
            generate(),
            media_type="text/event-stream",
        )

    return app

def test_valid_request_body():

    with TestClient(create_app()) as client:

        response = client.post(
            "/query",
            content=b"hello",
        )

        assert response.status_code == 200
        assert response.json()["received_bytes"] == 5

def test_body_at_exact_limit():

    with TestClient(create_app(1024)) as client:

        response = client.post(
            "/query",
            content=b"x" * 1024,
        )

        assert response.status_code == 200
        assert response.json()["received_bytes"] == 1024

def test_oversized_request_rejected():

    with TestClient(create_app(1024)) as client:

        response = client.post(
            "/query",
            content=b"x" * 1025,
        )

        assert response.status_code == 413
        assert "too large" in response.json()["detail"]

def test_oversized_stream_request_rejected():

    with TestClient(create_app(1024)) as client:

        response = client.post(
            "/query/stream",
            content=b"x" * 1025,
        )

        assert response.status_code == 413

def test_valid_stream_preserved():

    with TestClient(create_app()) as client:

        response = client.post(
            "/query/stream",
            content=b"hello",
        )

        assert response.status_code == 200

        assert response.headers[
            "content-type"
        ].startswith("text/event-stream")

        assert "data: 5" in response.text
        assert '"type":"done"' in response.text

def test_health_unaffected():

    with TestClient(create_app()) as client:

        response = client.get("/health")

        assert response.status_code == 200
        assert response.json()["status"] == "healthy"

def test_body_limit_preserves_cors():

    with TestClient(create_app(1024)) as client:

        response = client.post(
            "/query",
            content=b"x" * 1025,
            headers={
                "Origin": "http://localhost:3000"
            },
        )

        assert response.status_code == 413

        assert (
            response.headers["access-control-allow-origin"]
            == "http://localhost:3000"
        )

def test_chunked_body_without_content_length():

    async def run_test():

        transport = httpx.ASGITransport(
            app=create_app(1024)
        )

        async def chunks():
            yield b"x" * 600
            yield b"y" * 600

        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://test",
        ) as client:

            response = await client.post(
                "/query",
                content=chunks(),
            )

            assert response.status_code == 413

    asyncio.run(run_test())

def test_valid_chunked_body_is_preserved():

    async def run_test():

        transport = httpx.ASGITransport(
            app=create_app(1024)
        )

        async def chunks():
            yield b"x" * 300
            yield b"y" * 300

        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://test",
        ) as client:

            response = await client.post(
                "/query",
                content=chunks(),
            )

            assert response.status_code == 200

            assert (
                response.json()["received_bytes"] == 600
            )

    asyncio.run(run_test())

def test_slow_body_times_out():

    async def run_test():

        transport = httpx.ASGITransport(
            app=create_app(
                body_timeout_seconds=0.05
            )
        )

        async def slow_body():
            yield b"hello"

            await asyncio.sleep(1)

            yield b"world"

        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://test",
        ) as client:

            response = await client.post(
                "/query",
                content=slow_body(),
            )

            assert response.status_code == 408

    asyncio.run(run_test())