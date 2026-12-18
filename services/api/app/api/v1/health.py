from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Health & PostGIS readiness check")
async def health_check(
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    result = await db.execute(text("SELECT PostGIS_Lib_Version()"))
    postgis_ver = str(result.scalar_one())
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        database="connected",
        postgis_version=postgis_ver,
    )
