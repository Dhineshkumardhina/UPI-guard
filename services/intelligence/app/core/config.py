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


@lru_cache
def get_settings() -> Settings:
    return Settings()
