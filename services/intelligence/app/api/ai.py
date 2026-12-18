from fastapi import APIRouter, Depends, HTTPException

from app.ai.provider import AIProviderError, LLMProvider, get_ai_provider
from app.ai.rate_limit import enforce_ai_rate_limit
from app.ai.schemas import (
    AIClassifyRequest,
    AIClassifyResponse,
    AIExplainRequest,
    AIExplainResponse,
    AIInvestigationRequest,
    AIInvestigationResponse,
    AISafetyRequest,
    AISafetyResponse,
    AISimilarSummaryRequest,
    AISimilarSummaryResponse,
    AISummarizeRequest,
    AISummarizeResponse,
)
from app.ai.service import IntelligenceAIService
from app.api.behaviour import verify_internal_token

router = APIRouter(
    prefix="/internal/v1/ai",
    tags=["Gemini AI Intelligence Workflows"],
    dependencies=[Depends(verify_internal_token), Depends(enforce_ai_rate_limit)],
)


def _get_service(provider: LLMProvider = Depends(get_ai_provider)) -> IntelligenceAIService:
    return IntelligenceAIService(provider)


def _run_safe(fn):
    try:
        return fn()
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/classify", response_model=AIClassifyResponse)
async def ai_classify(
    payload: AIClassifyRequest, service: IntelligenceAIService = Depends(_get_service)
) -> AIClassifyResponse:
    return _run_safe(lambda: service.classify_incident(payload))


@router.post("/summarize", response_model=AISummarizeResponse)
async def ai_summarize(
    payload: AISummarizeRequest, service: IntelligenceAIService = Depends(_get_service)
) -> AISummarizeResponse:
    return _run_safe(lambda: service.summarize_incident(payload))


@router.post("/explain", response_model=AIExplainResponse)
async def ai_explain(
    payload: AIExplainRequest, service: IntelligenceAIService = Depends(_get_service)
) -> AIExplainResponse:
    return _run_safe(lambda: service.generate_explanation(payload))


@router.post("/summarize-similar", response_model=AISimilarSummaryResponse)
async def ai_summarize_similar(
    payload: AISimilarSummaryRequest, service: IntelligenceAIService = Depends(_get_service)
) -> AISimilarSummaryResponse:
    return _run_safe(lambda: service.summarize_similar_incidents(payload))


@router.post("/safety-recommendations", response_model=AISafetyResponse)
async def ai_safety_recommendations(
    payload: AISafetyRequest, service: IntelligenceAIService = Depends(_get_service)
) -> AISafetyResponse:
    return _run_safe(lambda: service.generate_safety_recommendations(payload))


@router.post("/investigation-assist", response_model=AIInvestigationResponse)
async def ai_investigation_assist(
    payload: AIInvestigationRequest, service: IntelligenceAIService = Depends(_get_service)
) -> AIInvestigationResponse:
    return _run_safe(lambda: service.assist_investigation(payload))
