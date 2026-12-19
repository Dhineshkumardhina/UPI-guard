from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.engines.behaviour.schemas import BehaviourCategory

AI_ADVISORY_DISCLAIMER = (
    "Advisory AI output for decision-support only. Gemini does NOT determine whether any "
    "individual is a fraudster, does NOT verify bank settlement, and CANNOT override "
    "administrator verification."
)


class StrictAIRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- 1. Incident Description Classification ----
class AIClassifyRequest(StrictAIRequest):
    description: str = Field(min_length=10, max_length=2000)
    amount_inr: float | None = Field(default=None, ge=0.0, le=1_000_000.0)
    zone_code: str | None = Field(default=None, max_length=32)


class AIClassifyModelOutput(BaseModel):
    suggested_category: BehaviourCategory
    suggested_technique: str = Field(min_length=2, max_length=120)
    advisory_confidence: Literal["low", "medium", "high"]
    key_cues: list[str] = Field(min_length=1, max_length=5)
    rationale: str = Field(min_length=10, max_length=500)


class AIClassifyResponse(AIClassifyModelOutput):
    redactions_applied: list[str] = Field(default_factory=list)
    prompt_injection_filtered: bool = False
    provider: str
    model: str
    is_mock_or_fallback: bool = False
    response_mode: Literal["live_gemini", "mock_or_fallback"] = "live_gemini"
    cannot_override_admin_verification: Literal[True] = True
    advisory_disclaimer: str = AI_ADVISORY_DISCLAIMER


# ---- 2. Incident Summarisation ----
class AISummarizeRequest(StrictAIRequest):
    description: str = Field(min_length=10, max_length=2000)
    category_code: str = Field(min_length=2, max_length=64)
    amount_inr: float | None = Field(default=None, ge=0.0)


class AISummarizeModelOutput(BaseModel):
    summary_en: str = Field(min_length=10, max_length=600)
    summary_ta: str = Field(min_length=5, max_length=800)
    key_facts: list[str] = Field(min_length=1, max_length=5)


class AISummarizeResponse(AISummarizeModelOutput):
    redactions_applied: list[str] = Field(default_factory=list)
    provider: str
    model: str
    is_mock_or_fallback: bool = False
    response_mode: Literal["live_gemini", "mock_or_fallback"] = "live_gemini"
    advisory_disclaimer: str = AI_ADVISORY_DISCLAIMER


# ---- 3. Explanation Generation ----
class AIExplainRequest(StrictAIRequest):
    predicted_category: str = Field(min_length=2, max_length=64)
    confidence_score: float = Field(ge=0.0, le=100.0)
    behaviour_patterns: list[str] = Field(default_factory=list)
    risk_factors: list[str] = Field(default_factory=list)
    audience: Literal["merchant", "reviewer"] = "merchant"


class AIExplainModelOutput(BaseModel):
    plain_language_explanation_en: str = Field(min_length=10, max_length=700)
    plain_language_explanation_ta: str = Field(min_length=5, max_length=900)
    uncertainty_note: str = Field(min_length=5, max_length=300)


class AIExplainResponse(AIExplainModelOutput):
    provider: str
    model: str
    is_mock_or_fallback: bool = False
    response_mode: Literal["live_gemini", "mock_or_fallback"] = "live_gemini"
    advisory_disclaimer: str = AI_ADVISORY_DISCLAIMER


# ---- 4. Similar Incident Summarisation ----
class AnonymizedIncidentSnippet(StrictAIRequest):
    incident_ref: str = Field(min_length=2, max_length=64)
    category_code: str = Field(min_length=2, max_length=64)
    description: str = Field(min_length=10, max_length=500)
    zone_code: str = Field(min_length=2, max_length=32)


class AISimilarSummaryRequest(StrictAIRequest):
    zone_code: str = Field(min_length=2, max_length=32)
    incidents: list[AnonymizedIncidentSnippet] = Field(min_length=2, max_length=15)


class AISimilarSummaryModelOutput(BaseModel):
    common_pattern_summary_en: str = Field(min_length=10, max_length=700)
    common_pattern_summary_ta: str = Field(min_length=5, max_length=900)
    shared_characteristics: list[str] = Field(min_length=1, max_length=5)
    caveat_note: str = Field(min_length=5, max_length=300)


class AISimilarSummaryResponse(AISimilarSummaryModelOutput):
    redactions_applied: list[str] = Field(default_factory=list)
    provider: str
    model: str
    is_mock_or_fallback: bool = False
    response_mode: Literal["live_gemini", "mock_or_fallback"] = "live_gemini"
    advisory_disclaimer: str = AI_ADVISORY_DISCLAIMER


# ---- 5. Merchant Safety Recommendations ----
class AISafetyRequest(StrictAIRequest):
    category_code: str = Field(min_length=2, max_length=64)
    scam_technique: str = Field(min_length=2, max_length=120)
    shop_category: str = Field(default="Retail Shop", max_length=80)


class AISafetyModelOutput(BaseModel):
    recommendations_en: list[str] = Field(min_length=2, max_length=6)
    recommendations_ta: list[str] = Field(min_length=2, max_length=6)
    counter_checklist_reminder: str = Field(min_length=10, max_length=300)


class AISafetyResponse(AISafetyModelOutput):
    provider: str
    model: str
    is_mock_or_fallback: bool = False
    response_mode: Literal["live_gemini", "mock_or_fallback"] = "live_gemini"
    advisory_disclaimer: str = AI_ADVISORY_DISCLAIMER


# ---- 6. Administrator Investigation Assistance ----
class AIInvestigationRequest(StrictAIRequest):
    incident_ref: str = Field(min_length=2, max_length=64)
    category_code: str = Field(min_length=2, max_length=64)
    description: str = Field(min_length=10, max_length=2000)
    confidence_score: float = Field(ge=0.0, le=100.0)
    supporting_merchant_count: int = Field(default=0, ge=0)
    risk_factors: list[str] = Field(default_factory=list)


class AIInvestigationModelOutput(BaseModel):
    triage_summary: str = Field(min_length=10, max_length=700)
    verification_questions: list[str] = Field(min_length=2, max_length=6)
    evidence_checks: list[str] = Field(min_length=1, max_length=5)
    suggested_next_step: str = Field(min_length=5, max_length=300)


class AIInvestigationResponse(AIInvestigationModelOutput):
    redactions_applied: list[str] = Field(default_factory=list)
    prompt_injection_filtered: bool = False
    provider: str
    model: str
    is_mock_or_fallback: bool = False
    response_mode: Literal["live_gemini", "mock_or_fallback"] = "live_gemini"
    cannot_override_admin_verification: Literal[True] = True
    advisory_disclaimer: str = AI_ADVISORY_DISCLAIMER
