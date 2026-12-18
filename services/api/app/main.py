import asyncio
import sys
import uuid
from contextlib import asynccontextmanager

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.rate_limit import rate_limiter
from app.db.session import dispose_engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "UPI Guard 2.0 Core Backend API — Collaborative Hyperlocal Fraud Intelligence "
            "Network. Advisory fraud intelligence only; never verifies actual UPI/bank "
            "payment settlement without an authorised payment-provider integration."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"],
    )

    @app.middleware("http")
    async def request_context_and_rate_limit(request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = req_id

        if settings.rate_limit_enabled and not request.url.path.endswith("/health"):
            client_key = request.client.host if request.client else "unknown"
            rate_limiter.check(
                f"global:{client_key}",
                max_requests=settings.rate_limit_default_per_minute,
                window_seconds=60,
            )

        response = await call_next(request)
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        return response

    register_exception_handlers(app)
    app.include_router(api_v1_router)
    return app


app = create_app()
