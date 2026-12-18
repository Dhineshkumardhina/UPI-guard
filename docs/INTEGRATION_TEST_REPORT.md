# UPI Guard 2.0 — Full-Stack Integration Test Report

**Date**: 2026-12-18  
**Branch**: `chore/v2-monorepo-foundation`  
**Environment**: Windows 11 · Node v24.21 · Python 3.14.7 · Docker PostgreSQL 16 + PostGIS 3.4 (`localhost:5433`)

---

## 1. Integrated Architecture Matrix

| # | Component | Integration Wiring | Verification Method | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **Merchant Web Frontend** (`apps/web`) | Replaced dev fixtures with live `fetch` client (`src/api/client.ts`) wired to `VITE_API_BASE_URL` (`/api/v1`) | `tsc -b`, `eslint`, `vite build` | **PASSED** |
| 2 | **Admin Web Dashboard** (`apps/web /admin/*`) | Isolated `admin` JWT + MFA session wired to `/api/v1/admin/*`, `/api/v1/alerts/*`, `/api/v1/geo/*` | `tsc -b`, `eslint`, `vite build` | **PASSED** |
| 3 | **FastAPI Core Backend** (`services/api`) | Live Uvicorn server (`run_server.py`) with `IntelligenceClient` calling `services/intelligence` | 17 API/PostGIS tests + Live E2E | **PASSED** |
| 4 | **PostgreSQL 16 + PostGIS 3.4** | Real Docker container (`postgis/postgis:16-3.4-alpine`), Alembic `0001_initial_schema` | Direct `psycopg` row-count & constraint assertions | **PASSED** |
| 5 | **Engine A — Behaviour Intelligence** | `POST /api/v1/incidents/{id}/analyze` → `POST /internal/v1/behaviour/analyze` → persisted to `incident_analysis` | Live cross-service HTTP + DB row check | **PASSED** |
| 6 | **Engine B — Geospatial Correlation** | `POST /api/v1/geo/correlate` (PostGIS `ST_DWithin`) → persisted to `incident_clusters` & `cluster_members` + GeoJSON | Live E2E + 10 clustering/PostGIS tests | **PASSED** |
| 7 | **Engine C — Trust & Verification** | `POST /api/v1/trust/incidents/{id}/evaluate` → persisted to `report_confidence` (never auto-verifies) | Live E2E + 6 adversarial/fairness tests | **PASSED** |
| 8 | **Engine D — Predictive Alert Engine** | `POST /internal/v1/predictive/evaluate` + `services/api` `IntelligenceClient` hook | 5 sparse/false-spike/governance tests | **PASSED** |
| 9 | **Gemini AI Integration** | Official `google-genai` SDK behind pluggable `LLMProvider`, PII redaction, prompt-injection defense, 6 workflows | 3 comprehensive AI security/workflow suites | **PASSED** |
| 10 | **Evidence Storage Security** | Private signed PUT/GET URLs, magic-byte validation (PNG/JPEG/WEBP), 24h `quarantined_pii` lock | Live E2E + negative magic-byte/PII tests | **PASSED** |

---

## 2. Live Full-Stack E2E Scenario & Direct DB Persistence Proof
Executed via `pytest tests/integration/test_full_stack_e2e.py -v` against live `services/api` (`:8000`), live `services/intelligence` (`:8001`), and live Docker PostgreSQL/PostGIS (`:5433`):

- **Result**: **`1 passed in 2.47s`**
- **Verified End-to-End Flow & PostgreSQL Persistence**:
  1. Health checks across both services + PostGIS connectivity → `200 OK`.
  2. 2 independent merchants onboarded in T. Nagar → verified `merchants = 2`, `shops = 2`, `merchant_locations = 2`.
  3. Both merchants submitted idempotent fraud incidents → verified `fraud_incidents = 2` (UTR masked `****6543`, never stored in plaintext).
  4. Merchant 1 uploaded PNG evidence with valid magic bytes → verified `incident_evidence = 1` (`status = 'clean'`).
  5. Live cross-service Engine A analysis (`POST /api/v1/incidents/{id}/analyze`) → `fake_payment_screenshot` persisted in `incident_analysis = 1`.
  6. Negative security checks: Merchant 1 accessing `/api/v1/admin/incidents` → `403 Forbidden`; Merchant 2 reading Merchant 1's incident (IDOR) → `403 Forbidden`.
  7. Admin PostGIS geospatial correlation (`POST /api/v1/geo/correlate`) → persisted `incident_clusters = 1`, `cluster_members = 2`.
  8. Admin trust evaluation (`POST /api/v1/trust/incidents/{id}/evaluate`) → persisted `report_confidence = 1`, incident remained `under_review`.
  9. Admin human verification review (`POST /api/v1/admin/incidents/{id}/reviews`) → persisted `verification_reviews = 1`, incident transitioned to `verified`.
  10. Admin drafted & published severe Community Alert → persisted `community_alerts = 1`, and **Merchant 2 user-visibly received the alert** via PostGIS `GET /api/v1/alerts/nearby`.
  11. Immutable `audit_logs` verified (`>= 7` recorded events).

---

## 3. Real Integration Defects Caught & Fixed
1. **Windows Async `psycopg` Event Loop Incompatibility**: Uvicorn's default `ProactorEventLoop` on Windows raised `psycopg.InterfaceError` during live HTTP DB requests. Resolved by introducing cross-platform `services/api/run_server.py` using `asyncio.SelectorEventLoop` on `win32`.
2. **Cross-Service Field Length Mismatch (`VARCHAR(32)`)**: Engine A returned `model_version = "behaviour-v1.0.0-synthetic-baseline"` (35 chars), overflowing `incident_analysis.engine_version VARCHAR(32)` during live DB persistence. Resolved cleanly in `services/api/app/api/v1/incidents.py`.

---

## 4. Consolidated Test Suite Totals
- **`apps/web`**: `tsc -b --noEmit` (`0` errors), `eslint .` (`0` errors), `vite build` (`dist/` built in `5.22s`).
- **`services/api` (Real PostGIS)**: `ruff check` (`0` errors), `pytest` **17/17 passed**.
- **`services/intelligence` (Engines A–D + Gemini AI)**: `ruff check` (`0` errors), `pytest` **24/24 passed**.
- **Cross-Service Live E2E (`tests/integration/test_full_stack_e2e.py`)**: **1/1 passed** with direct PostgreSQL table persistence verified across 12 tables.
