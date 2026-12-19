# UPI Guard 2.0 — Performance & Scalability Test Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Load Tool**: Locust `2.48.0` (`tests/performance/locustfile.py`)
- **Environment**: Isolated local test stack (NOT production; zero real merchant data).

---

## 1. Test Hardware & Environment Limitations

- **Host CPU**: 12th Gen Intel(R) Core(TM) i5-12450HX (`8` physical cores / `12` logical processors)
- **Host RAM**: `11.7 GB` total (`5.643 GiB` allocated to Docker Desktop Linux VM)
- **Services Under Test**:
  - `services/api` (`http://127.0.0.1:8000`, **1 Uvicorn worker** via Windows `run_server.py`, `REDIS_URL=redis://127.0.0.1:6379/14`, test rate-limit headroom `RATE_LIMIT_DEFAULT_PER_MINUTE=10000`)
  - `services/intelligence` (`http://127.0.0.1:8001`, **1 Uvicorn worker**)
  - `upi-guard-postgis` (`postgis/postgis:16-3.4-alpine` on `localhost:5433`)
  - `upi-guard-redis` (`redis:7-alpine` on `localhost:6379`)
- **Environment Limitation**: Load generator (Locust), both Python services, PostgreSQL+PostGIS, and Redis all share the same laptop CPU/loopback interface with single-worker Uvicorn processes. Multi-node cloud throughput with multi-worker Gunicorn/Uvicorn containers will differ significantly; these numbers establish an honest local baseline and surface real architectural bottlenecks.

---

## 2. 5-Level Aggregated Performance Results (`2,677` Total Requests, `0.00%` Errors)

| Level | Virtual Users | Duration | Total Reqs | Throughput (req/s) | Avg (ms) | P50 (ms) | P95 (ms) | P99 (ms) | Error Rate | PostGIS Mem / CPU | Redis Mem / Total Cmds | PG Conns |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| **1. Baseline** | 2 | 12s | 73 | `6.44` | `78` | `28` | `280` | `1200` | `0.00%` | `71.29 MiB` / `0.00%` | `1.34M` / `1,831` | 1 active, 2 idle |
| **2. Normal Load** | 10 | 15s | 448 | `30.96` | `56` | `35` | `230` | `320` | `0.00%` | `82.03 MiB` / `0.02%` | `1.40M` / `4,659` | 1 active, 5 idle |
| **3. Increased Load** | 25 | 15s | 836 | `57.29` | `152` | `120` | `380` | `570` | `0.00%` | `79.25 MiB` / `0.03%` | `1.44M` / `10,032` | 1 active, 5 idle |
| **4. Stress Test** | 50 | 15s | 1,135 | `77.05` | `379` | `350` | `770` | `970` | `0.00%` | `82.66 MiB` / `0.03%` | `1.48M` / `17,234` | 1 active, 5 idle |
| **5. Recovery Test** | 5 | 12s | 185 | `16.03` | `52` | `30` | `230` | `300` | `0.00%` | `83.20 MiB` / `0.01%` | `1.35M` / `18,427` | 1 active, 5 idle |

**Recovery Verification**: Immediately following 50-user stress (`P50 350ms`, `P95 770ms`), latency returned immediately to baseline (`P50 30ms`, `P95 230ms`, `0.00%` errors) with zero leaked PostgreSQL connections (`5` idle pooled connections) and stable Redis memory (`1.35M`).

---

## 3. Per-Endpoint Latency Breakdown (Normal 10u vs. Stress 50u)

| Scenario / Endpoint | Normal P50 / P95 (ms) | Stress P50 / P95 (ms) | Stress Req/s | Errors |
|---|---:|---:|---:|---:|
| `1_merchant_session` (`POST /auth/session`) | `39 / 95` | `350 / 770` | `10.12` | `0.00%` |
| `2_submit_incident` (`POST /incidents`) | `71 / 180` | `460 / 830` | `6.86` | `0.00%` |
| `3_nearby_alerts_postgis` (`GET /alerts/nearby`) | `24 / 120` | `310 / 590` | `14.26` | `0.00%` |
| `4_incident_history` (`GET /incidents`) | `27 / 56` | `310 / 630` | `15.48` | `0.00%` |
| `5_admin_analytics` (`GET /admin/analytics/overview`) | `37 / 170` | `390 / 800` | `7.33` | `0.00%` |
| `5_admin_incidents` (`GET /admin/incidents`) | `34 / 170` | `300 / 730` | `5.36` | `0.00%` |
| `6_intelligence_analyze` (`POST /incidents/{id}/analyze`) | `270 / 376` | `770 / 1000` | `1.63` | `0.00%` |
| `10_notification_history` (`GET /notifications/history`) | `23 / 50` | `320 / 850` | `7.20` | `0.00%` |

---

## 4. Identified Bottlenecks & Recommended Improvements

1. **Event-Loop Contention in Single-Worker API + Sync Redis Client**:
   - *Evidence*: Under 50-user stress, PostgreSQL CPU was `0.03%` and Redis CPU was `0.44%`, yet API P50 jumped `10x` (`35ms → 350ms`). The single Python worker's event loop was saturated by synchronous `redis-py` Lua calls inside the HTTP middleware plus per-request DB session handling.
   - *Fix*: Migrate `DistributedRateLimiter` to `redis.asyncio` (non-blocking I/O) and deploy multi-worker Uvicorn (`--workers 2–4` per container, already set in production `Dockerfile`).
2. **Synchronous ML Inference on Request Thread (`6_intelligence_analyze`)**:
   - *Evidence*: Highest latency endpoint (`P50 270ms` normal, `P95 1000ms` / `Max 1413ms` stress) because `POST /incidents/{id}/analyze` blocks until Engine A finishes RandomForest + TF-IDF + cosine similarity.
   - *Fix*: Move Engine A/B/C/D enrichment and FCM alert fan-out to an async background worker queue (Redis Streams / Celery) and return `202 Accepted` for non-blocking merchant UX.
3. **Sequential `COUNT(*)` Queries in Admin Analytics (`5_admin_analytics`)**:
   - *Evidence*: Executes 6 separate `COUNT(*)` queries per request (`P50 37ms → 390ms` under stress).
   - *Fix*: Combine into a single PostgreSQL `COUNT(*) FILTER (WHERE ...)` query and cache overview totals in Redis for `15–30s`.
4. **Redis Rate-Limit Overhead Verified Low**:
   - *Evidence*: `18,427` Redis commands processed across all 5 stages using `< 1.5 MiB` RAM and `< 6%` peak CPU on a single `redis:7-alpine` container.
