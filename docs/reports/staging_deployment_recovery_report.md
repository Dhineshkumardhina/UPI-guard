# UPI Guard 2.0 — Staging Deployment & Database Recovery Drill Report

| Metadata | Value |
| --- | --- |
| **Role** | Senior DevOps & Site Reliability Engineer |
| **Repository Branch** | `chore/v2-monorepo-foundation` |
| **Execution Environment** | Local Docker Desktop (Windows 11 / PostGIS 16-3.4-alpine / Redis 7-alpine) |
| **Final Verdict** | **`CONDITIONAL`** *(Container stack, HTTPS reverse proxy config, live PostGIS/Redis/API/Intelligence health, and real isolated PostgreSQL backup & restore drill all **PASS**; external cloud staging providers — Firebase, Supabase, and Gemini — remain **`UNAVAILABLE`** on this workstation until staging credentials are mounted in a cloud staging host.)* |

---

## 1. Executive Summary

| Task | Scope | Status | Evidence Summary |
| --- | --- | --- | --- |
| **Task 1 — Deployment Validation** | Production Docker images, Compose config, HTTPS reverse proxy (`Caddyfile`), local PostGIS/Redis/API/Intelligence health, structured logging, Sentry hook | **PARTIAL / CONDITIONAL** | All 3 production images built & verified; `docker-compose.prod.yml` valid; `infrastructure/caddy/Caddyfile` configured; PostGIS `3.4.3`, Redis `7-alpine`, API (`:8000`), and Intelligence (`:8001`) healthy. External cloud secrets (`FIREBASE_*`, `SUPABASE_*`, `GEMINI_API_KEY`) are `UNSET` locally. |
| **Task 2 — Database Backup** | Real `pg_dump -Fc --no-owner --no-privileges` matching `scripts/backup_postgres.sh` | **PASS** | Backup created in `658 ms` (`65,510 bytes`), `160` TOC entries validated via `pg_restore --list`, SHA-256 checksum recorded. |
| **Task 3 — Isolated Restore Drill** | Real `pg_restore --single-transaction` into isolated `upi_guard_recovery_drill` DB | **PASS** | Restored cleanly in **`1,344 ms` (`1.344 s`)**. Verified `alembic_version = 0003_evidence_scan_states`, `18` public tables, intact rows, PostGIS `3.4.3` (`ST_Distance = 178.49 m`), and `upi_guard_app` role connectivity. Temporary DB and dump cleaned up. |
| **Task 4 — Operational Readiness** | Backup schedule, retention, RPO/RTO, monitoring, incident response, rollback runbook | **PASS** | Documented below with concrete SLA targets and step-by-step recovery/rollback procedures. |

---

## 2. Task 1 — Staging Deployment Validation

### 2.1 Production Docker Images & Compose Configuration

1. **Docker Compose Production Validation**:
   - Command:
     ```powershell
     docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file infrastructure/.env.prod.example config --quiet
     ```
   - Result: **`COMPOSE_PROD_CONFIG=VALID`** (exit code `0`).
2. **Verified Production Images**:
   | Service | Image Tag | Size | Notes |
   | --- | --- | --- | --- |
   | Web (React + Nginx) | `upi-guard/web:verify` | `74.9 MB` | Multi-stage Node build → non-root Nginx (`8080`) |
   | Core API (FastAPI) | `upi-guard/api:verify` | `350 MB` | Non-root `uvicorn` worker, `firebase-admin`, `redis`, `alembic` |
   | Intelligence Service | `upi-guard/intelligence:verify` | `793 MB` | Internal-only ML & Gemini service (`8001`) |
   | PostgreSQL + PostGIS | `postgis/postgis:16-3.4-alpine` | `627 MB` | Spatial DB (`pg_isready` health check) |
   | Redis | `redis:7-alpine` | `58.5 MB` | Atomic Lua distributed rate limiter |

### 2.2 HTTPS Reverse Proxy Configuration

- Created [`infrastructure/caddy/Caddyfile`](file:///c:/PROJECTS/dhina%20projects/UPI%20guard/UPI-guard/infrastructure/caddy/Caddyfile) using **Caddy 2** for automatic Let's Encrypt TLS 1.3 termination:
  - Enforces `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`.
  - Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and strips the `Server` header.
  - Proxies traffic to internal `web:8080` with active health checks (`/healthz` every `15s`) and forwards `X-Forwarded-Proto` / `X-Real-IP` only from the trusted proxy network (`TRUSTED_PROXIES`).
  - **Staging requirement**: Set `STAGING_DOMAIN` (e.g., `staging.upiguard.example.in`) and DNS `A`/`AAAA` record pointing to the staging host so Caddy can complete ACME HTTP-01/TLS-ALPN-01 issuance.

### 2.3 Service Connectivity & External Provider Status

| Component | Status | Verification Evidence |
| --- | --- | --- |
| **PostgreSQL / PostGIS** | **VERIFIED (LIVE LOCAL)** | `pg_isready`: `/var/run/postgresql:5432 - accepting connections`; PostGIS `3.4.3` |
| **Redis 7** | **VERIFIED (LIVE LOCAL)** | `redis-cli PING` → `PONG` |
| **Core API (`:8000`)** | **VERIFIED (LIVE LOCAL)** | `GET /api/v1/health` → `{"status":"ok","service":"UPI Guard 2.0 Core API","version":"2.0.0","database":"connected","postgis_version":"3.4.3"}` |
| **Intelligence (`:8001`)** | **VERIFIED (LIVE LOCAL)** | `GET /internal/v1/health` → `{"status":"ok","service":"UPI Guard 2.0 Intelligence Service","model_version":"behaviour-v1.0.0-synthetic-baseline","trained_on_synthetic_data":true}` |
| **Structured Logging & Monitoring** | **CONFIGURED** | JSON structured logging (`configure_structured_logging` with PII/token redaction) and `init_error_monitoring(SENTRY_DSN)` active in both `services/api` and `services/intelligence`. |
| **Firebase Auth & FCM** | **UNAVAILABLE (STAGING CREDS UNSET)** | `FIREBASE_PROJECT_ID` and `GOOGLE_APPLICATION_CREDENTIALS` not mounted on this workstation; code verified via unit tests and fail-closed `503` guard in `production`/`staging`. |
| **Supabase Private Storage** | **UNAVAILABLE (STAGING CREDS UNSET)** | `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` not mounted; RLS SQL (`infrastructure/supabase/evidence_bucket_policies.sql`) and ClamAV quarantine workflow ready for staging provisioning. |
| **Gemini API** | **UNAVAILABLE (STAGING CREDS UNSET)** | `GEMINI_API_KEY` not mounted; daily budget cap, PII redaction, and explicit fallback tagging verified. |

---

## 3. Task 2 — Database Backup Execution & Verification

Executed using the exact `pg_dump` custom-format flags defined in [`scripts/backup_postgres.sh`](file:///c:/PROJECTS/dhina%20projects/UPI%20guard/UPI-guard/scripts/backup_postgres.sh) against the live `upi-guard-postgis` database (`upi_guard`):

```powershell
docker exec upi-guard-postgis pg_dump -U upi_guard -d upi_guard -Fc --no-owner --no-privileges -f /tmp/upi_guard_drill.dump
docker cp upi-guard-postgis:/tmp/upi_guard_drill.dump backups/postgres/upi_guard_drill.dump
```

| Check | Result |
| --- | --- |
| **Backup Created** | **PASS** (`658 ms`) |
| **Archive Size** | `65,510 bytes` (custom compressed format `-Fc`) |
| **Integrity Check (`pg_restore --list`)** | **PASS** — `160` valid archive TOC entries parsed with exit code `0` |
| **SHA-256 Checksum** | `9A7A846AEF47230462D1B616DE51936D4332CCEACC7A508E7BBEF7773951FC84` |
| **Permissions & Encryption Requirement** | On Linux staging hosts, `scripts/backup_postgres.sh` writes to `backups/postgres/` with `chmod 600` (`umask 077`) and must be encrypted at rest with `age` or `gpg` (or SSE-KMS on S3/R2/GCS) before off-site sync. Temporary local drill dump was securely deleted after Task 3. |

---

## 4. Task 3 — Isolated Database Restore Drill

Using an **isolated recovery database** (`upi_guard_recovery_drill`) on `upi-guard-postgis` — leaving the primary `upi_guard` database untouched:

1. Created `upi_guard_recovery_drill` and installed `postgis`, `pgcrypto`, and `pg_trgm`.
2. Restored the backup atomically using `pg_restore --no-owner --no-privileges --single-transaction` (matching [`scripts/restore_postgres.sh`](file:///c:/PROJECTS/dhina%20projects/UPI%20guard/UPI-guard/scripts/restore_postgres.sh)).
3. Executed schema, record, PostGIS, and least-privilege role (`upi_guard_app`) verification queries.
4. Dropped `upi_guard_recovery_drill` and removed temporary dump artifacts.

### 4.1 Measured Restore Results

| Verification Check | Observed Output | Status |
| --- | --- | --- |
| **Measured Recovery Time (DB Restore RTO)** | **`1,344 ms` (`1.344 seconds`)** | **PASS** |
| **Alembic Migration Revision** | `ALEMBIC_VERSION=0003_evidence_scan_states` | **PASS** |
| **Restored Public Tables** | `PUBLIC_TABLES=18` | **PASS** |
| **Core Record Counts** | `categories=5, merchants=1, incidents=1, audit_logs=3` | **PASS** |
| **PostGIS Extension & Spatial Query** | `POSTGIS_VERSION=3.4.3`, `ST_DISTANCE_M=178.49` (T. Nagar test coordinates) | **PASS** |
| **Application Role Connectivity (`upi_guard_app`)** | `APP_ROLE_CONNECTED=upi_guard_app, CATEGORIES_VISIBLE=5` | **PASS** |
| **Post-Drill Cleanup** | `DROP DATABASE upi_guard_recovery_drill;`, `/tmp/upi_guard_drill.dump` and local `backups/` deleted | **PASS** |

---

## 5. Task 4 — Operational Readiness & Runbook

### 5.1 Backup, Retention, RPO & RTO Targets

| Parameter | Staging / Production Policy | Notes |
| --- | --- | --- |
| **Logical Backup Frequency** | Every **6 hours** (`0 */6 * * *`) via `scripts/backup_postgres.sh` | Custom-format `-Fc` dump + `.sha256` manifest |
| **Continuous WAL Archiving (PITR)** | Enabled on managed PostgreSQL (or `pgBackRest` / `WAL-G`) | Required in production to achieve ≤ 15 min RPO |
| **Retention Policy** | **14 days** local encrypted (`chmod 600`), **30 days** off-site immutable object storage (S3/R2/GCS Object Lock) | Quarterly restore drill required |
| **Recovery Point Objective (RPO)** | **≤ 15 minutes** (with WAL PITR) / **≤ 6 hours** (logical dump fallback) | Documented per deployment tier |
| **Recovery Time Objective (RTO)** | **≤ 15 minutes** target (service + DB) | Measured DB restore drill: **`1.344 s`** for baseline dataset |

### 5.2 Monitoring & Alerting Thresholds

| Signal | Source | Alert Condition | Severity |
| --- | --- | --- | --- |
| API / Intelligence Health | `/api/v1/health`, `/internal/v1/health` | 2 consecutive failures (`30s` window) | **Critical** |
| 5xx Error Rate | Caddy / FastAPI JSON logs + Sentry | > 1% of requests over 5 min | **High** |
| API P95 Latency | FastAPI / Prometheus / Sentry | > 500 ms over 5 min | **Warning** |
| Redis Connectivity / Rate Limiter | FastAPI `rate_limit` metric + `redis-cli PING` | Redis unreachable (triggers fail-closed `503` on sensitive endpoints) | **Critical** |
| PostgreSQL Connections & Disk | `pg_stat_activity` / host metrics | Connections > 80% max or disk > 80% | **High** |
| Backup Job Failure | Cron / systemd exit code + dead-man's switch | No successful backup checksum within 7 hours | **High** |
| Quarantine Cleanup / ClamAV | `services/api/app/services/quarantine_cleanup.py` | Scan failures > 5% or cleanup job missed > 2 hours | **Warning** |

### 5.3 Incident Response Summary

1. **Detect & Triage**: Acknowledge Sentry / uptime alert; verify `/api/v1/health`, `/internal/v1/health`, `docker compose ps`, and JSON logs (PII-scrubbed).
2. **Contain**: If abuse or credential compromise is suspected, tighten `RATE_LIMIT_*` env vars, rotate affected keys (`FIREBASE_*`, `SUPABASE_*`, `GEMINI_API_KEY`, `POSTGRES_PASSWORD`), and restrict ingress at Caddy/WAF.
3. **Mitigate / Recover**: Roll back faulty release or execute isolated database restore before cutover.
4. **Post-Incident**: Record timeline, root cause, and remediation items; verify `audit_logs` integrity (append-only for `upi_guard_app`).

### 5.4 Rollback Procedure

1. **Application Rollback (Zero-Data-Loss)**:
   - Re-deploy the previous immutable container image tag (`upi-guard/api:<prev-sha>`, `upi-guard/web:<prev-sha>`, `upi-guard/intelligence:<prev-sha>`) via `docker compose -f infrastructure/docker/docker-compose.prod.yml up -d --no-build`.
   - Verify `/api/v1/health` and `/internal/v1/health` return `200 OK`.
2. **Database Schema Rollback (When Required)**:
   - Always take a fresh pre-rollback `pg_dump -Fc` snapshot first.
   - For reversible migrations, run `alembic downgrade -1` from `services/api` using the migration/owner role (never `upi_guard_app`).
   - For destructive or corrupted state, restore the latest verified SHA-256 backup into a fresh database via `scripts/restore_postgres.sh`, verify `alembic_version` + PostGIS + `upi_guard_app` grants, and swap connection strings.

---

## 6. Final Verdict & Remaining Staging Blockers

**Verdict: `CONDITIONAL`**

The containerized staging stack, HTTPS reverse proxy configuration (`Caddyfile`), database backup integrity, and isolated PostGIS restore drill (`1.344 s` measured RTO) are **verified and passing**. Promotion to a live cloud staging sign-off requires only external environment provisioning:

1. Provision staging host DNS + TLS (`STAGING_DOMAIN`) and mount real secrets in `.env.prod` (never committed):
   - `FIREBASE_PROJECT_ID` + `GOOGLE_APPLICATION_CREDENTIALS`
   - `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (and execute `infrastructure/supabase/evidence_bucket_policies.sql`)
   - `GEMINI_API_KEY`
   - `SENTRY_DSN` and strong generated `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `INTERNAL_API_SECRET`
2. Run `python scripts/verify_staging_integrations.py` on the provisioned staging host to convert Firebase, Supabase, and Gemini from `UNAVAILABLE` to `LIVE`.
