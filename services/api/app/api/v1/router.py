from fastapi import APIRouter

from app.api.v1 import (
    admin,
    alerts,
    auth,
    evidence,
    geospatial,
    health,
    incidents,
    merchants,
    notifications,
    trust,
)

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(merchants.router)
api_v1_router.include_router(incidents.router)
api_v1_router.include_router(evidence.router)
api_v1_router.include_router(geospatial.router)
api_v1_router.include_router(trust.router)
api_v1_router.include_router(alerts.router)
api_v1_router.include_router(notifications.router)
api_v1_router.include_router(admin.router)
