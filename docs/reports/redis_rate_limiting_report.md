# UPI Guard 2.0 — Distributed Redis Rate Limiting Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Redis Client**: Official `redis-py` (`redis==8.2.1`) verified against live `redis:7-alpine` container (`upi-guard-redis`).

---

## 1. Architecture & Implementation Summary

Replaced the single-process `SlidingWindowRateLimiter` with `DistributedRateLimiter` in `services/api/app/core/rate_limit.py`.

### Core Guarantees
1. **Atomic Sliding Window (Zero Race Conditions)**: Executes a server-side Redis Lua script (`ZREMRANGEBYSCORE` → `ZCARD` → `ZADD` → `PEXPIRE`) in a single atomic `EVAL` call, ensuring exact limits shared across all Uvicorn workers and horizontal replicas.
2. **Automatic TTL Expiration**: Every key receives `PEXPIRE(window_ms + 1000)` on write so idle keys expire automatically without memory leaks (`maxmemory-policy allkeys-lru` in Redis 7).
3. **Privacy-Preserving Keyspace**: Redis keys are formatted as `rl:v1:<scope>:<hmac_sha256_24hex>` (keyed with `UTR_HASH_PEPPER`), never storing plaintext user IDs, phone numbers, or client IP addresses in Redis.
4. **Trusted-Proxy IP Extraction**: `extract_client_ip()` ignores `X-Forwarded-For` unless the direct TCP peer IP is inside `TRUSTED_PROXY_IPS` (IP or CIDR), preventing trivial rate-limit bypass via spoofed headers.
5. **Observability Metrics**: Thread-safe `rate_limiter.get_metrics()` tracks `allowed_total`, `blocked_total`, `redis_errors_total`, `fallback_allowed_total`, `fallback_blocked_total`, and per-scope `by_scope` counters, alongside structured JSON warning/error logs.

### Endpoint-Specific Rate Limits

| Scope | Endpoint(s) | Limit | Identity Key |
|---|---|---:|---|
| `global` | All `/api/v1/*` (except `/health`) | `120 / min` | Verified client IP (`extract_client_ip`) |
| `auth_session` | `POST /api/v1/auth/session` | `30 / min` | Verified `firebase_uid` |
| `auth_dev_token` | `POST /api/v1/auth/dev-token` *(dev/test only)* | `30 / min` | Verified client IP |
| `incident_create` | `POST /api/v1/incidents` | `20 / hour` | Authenticated `user_id` |
| `device_register` | `POST /api/v1/auth/devices` | `15 / hour` | Authenticated `user_id` |

---

## 2. Redis Outage & Failure Behaviour Policy

Redis outages **never** degrade to unlimited access. Two explicit policies are supported via `RATE_LIMIT_OUTAGE_POLICY`:

| Policy | Behaviour During Redis Outage | HTTP Response When Exceeded / Unavailable | Auto-Recovery |
|---|---|---|---|
| `degraded_local` *(default)* | Tightens per-worker local sliding window to `max(1, int(max_requests * RATE_LIMIT_FALLBACK_FACTOR))` (default `0.5` = 50% stricter cap), increments `redis_errors_total` & `fallback_*` metrics | `429 Too Many Requests` (`Retry-After`) | Automatically reconnects to Redis on next request once Redis recovers (`socket_timeout=0.5s`, `health_check_interval=15s`) |
| `fail_closed` | Immediately blocks requests while Redis is unreachable | `503 Service Unavailable` (`Retry-After: 10`) | Automatically resumes once Redis responds |

---

## 3. Deployment Configuration & Environment Variables

### Environment Variables (`services/api/app/core/config.py` & `infrastructure/.env.prod.example`)
- `REDIS_URL` *(required in `staging`/`production`; startup fails closed if omitted)*: e.g., `redis://:${REDIS_PASSWORD}@redis:6379/0`
- `REDIS_SOCKET_TIMEOUT_SECONDS`: `0.5` (prevents Redis network issues from stalling API workers)
- `RATE_LIMIT_OUTAGE_POLICY`: `degraded_local` *(default)* or `fail_closed`
- `RATE_LIMIT_FALLBACK_FACTOR`: `0.5`
- `RATE_LIMIT_DEFAULT_PER_MINUTE`: `120`
- `RATE_LIMIT_AUTH_PER_MINUTE`: `30`
- `RATE_LIMIT_INCIDENT_PER_HOUR`: `20`
- `TRUSTED_PROXY_IPS`: Comma-separated trusted proxy IPs/CIDRs (e.g., `172.16.0.0/12,127.0.0.1`)

### Docker Compose
- **Dev** (`infrastructure/docker/docker-compose.yml`): Added `redis:7-alpine` (`upi-guard-redis` on `6379`, healthcheck `redis-cli ping`).
- **Prod** (`infrastructure/docker/docker-compose.prod.yml`): Added password-protected `redis:7-alpine` (`upi-guard-redis-prod`) exclusively on `backend_net` (`internal: true`, zero public ports), gating `api` startup via `condition: service_healthy`. Validated via `docker compose ... config --quiet` → **`VALID`**.

---

## 4. Test Results (`31 / 31 PASSED` Against Live Redis 7 + PostGIS 16)

- `ruff check app tests`: **`All checks passed!`**
- `pytest -v` (`services/api` — `31 passed in 31.21s`):

| Test Scenario (`tests/test_redis_rate_limit.py`) | Result |
|---|---|
| Single-process limits + TTL `pttl > 0` | **PASS** |
| Multiple-worker shared limits (`worker_a` + `worker_b` sharing Redis atomic state) | **PASS** |
| Concurrent requests (20 parallel threads racing for cap=5 → exactly 5 allowed, 15 blocked) | **PASS** |
| Window expiration (requests succeed after 2s window expires) | **PASS** |
| Redis key privacy (no plaintext user ID / IP in `rl:v1:*` keys) | **PASS** |
| Redis outage (`degraded_local` 50% cap + `fail_closed` `503`) | **PASS** |
| Redis reconnection (automatic recovery to live Redis without restart) | **PASS** |
| Spoofed `X-Forwarded-For` ignored from untrusted peer; honored from trusted proxy CIDR | **PASS** |
| Endpoint-specific anonymous (`/auth/dev-token`) & authenticated (`/auth/session`) limits | **PASS** |
| Metrics counters (`allowed_total`, `blocked_total`, `redis_errors_total`, `fallback_*`, `by_scope`) | **PASS** |
