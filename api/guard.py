"""
Resource protection for the Financial Intelligence Agent API.

Provides shared, process-local request limits across the regular
and streaming financial query endpoints.
"""

import math
import os
import time

from collections import deque
from threading import Lock

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class QueryGuardMiddleware:
    PROTECTED_PATHS = {
        "/query",
        "/query/stream",
    }

    def __init__(
        self,
        app: ASGIApp,
        enabled: bool | None = None,
        requests_per_minute: int | None = None,
        requests_per_day: int | None = None,
        max_concurrent: int | None = None,
    ):
        self.app = app

        self.enabled = (
            enabled
            if enabled is not None
            else os.getenv(
                "API_GUARD_ENABLED", "false"
            ).lower() in {"true", "1", "yes", "on"}
        )

        self.requests_per_minute = (
            requests_per_minute
            if requests_per_minute is not None
            else int(
                os.getenv("API_REQUESTS_PER_MINUTE", "10")
            )
        )

        self.requests_per_day = (
            requests_per_day
            if requests_per_day is not None
            else int(
                os.getenv("API_REQUESTS_PER_DAY", "100")
            )
        )

        self.max_concurrent = (
            max_concurrent
            if max_concurrent is not None
            else int(
                os.getenv("API_MAX_CONCURRENT_QUERIES", "2")
            )
        )

        if min(
            self.requests_per_minute,
            self.requests_per_day,
            self.max_concurrent,
        ) < 1:
            raise ValueError(
                "API guard limits must be positive integers."
            )

        self._minute_requests: deque[float] = deque()
        self._daily_requests: deque[float] = deque()

        self._active_queries = 0
        self._lock = Lock()

    def _admit_request(
        self,
    ) -> tuple[str | None, int]:

        now = time.monotonic()

        with self._lock:

            while (
                self._minute_requests
                and now - self._minute_requests[0] >= 60
            ):
                self._minute_requests.popleft()

            while (
                self._daily_requests
                and now - self._daily_requests[0] >= 86400
            ):
                self._daily_requests.popleft()

            if len(self._daily_requests) >= self.requests_per_day:
                retry_after = max(
                    1,
                    math.ceil(
                        self._daily_requests[0]
                        + 86400
                        - now
                    ),
                )

                return (
                    "Daily research request limit reached. "
                    "Please try again later.",
                    retry_after,
                )

            if (
                len(self._minute_requests)
                >= self.requests_per_minute
            ):
                retry_after = max(
                    1,
                    math.ceil(
                        self._minute_requests[0]
                        + 60
                        - now
                    ),
                )

                return (
                    "Too many research requests. "
                    "Please try again shortly.",
                    retry_after,
                )

            if self._active_queries >= self.max_concurrent:
                return (
                    "The research service is currently busy. "
                    "Please try again shortly.",
                    5,
                )

            self._minute_requests.append(now)
            self._daily_requests.append(now)
            self._active_queries += 1

            return None, 0

    def _release_request(self) -> None:
        with self._lock:
            self._active_queries -= 1

    async def __call__(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
    ) -> None:

        if (
            not self.enabled
            or scope["type"] != "http"
            or scope.get("method") != "POST"
            or scope.get("path") not in self.PROTECTED_PATHS
        ):
            await self.app(scope, receive, send)
            return

        error, retry_after = self._admit_request()

        if error is not None:
            response = JSONResponse(
                status_code=429,
                content={"detail": error},
                headers={
                    "Retry-After": str(retry_after),
                    "Cache-Control": "no-store",
                },
            )

            await response(scope, receive, send)
            return

        try:
            await self.app(scope, receive, send)

        finally:
            self._release_request()