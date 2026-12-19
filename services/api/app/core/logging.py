import json
import logging
import re
import sys
from datetime import UTC, datetime

_LOG_SCRUB_PATTERNS = [
    (re.compile(r"Bearer\s+[A-Za-z0-9._-]+", re.IGNORECASE), "Bearer [REDACTED_TOKEN]"),
    (re.compile(r"AIza[0-9A-Za-z_-]{20,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"\b(?:otp|pin|password|secret)\s*[:=]\s*[^\s,;]+", re.IGNORECASE), "[REDACTED_SECRET]"),
    (re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b"), "[REDACTED_PHONE]"),
]


def scrub_sensitive_log_text(text: str) -> str:
    out = text
    for pat, repl in _LOG_SCRUB_PATTERNS:
        out = pat.sub(repl, out)
    return out


class JsonLogFormatter(logging.Formatter):
    """Structured JSON log formatter for production observability (ELK / Loki / CloudWatch)."""

    def __init__(self, service_name: str, app_env: str) -> None:
        super().__init__()
        self._service_name = service_name
        self._app_env = app_env

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "service": self._service_name,
            "env": self._app_env,
            "logger": record.name,
            "message": scrub_sensitive_log_text(record.getMessage()),
        }
        request_id = getattr(record, "request_id", None)
        if request_id:
            payload["request_id"] = request_id
        if record.exc_info:
            payload["exception"] = scrub_sensitive_log_text(self.formatException(record.exc_info))
        return json.dumps(payload, default=str)


def configure_structured_logging(service_name: str, log_level: str, app_env: str) -> None:
    root = logging.getLogger()
    root.setLevel(getattr(logging, log_level.upper(), logging.INFO))
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonLogFormatter(service_name=service_name, app_env=app_env))
    root.handlers = [handler]


def init_error_monitoring(sentry_dsn: str, app_env: str, release: str) -> bool:
    """
    Initializes Sentry error monitoring when SENTRY_DSN is configured.
    Strictly disables PII transmission (send_default_pii=False).
    """
    if not sentry_dsn:
        return False
    try:
        import sentry_sdk  # type: ignore[import-not-found]

        sentry_sdk.init(
            dsn=sentry_dsn,
            environment=app_env,
            release=release,
            send_default_pii=False,
            traces_sample_rate=0.1 if app_env == "production" else 0.0,
        )
        return True
    except ImportError:
        logging.getLogger("upi_guard.monitoring").warning(
            "SENTRY_DSN is set but sentry-sdk is not installed; error monitoring disabled."
        )
        return False
