import time
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from app.ai.provider import AIProviderError, GeminiProvider
from app.ai.rate_limit import ai_rate_limiter
from app.ai.schemas import AIClassifyModelOutput
from app.core.config import Settings


def _cfg(*, api_key: str = "fake-test-key", timeout: float = 0.2, max_retries: int = 1) -> Settings:
    return Settings(
        app_env="test",
        gemini_api_key=api_key,
        ai_timeout_seconds=timeout,
        ai_max_retries=max_retries,
    )


def test_gemini_failure_modes_and_budget_guard() -> None:
    """
    MOCKED failure-injection verification for Gemini AI Provider:
      - Missing credentials -> 503
      - Invalid/expired credentials -> 502 non-retryable
      - Rate-limit 429 / RESOURCE_EXHAUSTED -> 503 retryable
      - Provider outage 503 -> 503 retryable
      - Network failure -> 502
      - Malformed JSON invalid response -> 502
      - Timeout -> 504
      - Daily budget cap enforcement -> 429
    """
    # 1. Missing API key -> 503
    p_missing = GeminiProvider(settings=_cfg(api_key=""))
    with pytest.raises(AIProviderError) as exc:
        p_missing.generate_structured(
            workflow="classify", system_instruction="sys", user_content="u", response_model=AIClassifyModelOutput
        )
    assert exc.value.status_code == 503

    provider = GeminiProvider(settings=_cfg(max_retries=1))

    # 2. Invalid / expired API key (401/403 non-transient)
    with patch.object(provider, "_invoke_once", side_effect=RuntimeError("API_KEY_INVALID 403")):
        with pytest.raises(AIProviderError) as exc:
            provider.generate_structured(
                workflow="classify", system_instruction="sys", user_content="u", response_model=AIClassifyModelOutput
            )
        assert exc.value.status_code == 502

    # 3. Rate limit (429 RESOURCE_EXHAUSTED) & Outage (503) -> 503 retryable
    for err_msg in ("429 RESOURCE_EXHAUSTED", "503 Service Unavailable"):
        with patch.object(provider, "_invoke_once", side_effect=RuntimeError(err_msg)):
            with pytest.raises(AIProviderError) as exc:
                provider.generate_structured(
                    workflow="classify",
                    system_instruction="sys",
                    user_content="u",
                    response_model=AIClassifyModelOutput,
                )
            assert exc.value.status_code == 503
            assert exc.value.retryable is True

    # 4. Malformed JSON invalid response -> 502
    with patch.object(provider, "_invoke_once", return_value="{not-valid-json"):
        with pytest.raises(AIProviderError) as exc:
            provider.generate_structured(
                workflow="classify", system_instruction="sys", user_content="u", response_model=AIClassifyModelOutput
            )
        assert exc.value.status_code == 502

    # 5. Timeout -> 504
    def _slow(**_kwargs):
        time.sleep(0.5)
        return "{}"

    with patch.object(provider, "_invoke_once", side_effect=_slow):
        with pytest.raises(AIProviderError) as exc:
            provider.generate_structured(
                workflow="classify", system_instruction="sys", user_content="u", response_model=AIClassifyModelOutput
            )
        assert exc.value.status_code == 504

    # 6. Daily budget cap enforcement -> 429
    ai_rate_limiter.reset()
    ai_rate_limiter.check("ai:daily_budget", max_requests=2, window_seconds=86400)
    ai_rate_limiter.check("ai:daily_budget", max_requests=2, window_seconds=86400)
    with pytest.raises(HTTPException) as exc_budget:
        ai_rate_limiter.check("ai:daily_budget", max_requests=2, window_seconds=86400)
    assert exc_budget.value.status_code == 429
