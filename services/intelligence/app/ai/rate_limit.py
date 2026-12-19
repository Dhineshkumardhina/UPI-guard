import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class AIRateLimiter:
    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        self._buckets.clear()

    def check(self, key: str, max_requests: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        bucket = self._buckets[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="AI workflow rate limit exceeded. Please retry shortly.",
                headers={"Retry-After": str(window_seconds)},
            )
        bucket.append(now)


ai_rate_limiter = AIRateLimiter()


async def enforce_ai_rate_limit(request: Request) -> None:
    settings = get_settings()
    key = request.client.host if request.client else "internal"
    ai_rate_limiter.check(f"ai:{key}", max_requests=settings.ai_rate_limit_per_minute, window_seconds=60)
    # Daily global Gemini API budget cap (prevents runaway cloud billing)
    ai_rate_limiter.check(
        "ai:daily_budget",
        max_requests=settings.ai_daily_budget_requests,
        window_seconds=86400,
    )
