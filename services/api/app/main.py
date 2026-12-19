import asyncio
import re
import sys
import uuid
from contextlib import asynccontextmanager

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_structured_logging, init_error_monitoring
from app.core.rate_limit import extract_client_ip, rate_limiter
from app.db.session import dispose_engine

SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _sanitize_request_id(raw: str | None) -> str:
    if raw and SAFE_REQUEST_ID_RE.match(raw):
        return raw
    return str(uuid.uuid4())


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    configure_structured_logging("upi-guard-api", settings.log_level, settings.app_env)
    init_error_monitoring(settings.sentry_dsn, settings.app_env, settings.app_version)
    is_prod = settings.app_env == "production"
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "UPI Guard 2.0 Core Backend API — Collaborative Hyperlocal Fraud Intelligence "
            "Network. Advisory fraud intelligence only; never verifies actual UPI/bank "
            "payment settlement without an authorised payment-provider integration."
        ),
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
        lifespan=lifespan,
    )

    @app.middleware("http")
    async def request_context_and_rate_limit(request: Request, call_next):
        req_id = _sanitize_request_id(request.headers.get("X-Request-ID"))
        request.state.request_id = req_id

        if settings.rate_limit_enabled and request.method != "OPTIONS" and not request.url.path.endswith("/health"):
            client_key = extract_client_ip(request, settings.trusted_proxy_list)
            try:
                rate_limiter.check(
                    f"global:{client_key}",
                    max_requests=settings.rate_limit_default_per_minute,
                    window_seconds=60,
                )
            except HTTPException as exc:
                response = JSONResponse(
                    status_code=exc.status_code,
                    content={
                        "type": f"https://upiguard.in/errors/{exc.status_code}",
                        "title": "Rate Limit Exceeded",
                        "status": exc.status_code,
                        "detail": str(exc.detail),
                        "request_id": req_id,
                    },
                    media_type="application/problem+json",
                )
                if exc.headers:
                    for k, v in exc.headers.items():
                        response.headers[k] = v
                response.headers["X-Request-ID"] = req_id
                response.headers["X-Content-Type-Options"] = "nosniff"
                response.headers["X-Frame-Options"] = "DENY"
                return response

        response = await call_next(request)
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        if settings.app_env in ("staging", "production"):
            response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
        return response

    # Register CORSMiddleware LAST so it is outermost and attaches CORS headers even on 429 responses
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"],
    )

    register_exception_handlers(app)
    app.include_router(api_v1_router)
    return app


app = create_app()
