from fastapi import FastAPI

from app.api.ai import router as ai_router
from app.api.behaviour import router as behaviour_router
from app.api.geospatial import router as geospatial_router
from app.api.predictive import router as predictive_router
from app.api.trust import router as trust_router
from app.core.config import get_settings
from app.core.logging import configure_structured_logging, init_error_monitoring
from app.engines.behaviour.inference import behaviour_engine


def create_app() -> FastAPI:
    settings = get_settings()
    configure_structured_logging("upi-guard-intelligence", settings.log_level, settings.app_env)
    init_error_monitoring(settings.sentry_dsn, settings.app_env, settings.app_version)
    is_prod = settings.app_env == "production"
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
        description=(
            "Internal Fraud Intelligence Service for UPI Guard 2.0. "
            "Engine A (Behaviour Intelligence) provides strictly advisory incident "
            "characteristic classification and explainability for human reviewers."
        ),
    )

    @app.get("/internal/v1/health", tags=["Health"])
    async def health() -> dict[str, object]:
        info = behaviour_engine.get_model_info()
        return {
            "status": "ok",
            "service": settings.app_name,
            "model_version": info.model_version,
            "trained_on_synthetic_data": info.trained_on_synthetic_data,
        }

    app.include_router(behaviour_router)
    app.include_router(geospatial_router)
    app.include_router(trust_router)
    app.include_router(predictive_router)
    app.include_router(ai_router)
    return app


app = create_app()
