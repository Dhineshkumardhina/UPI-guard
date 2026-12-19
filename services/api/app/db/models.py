import enum
import uuid
from datetime import datetime
from decimal import Decimal

from geoalchemy2 import Geography
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class UserRole(enum.StrEnum):
    MERCHANT_OWNER = "merchant_owner"
    MERCHANT_STAFF = "merchant_staff"
    REVIEWER = "reviewer"
    ADMIN = "admin"


class AccountStatus(enum.StrEnum):
    ACTIVE = "active"
    PENDING_VERIFICATION = "pending_verification"
    SUSPENDED = "suspended"
    DEACTIVATED = "deactivated"


class TrustStanding(enum.StrEnum):
    NEW = "new"
    STANDARD = "standard"
    TRUSTED = "trusted"
    RESTRICTED = "restricted"


class IncidentStatus(enum.StrEnum):
    SUBMITTED = "submitted"
    ANALYZING = "analyzing"
    UNDER_REVIEW = "under_review"
    VERIFIED = "verified"
    ELEVATED_RISK = "elevated_risk"
    LOW_CONFIDENCE = "low_confidence"
    UNSUBSTANTIATED = "unsubstantiated"
    FLAGGED = "flagged"
    ARCHIVED = "archived"


class EvidenceStatus(enum.StrEnum):
    PENDING_UPLOAD = "pending_upload"
    UPLOADED = "uploaded"
    PENDING_SCAN = "pending_scan"
    SCANNING = "scanning"
    CLEAN = "clean"
    INFECTED = "infected"
    SCAN_FAILED = "scan_failed"
    QUARANTINED_PII = "quarantined_pii"
    DELETED = "deleted"


class ConfidenceBand(enum.StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class ClusterStatus(enum.StrEnum):
    ACTIVE = "active"
    MONITORING = "monitoring"
    RESOLVED = "resolved"
    DISMISSED = "dismissed"


class ReviewDecision(enum.StrEnum):
    VERIFY = "verify"
    MARK_ELEVATED_RISK = "mark_elevated_risk"
    MARK_LOW_CONFIDENCE = "mark_low_confidence"
    MARK_UNSUBSTANTIATED = "mark_unsubstantiated"
    FLAG_ABUSE = "flag_abuse"
    REQUEST_EVIDENCE = "request_evidence"


class AlertSeverity(enum.StrEnum):
    ADVISORY = "advisory"
    ELEVATED = "elevated"
    SEVERE = "severe"


class AlertStatus(enum.StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"
    EXPIRED = "expired"
    RETRACTED = "retracted"


class DeliveryChannel(enum.StrEnum):
    FCM_ANDROID = "fcm_android"
    FCM_IOS = "fcm_ios"
    WEB_PUSH = "web_push"
    IN_APP = "in_app"


class DeliveryStatus(enum.StrEnum):
    QUEUED = "queued"
    SENT = "sent"
    DELIVERED = "delivered"
    FAILED = "failed"
    INVALID_TOKEN = "invalid_token"


def _enum_type(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        values_callable=lambda obj: [e.value for e in obj],
        native_enum=True,
    )


class Merchant(Base):
    __tablename__ = "merchants"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    business_name: Mapped[str] = mapped_column(String(160), nullable=False)
    owner_name: Mapped[str] = mapped_column(String(120), nullable=False)
    business_category: Mapped[str] = mapped_column(String(80), nullable=False)
    trust_standing: Mapped[TrustStanding] = mapped_column(
        _enum_type(TrustStanding, "trust_standing"), nullable=False, default=TrustStanding.NEW
    )
    trust_score: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("50.00"))
    verified_reports_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    false_reports_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    share_anonymous_zone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[AccountStatus] = mapped_column(
        _enum_type(AccountStatus, "account_status"), nullable=False, default=AccountStatus.ACTIVE
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("trust_score >= 0 AND trust_score <= 100", name="ck_merchants_trust_score"),
        CheckConstraint("verified_reports_count >= 0", name="ck_merchants_verified_nonneg"),
        CheckConstraint("false_reports_count >= 0", name="ck_merchants_false_nonneg"),
        Index("idx_merchants_status_trust", "status", "trust_standing"),
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    firebase_uid: Mapped[str] = mapped_column(String(128), nullable=False)
    merchant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=True
    )
    role: Mapped[UserRole] = mapped_column(
        _enum_type(UserRole, "user_role"), nullable=False, default=UserRole.MERCHANT_OWNER
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_e164: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    status: Mapped[AccountStatus] = mapped_column(
        _enum_type(AccountStatus, "account_status"), nullable=False, default=AccountStatus.ACTIVE
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("preferred_language IN ('en', 'ta')", name="ck_users_language"),
        Index(
            "uq_users_firebase_uid_active",
            "firebase_uid",
            unique=True,
            postgresql_where=(deleted_at.is_(None)),
        ),
        Index("idx_users_merchant_id", "merchant_id"),
    )


class UserDevice(Base):
    __tablename__ = "user_devices"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    merchant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="CASCADE"), nullable=True
    )
    fcm_token: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    platform: Mapped[str] = mapped_column(String(16), nullable=False)
    app_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (CheckConstraint("platform IN ('android', 'ios', 'web')", name="ck_user_devices_platform"),)


class Shop(Base):
    __tablename__ = "shops"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    merchant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=False
    )
    shop_name: Mapped[str] = mapped_column(String(160), nullable=False)
    address_line: Mapped[str] = mapped_column(String(255), nullable=False)
    locality: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    district: Mapped[str] = mapped_column(String(80), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    pin_code: Mapped[str] = mapped_column(String(6), nullable=False)
    alert_radius_m: Mapped[int] = mapped_column(Integer, nullable=False, default=2000)
    audio_alerts_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("alert_radius_m IN (1000, 2000, 5000)", name="ck_shops_alert_radius"),
        CheckConstraint("pin_code ~ '^[1-9][0-9]{5}$'", name="ck_shops_pin_code"),
        Index("idx_shops_merchant_id", "merchant_id"),
        Index("idx_shops_district_pin", "district", "pin_code"),
    )


class MerchantLocation(Base):
    __tablename__ = "merchant_locations"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    merchant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=False
    )
    shop_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False
    )
    exact_location: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True), nullable=False
    )
    fuzzed_location: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True), nullable=False
    )
    zone_code: Mapped[str] = mapped_column(String(32), nullable=False)
    accuracy_meters: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (Index("idx_merchant_locations_zone", "zone_code"),)


class IncidentCategory(Base):
    __tablename__ = "incident_categories"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(48), nullable=False, unique=True)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    name_ta: Mapped[str] = mapped_column(String(160), nullable=False)
    description_en: Mapped[str] = mapped_column(Text, nullable=False)
    description_ta: Mapped[str] = mapped_column(Text, nullable=False)
    default_severity: Mapped[AlertSeverity] = mapped_column(
        _enum_type(AlertSeverity, "alert_severity"), nullable=False, default=AlertSeverity.ADVISORY
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class FraudIncident(Base):
    __tablename__ = "fraud_incidents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    idempotency_key: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    merchant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=False
    )
    shop_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False
    )
    reported_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_categories.id", ondelete="RESTRICT"), nullable=False
    )
    scam_technique: Mapped[str] = mapped_column(String(100), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    amount_paise: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    utr_masked: Mapped[str | None] = mapped_column(String(24), nullable=True)
    utr_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    incident_location: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True), nullable=False
    )
    fuzzed_location: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True), nullable=False
    )
    zone_code: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[IncidentStatus] = mapped_column(
        _enum_type(IncidentStatus, "incident_status"),
        nullable=False,
        default=IncidentStatus.SUBMITTED,
    )
    corroboration_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reported_offline: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        UniqueConstraint("merchant_id", "idempotency_key", name="uq_incidents_merchant_idempotency"),
        CheckConstraint(
            "amount_paise IS NULL OR (amount_paise >= 0 AND amount_paise <= 100000000)",
            name="ck_incidents_amount_bounds",
        ),
        CheckConstraint("corroboration_count >= 0", name="ck_incidents_corroboration_nonneg"),
        Index("idx_incidents_zone_occurred", "zone_code", "occurred_at"),
        Index("idx_incidents_status_created", "status", "created_at"),
    )


class IncidentEvidence(Base):
    __tablename__ = "incident_evidence"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("fraud_incidents.id", ondelete="CASCADE"), nullable=False
    )
    merchant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=False
    )
    storage_bucket: Mapped[str] = mapped_column(String(64), nullable=False, default="incident-evidence")
    object_path: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[EvidenceStatus] = mapped_column(
        _enum_type(EvidenceStatus, "evidence_status"),
        nullable=False,
        default=EvidenceStatus.PENDING_UPLOAD,
    )
    sensitive_data_detected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    retention_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint(
            "mime_type IN ('image/png', 'image/jpeg', 'image/webp')",
            name="ck_evidence_mime_type",
        ),
        CheckConstraint("size_bytes > 0 AND size_bytes <= 5242880", name="ck_evidence_size"),
        Index("idx_evidence_incident", "incident_id"),
        Index("idx_evidence_sha256", "sha256_hash"),
    )


class IncidentAnalysis(Base):
    __tablename__ = "incident_analysis"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("fraud_incidents.id", ondelete="CASCADE"), nullable=False
    )
    evidence_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_evidence.id", ondelete="SET NULL"), nullable=True
    )
    engine_version: Mapped[str] = mapped_column(String(32), nullable=False)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False)
    suggested_category_code: Mapped[str | None] = mapped_column(String(48), nullable=True)
    suggested_technique: Mapped[str | None] = mapped_column(String(100), nullable=True)
    advisory_confidence: Mapped[ConfidenceBand] = mapped_column(
        _enum_type(ConfidenceBand, "confidence_band"), nullable=False
    )
    tampering_cues_en: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    tampering_cues_ta: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    behavioural_signals: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    sensitive_data_detected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sensitive_data_warning_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    sensitive_data_warning_ta: Mapped[str | None] = mapped_column(Text, nullable=True)
    summary_en: Mapped[str] = mapped_column(Text, nullable=False)
    summary_ta: Mapped[str] = mapped_column(Text, nullable=False)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class IncidentCluster(Base):
    __tablename__ = "incident_clusters"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    primary_category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_categories.id", ondelete="RESTRICT"), nullable=False
    )
    zone_code: Mapped[str] = mapped_column(String(32), nullable=False)
    centroid: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True), nullable=False
    )
    radius_meters: Mapped[int] = mapped_column(Integer, nullable=False, default=1500)
    incident_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    distinct_merchants_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    velocity_score: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False, default=Decimal("0.00"))
    status: Mapped[ClusterStatus] = mapped_column(
        _enum_type(ClusterStatus, "cluster_status"), nullable=False, default=ClusterStatus.ACTIVE
    )
    window_start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    window_end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ClusterMember(Base):
    __tablename__ = "cluster_members"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cluster_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_clusters.id", ondelete="CASCADE"), nullable=False
    )
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("fraud_incidents.id", ondelete="CASCADE"), nullable=False
    )
    similarity_score: Mapped[Decimal] = mapped_column(Numeric(5, 4), nullable=False)
    distance_meters: Mapped[int] = mapped_column(Integer, nullable=False)
    match_reasons: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (UniqueConstraint("cluster_id", "incident_id", name="uq_cluster_members_pair"),)


class ReportConfidence(Base):
    __tablename__ = "report_confidence"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("fraud_incidents.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    model_version: Mapped[str] = mapped_column(String(32), nullable=False)
    confidence_score: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    confidence_band: Mapped[ConfidenceBand] = mapped_column(
        _enum_type(ConfidenceBand, "confidence_band"), nullable=False
    )
    reporter_trust_weight: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    evidence_quality_weight: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    cluster_convergence_weight: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    contributing_factors: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    requires_human_review: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class VerificationReview(Base):
    __tablename__ = "verification_reviews"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("fraud_incidents.id", ondelete="CASCADE"), nullable=False
    )
    reviewer_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    previous_status: Mapped[IncidentStatus] = mapped_column(
        _enum_type(IncidentStatus, "incident_status"), nullable=False
    )
    new_status: Mapped[IncidentStatus] = mapped_column(_enum_type(IncidentStatus, "incident_status"), nullable=False)
    decision: Mapped[ReviewDecision] = mapped_column(_enum_type(ReviewDecision, "review_decision"), nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CommunityAlert(Base):
    __tablename__ = "community_alerts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cluster_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_clusters.id", ondelete="SET NULL"), nullable=True
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("incident_categories.id", ondelete="RESTRICT"), nullable=False
    )
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    approved_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    title_en: Mapped[str] = mapped_column(String(160), nullable=False)
    title_ta: Mapped[str] = mapped_column(String(200), nullable=False)
    body_en: Mapped[str] = mapped_column(Text, nullable=False)
    body_ta: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[AlertSeverity] = mapped_column(_enum_type(AlertSeverity, "alert_severity"), nullable=False)
    status: Mapped[AlertStatus] = mapped_column(
        _enum_type(AlertStatus, "alert_status"), nullable=False, default=AlertStatus.DRAFT
    )
    center_point: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True), nullable=False
    )
    radius_meters: Mapped[int] = mapped_column(Integer, nullable=False)
    zone_code: Mapped[str] = mapped_column(String(32), nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        CheckConstraint("radius_meters IN (1000, 2000, 5000)", name="ck_alerts_radius"),
        Index("idx_alerts_status_expires", "status", "expires_at"),
    )


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    alert_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("community_alerts.id", ondelete="RESTRICT"), nullable=False
    )
    merchant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_devices.id", ondelete="SET NULL"), nullable=True
    )
    channel: Mapped[DeliveryChannel] = mapped_column(_enum_type(DeliveryChannel, "delivery_channel"), nullable=False)
    status: Mapped[DeliveryStatus] = mapped_column(
        _enum_type(DeliveryStatus, "delivery_status"),
        nullable=False,
        default=DeliveryStatus.QUEUED,
    )
    provider_message_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    merchant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("merchants.id", ondelete="RESTRICT"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    request_id: Mapped[str] = mapped_column(String(64), nullable=False)
    ip_address: Mapped[str | None] = mapped_column(INET, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    extra_metadata: Mapped[dict] = mapped_column("metadata", JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        Index("idx_audit_logs_created", "created_at"),
        Index("idx_audit_logs_action", "action"),
    )
