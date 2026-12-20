from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from app.config import STATIC_DIR, Settings, get_settings
from app.plans import build_learning_plan
from app.providers.base import ProviderError
from app.schemas import (
    HealthResponse,
    LearningPlan,
    PlanRequest,
    ReplyRequest,
    ReplyResponse,
    SpeakRequest,
    SpeakResponse,
    SummaryRequest,
    SummaryResponse,
    TranscriptResponse,
)
from app.service import CoachService

logger = logging.getLogger("echocoach")


def create_app(
    settings: Settings | None = None,
    provider: Any | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    service = CoachService(settings, provider=provider)
    app = FastAPI(
        title="EchoCoach API",
        version=settings.app_version,
        description=(
            "Two-day AI English speaking coach MVP. Zero-key demo mode is the default; "
            "set SILICONFLOW_API_KEY for the live voice loop."
        ),
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.state.service = service

    @app.exception_handler(ProviderError)
    async def provider_error_handler(
        request: Request, exc: ProviderError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.code,
                    "message": exc.message,
                    "retryable": exc.retryable,
                }
            },
        )

    @app.middleware("http")
    async def lightweight_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        response.headers.setdefault("Permissions-Policy", "microphone=(self)")
        return response

    @app.get("/api/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        return service.health()

    @app.get("/api/scenarios")
    def scenarios() -> dict[str, Any]:
        return {"mode": service.mode, "scenarios": service.scenarios()}

    @app.post("/api/reply", response_model=ReplyResponse)
    def reply(payload: ReplyRequest) -> ReplyResponse:
        return service.reply(payload)

    @app.post("/api/plan", response_model=LearningPlan)
    def learning_plan(payload: PlanRequest) -> LearningPlan:
        """Turn a short self-report into a transparent 7-day learning path."""
        return build_learning_plan(payload)

    @app.post("/api/transcribe", response_model=TranscriptResponse)
    async def transcribe(request: Request) -> TranscriptResponse:
        # Raw audio body avoids any multipart dependency and works identically
        # with the Blob recorded by Safari/Chrome on the phone.
        limit = settings.max_upload_bytes
        declared_length = request.headers.get("content-length")
        if declared_length and declared_length.isdigit() and int(declared_length) > limit:
            raise ProviderError(
                f"录音太大了，请把回答控制在 {settings.max_upload_mb} MB 以内。",
                code="audio_too_large",
                status_code=413,
                retryable=True,
            )
        data = await request.body()
        if not data:
            raise ProviderError(
                "没有收到录音，请再录一次。",
                code="empty_audio",
                status_code=422,
                retryable=True,
            )
        if len(data) > limit:
            raise ProviderError(
                f"录音太大了，请把回答控制在 {settings.max_upload_mb} MB 以内。",
                code="audio_too_large",
                status_code=413,
                retryable=True,
            )
        return await run_in_threadpool(
            service.transcribe,
            data,
            request.headers.get("x-audio-filename", "answer.m4a"),
            request.headers.get("content-type", "application/octet-stream").split(";")[0],
        )

    @app.post("/api/speak", response_model=SpeakResponse)
    def speak(payload: SpeakRequest) -> SpeakResponse:
        return service.speak(payload)

    @app.post("/api/summary", response_model=SummaryResponse)
    def summary(payload: SummaryRequest) -> SummaryResponse:
        return service.summarize(payload)

    # Static app shell + PWA assets. Mounted after API routes to keep /api/* uncluttered.
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

    @app.get("/sw.js", include_in_schema=False)
    def service_worker() -> FileResponse:
        return FileResponse(
            STATIC_DIR / "sw.js",
            media_type="application/javascript",
            headers={
                "Cache-Control": "no-cache",
                "Service-Worker-Allowed": "/",
            },
        )

    @app.get("/manifest.webmanifest", include_in_schema=False)
    def manifest() -> FileResponse:
        return FileResponse(
            STATIC_DIR / "manifest.webmanifest",
            media_type="application/manifest+json",
            headers={"Cache-Control": "no-cache"},
        )

    @app.get("/favicon.ico", include_in_schema=False)
    def favicon() -> FileResponse:
        return FileResponse(STATIC_DIR / "icons" / "favicon-32.png")

    @app.get("/", include_in_schema=False)
    @app.get("/history", include_in_schema=False)
    @app.get("/profile", include_in_schema=False)
    def index() -> FileResponse:
        return FileResponse(
            STATIC_DIR / "index.html",
            media_type="text/html",
            headers={"Cache-Control": "no-cache"},
        )

    return app


# Convenient import target for `uvicorn app.main:app`.
app = create_app()
