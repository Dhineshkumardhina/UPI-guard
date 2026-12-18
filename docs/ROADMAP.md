# UPI Guard 2.0 — Development Roadmap

This roadmap sequences UPI Guard 2.0 into incremental, production-verifiable phases so that every milestone delivers working, tested infrastructure rather than unintegrated prototypes.

---

## Phase 0 — Architecture & Monorepo Foundation (Current)
- [x] Complete repository audit of existing v1 prototype.
- [x] Establish non-destructive monorepo layout (`apps/`, `services/`, `infrastructure/`, `docs/`, `scripts/`, `tests/`, `.github/`).
- [x] Define service boundaries, environment variable conventions, architecture, and testing guidelines.
- [ ] Review & approve v1 prototype archival plan (`legacy/v1-prototype/`) and root `README.md` / `.gitignore` cutover.

---

## Phase 1 — Core Backend, Database & Infrastructure (`services/api` + `infrastructure`)
**Goal**: Production-ready FastAPI backend backed by PostgreSQL + PostGIS, Firebase Auth, and Supabase Storage.
1. Docker Compose stack (`infrastructure/docker/`) with PostgreSQL 16 + PostGIS, `services/api`, and healthchecks.
2. FastAPI app skeleton with `pydantic-settings`, structured logging, `X-Request-ID`, and `/api/v1/health`.
3. Alembic migrations & SQLAlchemy/GeoAlchemy2 models (`merchants`, `merchant_devices`, `fraud_incidents`, `incident_evidence`, `incident_corroborations`, `hyperlocal_alerts`, `audit_logs`).
4. Firebase Authentication JWT verification middleware + RBAC (`merchant`, `reviewer`, `admin`).
5. Supabase Storage signed upload/download URL workflow with MIME/size validation.
6. Core REST endpoints: merchant onboarding, idempotent incident reporting, corroboration, PostGIS radius feed (`ST_DWithin`), and admin moderation with immutable audit logs.
7. Pytest unit + PostGIS integration suite & `api-ci.yml`.

---

## Phase 2 — Intelligence Service v1 (`services/intelligence`)
**Goal**: Isolated AI triage service with strict advisory contracts and credential-exposure safety.
1. Internal FastAPI service with `X-Internal-Service-Token` guard and healthcheck.
2. Gemini API multimodal screenshot triage pipeline (EN/TA tampering cues, technique classification, PIN/OTP/CVV credential-exposure detection).
3. Automatic evidence quarantine hook in `services/api` when sensitive credentials are detected.
4. Deterministic baseline risk/trust scoring engine (rule-based + explainable signals) and PostGIS + `pg_trgm` duplicate candidate detection.
5. Mocked deterministic unit tests + API↔Intelligence integration tests & `intelligence-ci.yml`.

---

## Phase 3 — Web Platform (`apps/web`)
**Goal**: Production React + TypeScript + Vite + Tailwind web app wired to `services/api` (migrating reusable UX/i18n from v1).
1. Scaffold `apps/web` with Vite, React, TypeScript strict mode, Tailwind CSS, and OpenAPI-generated client types.
2. Firebase Web Auth integration (Phone OTP / Email / Admin login).
3. Merchant Portal: Dashboard, Report Fraud Wizard (direct signed upload + AI triage feedback), Nearby Alerts, PostGIS-backed Fraud Intelligence Map, Incident History, Shop Settings, EN/TA i18n.
4. Admin Moderation Console: Review Queue, Incident Verification, Trust & Merchant Management, Audit Log Viewer.
5. Vitest + RTL tests & `web-ci.yml`.

---

## Phase 4 — Cross-Platform Mobile App (`apps/mobile` — Android & iOS)
**Goal**: Counter-ready Flutter app for Indian small merchants.
1. Scaffold Flutter project with flavor config (`dev`, `staging`, `prod`) and `--dart-define-from-file`.
2. Firebase Auth (Phone OTP) + FCM registration (`merchant_devices`) for Android notification channels and iOS APNs.
3. Counter-first workflows: Quick Report (camera/gallery + image compression), Offline Queue with idempotent background sync, Nearby Alerts feed with audible alert chimes, Counter UTR format pre-check, EN/TA localization.
4. Widget + integration tests & `mobile-ci.yml` (Android APK + iOS no-codesign build verification).

---

## Phase 5 — Hyperlocal Push Alerts & ML Intelligence Upgrade
**Goal**: Real-time FCM alert fan-out and data-backed ML models (enabled only when benchmarks justify them).
1. PostGIS radius fan-out to FCM multicast with rate-limiting, deduplication, and quiet-hour / severity preferences.
2. Offline ML evaluation pipeline (`services/intelligence/training/`):
   - Calibrated Scikit-learn risk scorer → upgrade to **XGBoost** when labeled incident volume and cross-validated AUC justify it.
   - Multilingual **Sentence Transformers** narrative clustering when cross-lingual precision/recall outperforms spatial + lexical matching.
3. Model registry metadata & drift monitoring.

---

## Phase 6 — Production Hardening, Security & Launch Readiness
**Goal**: Operational resilience, compliance, and observability.
1. Rate limiting, WAF rules, and automated secret/dependency scanning (`security-ci.yml`).
2. Evidence retention TTL policies in Supabase Storage + DPDP-ready privacy/export controls.
3. OpenTelemetry metrics/tracing, structured error alerting, backup & restore drills for PostGIS.
4. End-to-end Playwright + Flutter smoke suite (`tests/e2e`) and staged regional pilot rollout.
