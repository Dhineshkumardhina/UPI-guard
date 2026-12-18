from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

CORRELATION_DISCLAIMER = (
    "Advisory geospatial correlation of merchant-reported incidents for human review only. "
    "Geographic proximity or behavioural similarity does NOT prove that incidents are connected "
    "or constitute coordinated criminal activity."
)


class CorrelationConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    max_distance_meters: float = Field(default=1500.0, ge=200.0, le=10000.0)
    time_window_hours: float = Field(default=72.0, ge=1.0, le=168.0)
    min_similarity_threshold: float = Field(default=0.35, ge=0.0, le=1.0)
    dbscan_eps: float = Field(default=0.52, ge=0.05, le=0.95)
    dbscan_min_samples: int = Field(default=2, ge=2, le=10)
    duplicate_distance_meters: float = Field(default=150.0, ge=10.0, le=1000.0)
    duplicate_window_minutes: float = Field(default=20.0, ge=1.0, le=180.0)
    privacy_grid_meters: float = Field(default=500.0, ge=250.0, le=2000.0)


class GeoEvidenceSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    has_evidence: bool = False
    sha256_hash: str | None = Field(default=None, max_length=64)
    metadata_risk_signal: Literal["none", "low", "elevated"] = "none"


class GeoIncidentInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_id: str = Field(min_length=2, max_length=64)
    approximate_latitude: float = Field(ge=-90.0, le=90.0)
    approximate_longitude: float = Field(ge=-180.0, le=180.0)
    zone_code: str = Field(min_length=2, max_length=32)
    timestamp: datetime
    incident_category: str = Field(min_length=2, max_length=64)
    behaviour_features: list[str] = Field(default_factory=list)
    evidence_metadata: GeoEvidenceSummary = Field(default_factory=GeoEvidenceSummary)
    merchant_ref: str = Field(min_length=2, max_length=64)
    utr_hash: str | None = Field(default=None, max_length=64)


class DuplicateFlag(BaseModel):
    duplicate_incident_id: str
    original_incident_id: str
    merchant_ref: str
    reason: str


class GeographicScope(BaseModel):
    zone_code: str
    fuzzed_centroid_latitude: float
    fuzzed_centroid_longitude: float
    radius_meters: int
    privacy_grid_meters: int


class TemporalRelationship(BaseModel):
    earliest_timestamp: datetime
    latest_timestamp: datetime
    span_hours: float
    velocity_per_hour: float


class SimilarityAssessment(BaseModel):
    mean_pairwise_similarity: float = Field(ge=0.0, le=1.0)
    shared_categories: list[str]
    shared_behaviour_features: list[str]
    evidence_hash_matches: int


class CorrelatedClusterOutput(BaseModel):
    cluster_id: str
    related_incident_ids: list[str]
    independent_merchant_count: int
    geographic_scope: GeographicScope
    temporal_relationship: TemporalRelationship
    similarity_assessment: SimilarityAssessment
    confidence_score: float = Field(ge=0.0, le=100.0)
    confidence_level: Literal["low", "medium", "high"]
    explanation: str
    verification_status: Literal["pending_human_review", "elevated_review_priority", "single_merchant_only"]
    advisory_disclaimer: str = CORRELATION_DISCLAIMER


class GeoJSONFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    id: str
    geometry: dict[str, object]
    properties: dict[str, object]


class GeoJSONFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[GeoJSONFeature]


class CorrelationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incidents: list[GeoIncidentInput] = Field(min_length=1, max_length=500)
    config: CorrelationConfig = Field(default_factory=CorrelationConfig)


class CorrelationResponse(BaseModel):
    clusters: list[CorrelatedClusterOutput]
    unclustered_incident_ids: list[str]
    duplicate_flags: list[DuplicateFlag]
    geojson: GeoJSONFeatureCollection
    config_used: CorrelationConfig
    advisory_disclaimer: str = CORRELATION_DISCLAIMER
