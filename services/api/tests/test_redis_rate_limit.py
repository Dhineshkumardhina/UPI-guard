import concurrent.futures
import time
import uuid
from unittest.mock import MagicMock

import pytest
import redis
from fastapi import HTTPException
from httpx import AsyncClient

from app.core.config import Settings, get_settings
from app.core.rate_limit import DistributedRateLimiter, extract_client_ip, rate_limiter
from tests.conftest import make_jwt

REDIS_TEST_URL = "redis://127.0.0.1:6379/15"


def _flush_test_redis() -> None:
    r = redis.Redis.from_url(REDIS_TEST_URL, socket_connect_timeout=1.0, socket_timeout=1.0)
    r.flushdb()


def test_single_process_multi_worker_concurrent_window_and_privacy() -> None:
    """
    Tests against LIVE Redis 7:
      1. Single-process limits + TTL expiration
      2. Multiple-worker shared limits (two separate limiter instances)
      3. Concurrent requests (atomic Lua script prevents race-condition over-admission)
      4. Privacy-preserving hashed Redis keys (no raw user ID or IP stored in Redis)
      5. Metrics collection
    """
    _flush_test_redis()
    salt = "test-rate-limit-hmac-salt-32-chars-minimum"
    worker_a = DistributedRateLimiter(redis_url=REDIS_TEST_URL, key_salt=salt)
    worker_b = DistributedRateLimiter(redis_url=REDIS_TEST_URL, key_salt=salt)

    # 1 & 2. Multiple-worker shared limit: max 4 requests across worker_a + worker_b
    shared_key = "incident_create:user-secret-uuid-9999"
    worker_a.check(shared_key, max_requests=4, window_seconds=2)
    worker_b.check(shared_key, max_requests=4, window_seconds=2)
    worker_a.check(shared_key, max_requests=4, window_seconds=2)
    worker_b.check(shared_key, max_requests=4, window_seconds=2)

    with pytest.raises(HTTPException) as exc:
        worker_a.check(shared_key, max_requests=4, window_seconds=2)
    assert exc.value.status_code == 429
    assert int(exc.value.headers["Retry-After"]) >= 1

    # 4. Verify Redis keyspace never stores raw user ID or IP
    r = redis.Redis.from_url(REDIS_TEST_URL, decode_responses=True)
    keys = r.keys("rl:v1:*")
    assert len(keys) == 1
    assert "user-secret-uuid-9999" not in keys[0]
    assert keys[0].startswith("rl:v1:incident_create:")
    assert r.pttl(keys[0]) > 0

    # 3. Window expiration: after 2.1s, requests are allowed again
    time.sleep(2.1)
    worker_b.check(shared_key, max_requests=4, window_seconds=2)

    # 4. Concurrent requests: 20 threads race for a cap of 5 -> EXACTLY 5 allowed, 15 blocked
    conc_key = f"global:203.0.113.55-{uuid.uuid4().hex[:6]}"
    allowed_count = 0
    blocked_count = 0

    def _hit(idx: int) -> bool:
        lim = worker_a if idx % 2 == 0 else worker_b
        try:
            lim.check(conc_key, max_requests=5, window_seconds=10)
            return True
        except HTTPException as e:
            assert e.status_code == 429
            return False

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        outcomes = list(pool.map(_hit, range(20)))
    allowed_count = sum(1 for o in outcomes if o)
    blocked_count = sum(1 for o in outcomes if not o)
    assert allowed_count == 5, f"Race condition detected: {allowed_count} allowed instead of 5"
    assert blocked_count == 15

    # 5. Metrics verification
    metrics_a = worker_a.get_metrics()
    assert metrics_a["allowed_total"] >= 1
    assert metrics_a["blocked_total"] >= 1
    assert "incident_create" in metrics_a["by_scope"]


def test_redis_outage_fallback_and_reconnection() -> None:
    """Tests Redis outage (never unlimited access!), fail_closed (503), and live Redis reconnection."""
    _flush_test_redis()
    bad_redis_url = "redis://127.0.0.1:6399/0"  # Unreachable port

    # 1. degraded_local policy: tightens max_requests=4 -> 2 (50% fallback), NEVER unlimited
    degraded = DistributedRateLimiter(
        redis_url=bad_redis_url,
        socket_timeout=0.1,
        outage_policy="degraded_local",
        fallback_factor=0.5,
    )
    degraded.check("auth_session:user-outage-1", max_requests=4, window_seconds=30)
    degraded.check("auth_session:user-outage-1", max_requests=4, window_seconds=30)
    with pytest.raises(HTTPException) as exc_429:
        degraded.check("auth_session:user-outage-1", max_requests=4, window_seconds=30)
    assert exc_429.value.status_code == 429

    m = degraded.get_metrics()
    assert m["redis_errors_total"] == 3
    assert m["fallback_allowed_total"] == 2
    assert m["fallback_blocked_total"] == 1

    # 2. fail_closed policy -> 503 Service Unavailable immediately
    closed = DistributedRateLimiter(
        redis_url=bad_redis_url,
        socket_timeout=0.1,
        outage_policy="fail_closed",
    )
    with pytest.raises(HTTPException) as exc_503:
        closed.check("auth_session:user-outage-2", max_requests=10, window_seconds=30)
    assert exc_503.value.status_code == 503

    # 3. Reconnection: point limiter back to live Redis and verify normal distributed enforcement
    degraded._explicit_redis_url = REDIS_TEST_URL
    reconn_key = f"auth_session:reconnected-{uuid.uuid4().hex[:6]}"
    degraded.check(reconn_key, max_requests=2, window_seconds=10)
    degraded.check(reconn_key, max_requests=2, window_seconds=10)
    with pytest.raises(HTTPException) as exc_reconn:
        degraded.check(reconn_key, max_requests=2, window_seconds=10)
    assert exc_reconn.value.status_code == 429
    # No additional Redis errors after reconnection
    assert degraded.get_metrics()["redis_errors_total"] == 3


def test_trusted_proxy_ip_extraction_prevents_xff_spoofing() -> None:
    """Prevents trivial rate-limit bypass via forged X-Forwarded-For headers from untrusted peers."""

    def _fake_request(peer: str, xff: str | None) -> MagicMock:
        req = MagicMock()
        req.client = MagicMock(host=peer)
        req.headers = {"x-forwarded-for": xff} if xff else {}
        return req

    # Untrusted direct client spoofing X-Forwarded-For -> XFF is IGNORED, real TCP peer returned
    spoofed_req = _fake_request("198.51.100.77", "1.2.3.4, 5.6.7.8")
    assert extract_client_ip(spoofed_req, trusted_proxies=["127.0.0.1", "10.0.0.0/8"]) == "198.51.100.77"

    # Request arriving via trusted reverse proxy -> extracts rightmost untrusted client hop
    proxied_req = _fake_request("10.0.1.5", "203.0.113.9, 10.0.1.2")
    assert extract_client_ip(proxied_req, trusted_proxies=["127.0.0.1", "10.0.0.0/8"]) == "203.0.113.9"


@pytest.mark.asyncio
async def test_endpoint_specific_authenticated_and_anonymous_limits(client: AsyncClient) -> None:
    """Tests endpoint-specific auth limits, authenticated user limits, and anonymous IP limits."""
    _flush_test_redis()
    rate_limiter.reset()

    test_cfg = Settings(
        app_env="test",
        redis_url=REDIS_TEST_URL,
        rate_limit_enabled=True,
        rate_limit_default_per_minute=100,
        rate_limit_auth_per_minute=3,
    )
    client._transport.app.dependency_overrides[get_settings] = lambda: test_cfg
    try:
        # 1. Anonymous endpoint-specific limit on /auth/dev-token (max 3/min)
        for i in range(3):
            r = await client.post(
                "/api/v1/auth/dev-token",
                json={"subject": f"anon-rl-{i}", "role": "merchant_owner"},
            )
            assert r.status_code == 200
        r_block = await client.post(
            "/api/v1/auth/dev-token",
            json={"subject": "anon-rl-4", "role": "merchant_owner"},
        )
        assert r_block.status_code == 429

        # 2. Authenticated user limit on /auth/session (max 3/min per firebase_uid)
        uid_hdr = {"Authorization": f"Bearer {make_jwt('auth-user-rl-1')}"}
        for _ in range(3):
            r = await client.post("/api/v1/auth/session", headers=uid_hdr)
            assert r.status_code == 200
        r_auth_block = await client.post("/api/v1/auth/session", headers=uid_hdr)
        assert r_auth_block.status_code == 429
    finally:
        client._transport.app.dependency_overrides.pop(get_settings, None)
