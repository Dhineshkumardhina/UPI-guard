import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.db.models import (
    AccountStatus,
    AlertSeverity,
    AlertStatus,
    EvidenceStatus,
    IncidentStatus,
    ReviewDecision,
    TrustStanding,
    UserRole,
)

SETTLEMENT_DISCLAIMER = (
    "UPI Guard 2.0 is a collaborative fraud-intelligence tool and does NOT verify actual "
    "UPI or bank payment settlement without an authorised payment-provider integration."
)


class StrictBaseModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- Health ----
class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    database: Literal["connected"]
    postgis_version: str


# ---- Auth ----
class SessionResponse(BaseModel):
    authenticated: bool
    onboarding_required: bool
    user_id: uuid.UUID | None = None
    role: UserRole | None = None
    merchant_id: uuid.UUID | None = None
    full_name: str | None = None
    preferred_language: str | None = None


class UserMeResponse(BaseModel):
    user_id: uuid.UUID
    firebase_uid: str
    role: UserRole
    merchant_id: uuid.UUID | None
    full_name: str
    phone_e164: str | None
    email: str | None
    preferred_language: str
    status: AccountStatus


class UpdateMeRequest(StrictBaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: Literal["en", "ta"] | None = None


class RegisterDeviceRequest(StrictBaseModel):
    fcm_token: str = Field(min_length=16, max_length=512)
    platform: Literal["android", "ios", "web"]
    app_version: str | None = Field(default=None, max_length=32)


class DeviceResponse(BaseModel):
    id: uuid.UUID
    platform: str
    app_version: str | None
    is_active: bool


# ---- Merchants & Shops ----
class MerchantOnboardRequest(StrictBaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    business_name: str = Field(min_length=2, max_length=160)
    business_category: str = Field(min_length=2, max_length=80)
    shop_name: str = Field(min_length=2, max_length=160)
    address_line: str = Field(min_length=5, max_length=255)
    locality: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    district: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=80)
    pin_code: str = Field(pattern=r"^[1-9][0-9]{5}$")
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    zone_code: str = Field(min_length=3, max_length=32)
    alert_radius_m: Literal[1000, 2000, 5000] = 2000
    preferred_language: Literal["en", "ta"] = "en"


class MerchantUpdateRequest(StrictBaseModel):
    business_name: str | None = Field(default=None, min_length=2, max_length=160)
    business_category: str | None = Field(default=None, min_length=2, max_length=80)
    share_anonymous_zone: bool | None = None


class MerchantResponse(BaseModel):
    id: uuid.UUID
    business_name: str
    owner_name: str
    business_category: str
    trust_standing: TrustStanding
    trust_score: float
    verified_reports_count: int
    false_reports_count: int
    share_anonymous_zone: bool
    status: AccountStatus
    created_at: datetime


class ShopCreateRequest(StrictBaseModel):
    shop_name: str = Field(min_length=2, max_length=160)
    address_line: str = Field(min_length=5, max_length=255)
    locality: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    district: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=80)
    pin_code: str = Field(pattern=r"^[1-9][0-9]{5}$")
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    zone_code: str = Field(min_length=3, max_length=32)
    alert_radius_m: Literal[1000, 2000, 5000] = 2000
    audio_alerts_enabled: bool = True


class ShopUpdateRequest(StrictBaseModel):
    shop_name: str | None = Field(default=None, min_length=2, max_length=160)
    alert_radius_m: Literal[1000, 2000, 5000] | None = None
    audio_alerts_enabled: bool | None = None
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    zone_code: str | None = Field(default=None, min_length=3, max_length=32)


class ShopResponse(BaseModel):
    id: uuid.UUID
    merchant_id: uuid.UUID
    shop_name: str
    address_line: str
    locality: str
    city: str
    district: str
    state: str
    pin_code: str
    alert_radius_m: int
    audio_alerts_enabled: bool
    is_primary: bool
    zone_code: str | None = None


# ---- Incidents ----
class IncidentCategoryResponse(BaseModel):
    id: uuid.UUID
    code: str
    name_en: str
    name_ta: str
    description_en: str
    description_ta: str
    default_severity: AlertSeverity


class IncidentCreateRequest(StrictBaseModel):
    shop_id: uuid.UUID
    category_code: str = Field(min_length=2, max_length=48)
    scam_technique: str = Field(min_length=3, max_length=100)
    occurred_at: datetime
    amount_paise: int | None = Field(default=None, ge=0, le=100_000_000)
    utr_reference: str | None = Field(default=None, min_length=12, max_length=12)
    description: str = Field(min_length=10, max_length=2000)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    zone_code: str = Field(min_length=3, max_length=32)
    reported_offline: bool = False

    @field_validator("utr_reference")
    @classmethod
    def validate_utr(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not v.isalnum():
            raise ValueError("UTR reference must be 12 alphanumeric characters.")
        return v


class IncidentResponse(BaseModel):
    id: uuid.UUID
    merchant_id: uuid.UUID
    shop_id: uuid.UUID
    category_code: str
    scam_technique: str
    occurred_at: datetime
    amount_paise: int | None
    utr_masked: str | None
    description: str
    zone_code: str
    status: IncidentStatus
    corroboration_count: int
    reported_offline: bool
    created_at: datetime
    settlement_disclaimer: str = SETTLEMENT_DISCLAIMER


class NearbyIncidentItem(BaseModel):
    """Anonymized, privacy-fuzzed nearby incident projection (zero merchant PII)."""

    id: uuid.UUID
    category_code: str
    scam_technique: str
    occurred_at: datetime
    zone_code: str
    distance_meters: int
    fuzzed_latitude: float
    fuzzed_longitude: float
    status: IncidentStatus
    corroboration_count: int


# ---- Evidence ----
class EvidenceUploadUrlRequest(StrictBaseModel):
    mime_type: Literal["image/png", "image/jpeg", "image/webp"]
    size_bytes: int = Field(gt=0, le=5_242_880)
    sha256_hash: str = Field(pattern=r"^[a-fA-F0-9]{64}$")


class EvidenceUploadUrlResponse(BaseModel):
    evidence_id: uuid.UUID
    object_path: str
    upload_url: str
    expires_at: int
    status: EvidenceStatus


class EvidenceCompleteRequest(StrictBaseModel):
    file_header_hex: str = Field(
        min_length=8,
        max_length=64,
        description="First 12 bytes of uploaded file (hex-encoded) for magic-byte verification.",
    )
    sensitive_data_detected: bool = False


class EvidenceViewUrlResponse(BaseModel):
    evidence_id: uuid.UUID
    view_url: str
    expires_at: int
    status: EvidenceStatus


# ---- Alerts ----
class AlertCreateRequest(StrictBaseModel):
    category_code: str = Field(min_length=2, max_length=48)
    title_en: str = Field(min_length=5, max_length=160)
    title_ta: str = Field(min_length=5, max_length=200)
    body_en: str = Field(min_length=10, max_length=2000)
    body_ta: str = Field(min_length=10, max_length=2000)
    severity: AlertSeverity
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    radius_meters: Literal[1000, 2000, 5000] = 2000
    zone_code: str = Field(min_length=3, max_length=32)
    expires_in_hours: int = Field(default=6, ge=1, le=72)


class AlertResponse(BaseModel):
    id: uuid.UUID
    category_code: str
    title_en: str
    title_ta: str
    body_en: str
    body_ta: str
    severity: AlertSeverity
    status: AlertStatus
    radius_meters: int
    zone_code: str
    published_at: datetime | None
    expires_at: datetime


# ---- Admin & Audit ----
class VerificationReviewRequest(StrictBaseModel):
    decision: ReviewDecision
    rationale: str = Field(min_length=10, max_length=1000)


class VerificationReviewResponse(BaseModel):
    id: uuid.UUID
    incident_id: uuid.UUID
    previous_status: IncidentStatus
    new_status: IncidentStatus
    decision: ReviewDecision
    rationale: str
    created_at: datetime


class MerchantStatusUpdateRequest(StrictBaseModel):
    status: Literal["active", "suspended"]
    rationale: str = Field(min_length=5, max_length=500)


class AuditLogResponse(BaseModel):
    id: uuid.UUID
    actor_user_id: uuid.UUID | None
    actor_role: str
    merchant_id: uuid.UUID | None
    action: str
    resource_type: str
    resource_id: uuid.UUID | None
    request_id: str
    extra_metadata: dict
    created_at: datetime


class AdminAnalyticsOverview(BaseModel):
    total_merchants: int
    total_incidents: int
    awaiting_review: int
    verified_incidents: int
    published_alerts: int
    quarantined_evidence: int
    settlement_disclaimer: str = SETTLEMENT_DISCLAIMER
