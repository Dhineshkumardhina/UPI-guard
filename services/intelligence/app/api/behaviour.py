import hmac

from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.core.config import Settings, get_settings
from app.engines.behaviour.inference import behaviour_engine
from app.engines.behaviour.schemas import (
    BehaviourAnalysisResponse,
    IncidentAnalysisRequest,
    ModelInfoResponse,
    SimilarIncidentMatch,
    SimilarityRequest,
)

router = APIRouter(prefix="/internal/v1/behaviour", tags=["Behaviour Intelligence Engine"])


async def verify_internal_token(
    x_internal_service_token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
    settings: Settings = Depends(get_settings),
) -> None:
    if not x_internal_service_token or not hmac.compare_digest(x_internal_service_token, settings.intelligence_internal_token):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service token.",
        )


@router.post(
    "/analyze",
    response_model=BehaviourAnalysisResponse,
    dependencies=[Depends(verify_internal_token)],
    summary="Classify reported incident characteristics with explainable advisory outputs",
)
async def analyze_incident(payload: IncidentAnalysisRequest) -> BehaviourAnalysisResponse:
    return behaviour_engine.analyze(payload)


@router.post(
    "/similarity",
    response_model=list[SimilarIncidentMatch],
    dependencies=[Depends(verify_internal_token)],
    summary="Find top-K similar reported incidents using TF-IDF + behavioral cosine similarity",
)
async def find_similar(payload: SimilarityRequest) -> list[SimilarIncidentMatch]:
    return behaviour_engine.find_similar_incidents(payload.incident, top_k=payload.top_k)


@router.get(
    "/model-info",
    response_model=ModelInfoResponse,
    dependencies=[Depends(verify_internal_token)],
    summary="Inspect active Behaviour Intelligence model version, metrics, and limitations",
)
async def get_model_info() -> ModelInfoResponse:
    return behaviour_engine.get_model_info()
