from functools import lru_cache
from pathlib import Path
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

    app_name: str = "UPI Guard 2.0 Intelligence Service"
    app_version: str = "2.0.0"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    intelligence_internal_token: str = Field(
        default="dev-only-internal-service-token-change-in-prod",
        min_length=16,
    )
    model_artifact_dir: str = str(Path(__file__).resolve().parents[2] / "artifacts")

    # Gemini AI (Backend-only — never exposed to web/mobile clients)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    ai_timeout_seconds: float = 15.0
    ai_max_retries: int = 2
    ai_rate_limit_per_minute: int = 30
    ai_daily_budget_requests: int = 1000
    log_level: str = "INFO"
    sentry_dsn: str = ""

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.app_env in ("staging", "production"):
            tok = self.intelligence_internal_token.lower()
            if "dev-only" in tok or "change-in-prod" in tok:
                raise ValueError(
                    f"Insecure default intelligence_internal_token is forbidden in {self.app_env}."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
