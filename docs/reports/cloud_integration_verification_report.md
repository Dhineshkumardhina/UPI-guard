# UPI Guard 2.0 — Cloud Integration Verification Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Environment**: Local Windows workstation (no staging cloud credentials present)
- **Secret Safety**: Zero secrets printed or committed; zero real merchant data used.

---

## 1. Honest Integration Verification Matrix (LIVE vs. MOCKED vs. UNAVAILABLE)

| Integration | Live Staging Status | Failure-Mode / SDK Verification | Notes & Remaining External Dependencies |
|---|---|---|---|
| **A. Firebase Cloud Messaging (FCM)** | **UNAVAILABLE** *(env vars unset)* | **MOCKED — PASS** (`test_cloud_integration_failures.py`, `test_notifications_fcm.py`) | Official `firebase_admin.messaging.send()` wired into `DefaultFCMDispatcher` for Android, APNs (iOS), and WebPush. Requires staging `FIREBASE_PROJECT_ID`, service account JSON, APNs `.p8` key, and real device tokens to verify **LIVE** delivery. |
| **B. Supabase Private Storage** | **UNAVAILABLE** *(env vars unset)* | **MOCKED — PASS** (`test_cloud_integration_failures.py`, `test_evidence_security_full.py`) | Private bucket RLS SQL (`infrastructure/supabase/evidence_bucket_policies.sql`), signed PUT/GET/DELETE REST client, ClamAV async scanning, and idempotent quarantine cleanup implemented & verified locally. Requires staging `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and live `clamd` container to verify **LIVE**. |
| **C. Google Gemini API** | **UNAVAILABLE** *(env var unset)* | **MOCKED — PASS** (`test_gemini_failure_modes.py`, `test_gemini_ai.py`) | Official `google-genai` SDK, 6 Pydantic workflows, PII/IFSC redaction, prompt-injection neutralization, timeout/retry, and daily budget cap (`AI_DAILY_BUDGET_REQUESTS=1000`) implemented & verified. Requires staging `GEMINI_API_KEY` to verify **LIVE**. |
| **D. Integration Failure Handling** | **N/A (Failure Injection)** | **MOCKED — PASS** (all 7 failure modes verified across FCM, Supabase, and Gemini) | Verified invalid/expired credentials, network errors, `429` rate limits, `503` provider outages, malformed JSON responses, and `504` timeouts. |

---

## 2. Live Staging Harness Output (`scripts/verify_staging_integrations.py`)

Executed directly on this workstation without inventing credentials:

```json
{
  "staging_integration_checks": [
    {
      "integration": "firebase_fcm",
      "status": "UNAVAILABLE",
      "reason": "FIREBASE_PROJECT_ID and service-account credentials are not configured in this environment."
    },
    {
      "integration": "supabase_storage",
      "status": "UNAVAILABLE",
      "reason": "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured in this environment."
    },
    {
      "integration": "google_gemini",
      "status": "UNAVAILABLE",
      "reason": "GEMINI_API_KEY is not configured in this environment."
    }
  ]
}
```

---

## 3. Code Upgrades Completed for Live Staging Readiness

1. **Firebase Cloud Messaging SDK Wiring** (`services/api/app/services/notification_service.py`):
   - Upgraded `DefaultFCMDispatcher.send_to_token()` to call official `firebase_admin.messaging.send()` in `staging`/`production` (with `AndroidConfig`, `APNSConfig`, `WebpushConfig`) and map `UnregisteredError` → `invalid_token=True` (auto-deactivates token in `user_devices`), `UnavailableError`/`QuotaExceededError`/`TimeoutError` → `retryable=True`, and missing credentials → `FIREBASE_UNCONFIGURED`.
2. **Gemini Daily Budget Cap** (`services/intelligence/app/core/config.py`, `services/intelligence/app/ai/rate_limit.py`):
   - Added `AI_DAILY_BUDGET_REQUESTS` (default `1000 / 24h`) enforced globally alongside per-minute rate limiting (`AI_RATE_LIMIT_PER_MINUTE=30`) to prevent runaway API spend.
3. **Reusable Live Staging Smoke-Test Runner** (`scripts/verify_staging_integrations.py`):
   - Runs live, non-destructive synthetic checks against FCM (dry-run push), Supabase (verifies public access denied + signed PUT/GET/DELETE cycle), and Gemini (structured JSON ping) once staging env vars are injected.

---

## 4. Automated Failure-Mode Test Evidence (MOCKED — Not Substituted for LIVE)

- **API Integration Failure Suite** (`services/api/tests/test_cloud_integration_failures.py`): **`2 passed in 0.42s`** (`ruff check`: `All checks passed!`)
  - Supabase: `401` invalid creds, `403` expired/forbidden creds, `429` rate limit, `503` outage, `ConnectError` network failure, `TimeoutException`.
  - FCM: `FIREBASE_UNCONFIGURED`, `UnregisteredError` token deactivation flag, `UnavailableError`/`QuotaExceededError`/`TimeoutError` retry classification.
- **Gemini Failure & Budget Suite** (`services/intelligence/tests/test_gemini_failure_modes.py`):
  - Missing key (`503`), invalid/expired key (`502`), `429 RESOURCE_EXHAUSTED` & `503` outage (retryable `503`), malformed JSON (`502`), timeout (`504`), and daily budget cap (`429`).

---

## 5. Exact Staging Runbook (Once External Credentials Are Provisioned)

```bash
# Inject staging secrets via secret manager (never commit to Git)
export FIREBASE_PROJECT_ID=...
export GOOGLE_APPLICATION_CREDENTIALS=/run/secrets/firebase-service-account.json
export FCM_TEST_DEVICE_TOKEN=...
export SUPABASE_URL=https://<project>.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=...
export GEMINI_API_KEY=...

# Run live staging verification (uses synthetic non-merchant payloads only)
python scripts/verify_staging_integrations.py
```
