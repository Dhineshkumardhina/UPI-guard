from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PREDICTIVE_DISCLAIMER = (
    "Advisory risk summary based on historical reported incident patterns for human review. "
    "This engine does NOT predict future criminal activity with certainty and does NOT "
    "substitute for administrator verification."
)


class AlertApprovalStatus(StrEnum):
    DRAFT_PENDING_ADMIN_APPROVAL = "draft_pending_admin_approval"
    APPROVED_FOR_PUBLISH = "approved_for_publish"
    PUBLISHED = "published"
    EXPIRED = "expired"
    RETRACTED = "retracted"


class PredictiveConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recent_window_hours: int = Field(default=24, ge=1, le=168)
    baseline_window_days: int = Field(default=14, ge=3, le=90)
    min_incidents_for_alert: int = Field(default=3, ge=2, le=20)
    min_independent_merchants: int = Field(default=3, ge=2, le=20)
    min_surge_ratio: float = Field(default=1.5, ge=1.0, le=10.0)
    max_unsubstantiated_ratio: float = Field(default=0.40, ge=0.0, le=1.0)
    require_admin_approval_for_high_impact: bool = True
    auto_approve_low_impact_advisory: bool = False


class HistoricalIncidentInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_id: str = Field(min_length=2, max_length=64)
    zone_code: str = Field(min_length=2, max_length=32)
    approximate_latitude: float = Field(ge=-90.0, le=90.0)
    approximate_longitude: float = Field(ge=-180.0, le=180.0)
    timestamp: datetime
    category_code: str = Field(min_length=2, max_length=64)
    scam_technique: str = Field(min_length=2, max_length=100)
    merchant_ref: str = Field(min_length=2, max_length=64)
    outcome: Literal[
        "submitted",
        "under_review",
        "verified",
        "unsubstantiated",
        "flagged",
    ] = "under_review"


class ClusterSignalInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cluster_id: str = Field(min_length=2, max_length=64)
    zone_code: str = Field(min_length=2, max_length=32)
    independent_merchant_count: int = Field(ge=1)
    velocity_per_hour: float = Field(ge=0.0)
    radius_meters: int = Field(default=2000, ge=250, le=5000)


class PredictiveEvaluationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reference_time: datetime
    incidents: list[HistoricalIncidentInput] = Field(default_factory=list)
    clusters: list[ClusterSignalInput] = Field(default_factory=list)
    config: PredictiveConfig = Field(default_factory=PredictiveConfig)


class SignalSeparation(BaseModel):
    """Explicitly separates factual observations from emerging patterns and model advisories."""

    observed_incident_increase: str
    emerging_suspicious_pattern: str
    model_generated_risk_advisory: str


class AlertGeographicScope(BaseModel):
    zone_code: str
    fuzzed_latitude: float
    fuzzed_longitude: float
    recommended_radius_meters: Literal[1000, 2000, 5000]


class RiskAssessment(BaseModel):
    priority_score: float = Field(ge=0.0, le=100.0)
    severity: Literal["advisory", "elevated", "severe"]
    recent_incident_count: int
    baseline_expected_count: float
    surge_ratio: float
    independent_merchant_count: int
    verified_outcome_count: int


class PredictiveAlertOutput(BaseModel):
    alert_id: str
    alert_category: str
    dominant_technique: str
    geographic_scope: AlertGeographicScope
    supporting_incidents: list[str]
    risk_assessment: RiskAssessment
    signal_separation: SignalSeparation
    explanation: str
    title_en: str
    title_ta: str
    recommended_action: str
    approval_status: AlertApprovalStatus
    requires_admin_approval: bool
    advisory_disclaimer: str = PREDICTIVE_DISCLAIMER


class SuppressedZoneReason(BaseModel):
    zone_code: str
    category_code: str
    reason_code: str
    detail: str


class PredictiveEvaluationResponse(BaseModel):
    alerts: list[PredictiveAlertOutput]
    suppressed_zones: list[SuppressedZoneReason]
    evaluated_zones_count: int
    config_used: PredictiveConfig
    advisory_disclaimer: str = PREDICTIVE_DISCLAIMER
