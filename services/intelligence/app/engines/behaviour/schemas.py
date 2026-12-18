from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ADVISORY_DISCLAIMER = (
    "Advisory assessment of reported incident characteristics for human review only. "
    "This output is NOT proof of fraud, does NOT verify bank settlement, and does NOT "
    "classify any individual as a criminal."
)


class BehaviourCategory(StrEnum):
    FAKE_PAYMENT_SCREENSHOT = "fake_payment_screenshot"
    PAYMENT_NOT_RECEIVED = "payment_not_received"
    SUSPICIOUS_PAYMENT_CONFIRMATION = "suspicious_payment_confirmation"
    REPEATED_SUSPICIOUS_BEHAVIOUR = "repeated_suspicious_behaviour"
    MANIPULATED_EVIDENCE = "manipulated_evidence"
    OTHER_SUSPICIOUS_INCIDENTS = "other_suspicious_incidents"


CATEGORY_DISPLAY_LABELS: dict[BehaviourCategory, str] = {
    BehaviourCategory.FAKE_PAYMENT_SCREENSHOT: "Fake payment screenshot",
    BehaviourCategory.PAYMENT_NOT_RECEIVED: "Payment not received",
    BehaviourCategory.SUSPICIOUS_PAYMENT_CONFIRMATION: "Suspicious payment confirmation",
    BehaviourCategory.REPEATED_SUSPICIOUS_BEHAVIOUR: "Repeated suspicious behaviour",
    BehaviourCategory.MANIPULATED_EVIDENCE: "Manipulated evidence",
    BehaviourCategory.OTHER_SUSPICIOUS_INCIDENTS: "Other suspicious incidents",
}


class EvidenceMetadataInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    has_evidence: bool = False
    mime_type: Literal["image/png", "image/jpeg", "image/webp"] | None = None
    file_size_bytes: int | None = Field(default=None, ge=0, le=5_242_880)
    image_width: int | None = Field(default=None, ge=1, le=10000)
    image_height: int | None = Field(default=None, ge=1, le=10000)
    exif_software_tag: str | None = Field(default=None, max_length=120)
    exif_timestamp_delta_minutes: int | None = Field(default=None, ge=-100000, le=100000)
    status_bar_cropped: bool = False


class IncidentAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_id: str | None = Field(default=None, max_length=64)
    description: str = Field(min_length=10, max_length=2000)
    amount_inr: float | None = Field(default=None, ge=0.0, le=1_000_000.0)
    occurred_hour: int = Field(default=18, ge=0, le=23)
    has_utr: bool = False
    utr_valid_format: bool = False
    soundbox_triggered: bool = False
    bank_sms_received: bool = False
    rushed_exit_reported: bool = False
    repeat_visitor_count_7d: int = Field(default=0, ge=0, le=50)
    prior_similar_zone_reports_24h: int = Field(default=0, ge=0, le=200)
    evidence_metadata: EvidenceMetadataInput = Field(default_factory=EvidenceMetadataInput)


class TrainingRecordSchema(BaseModel):
    """Strict schema for labelled training records (synthetic dev or human-reviewed)."""

    record_id: str
    is_synthetic_dev_data: bool
    label: BehaviourCategory
    description: str = Field(min_length=10, max_length=2000)
    amount_inr: float = Field(ge=0.0)
    occurred_hour: int = Field(ge=0, le=23)
    has_utr: int = Field(ge=0, le=1)
    utr_valid_format: int = Field(ge=0, le=1)
    soundbox_triggered: int = Field(ge=0, le=1)
    bank_sms_received: int = Field(ge=0, le=1)
    rushed_exit_reported: int = Field(ge=0, le=1)
    repeat_visitor_count_7d: int = Field(ge=0)
    prior_similar_zone_reports_24h: int = Field(ge=0)
    has_evidence: int = Field(ge=0, le=1)
    file_size_kb: float = Field(ge=0.0)
    aspect_ratio: float = Field(ge=0.0)
    has_editing_software_tag: int = Field(ge=0, le=1)
    exif_timestamp_mismatch: int = Field(ge=0, le=1)
    status_bar_cropped: int = Field(ge=0, le=1)


class FeatureContribution(BaseModel):
    feature: str
    contribution: float
    direction: Literal["supports_prediction", "opposes_prediction"]


class SimilarIncidentMatch(BaseModel):
    reference_id: str
    category: BehaviourCategory
    similarity_score: float = Field(ge=0.0, le=1.0)
    is_synthetic_reference: bool = True
    snippet: str


class EvidenceMetadataAssessment(BaseModel):
    has_evidence: bool
    anomalies_detected: list[str]
    sensitive_credential_warning: str | None = None
    metadata_risk_signal: Literal["none", "low", "elevated"]


class BehaviourAnalysisResponse(BaseModel):
    predicted_category: BehaviourCategory
    predicted_category_label: str
    confidence_score: float = Field(ge=0.0, le=100.0)
    confidence_band: Literal["low", "medium", "high"]
    class_probabilities: dict[str, float]
    behaviour_patterns: list[str]
    evidence_assessment: EvidenceMetadataAssessment
    top_explanations: list[FeatureContribution]
    similar_incidents: list[SimilarIncidentMatch]
    model_version: str
    trained_on_synthetic_data: bool
    advisory_disclaimer: str = ADVISORY_DISCLAIMER


class SimilarityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident: IncidentAnalysisRequest
    top_k: int = Field(default=3, ge=1, le=10)


class ModelInfoResponse(BaseModel):
    model_version: str
    algorithm: str
    trained_on_synthetic_data: bool
    dataset_size: int
    macro_f1: float
    macro_false_positive_rate: float
    limitations_summary: list[str]
