from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "UPI Guard 2.0 Core API"
    app_version: str = "2.0.0"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    log_level: str = "INFO"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # PostgreSQL + PostGIS (psycopg v3 async driver)
    database_url: str = "postgresql+psycopg://upi_guard:upi_guard_dev_password@localhost:5433/upi_guard"

    # Auth & Cryptographic Secrets (MUST be overridden via env in staging/production)
    firebase_project_id: str = ""
    firebase_credentials_json: str = ""
    firebase_check_revoked: bool = True
    jwt_dev_secret: str = Field(
        default="dev-only-insecure-secret-change-in-prod-32chars",
        min_length=32,
    )
    utr_hash_pepper: str = Field(
        default="dev-only-utr-pepper-change-in-prod-32chars",
        min_length=32,
    )
    evidence_signing_secret: str = Field(
        default="dev-only-evidence-signing-secret-32chars",
        min_length=32,
    )

    # Supabase Storage (optional in local dev; signed URLs fall back to HMAC tokens in dev/test)
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_evidence_bucket: str = "incident-evidence"
    evidence_max_size_bytes: int = 5 * 1024 * 1024  # 5 MB
    evidence_async_malware_scan: bool = False
    clamav_host: str = "clamav"
    clamav_port: int = 3310
    clamav_timeout_seconds: float = 10.0

    # Rate Limiting (Distributed Redis + Conservative Fallback)
    rate_limit_enabled: bool = True
    rate_limit_default_per_minute: int = 120
    rate_limit_auth_per_minute: int = 30
    rate_limit_incident_per_hour: int = 20
    redis_url: str = ""
    redis_socket_timeout_seconds: float = 0.5
    rate_limit_outage_policy: Literal["degraded_local", "fail_closed"] = "degraded_local"
    rate_limit_fallback_factor: float = 0.5
    trusted_proxy_ips: str = ""

    # Internal Intelligence Service (Engines A-D + Gemini AI)
    intelligence_service_url: str = "http://127.0.0.1:8001"
    intelligence_internal_token: str = "dev-only-internal-service-token-change-in-prod"
    intelligence_timeout_seconds: float = 15.0

    # Observability / Error Monitoring (optional; never sends PII)
    sentry_dsn: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def trusted_proxy_list(self) -> list[str]:
        return [p.strip() for p in self.trusted_proxy_ips.split(",") if p.strip()]

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.app_env in ("staging", "production"):
            if not self.firebase_project_id.strip():
                raise ValueError(
                    f"FIREBASE_PROJECT_ID must be configured in {self.app_env}."
                )
            if not self.redis_url.strip():
                raise ValueError(
                    f"REDIS_URL must be configured for distributed rate limiting in {self.app_env}."
                )
            for field_name in (
                "jwt_dev_secret",
                "utr_hash_pepper",
                "evidence_signing_secret",
                "intelligence_internal_token",
            ):
                val = getattr(self, field_name, "")
                if "dev-only" in val.lower() or "change-in-prod" in val.lower():
                    raise ValueError(
                        f"Insecure default value for '{field_name}' is forbidden in {self.app_env}."
                    )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
