# Changelog

All notable changes to **UPI Guard 2.0** are documented in this file.

## [2.0.0-rc.1] — Unreleased (`chore/v2-monorepo-foundation`)

### Architecture & Foundation
- Established scalable monorepo structure (`apps/web`, `apps/mobile`, `services/api`, `services/intelligence`, `infrastructure`, `scripts`, `tests`, `docs`).
- Authored complete architecture, PostGIS database design, OpenAPI/REST contract, security architecture, and data-flow specifications under `docs/architecture/`.

### Web & Mobile Applications
- Built React 19 + TypeScript + Vite + Tailwind CSS web application (`apps/web`) with 11 Merchant screens and 10 strictly isolated Administrator screens.
- Built Flutter + Dart mobile application (`apps/mobile`) with 17 screens, Riverpod state management, GoRouter, Dio, FCM push handling, EN/TA localization, HTTPS enforcement, device-only iOS Keychain storage, and deep-link allow-listing.

### Core Backend & Data Security (`services/api`)
- Implemented FastAPI `/api/v1` backend with SQLAlchemy 2.0, PostgreSQL 16 + PostGIS 3.4, and Alembic migrations (`0001`–`0003`).
- Integrated official Firebase Admin SDK (`firebase-admin`) ID token verification with revocation checks and fail-closed `503` guard in staging/production.
- Implemented atomic Redis 7 Lua distributed sliding-window rate limiting with trusted-proxy IP extraction and safe outage fallback.
- Enforced PostgreSQL role separation (`upi_guard_app` `NOINHERIT` non-owner) and append-only `audit_logs` immutability (`0002_audit_logs_immutability`).
- Implemented Supabase private `incident-evidence` RLS policies, async ClamAV malware scanning (`0003_evidence_scan_states`), and idempotent 24-hour quarantine cleanup.
- Implemented FCM notification service with PostGIS zone targeting, PII-stripped payloads, deduplication, retries, and invalid token cleanup.

### Intelligence Engines & AI (`services/intelligence`)
- Implemented **Engine A** (Behaviour Intelligence classification, explainability, and Tamil-safe multilingual retraining & rollback pipeline).
- Implemented **Engine B** (Geospatial Fraud Correlation with DBSCAN, PostGIS clustering, and GeoJSON outputs).
- Implemented **Engine C** (Trust & Verification scoring with anti-brigading adversarial tests).
- Implemented **Engine D** (Predictive Alerting with sparse-data and false-spike guards + admin approval workflow).
- Integrated official Gemini API (`google-genai`) with PII redaction, prompt-injection defense, Pydantic schema validation, daily budget cap, and explicit fallback tagging.

### QA, Security, Performance & DevOps
- Added Playwright desktop & mobile E2E test suites (`8/8` passing against live stack) and Locust 5-level performance benchmarks (`2,677` requests, `0.00%` error rate).
- Added production multi-stage Dockerfiles, `docker-compose.prod.yml`, Caddy 2 TLS 1.3 `Caddyfile`, structured JSON logging with secret/PII redaction, Sentry hooks, GitHub Actions CI/CD, and PostgreSQL backup/restore scripts.
- Completed 24-area independent security audit and live isolated PostgreSQL/PostGIS restore drill (`1.344 s` measured DB RTO).
- Cleaned up non-blocking warnings (Starlette `HTTP_422_UNPROCESSABLE_CONTENT`, scikit-learn `LogisticRegression` `alpha`/`C` compatibility, ESLint Fast Refresh & Playwright fixture rules) and hardened `.gitignore`.
