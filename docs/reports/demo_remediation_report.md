# UPI Guard 2.0 — Demo Remediation Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Final Verdict**: **CONDITIONAL DEMO READY**
  - All backend, AI/intelligence, PostGIS, and live 9-step integration workflows pass cleanly, and all verified demo/observability gaps have been resolved without weakening authentication, authorization, or approved UI designs.
  - Conditional solely because the automated real-browser walkthrough (`chrome_devtools` MCP) remains blocked by a host Chrome configuration prerequisite (`DevToolsActivePort` missing on Windows).

---

## 1. Remediated Findings (Original Failure → Root Cause → Fix → Verification)

### REM-01 — Frontend API Client Crashed on Non-JSON Error or Offline Responses
- **Original Failure**: `apps/web/src/api/client.ts` unconditionally ran `JSON.parse(text)` on every non-204 response and did not catch `fetch()` network rejections, causing uncaught `SyntaxError` / `TypeError` instead of structured `ApiError` states when a proxy returned HTML (e.g., `502 Bad Gateway`) or the backend was unreachable.
- **Root Cause**: Missing `try/catch` around `fetch()` and `JSON.parse()` in `apiRequest()`.
- **Files Changed**: `apps/web/src/api/client.ts`
- **Fix Implemented**: Wrapped `fetch()` to throw a user-friendly `ApiError('Unable to reach UPI Guard API server. Verify backend is running.', 0)` and wrapped `JSON.parse()` to fall back cleanly to `ApiError` with the HTTP status code.
- **Before / After**:
  - *Before*: Unhandled `SyntaxError` on non-JSON error bodies.
  - *After*: Clean `ApiError` surfaced to UI error states; `tsc -b --noEmit`, `eslint .`, and `vite build` all pass (`0` errors).

### REM-02 — Local Dev CORS Mismatch Between `localhost:5173` and `127.0.0.1:5173`
- **Original Failure**: Prompt 1 observed that Vite binds and prints `http://127.0.0.1:5173/`, while `services/api` default `cors_origins` only listed `http://localhost:5173`, causing browser CORS preflight failures if a demo presenter clicked `127.0.0.1:5173`.
- **Root Cause**: Default `cors_origins` in `services/api/app/core/config.py` omitted `http://127.0.0.1:5173`.
- **Files Changed**: `services/api/app/core/config.py`
- **Fix Implemented**: Updated the **dev-only default** to `"http://localhost:5173,http://127.0.0.1:5173"`. Production `docker-compose.prod.yml` still enforces explicit HTTPS `CORS_ORIGINS` via `${CORS_ORIGINS:?must be set}`.
- **Before / After**:
  - *Before*: Opening `http://127.0.0.1:5173` blocked API requests via CORS.
  - *After*: Both `http://localhost:5173` and `http://127.0.0.1:5173` work seamlessly in local dev while production CORS remains strictly restricted.

### REM-03 — Explicit Identification of Mock / Fallback Gemini AI Responses
- **Original Failure**: AI workflow responses returned `provider` and `model` strings, but lacked explicit machine-readable `is_mock_or_fallback` and `response_mode` fields distinguishing live Gemini responses from mock/fallback providers.
- **Root Cause**: Response schemas in `services/intelligence/app/ai/schemas.py` and `service.py` omitted explicit fallback mode metadata.
- **Files Changed**: `services/intelligence/app/ai/schemas.py`, `services/intelligence/app/ai/service.py`
- **Fix Implemented**: Added `is_mock_or_fallback: bool` and `response_mode: Literal["live_gemini", "mock_or_fallback"]` to all 6 AI response schemas, automatically populated via `_provider_meta()` (`True` / `"mock_or_fallback"` whenever `provider_name != "google-gemini"`).
- **Before / After**:
  - *Before*: Callers had to infer mock vs. live Gemini from `provider` string.
  - *After*: Every AI response explicitly declares `is_mock_or_fallback` and `response_mode`.

### REM-04 — Active Sensitive-Data Scrubbing in Application JSON Logs
- **Original Failure**: `JsonLogFormatter` in `services/api` and `services/intelligence` emitted `record.getMessage()` and exception tracebacks without active regex redaction.
- **Root Cause**: Formatter serialized raw log strings directly to JSON.
- **Files Changed**: `services/api/app/core/logging.py`, `services/intelligence/app/core/logging.py`
- **Fix Implemented**: Added `scrub_sensitive_log_text()` inside both formatters to automatically redact Bearer tokens, Google/Gemini API keys (`AIza...`), `otp/pin/password/secret=...` pairs, and 10-digit Indian phone numbers before writing to `stdout`.
- **Before / After**:
  - *Before*: Risk of accidental credential/phone leakage if a third-party library logged request/exception text.
  - *After*: Sensitive patterns are actively scrubbed from all structured JSON log messages and tracebacks.

### REM-05 — Verification of Test vs. Real Incident Labelling
- **Verification**: Confirmed `services/intelligence/artifacts/evaluation_report.json` and `/internal/v1/health` explicitly return `"trained_on_synthetic_data": true` with `synthetic_data_warning`, and live E2E/QA test incidents use explicit `QA TEST` / `e2e-*` prefixes and isolated test subjects without fabricating real fraud records.

---

## 2. Tests Executed & Results

| Suite | Command | Result |
|---|---|---|
| **Web Typecheck, Lint & Build** | `cd apps/web; npm run typecheck; npm run lint; npm run build` | **PASS** (`0` TS errors, `0` ESLint errors, Vite build `4.58s`) |
| **Backend API (`services/api`)** | `ruff check app tests` + `pytest -v` (real PostGIS 16-3.4) | **PASS** (`All checks passed!`, **`25 passed` in 8.39s**) |
| **Intelligence (`services/intelligence`)** | `ruff check app tests` + `pytest -v` | **PASS** (`All checks passed!`, **`29 passed` in 10.65s**) |
| **Live 9-Step Full-Stack E2E** | `pytest tests/integration/test_full_stack_e2e.py -v` (against live `:8000` + `:8001` + PostGIS `:5433`) | **PASS** (**`1 passed` in 16.47s**, 14 DB tables verified) |

---

## 3. Remaining Blockers

1. **Automated Real-Browser Walkthrough (Host Chrome Prerequisite)**: `chrome_devtools` MCP requires remote debugging enabled in Google Chrome (`chrome://inspect/#remote-debugging` generating `C:\Users\Dhina\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). Once enabled on this host (or via a manual click-through at `http://localhost:5173`), all Merchant, Admin, and Responsive browser checks can be verified visually with screenshots.
2. **Mobile App Live Demo**: Flutter SDK + Android Emulator (or macOS + Xcode for iOS) are not installed on this Windows host.
3. **Production-Only Blockers** *(unchanged; not weakened for demo)*: Firebase Admin RS256 JWKS verification (`503` fail-closed in prod), Redis distributed rate limiting, live FCM/Supabase/Gemini credentials, and Engine A retraining on real human-reviewed data.

---

## 4. Final Verdict

**CONDITIONAL DEMO READY** — Live local stack (`http://localhost:5173`, `http://127.0.0.1:8000`, `http://127.0.0.1:8001`, PostGIS `:5433`) is running, hardened, and passing `55/55` backend/AI/E2E tests + Web build verification; only visual browser walkthrough (blocked by host Chrome remote debugging setting) remains before full demo sign-off.
