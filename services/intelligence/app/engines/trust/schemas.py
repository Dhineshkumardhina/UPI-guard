from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TRUST_ADVISORY_DISCLAIMER = (
    "Automated confidence is strictly advisory and separate from human verification. "
    "Multiple reports do NOT prove fraud, a new merchant is never treated as untrustworthy, "
    "and personal accusations are never published."
)


class TrustVerificationStatus(StrEnum):
    SUBMITTED = "Submitted"
    UNDER_REVIEW = "Under Review"
    REQUIRES_MORE_EVIDENCE = "Requires More Evidence"
    UNSUBSTANTIATED = "Unsubstantiated"
    VERIFIED = "Verified"


class RecommendedReviewAction(StrEnum):
    VERIFY_CANDIDATE = "verify_candidate"
    REQUEST_MORE_EVIDENCE = "request_more_evidence"
    MANUAL_TRIAGE = "manual_triage"
    FLAG_POTENTIAL_ABUSE = "flag_potential_abuse"
    MARK_UNSUBSTANTIATED_CANDIDATE = "mark_unsubstantiated_candidate"


class MerchantHistoryInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    merchant_ref: str = Field(min_length=2, max_length=64)
    account_age_days: int = Field(default=0, ge=0)
    prior_verified_count: int = Field(default=0, ge=0)
    prior_unsubstantiated_count: int = Field(default=0, ge=0)
    prior_flagged_abuse_count: int = Field(default=0, ge=0)
    reports_submitted_last_1h: int = Field(default=0, ge=0)


class SupportingReportSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_id: str = Field(min_length=2, max_length=64)
    merchant_ref: str = Field(min_length=2, max_length=64)
    merchant_account_age_days: int = Field(default=30, ge=0)
    minutes_apart: float = Field(ge=0.0)
    distance_meters: float = Field(ge=0.0)
    text_similarity: float = Field(default=0.0, ge=0.0, le=1.0)
    same_evidence_hash: bool = False
    same_utr_hash: bool = False


class TrustEvaluationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_id: str = Field(min_length=2, max_length=64)
    category_code: str = Field(min_length=2, max_length=64)
    description: str = Field(min_length=5, max_length=2000)
    has_amount: bool = False
    has_timestamp: bool = True
    has_zone: bool = True
    has_utr: bool = False
    utr_valid_format: bool = False
    soundbox_triggered: bool = False
    bank_sms_received: bool = False
    has_evidence: bool = False
    evidence_quarantined_pii: bool = False
    evidence_sha256_duplicate_same_merchant: bool = False
    evidence_sha256_duplicate_other_merchant: bool = False
    merchant_history: MerchantHistoryInput
    supporting_reports: list[SupportingReportSummary] = Field(default_factory=list)


class ExplainableFactor(BaseModel):
    factor: str
    score_0_to_1: float = Field(ge=0.0, le=1.0)
    weight: float = Field(ge=0.0, le=1.0)
    weighted_points: float
    rationale: str


class ConfidenceAssessment(BaseModel):
    score: float = Field(ge=0.0, le=100.0)
    band: Literal["low", "medium", "high"]
    automated_only: Literal[True] = True
    factor_breakdown: list[ExplainableFactor]


class TrustEvaluationResponse(BaseModel):
    incident_id: str
    report_completeness: float = Field(ge=0.0, le=100.0)
    missing_completeness_items: list[str]
    duplicate_probability: float = Field(ge=0.0, le=1.0)
    supporting_incident_count: int = Field(ge=0)
    confidence_assessment: ConfidenceAssessment
    risk_factors: list[str]
    personal_accusation_detected: bool
    verification_status: TrustVerificationStatus
    recommended_review_action: RecommendedReviewAction
    reviewer_guidance: str
    advisory_disclaimer: str = TRUST_ADVISORY_DISCLAIMER
