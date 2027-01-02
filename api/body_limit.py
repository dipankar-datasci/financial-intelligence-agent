"""
HTTP request body protection for financial query endpoints.

Limits incoming request size before FastAPI performs
JSON decoding and Pydantic validation.

Does not buffer or modify outgoing SSE responses.
"""

import asyncio
import math
import os

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class BodyTooLarge(Exception):
    """Raised when a request exceeds the configured body limit."""


class RequestBodyLimitMiddleware:

    PROTECTED_PATHS = {
        "/query",
        "/query/stream",
    }

    def __init__(
        self,
        app: ASGIApp,
        max_body_bytes: int | None = None,
        body_timeout_seconds: float | None = None,
    ):
        self.app = app

        self.max_body_bytes = (
            max_body_bytes
            if max_body_bytes is not None
            else int(
                os.getenv("API_MAX_BODY_BYTES", "32768")
            )
        )

        self.body_timeout_seconds = (
            body_timeout_seconds
            if body_timeout_seconds is not None
            else float(
                os.getenv(
                    "API_BODY_TIMEOUT_SECONDS", "15"
                )
            )
        )

        if self.max_body_bytes < 1:
            raise ValueError(
                "API_MAX_BODY_BYTES must be positive."
            )

        if (
            not math.isfinite(self.body_timeout_seconds)
            or self.body_timeout_seconds <= 0
        ):
            raise ValueError(
                "API_BODY_TIMEOUT_SECONDS must be "
                "positive and finite."
            )

    async def _read_body(
        self,
        receive: Receive,
    ) -> bytes | None:

        body = bytearray()

        while True:

            message = await receive()

            if message["type"] == "http.disconnect":
                return None

            if message["type"] != "http.request":
                continue

            chunk = message.get("body", b"")

            if (
                len(body) + len(chunk)
                > self.max_body_bytes
            ):
                raise BodyTooLarge

            body.extend(chunk)

            if not message.get("more_body", False):
                return bytes(body)

    async def __call__(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
    ) -> None:

        if (
            scope["type"] != "http"
            or scope.get("method") != "POST"
            or scope.get("path") not in self.PROTECTED_PATHS
        ):
            await self.app(scope, receive, send)
            return

        # Reject oversized declared bodies before reading them.
        for name, value in scope.get("headers", []):

            if name.lower() != b"content-length":
                continue

            try:
                if not value.isdigit():
                    raise ValueError

                content_length = int(value)

            except ValueError:

                response = JSONResponse(
                    status_code=400,
                    content={
                        "detail": "Invalid Content-Length."
                    },
                )

                await response(scope, receive, send)
                return

            if content_length > self.max_body_bytes:

                response = JSONResponse(
                    status_code=413,
                    content={
                        "detail": "Request body is too large."
                    },
                )

                await response(scope, receive, send)
                return

        # Enforce the actual byte count even when the client
        # does not provide a Content-Length header.
        try:

            body = await asyncio.wait_for(
                self._read_body(receive),
                timeout=self.body_timeout_seconds,
            )

        except BodyTooLarge:

            response = JSONResponse(
                status_code=413,
                content={
                    "detail": "Request body is too large."
                },
            )

            await response(scope, receive, send)
            return

        except TimeoutError:

            response = JSONResponse(
                status_code=408,
                content={
                    "detail": "Request body receiving timed out."
                },
            )

            await response(scope, receive, send)
            return

        if body is None:
            return

        delivered = False

        async def replay_receive():

            nonlocal delivered

            if not delivered:

                delivered = True

                return {
                    "type": "http.request",
                    "body": body,
                    "more_body": False,
                }

            return await receive()

        await self.app(
            scope,
            replay_receive,
            send,
        )