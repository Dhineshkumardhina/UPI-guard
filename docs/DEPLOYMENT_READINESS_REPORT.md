# UPI Guard 2.0 — Final Deployment Readiness Report

- **Verdict**: **READY FOR CONTROLLED STAGING DEPLOYMENT — NOT YET CLEARED FOR PUBLIC PRODUCTION GO-LIVE.**
- **No Public Deployment Executed**: Per release governance, no images were pushed to public registries and no public cloud deployment was triggered.

---

## 1. Verified Build & Infrastructure Evidence

| Component / Gate | Artifact / Command | Verified Result |
|---|---|---|
| **Production Compose Config** | `docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file infrastructure/.env.prod.example config --quiet` | **VALID** (`0` errors) |
| **Web Production Image** | `docker build -t upi-guard/web:verify apps/web` (multi-stage Node 22 → non-root Nginx 1.27) | **PASS** (`npm ci` 0 vulns, `vite build` 3.78s) |
| **API Production Image** | `docker build -t upi-guard/api:verify services/api` (multi-stage Python 3.12-slim, non-root `appuser`, `HEALTHCHECK`) | **PASS** |
| **Intelligence Production Image** | `docker build -t upi-guard/intelligence:verify services/intelligence` (multi-stage Python 3.12-slim, non-root `appuser`, `HEALTHCHECK`) | **PASS** |
| **Structured Logging & Monitoring** | `services/api/app/core/logging.py`, `services/intelligence/app/core/logging.py` (`ruff check` on both) | **PASS** (`All checks passed!`, PII disabled) |
| **Database Migrations** | Alembic `0001_initial_schema` + one-shot `migrations` service gating `api` startup | **VERIFIED** against PostGIS 16-3.4 |
| **Backup & Recovery Scripts** | `scripts/backup_postgres.sh` (custom-format dump + SHA-256 + retention), `scripts/restore_postgres.sh` (checksum verify + `--single-transaction`) | **IMPLEMENTED** (staging drill required) |
| **CI/CD Pipeline** | `.github/workflows/ci-cd.yml` (Web, API+PostGIS, Intelligence, Flutter Android, Docker build verification; no auto-deploy) | **IMPLEMENTED** |
| **Security & QA Suites** | API `25/25` (79.1% cov), Intelligence `29/29` (77.4% cov), Live 9-Step E2E `1/1` | **PASS** |

---

## 2. Hardening Controls Implemented for Deployment

- **Zero Committed Secrets**: `.env.prod.example` contains placeholders only; `docker-compose.prod.yml` enforces `${VAR:?must be set}`; both Python services reject `dev-only` defaults at startup when `APP_ENV` is `staging` or `production`.
- **Network Isolation**: `postgres` and `intelligence` run exclusively on `backend_net` (`internal: true`) with zero public host ports; `web` binds `127.0.0.1:8080` behind an external TLS-terminating reverse proxy.
- **Least-Privilege Containers**: All three runtime images run as non-root users (`appuser` / `nginx`) with `no-new-privileges:true`.
- **Strict CORS & HTTPS Headers**: Explicit `CORS_ORIGINS`, `HSTS` (staging/prod), `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cache-Control: no-store` on `/api/`.

---

## 3. Mandatory Pre-Production Blockers (Must Close Before Public Go-Live)

1. **Firebase Admin RS256 JWKS Verification (`SEC-11`)**: `decode_bearer_token` currently fails closed (`503`) in `staging`/`production` until Firebase Admin SDK / JWKS verification is wired and tested with real Firebase Auth tokens.
2. **Distributed Redis Rate Limiting**: Replace the single-process `SlidingWindowRateLimiter` with Redis before multi-worker/multi-replica production traffic.
3. **PostgreSQL Append-Only Audit Role & Recovery Drill**: Apply `REVOKE UPDATE, DELETE ON audit_logs` for the app DB user and execute a full staging `backup_postgres.sh` → `restore_postgres.sh` drill.
4. **Live External Integrations**: Configure and verify live FCM service-account dispatch, Supabase private bucket RLS + malware scanning, and live Gemini API key in staging.
5. **Interactive Web & Mobile QA**: Execute Playwright/browser responsive QA on `apps/web`, Android Flutter build/test on an Android runner, and iOS Xcode/TestFlight QA on macOS hardware.
6. **Production ML Retraining**: Retrain Behaviour Intelligence Engine (`Engine A`) on human-reviewed incident data rather than synthetic development data.
