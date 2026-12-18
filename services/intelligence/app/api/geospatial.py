from fastapi import APIRouter, Depends

from app.api.behaviour import verify_internal_token
from app.engines.geospatial.correlator import correlate_incidents
from app.engines.geospatial.evaluation import evaluate_geospatial_clustering
from app.engines.geospatial.schemas import CorrelationRequest, CorrelationResponse

router = APIRouter(prefix="/internal/v1/geospatial", tags=["Geospatial Fraud Correlation Engine"])


@router.post(
    "/correlate",
    response_model=CorrelationResponse,
    dependencies=[Depends(verify_internal_token)],
    summary="Correlate nearby merchant incidents with DBSCAN, duplicate prevention, and GeoJSON output",
)
async def correlate(payload: CorrelationRequest) -> CorrelationResponse:
    return correlate_incidents(payload)


@router.get(
    "/evaluation-benchmark",
    dependencies=[Depends(verify_internal_token)],
    summary="Run reproducible synthetic geospatial clustering quality evaluation",
)
async def run_benchmark() -> dict:
    return evaluate_geospatial_clustering(save_report=False)
