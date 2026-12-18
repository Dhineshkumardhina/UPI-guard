from fastapi import APIRouter, Depends

from app.api.behaviour import verify_internal_token
from app.engines.trust.evaluator import evaluate_trust
from app.engines.trust.schemas import TrustEvaluationRequest, TrustEvaluationResponse

router = APIRouter(prefix="/internal/v1/trust", tags=["Trust & Verification Engine"])


@router.post(
    "/evaluate",
    response_model=TrustEvaluationResponse,
    dependencies=[Depends(verify_internal_token)],
    summary="Evaluate report reliability, duplicate probability, abuse risk, and review recommendation",
)
async def evaluate_incident_trust(payload: TrustEvaluationRequest) -> TrustEvaluationResponse:
    return evaluate_trust(payload)
