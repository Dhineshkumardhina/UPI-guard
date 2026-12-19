"""
Distributed Redis-backed sliding-window rate limiter for UPI Guard 2.0.

Key security & reliability properties:
  - Atomic Redis Lua script (ZREMRANGEBYSCORE + ZCARD + ZADD + PEXPIRE) prevents
    race conditions across multiple Uvicorn workers and Kubernetes/Docker replicas.
  - Privacy-preserving HMAC-SHA256 hashed Redis keys (never stores raw user IDs
    or client IP addresses in Redis keyspace).
  - Trusted-proxy IP extraction ignores spoofed X-Forwarded-For headers unless
    the direct TCP peer is in TRUSTED_PROXY_IPS.
  - Safe Redis outage handling: NEVER falls open to unlimited access. Supports
    'degraded_local' (tightened local sliding window at 50% cap) or 'fail_closed' (503).
  - Thread-safe rate-limit metrics for observability.
"""

import hashlib
import hmac
import ipaddress
import logging
import threading
import time
import uuid
from collections import defaultdict, deque
from typing import Literal

import redis
from fastapi import HTTPException, Request, status

from app.core.config import get_settings

logger = logging.getLogger("upi_guard.security.rate_limit")

# Atomic sliding-window Lua script executed server-side in Redis:
# KEYS[1] = rate-limit sorted-set key
# ARGV[1] = now_ms
# ARGV[2] = window_ms
# ARGV[3] = max_requests
# ARGV[4] = unique member id
# Returns: {allowed (1|0), current_count, retry_after_sec}
_SLIDING_WINDOW_LUA = """
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local max_req = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now_ms - window_ms

redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)
if count >= max_req then
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local retry_sec = math.ceil(window_ms / 1000)
    if oldest and oldest[2] then
        local remain_ms = window_ms - (now_ms - tonumber(oldest[2]))
        if remain_ms > 0 then
            retry_sec = math.ceil(remain_ms / 1000)
        else
            retry_sec = 1
        end
    end
    return {0, count, retry_sec}
end

redis.call('ZADD', key, now_ms, member)
redis.call('PEXPIRE', key, window_ms + 1000)
return {1, count + 1, 0}
"""


def _ip_in_trusted_proxies(peer_ip: str, trusted_proxies: list[str]) -> bool:
    if not trusted_proxies or not peer_ip:
        return False
    try:
        addr = ipaddress.ip_address(peer_ip)
    except ValueError:
        return False
    for entry in trusted_proxies:
        try:
            if "/" in entry:
                if addr in ipaddress.ip_network(entry, strict=False):
                    return True
            else:
                if addr == ipaddress.ip_address(entry):
                    return True
        except ValueError:
            continue
    return False


def extract_client_ip(request: Request, trusted_proxies: list[str] | None = None) -> str:
    """
    Safely determines client IP address.
    Only honors X-Forwarded-For when the immediate TCP peer is a configured
    trusted proxy, preventing trivial rate-limit bypass via spoofed headers.
    """
    peer_ip = request.client.host if request.client else "unknown"
    proxies = trusted_proxies if trusted_proxies is not None else get_settings().trusted_proxy_list
    if not _ip_in_trusted_proxies(peer_ip, proxies):
        return peer_ip

    xff = request.headers.get("x-forwarded-for", "")
    if not xff:
        return peer_ip

    # Walk right-to-left skipping trusted proxies to find the first untrusted client hop
    hops = [h.strip() for h in xff.split(",") if h.strip()]
    for hop in reversed(hops):
        if not _ip_in_trusted_proxies(hop, proxies):
            return hop
    return hops[0] if hops else peer_ip


class SlidingWindowRateLimiter:
    """Thread-safe local sliding-window limiter (used in dev/test and Redis degraded fallback)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please retry later.",
                    headers={"Retry-After": str(window_seconds)},
                )
            bucket.append(now)


class DistributedRateLimiter:
    """
    Redis-backed atomic sliding-window rate limiter with privacy-preserving keys,
    safe outage fallback (never unlimited), automatic reconnection, and metrics.
    """

    def __init__(
        self,
        *,
        redis_url: str | None = None,
        socket_timeout: float = 0.5,
        outage_policy: Literal["degraded_local", "fail_closed"] = "degraded_local",
        fallback_factor: float = 0.5,
        key_salt: str | None = None,
        key_prefix: str = "rl:v1",
    ) -> None:
        self._explicit_redis_url = redis_url
        self._socket_timeout = socket_timeout
        self._outage_policy = outage_policy
        self._fallback_factor = max(0.1, min(fallback_factor, 1.0))
        self._key_salt = key_salt
        self._key_prefix = key_prefix

        self._lock = threading.Lock()
        self._redis_client: redis.Redis | None = None
        self._configured_url: str | None = None
        self._lua_script = None
        self._local_fallback = SlidingWindowRateLimiter()
        self._metrics: dict[str, object] = {
            "allowed_total": 0,
            "blocked_total": 0,
            "redis_errors_total": 0,
            "fallback_allowed_total": 0,
            "fallback_blocked_total": 0,
            "by_scope": defaultdict(lambda: {"allowed": 0, "blocked": 0}),
        }

    def _effective_settings(self) -> tuple[str, Literal["degraded_local", "fail_closed"], float, str]:
        settings = get_settings()
        url = self._explicit_redis_url if self._explicit_redis_url is not None else settings.redis_url.strip()
        policy = self._outage_policy if self._explicit_redis_url is not None else settings.rate_limit_outage_policy
        factor = self._fallback_factor if self._explicit_redis_url is not None else settings.rate_limit_fallback_factor
        salt = self._key_salt or settings.utr_hash_pepper
        return url, policy, factor, salt

    def _get_redis_client(self, url: str) -> redis.Redis | None:
        if not url:
            return None
        with self._lock:
            if self._redis_client is not None and self._configured_url == url:
                return self._redis_client
            self._redis_client = redis.Redis.from_url(
                url,
                socket_connect_timeout=self._socket_timeout,
                socket_timeout=self._socket_timeout,
                decode_responses=False,
                health_check_interval=15,
            )
            self._lua_script = self._redis_client.register_script(_SLIDING_WINDOW_LUA)
            self._configured_url = url
            return self._redis_client

    def build_redis_key(self, raw_key: str) -> str:
        """
        Produces a privacy-preserving Redis key: '<prefix>:<scope>:<hmac24>'.
        Never stores raw user IDs, phone numbers, or IP addresses in Redis keys.
        """
        _, _, _, salt = self._effective_settings()
        if ":" in raw_key:
            scope, identity = raw_key.split(":", 1)
        else:
            scope, identity = "default", raw_key
        digest = hmac.new(salt.encode("utf-8"), identity.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
        return f"{self._key_prefix}:{scope}:{digest}"

    def _record_metric(self, scope: str, *, allowed: bool, fallback: bool = False) -> None:
        with self._lock:
            if allowed:
                self._metrics["allowed_total"] = int(self._metrics["allowed_total"]) + 1
                if fallback:
                    self._metrics["fallback_allowed_total"] = int(self._metrics["fallback_allowed_total"]) + 1
                self._metrics["by_scope"][scope]["allowed"] += 1  # type: ignore[index]
            else:
                self._metrics["blocked_total"] = int(self._metrics["blocked_total"]) + 1
                if fallback:
                    self._metrics["fallback_blocked_total"] = int(self._metrics["fallback_blocked_total"]) + 1
                self._metrics["by_scope"][scope]["blocked"] += 1  # type: ignore[index]

    def get_metrics(self) -> dict[str, object]:
        with self._lock:
            return {
                "allowed_total": self._metrics["allowed_total"],
                "blocked_total": self._metrics["blocked_total"],
                "redis_errors_total": self._metrics["redis_errors_total"],
                "fallback_allowed_total": self._metrics["fallback_allowed_total"],
                "fallback_blocked_total": self._metrics["fallback_blocked_total"],
                "by_scope": {k: dict(v) for k, v in self._metrics["by_scope"].items()},  # type: ignore[union-attr]
            }

    def reset(self) -> None:
        self._local_fallback.reset()
        with self._lock:
            self._metrics["allowed_total"] = 0
            self._metrics["blocked_total"] = 0
            self._metrics["redis_errors_total"] = 0
            self._metrics["fallback_allowed_total"] = 0
            self._metrics["fallback_blocked_total"] = 0
            self._metrics["by_scope"] = defaultdict(lambda: {"allowed": 0, "blocked": 0})

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        scope = key.split(":", 1)[0] if ":" in key else "default"
        url, policy, factor, _ = self._effective_settings()
        hashed_key = self.build_redis_key(key)

        if url:
            try:
                client = self._get_redis_client(url)
                assert client is not None and self._lua_script is not None
                now_ms = int(time.time() * 1000)
                window_ms = int(window_seconds * 1000)
                member = f"{now_ms}:{uuid.uuid4().hex[:12]}"
                res = self._lua_script(
                    keys=[hashed_key],
                    args=[now_ms, window_ms, max_requests, member],
                )
                allowed = int(res[0]) == 1
                retry_after = max(1, int(res[2])) if len(res) >= 3 else window_seconds
                if not allowed:
                    self._record_metric(scope, allowed=False)
                    logger.warning("Rate limit exceeded [scope=%s backend=redis retry_after=%ds]", scope, retry_after)
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Rate limit exceeded. Please retry later.",
                        headers={"Retry-After": str(retry_after)},
                    )
                self._record_metric(scope, allowed=True)
                return
            except HTTPException:
                raise
            except redis.RedisError as exc:
                with self._lock:
                    self._metrics["redis_errors_total"] = int(self._metrics["redis_errors_total"]) + 1
                logger.error(
                    "Redis rate limiter unavailable [scope=%s policy=%s error_type=%s]",
                    scope,
                    policy,
                    type(exc).__name__,
                )
                if policy == "fail_closed":
                    self._record_metric(scope, allowed=False, fallback=True)
                    raise HTTPException(
                        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                        detail="Rate limiting service temporarily unavailable.",
                        headers={"Retry-After": "10"},
                    ) from exc
                # Conservative degraded local fallback: tighten limit so Redis outage NEVER grants unlimited access
                degraded_limit = max(1, int(max_requests * factor))
                try:
                    self._local_fallback.check(hashed_key, max_requests=degraded_limit, window_seconds=window_seconds)
                    self._record_metric(scope, allowed=True, fallback=True)
                    return
                except HTTPException:
                    self._record_metric(scope, allowed=False, fallback=True)
                    raise

        # Local dev/test mode (when REDIS_URL is intentionally unset)
        try:
            self._local_fallback.check(hashed_key, max_requests=max_requests, window_seconds=window_seconds)
            self._record_metric(scope, allowed=True)
        except HTTPException:
            self._record_metric(scope, allowed=False)
            raise


rate_limiter = DistributedRateLimiter()


def enforce_rate_limit(scope: str, max_requests: int, window_seconds: int):
    async def _dependency(request: Request) -> None:
        settings = get_settings()
        if not settings.rate_limit_enabled:
            return
        user_ctx = getattr(request.state, "user_context", None)
        identity = str(user_ctx.user_id) if user_ctx else extract_client_ip(request, settings.trusted_proxy_list)
        rate_limiter.check(f"{scope}:{identity}", max_requests=max_requests, window_seconds=window_seconds)

    return _dependency
