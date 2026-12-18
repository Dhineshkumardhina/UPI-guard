import httpx

from app.core.config import Settings, get_settings


class IntelligenceServiceError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class IntelligenceClient:
    """Async HTTP client connecting services/api to internal services/intelligence."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    def _headers(self) -> dict[str, str]:
        return {
            "X-Internal-Service-Token": self._settings.intelligence_internal_token,
            "Content-Type": "application/json",
        }

    async def _post(self, path: str, payload: dict) -> dict:
        url = f"{self._settings.intelligence_service_url.rstrip('/')}{path}"
        try:
            async with httpx.AsyncClient(timeout=self._settings.intelligence_timeout_seconds) as client:
                resp = await client.post(url, json=payload, headers=self._headers())
            if resp.status_code >= 400:
                raise IntelligenceServiceError(
                    f"Intelligence service returned HTTP {resp.status_code}",
                    status_code=resp.status_code,
                )
            return resp.json()
        except httpx.RequestError as exc:
            raise IntelligenceServiceError(
                f"Unable to reach intelligence service: {type(exc).__name__}",
                status_code=503,
            ) from exc

    async def analyze_behaviour(self, payload: dict) -> dict:
        return await self._post("/internal/v1/behaviour/analyze", payload)

    async def evaluate_predictive_alerts(self, payload: dict) -> dict:
        return await self._post("/internal/v1/predictive/evaluate", payload)
