from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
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


@lru_cache
def get_settings() -> Settings:
    return Settings()
