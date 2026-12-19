# UPI Guard 2.0 — Secure Evidence Storage, Malware Scanning & Quarantine Cleanup Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Migration Revision**: `0003_evidence_scan_states` (`alembic current` → `0003_evidence_scan_states (head)`)

---

## 1. Task A — Supabase Private Storage & Access Control

### Implemented Artifacts
- **Bucket & Restrictive RLS Policy**: `infrastructure/supabase/evidence_bucket_policies.sql`
  - Provisions `incident-evidence` with `public = false`, `file_size_limit = 5242880` (5 MB), and `allowed_mime_types = ['image/png', 'image/jpeg', 'image/webp']`.
  - Enables RLS on `storage.objects` with `RESTRICTIVE` policies denying all direct `anon` and `authenticated` client access. All uploads/downloads must traverse FastAPI's RBAC/ownership checks and short-lived signed URLs (`service_role` backend-only).
- **Storage Client & Path-Traversal Defense**: `services/api/app/services/evidence_storage.py`
  - Generates strictly UUID-based object paths (`<merchant_id>/<incident_id>/<evidence_id>.<ext>`) validated by `validate_safe_object_path()` (rejects `..`, backslashes, leading slashes, null bytes, and arbitrary filenames).
  - Mints short-lived signed upload URLs (`5 min`) and view URLs (`2 min`) via Supabase Storage REST API (`/storage/v1/object/upload/sign/...`, `/storage/v1/object/sign/...`) when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are configured. Never invents credentials; fails closed (`503`) in `staging`/`production` if credentials are missing.
- **Route Enforcement**: `services/api/app/api/v1/evidence.py`
  - Enforces merchant incident ownership (`merchant_id == current_user.merchant_id`), MFA-gated admin/reviewer viewing (`enforce_admin_mfa_if_privileged`), max 5 files/incident, MIME allow-list, 5 MB cap, and binary magic-byte signature validation (`image/png`, `image/jpeg`, `image/webp`).

---

## 2. Task B — Asynchronous ClamAV Malware Scanning

- **Scanner Service**: `services/api/app/services/malware_scanner.py`
  - Integrates maintained **ClamAV (`clamd`)** over async TCP `INSTREAM` protocol (`CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_TIMEOUT_SECONDS`).
  - **Lifecycle States** (added to PostgreSQL enum `evidence_status` via Alembic `0003_evidence_scan_states.py`):
    - `pending_upload` → `pending_scan` → `scanning` → `clean` | `infected` | `scan_failed` (plus `quarantined_pii` and `deleted`).
  - **Quarantine-First Download Blocking**: In `staging`/`production` (or when `EVIDENCE_ASYNC_MALWARE_SCAN=true`), `/complete` places uploads in `pending_scan` with `view_url=""`. `GET /view-url` blocks `pending_upload`/`pending_scan`/`scanning` (`409 Conflict`) and blocks `infected`/`scan_failed`/`quarantined_pii`/`deleted` (`403 Forbidden`). Only `clean` objects can be downloaded.
  - **Fail-Closed Guarantee**: Unreachable `clamd`, timeouts, or unexpected replies ALWAYS transition to `scan_failed` — **never** `clean`.
  - **Infected Retention**: `infected` objects automatically receive `retention_expires_at = now + 24 hours` for automated purge.

---

## 3. Task C — Automated Idempotent Quarantine Cleanup

- **Cleanup Service & CLI Runner**: `services/api/app/services/quarantine_cleanup.py` (`python -m app.services.quarantine_cleanup`)
  - Queries only eligible expired objects: `status IN ('quarantined_pii', 'infected')`, `retention_expires_at <= now`, `deleted_at IS NULL`.
  - **Preservation Guarantee**: Never deletes `clean` evidence required for legitimate incident records and never deletes non-expired quarantined objects.
  - **Verified Deletion**: Calls `storage.delete_object()` followed by `storage.object_exists()` verification before marking `status = 'deleted'` and `deleted_at = now` and writing an `evidence.quarantine.purged` audit log.
  - **Idempotent Retry & Alerts**: Transient storage errors roll back only the failed item, emit an `ERROR` alert log (`ALERT: Quarantine evidence deletion failed`), and succeed cleanly on the next scheduled run; subsequent runs are clean no-ops.

---

## 4. Test Results (`test_evidence_security_full.py` + Full API Suite: `35 / 35 PASSED`)

- `ruff check app tests`: **`All checks passed!`**
- `pytest tests/test_evidence_security_full.py -v`: **`3 passed in 2.75s`** (with `32` other API tests passing = **`35/35` total**):

| Required Test Case | Verified Behaviour | Result |
|---|---|---|
| Authorized upload | Merchant owns incident → `201` with safe UUID path & signed PUT URL | **PASS** |
| Unauthorized upload | Unauthenticated (`401`), cross-merchant (`404`), path-traversal inputs rejected (`ValueError`) | **PASS** |
| Unauthorized viewing | Cross-merchant (`403`), Admin without MFA (`403`), MFA Admin & owner on `CLEAN` (`200`) | **PASS** |
| Oversized file | `5 MB + 1 byte` → `422` | **PASS** |
| Invalid file | Disallowed MIME `application/x-msdownload` (`422`) & spoofed `MZ` magic bytes (`400`) | **PASS** |
| Malicious test file (EICAR) | Harmless `EICAR_TEST_SIGNATURE` → `INFECTED`, download blocked (`403`) | **PASS** |
| Pending scan | `PENDING_SCAN` blocks download (`409`) until scanner transitions to `CLEAN` | **PASS** |
| Failed scan | Unreachable ClamAV daemon → `SCAN_FAILED` (never `CLEAN`), download blocked (`403`) | **PASS** |
| Expired quarantine object | `QUARANTINED_PII` past 24h → deleted from storage (`object_exists == False`) & marked `DELETED` | **PASS** |
| Non-expired & clean objects | Non-expired `QUARANTINED_PII` & legitimate `CLEAN` evidence preserved untouched | **PASS** |
| Cleanup retry & idempotency | Attempt #1 simulated 503 fails safely with alert; Attempt #2 deletes cleanly; Attempt #3 is 0-op | **PASS** |

---

## 5. Staging Configuration Checklist
1. Apply `infrastructure/supabase/evidence_bucket_policies.sql` in your Supabase staging project.
2. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `EVIDENCE_ASYNC_MALWARE_SCAN=true`, `CLAMAV_HOST`, and `CLAMAV_PORT=3310`.
3. Schedule `python -m app.services.quarantine_cleanup` hourly via cron / Kubernetes CronJob.
