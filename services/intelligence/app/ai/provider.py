import logging
import time
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeoutError
from typing import Protocol, TypeVar

from pydantic import BaseModel, ValidationError

from app.core.config import Settings, get_settings

logger = logging.getLogger("upi_guard.ai")

T = TypeVar("T", bound=BaseModel)


class AIProviderError(Exception):
    def __init__(self, message: str, *, status_code: int = 502, retryable: bool = False) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.retryable = retryable


class LLMProvider(Protocol):
    """Dedicated provider abstraction so Gemini can be swapped without rewriting business logic."""

    provider_name: str
    model_name: str

    def generate_structured(
        self,
        *,
        workflow: str,
        system_instruction: str,
        user_content: str,
        response_model: type[T],
    ) -> T: ...


class GeminiProvider:
    """
    Official Google GenAI SDK (google-genai) backend provider.
    Features:
      - Structured JSON output validated via Pydantic
      - Strict request timeout via ThreadPoolExecutor + SDK http_options
      - Bounded exponential-backoff retries on transient errors only
      - Confidential-safe failure logging (never logs API keys or incident narratives)
    """

    provider_name = "google-gemini"

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()
        self.model_name = self._settings.gemini_model
        self._client = None
        self._executor = ThreadPoolExecutor(max_workers=4)

    def _get_client(self):
        api_key = self._settings.gemini_api_key.strip()
        if not api_key:
            raise AIProviderError(
                "Gemini API key is not configured on the backend.",
                status_code=503,
                retryable=False,
            )
        if self._client is None:
            from google import genai
            from google.genai import types

            self._client = genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(
                    timeout=int(self._settings.ai_timeout_seconds * 1000)
                ),
            )
        return self._client

    def _invoke_once(
        self,
        *,
        system_instruction: str,
        user_content: str,
        response_model: type[T],
    ) -> str:
        from google.genai import types

        client = self._get_client()
        response = client.models.generate_content(
            model=self.model_name,
            contents=user_content,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                response_mime_type="application/json",
                response_schema=response_model,
                temperature=0.2,
            ),
        )
        raw = getattr(response, "text", None)
        if not raw or not str(raw).strip():
            raise AIProviderError("AI provider returned an empty response.", status_code=502, retryable=True)
        return str(raw).strip()

    def generate_structured(
        self,
        *,
        workflow: str,
        system_instruction: str,
        user_content: str,
        response_model: type[T],
    ) -> T:
        max_attempts = max(1, self._settings.ai_max_retries + 1)
        last_error: AIProviderError | None = None

        for attempt in range(1, max_attempts + 1):
            t0 = time.monotonic()
            try:
                future = self._executor.submit(
                    self._invoke_once,
                    system_instruction=system_instruction,
                    user_content=user_content,
                    response_model=response_model,
                )
                raw_json = future.result(timeout=self._settings.ai_timeout_seconds)
                return response_model.model_validate_json(raw_json)
            except FuturesTimeoutError:
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                logger.warning(
                    "AI timeout [workflow=%s attempt=%d latency_ms=%d]",
                    workflow,
                    attempt,
                    elapsed_ms,
                )
                last_error = AIProviderError("AI provider request timed out.", status_code=504, retryable=True)
            except ValidationError:
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                logger.warning(
                    "AI malformed JSON output [workflow=%s attempt=%d latency_ms=%d]",
                    workflow,
                    attempt,
                    elapsed_ms,
                )
                last_error = AIProviderError(
                    "AI provider returned malformed structured output.",
                    status_code=502,
                    retryable=True,
                )
            except AIProviderError as exc:
                last_error = exc
                if not exc.retryable:
                    logger.error(
                        "AI non-retryable error [workflow=%s status=%d]",
                        workflow,
                        exc.status_code,
                    )
                    raise
            except Exception as exc:
                msg = str(exc)
                transient = any(code in msg for code in ("429", "500", "502", "503", "504", "RESOURCE_EXHAUSTED"))
                logger.warning(
                    "AI provider exception [workflow=%s attempt=%d type=%s transient=%s]",
                    workflow,
                    attempt,
                    type(exc).__name__,
                    transient,
                )
                last_error = AIProviderError(
                    "AI provider encountered an upstream error.",
                    status_code=503 if transient else 502,
                    retryable=transient,
                )
                if not transient:
                    raise last_error from exc

            if attempt < max_attempts:
                time.sleep(min(0.25 * (2 ** (attempt - 1)), 2.0))

        assert last_error is not None
        raise last_error


_provider_override: LLMProvider | None = None


def set_ai_provider_override(provider: LLMProvider | None) -> None:
    global _provider_override
    _provider_override = provider


def get_ai_provider() -> LLMProvider:
    if _provider_override is not None:
        return _provider_override
    return GeminiProvider()
