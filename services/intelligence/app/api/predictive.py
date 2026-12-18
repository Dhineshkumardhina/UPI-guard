from fastapi import APIRouter, Depends

from app.api.behaviour import verify_internal_token
from app.engines.predictive.engine import evaluate_predictive_alerts
from app.engines.predictive.schemas import (
    PredictiveEvaluationRequest,
    PredictiveEvaluationResponse,
)

router = APIRouter(prefix="/internal/v1/predictive", tags=["Predictive Alert Engine"])


@router.post(
    "/evaluate",
    response_model=PredictiveEvaluationResponse,
    dependencies=[Depends(verify_internal_token)],
    summary="Analyse historical incident trends and generate governed local merchant risk advisories",
)
async def evaluate_alerts(payload: PredictiveEvaluationRequest) -> PredictiveEvaluationResponse:
    return evaluate_predictive_alerts(payload)
