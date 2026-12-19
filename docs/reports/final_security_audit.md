# UPI Guard 2.0 — Independent Final Security Audit Report

- **Branch Audited**: `chore/v2-monorepo-foundation`
- **Audit Date**: 2026-12-19
- **Final Verdict**: **CONDITIONAL PASS**
  - **Codebase & Automated Controls**: **0 unresolved Critical or High application-code vulnerabilities.** All 15 code-level security findings discovered across the development and hardening phases have been remediated and verified via `70/70` automated backend/AI security tests + `8/8` live Playwright E2E tests + `0` npm vulnerabilities + `0` hardcoded secrets.
  - **Unresolved Pre-Production Operational Gates (Why Conditional)**: 2 High-severity operational verification gates remain open until a staging/production cloud environment is provisioned: (1) Live end-to-end verification of Firebase Admin Auth/FCM, Supabase RLS, ClamAV `clamd`, and Gemini API with real staging credentials; (2) TLS-terminating edge proxy + Redis TLS/ACL + external WORM audit log shipping + independent third-party penetration test before public go-live.

---

## 1. 24-Domain Security Assessment Matrix

| # | Security Area | Status | Direct Evidence & Controls |
|---:|---|---|---|
| 1 | **Authentication** | **CONDITIONAL PASS** | Official `firebase-admin==7.8.0` RS256 JWKS + `check_revoked=True` + `aud`/`iss` defense-in-depth (`firebase_auth.py`, `test_firebase_auth.py`). Dev HS256 locked out in staging/prod. Conditional on live staging Firebase token smoke test. |
| 2 | **Authorization & RBAC** | **PASS** | Strict role isolation (`merchant_owner`, `merchant_staff`, `reviewer`, `admin`), MFA required on all privileged & shared sensitive read endpoints (`SEC-06`), immediate tenant suspension cascade (`SEC-01`), IDOR verified blocked across tenants. |
| 3 | **API Security** | **PASS** | Strict Pydantic `extra="forbid"`, RFC 7807 errors, `X-Request-ID` sanitization, `CORSMiddleware` outermost (attaches CORS on `429`), OpenAPI disabled in prod, hardened security headers (`CSP`, `HSTS`, `Referrer-Policy`, `Cache-Control: no-store`). |
| 4 | **SQL Injection** | **PASS** | 100% SQLAlchemy ORM / parameterized `psycopg` queries; negative SQLi tests pass. |
| 5 | **XSS** | **PASS** | Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `document.write` in `apps/web/src`; strict Nginx & FastAPI CSP + `X-Content-Type-Options: nosniff`. |
| 6 | **CSRF** | **PASS (N/A — Bearer Auth)** | Stateless `Authorization: Bearer` headers (no auth cookies); explicit CORS allow-list. |
| 7 | **SSRF** | **PASS** | Outbound HTTP audit confirmed only 2 server-configured clients (`IntelligenceClient`, `SupabaseEvidenceStorage` with UUID-validated paths). Zero user-supplied URL fetching. |
| 8 | **File Upload Security** | **PASS** | PNG/JPEG/WebP allow-list, 5 MB cap, max 5 files/incident, binary magic-byte verification, UUID-only paths (`validate_safe_object_path`), locked upload state machine (`test_evidence_security_full.py`). |
| 9 | **Malware Scanning** | **CONDITIONAL PASS** | Async ClamAV `clamd` `INSTREAM` integration (`malware_scanner.py`), `pending_scan`/`infected`/`scan_failed` states, fail-closed on unreachable daemon, EICAR test signature verified. Conditional on live `clamd` container deployment in staging. |
| 10 | **Secrets Management** | **PASS** | `git grep` secret scan confirmed `ZERO_HARDCODED_SECRETS_FOUND`; startup validators reject `dev-only` defaults in staging/prod; `.env.prod.example` git-ignored placeholders only. |
| 11 | **Rate Limiting** | **PASS** | Atomic Redis 7 Lua sliding-window limiter (`rate_limit.py`), `TRUSTED_PROXY_IPS` `X-Forwarded-For` anti-spoofing, conservative `degraded_local`/`fail_closed` outage policy (never unlimited), `31+` live Redis tests pass. |
| 12 | **Redis Security** | **CONDITIONAL PASS** | Password-protected (`--requirepass`) on internal `backend_net` (zero public ports) in `docker-compose.prod.yml`, HMAC-SHA256 hashed keys (`rl:v1:<scope>:<hmac24>`), `maxmemory 256mb allkeys-lru`. Enable TLS (`rediss://`) when using managed cloud Redis. |
| 13 | **Database Security** | **PASS** | PostgreSQL 16 + PostGIS 3.4 on internal `backend_net` (zero public ports in prod); separate migrator/owner (`upi_guard`) vs. non-owner `NOINHERIT` runtime role (`upi_guard_app`). |
| 14 | **Audit Log Integrity** | **PASS (With Superuser Caveat)** | Migration `0002_audit_logs_immutability` revokes `UPDATE`/`DELETE`/`TRUNCATE` from `upi_guard_app`, adds `trg_audit_logs_append_only` trigger, and writes canonical SHA-256 `_integrity_sha256` digests (`test_audit_immutability.py`). Superusers/host admins remain outside DB-level guarantees; add external WORM sink for prod. |
| 15 | **Supabase Storage Policies** | **CONDITIONAL PASS** | `infrastructure/supabase/evidence_bucket_policies.sql` enforces `public=false`, 5 MB cap, MIME allow-list, and `RESTRICTIVE` RLS denying direct `anon`/`authenticated` access. Conditional on applying SQL and running `verify_staging_integrations.py` in staging. |
| 16 | **Firebase Security** | **CONDITIONAL PASS** | Official `firebase-admin` SDK for both Auth (`verify_id_token(..., check_revoked=True)`) and FCM (`messaging.send()`), payload PII sanitizer, invalid token auto-deactivation. Conditional on live staging Firebase project & APNs `.p8` verification. |
| 17 | **Gemini Prompt Injection** | **PASS** | Zero-width/bidi Unicode stripping, expanded role-spoofing/delimiter/tag-smuggling filters, PII/IFSC/OTP/phone/UPI redaction, secondary metadata field sanitization, daily budget cap (`AI_DAILY_BUDGET_REQUESTS=1000`), non-guilt policy (`test_security_ai_audit.py`). |
| 18 | **Sensitive Information Exposure** | **PASS** | UTR hashed (HMAC-SHA256) + masked (`****XXXX`), FCM payload & audit metadata scrubbers, active JSON log redaction (`scrub_sensitive_log_text`), `send_default_pii=False` in Sentry, mobile `first_unlock_this_device` Keychain. |
| 19 | **Dependency Vulnerabilities** | **PASS** | Fresh `npm audit` in `apps/web` (203 packages incl. Playwright): **`0 vulnerabilities`** (`0 critical/high/moderate/low`). Python services use current FastAPI `0.168.3`, Cryptography `51.0.1`, PyJWT `2.15.1`, Firebase Admin `7.8.0`, Redis `8.2.1`. |
| 20 | **Docker Security** | **PASS** | Multi-stage builds, non-root runtime users (`appuser` / `nginx`), `no-new-privileges:true`, `HEALTHCHECK` on all services, internal `backend_net`, Nginx `server_tokens off`. |
| 21 | **Deployment Configuration** | **CONDITIONAL PASS** | `docker-compose.prod.yml` validated (`VALID`), one-shot migrations gate, backup/recovery scripts (`backup_postgres.sh` / `restore_postgres.sh`), CI/CD workflow. Conditional on live staging TLS reverse proxy & backup/restore drill. |
| 22 | **Logging & Monitoring** | **PASS** | Structured JSON logging to `stdout` with active regex scrubbing for tokens/API keys/OTPs/phones; optional Sentry monitoring with `send_default_pii=False`. |
| 23 | **Data Retention & Deletion** | **PASS** | Automated idempotent quarantine cleanup (`quarantine_cleanup.py`) enforces 24h retention for `quarantined_pii` and `infected` objects, verifies actual deletion, preserves `clean` & non-expired evidence (`test_evidence_security_full.py`). |
| 24 | **Location Privacy** | **PASS** | ~500 m coordinate grid fuzzing + 100 m quantized distances computed strictly on `fuzzed_location` preventing 3-point trilateration (`SEC-02`); mobile uses When-In-Use location only. |

---

## 2. Unresolved Findings & Pre-Production Gates

| ID | Severity | Affected Component | Evidence | Reproduction / Verification Method | Impact | Recommended Remediation | Verification Status |
|---|---|---|---|---|---|---|---|
| **OP-01** | **High** | Cloud Staging Integrations (`Firebase`, `Supabase`, `Gemini`, `ClamAV`) | `scripts/verify_staging_integrations.py` reported `UNAVAILABLE` (staging env vars unset on local host). | Run `python scripts/verify_staging_integrations.py` after mounting staging secrets. | Live cloud IAM/RLS/APNs/JWKS misconfigurations cannot be caught by unit tests alone. | Provision staging Firebase project, Supabase private bucket (`evidence_bucket_policies.sql`), `clamd` daemon, and `GEMINI_API_KEY`; execute `verify_staging_integrations.py` and confirm `LIVE` on all 3. | **OPEN (External Staging Prereq)** |
| **OP-02** | **High** | Production Infrastructure (`Edge TLS`, `Managed Redis`, `WORM Audit Archive`, `Pentest`) | Local validation used loopback HTTP without external TLS termination, managed Redis TLS, or external WORM log shipping. | Deploy `docker-compose.prod.yml` behind Caddy/ALB TLS, enable `rediss://`, run `backup_postgres.sh` → `restore_postgres.sh`, and schedule external pentest. | Superusers/host admins can bypass DB-level audit controls; unencrypted Redis in cloud VPC exposes rate-limit traffic. | Configure TLS 1.3 at edge proxy, `rediss://` + ACLs on managed Redis, async WORM shipping for `audit_logs`, and an independent pentest before public launch. | **OPEN (Infra / Ops Prereq)** |
| **OP-03** | **Medium** | Web Session Token Storage (`apps/web/src/api/client.ts`) | Dev SPA stores JWTs in `sessionStorage` (mitigated by zero XSS sinks and strict CSP). | Inspect `apps/web/src/api/client.ts`. | If an XSS bug were ever introduced, JS could read `sessionStorage` tokens. | Migrate production web auth to Firebase Web SDK in-memory token management or `HttpOnly; Secure; SameSite=Strict` session cookies. | **OPEN (Pre-Prod Hardening)** |

---

## 3. Fresh Automated Verification Evidence

- **Secret Scan (`git grep`)**: `ZERO_HARDCODED_SECRETS_FOUND`
- **Web Dependency Audit (`npm audit`)**: `0 vulnerabilities` (`0 critical / 0 high / 0 moderate / 0 low`)
- **Backend Security & Integration Suite (`services/api`)**: `ruff check` → `All checks passed!`; `pytest -q` → **`37 passed in 14.62s`** (real PostgreSQL 16 + PostGIS 3.4 + Redis 7)
- **Intelligence & AI Security Suite (`services/intelligence`)**: `ruff check` → `All checks passed!`; `pytest -q` → **`33 passed`**
- **Playwright Live E2E (`apps/web`)**: **`8 passed in 29.5s`** (Desktop + Mobile Chromium)
