# UPI Guard 2.0 — Independent QA Test Report

- **QA Scope**: Backend (`services/api`), AI/ML Intelligence (`services/intelligence`), Full-Stack Live 9-Step Business Workflow (`tests/integration/test_full_stack_e2e.py`), Web Frontend (`apps/web`), and Mobile Client (`apps/mobile`).
- **Execution Environment**: Windows 11 host, Python 3.14.7, Node.js / npm, Docker PostgreSQL 16 + PostGIS 3.4 (`localhost:5433`).
- **Integrity Rule**: No mocked backend responses used as proof of end-to-end functionality; all skipped/blocked suites and known issues are reported transparently.

---

## 1. Executive Test Summary

| Test Suite | Total | Passed | Failed | Skipped / Blocked | Measured Coverage | Execution Mode |
|---|---:|---:|---:|---:|---|---|
| **Backend (`services/api`)** | 25 | 25 | 0 | 0 | **79.1%** (`2852/3606` lines) | Real PostgreSQL 16 + PostGIS 3.4 |
| **AI / ML (`services/intelligence`)** | 29 | 29 | 0 | 0 | **77.4%** (`1969/2543` lines) | Real Scikit-learn + Engines A–D + AI guardrails |
| **Live 9-Step Business Workflow E2E** | 1 | 1 | 0 | 0 | End-to-End (14 DB tables verified) | Live HTTP (`:8000` + `:8001` + PostGIS `:5433`) |
| **Web Static & Build Checks (`apps/web`)** | 3 | 3 | 0 | 0 | Build/TypeScript/ESLint only (`0%` automated UI E2E) | `tsc -b --noEmit`, `eslint .`, `vite build` |
| **Web Interactive Browser QA (`apps/web`)** | — | 0 | 0 | **Blocked** | `0%` | Blocked: Chrome DevTools / Playwright unavailable on host |
| **Mobile Android & iOS (`apps/mobile`)** | 6 | 0 | 0 | **6 Blocked** | `0%` | Blocked: Flutter SDK not installed; iOS requires macOS/Xcode |
| **Grand Total (Executable Suites)** | **64** | **58** | **0** | **6 (Env-Blocked)** | **78.4% combined Python backend/AI** | Zero hidden failures |

---

## 2. Suite-by-Suite QA Breakdown

### A. Backend QA (`services/api` — 25/25 Passed, 79.1% Line Coverage)
- **API Validation & Error Handling**: Strict Pydantic `extra="forbid"`, invalid PIN/UUID/JSON returns RFC 7807 `application/problem+json` with sanitized `request_id` (`test_strict_pydantic_rejects_extra_fields_and_invalid_pin`, `test_concurrent_incident_requests_and_error_handling`).
- **Database Persistence & PostGIS**: Verified real PostGIS `ST_DWithin`/`ST_Distance`, seeded categories, DB check constraints, and 14-table persistence (`test_database_postgis.py`, `test_geospatial_postgis.py`, `test_trust_postgis.py`).
- **Authorization & Security**: Verified RBAC, admin MFA enforcement, cross-tenant IDOR prevention, suspended merchant lockout, malicious file upload blocking, duplicate spam cooldown, rate limiting, and FCM payload sanitization (`test_auth_security_negative.py`, `test_security_audit.py`, `test_notifications_fcm.py`).
- **Concurrent Requests**: Verified 5 simultaneous distinct incident creations (`asyncio.gather`) complete cleanly with zero `500` errors + idempotency key replay returns `200` with the same incident ID (`test_qa_concurrency_and_errors.py`).

### B. AI & Intelligence QA (`services/intelligence` — 29/29 Passed, 77.4% Line Coverage)
- **Classification Quality & False Positives/Negatives**: Reproducible synthetic benchmark evaluates precision, recall, macro-F1, and false-positive rate per category (`test_behaviour_engine.py`).
- **Duplicate Detection & Correlation Quality**: Verified same-merchant duplicate suppression, unrelated nearby incident non-connection, and clustering quality metrics (`test_geospatial_engine.py`).
- **Confidence Calibration & Adversarial Reports**: Verified new-merchant neutral baseline, non-auto-verification, coordinated fake-report brigading detection, and personal accusation blocking (`test_trust_engine.py`).
- **Sparse Data & False Spikes**: Verified sparse datasets, single-merchant bursts, and high-unsubstantiated patterns are suppressed from generating alerts (`test_predictive_engine.py`).
- **AI Safety & Prompt Injection**: Verified PII/IFSC/OTP redaction, zero-width Unicode evasion blocking, secondary field sanitization, retry/timeout/malformed-JSON handling, and SHA-256 model integrity (`test_gemini_ai.py`, `test_security_ai_audit.py`).

### C. Complete 9-Step Live Business Workflow (`tests/integration/test_full_stack_e2e.py` — 1/1 Passed in 2.17s)
Executed against live Uvicorn instances (`services/api` on `:8000`, `services/intelligence` on `:8001`) backed by Docker PostgreSQL 16 + PostGIS 3.4 (`:5433`), verifying both HTTP responses and direct SQL row counts:

| Step | Business Workflow | Live HTTP Verification | Direct PostgreSQL Verification | Result |
|---:|---|---|---|---|
| 1 | Merchant registers & onboards | `POST /api/v1/merchants/onboard` (`201` x 2) | `merchants=2`, `shops=2`, `merchant_locations=2` | **PASS** |
| 2 | Merchant submits suspicious incident | `POST /api/v1/incidents` (`201` x 2) | `fraud_incidents=2` | **PASS** |
| 3 | Evidence uploaded & validated | `POST .../upload-url` (`201`) + `.../complete` (`200`, `clean`) | `incident_evidence=1` | **PASS** |
| 4 | Behaviour engine analyses report | `POST /api/v1/incidents/{id}/analyze` -> live `POST /internal/v1/behaviour/analyze` (`200`) | `incident_analysis=1` | **PASS** |
| 5 | Geospatial engine correlates incidents | `POST /api/v1/geo/correlate` (`201`, 1 GeoJSON cluster) | `incident_clusters=1`, `cluster_members=2` | **PASS** |
| 6 | Trust engine evaluates report | `POST /api/v1/trust/incidents/{id}/evaluate` (`200`, stays `under_review`) | `report_confidence=1` | **PASS** |
| 7 | Administrator reviews incident | `POST /api/v1/admin/incidents/{id}/reviews` (`201`, `verified`) | `verification_reviews=1` | **PASS** |
| 8 | Alert engine generates advisory & admin publishes | Live `POST /internal/v1/predictive/evaluate` (`200`, `alerts>=1`) + `POST /alerts` + `POST /alerts/{id}/publish` | `community_alerts=1` | **PASS** |
| 9 | Nearby merchants receive notifications | `POST /notifications/dispatch/{id}` (`200`, `targeted_devices=1`) + `GET /notifications/history` (`200`) + `GET /alerts/nearby` (`200`) | `user_devices=1`, `notification_logs=1`, `audit_logs>=8` | **PASS** |

### D. Web Frontend QA (`apps/web`)
- `npm run typecheck` (`tsc -b --noEmit`): **PASS** (0 errors).
- `npm run lint` (`eslint .`): **PASS** (0 errors, 1 non-blocking React Fast Refresh warning in `src/auth/AuthContext.tsx:264`).
- `npm run build` (`vite build`): **PASS** (`dist/assets/index-HL_en8Pc.js` 432.30 kB, 3.70s).
- **Interactive Browser & Responsive QA**: **NOT EXECUTED (Blocked)** — no Playwright/Vitest suite is installed in `apps/web` and Chrome remote debugging (`DevToolsActivePort`) is unavailable on this host.

### E. Mobile QA (`apps/mobile`)
- **Android & iOS (`test/mobile_app_test.dart` — 6 tests)**: **BLOCKED / SKIPPED (0 executed)**.
  - `flutter` / `dart` SDK is not installed on this Windows host.
  - iOS build, APNs push delivery, Keychain storage, and simulator/device QA require a macOS + Xcode environment.

---

## 3. Known Issues (Non-Blocking)

1. **Starlette Deprecation Warning (`services/api`)**: `status.HTTP_422_UNPROCESSABLE_ENTITY` triggers a deprecation warning in Starlette 1.10 (`HTTP_422_UNPROCESSABLE_CONTENT` preferred).
2. **Scikit-learn Deprecation Warning (`services/intelligence`)**: `LogisticRegression(C=...)` triggers a `FutureWarning` in scikit-learn 1.10.
3. **ESLint Fast Refresh Warning (`apps/web`)**: `apps/web/src/auth/AuthContext.tsx:264` exports both a provider component and hook/helpers (`react-refresh/only-export-components`).
4. **Synthetic ML Model Data**: Behaviour Intelligence Engine (`Engine A`) is trained on explicitly labelled synthetic data and must be retrained on human-reviewed production reports before live scoring.

---

## 4. Remaining Release Blockers

1. **Web Browser E2E & Responsive Testing**: Install Playwright (or enable Chrome remote debugging) to execute automated desktop/mobile viewport navigation, form validation, and live API click-through tests on `apps/web`.
2. **Android QA Execution**: Install Flutter SDK + Android SDK/Emulator on a build agent to run `flutter analyze`, `flutter test`, and on-device Android permission/location/FCM tests.
3. **iOS QA Execution**: Provision macOS + Xcode + physical iOS test device for `flutter build ios`, Keychain, APNs push, and location permission verification.
4. **Production Cloud Integrations**: Configure Firebase Admin RS256 JWKS, live FCM service-account credentials, live Gemini API key, Supabase private storage RLS, and Redis rate limiting before staging/production sign-off.
