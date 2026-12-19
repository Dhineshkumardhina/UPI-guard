# UPI Guard 2.0 — Independent Security Assessment Report

- **Assessment Scope**: `services/api` (FastAPI + PostgreSQL 16 + PostGIS 3.4), `services/intelligence` (Engines A–D + Gemini AI), `apps/web` (Merchant & Admin React/TS SPAs), `apps/mobile` (Flutter Android/iOS client), and `infrastructure/`.
- **Methodology**: OWASP ASVS v4.0.3, OWASP API Security Top 10 (2023), and OWASP Top 10 for LLM Applications (2025). Manual source-code review, static pattern inspection, dependency audit, and non-destructive automated security verification against local test PostgreSQL/PostGIS.
- **Safety Constraint**: Zero destructive tests against production data; zero modifications to approved Stitch UI designs.

---

## 1. Executive Summary & Posture Caveat

**This platform is NOT declared "production-secure" solely because automated tests pass.** While 10 High/Medium/Low implementation defects identified during this audit were remediated and verified in automated regression tests, **production release remains conditional on unresolved infrastructure prerequisites**:

1. **Firebase Admin RS256 JWKS Verification (`SEC-11`)**: `decode_bearer_token` intentionally fails closed (`503`) in `staging`/`production` until Firebase Admin SDK / JWKS verification is wired and tested against real Firebase Auth tokens.
2. **Distributed Redis Rate Limiting**: The current `SlidingWindowRateLimiter` is in-process; multi-replica production deployments require a Redis-backed limiter (`INCR`/`ZSET`).
3. **Database-Level Audit Immutability**: Application-level SHA-256 integrity hashing (`_integrity_sha256`) is implemented, but production PostgreSQL roles must additionally enforce `REVOKE UPDATE, DELETE ON audit_logs` and an append-only trigger.
4. **Supabase Private Bucket + Virus Scanning**: Evidence upload validation checks MIME allow-lists, size caps, magic bytes, and state transitions, but production storage must enforce private RLS policies and asynchronous malware scanning on uploaded objects.

---

## 2. Coverage Across All 20 Audit Areas

| # | Audit Area | Status After Remediation | Key Controls & Remaining Caveats |
|---|---|---|---|
| 1 | Authentication | **Hardened (Dev/Test); Prod Gate Active** | Bearer JWT verification (`HS256` dev/test; fails closed `503` in prod until Firebase JWKS configured). `SEC-07` startup guard rejects default secrets in staging/prod. |
| 2 | Authorization | **Hardened & Verified** | Every protected route enforces `Depends(get_current_user)` or `require_roles(...)`. Suspended merchants immediately blocked (`SEC-01`). |
| 3 | RBAC | **Hardened & Verified** | Strict separation of `merchant_owner`, `merchant_staff`, `reviewer`, `admin`. Privileged roles require `mfa_verified=True` across all admin and shared sensitive read endpoints (`SEC-06`). |
| 4 | API Security | **Hardened & Verified** | Strict Pydantic `extra="forbid"`, RFC 7807 `application/problem+json` errors, security headers (`CSP`, `Referrer-Policy`, `Cache-Control: no-store`, `HSTS` in prod), OpenAPI disabled in prod (`SEC-08`). |
| 5 | SQL Injection | **Verified Resistant** | 100% SQLAlchemy ORM / parameterized queries; only static `SELECT PostGIS_Lib_Version()` in health check. Negative SQLi tests pass. |
| 6 | XSS | **Verified Resistant** | Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `document.write` in `apps/web/src`. API sets `X-Content-Type-Options: nosniff` and `CSP: default-src 'none'`. |
| 7 | CSRF | **N/A (Bearer Token Auth)** | API uses `Authorization: Bearer` headers (no auth cookies); CORS restricts origins/methods/headers explicitly. |
| 8 | IDOR | **Verified Resistant** | Strict `merchant_id == current_user.merchant_id` tenant checks on incidents, shops, evidence, devices, confidence, and notifications. |
| 9 | File Upload Vulnerabilities | **Hardened & Verified** | Strict PNG/JPEG/WebP allow-list, 5 MB cap, magic-byte validation, max 5 files/incident, immutable state machine blocking `PENDING_UPLOAD` views and `QUARANTINED_PII` un-quarantine (`SEC-03`). |
| 10 | Evidence Storage Security | **Hardened & Verified** | Short-lived HMAC-signed PUT (5 min) & GET (2 min) URLs, constant-time `hmac.compare_digest`, PII quarantine with 24 h retention, audited view-URL issuance. |
| 11 | Location Privacy | **Hardened & Verified** | `GET /incidents/nearby` now computes `ST_DWithin` & `ST_Distance` strictly on `fuzzed_location` (~500 m grid) and quantizes `distance_meters` to 100 m buckets, blocking exact-coordinate trilateration (`SEC-02`). |
| 12 | Sensitive Information Exposure | **Hardened & Verified** | UTR stored as HMAC-SHA256 hash + masked `****XXXX`; FCM payloads & audit metadata scrub PIN/OTP/phone/UPI/exact-coords; stack traces hidden in RFC 7807 errors. |
| 13 | Rate Limiting | **Hardened & Verified** | Global IP limiter (returns structured `429` JSON + `Retry-After`) + authenticated per-user limiter on incident creation & device registration (`SEC-04`, `SEC-10`). |
| 14 | Account Abuse | **Hardened & Verified** | Duplicate UTR / identical-narrative cooldown (`409`), tenant suspension cascades immediately to all tenant users (`SEC-01`), Trust Engine brigading detection. |
| 15 | Notification Security | **Hardened & Verified** | MFA-gated `reviewer`/`admin` dispatch only; `draft`/expired alerts blocked (`409`); payload sanitizer strips forbidden keys & PII; dedup & invalid-token deactivation verified. |
| 16 | Dependency Vulnerabilities | **Audited (0 Known npm Vulns)** | `apps/web`: `npm audit` reported **0 vulnerabilities** (`0 critical/high/moderate/low`). Python services use current FastAPI 0.168.3, Starlette 1.10.0, Pydantic 2.14.4, Cryptography 51.0.1, PyJWT 2.15.1. |
| 17 | AI Prompt Injection | **Hardened & Verified** | Zero-width/bidi Unicode stripping, expanded injection/role-spoofing/tag-smuggling filters, IFSC/PII redaction, and auxiliary metadata field sanitization across all 6 Gemini workflows (`SEC-05`). |
| 18 | Data Isolation | **Verified Resistant** | Strict `merchant_id` scoping on all tenant queries; separate `MERCHANT_TOKEN_KEY` and `ADMIN_TOKEN_KEY` in `apps/web`. |
| 19 | Audit Log Integrity | **Hardened & Verified** | Forbidden key redaction + canonical SHA-256 `_integrity_sha256` digest on every audit entry (`SEC-09`); DB-level append-only role permissions recommended for prod. |
| 20 | Session Management | **Audited (Pre-Prod Note)** | Mobile uses `flutter_secure_storage` (Android Keystore / iOS Keychain); Web uses isolated `sessionStorage` with explicit logout clearing; production should migrate web to Firebase Auth in-memory/HttpOnly sessions (`SEC-11`). |

---

## 3. Detailed Findings, Evidence, Remediations & Retest Results

### SEC-01 — Suspended Merchant Tenant Session Bypass
- **Severity**: **High** (OWASP API5:2023 / ASVS V4.1)
- **Evidence**: `services/api/app/api/v1/admin.py` updated `Merchant.status = SUSPENDED` without updating `User.status`, and `get_current_user` (`services/api/app/core/security.py`) only checked `User.status`.
- **Reproduction**: Admin suspends merchant via `PATCH /api/v1/admin/merchants/{id}/status`; merchant replays existing bearer JWT on `GET /api/v1/merchants/me` or `POST /api/v1/incidents` -> previously returned `200`/`201`.
- **Remediation**: Cascaded status updates to all `User` rows for the merchant in `admin.py`, and added live `Merchant.status != AccountStatus.ACTIVE` checks in `get_current_user` (`security.py`) and `resolve_session` (`auth.py`).
- **Retest Result**: **PASS** (`test_duplicate_spam_rate_limiting_and_suspended_tenant` verified immediate `403` on `/merchants/me` and `/auth/session`).

### SEC-02 — Exact-Distance Trilateration Defeats Location Fuzzing
- **Severity**: **High** (OWASP API3:2023 / Location Privacy)
- **Evidence**: `services/api/app/api/v1/incidents.py` computed `ST_Distance(FraudIncident.incident_location, ref_point)` and returned 1-meter precision `distance_meters`.
- **Reproduction**: Query `GET /api/v1/incidents/nearby` from three reference coordinates and intersect the returned exact-distance circles to recover the merchant's private shop location.
- **Remediation**: Switched `ST_DWithin` and `ST_Distance` on `/incidents/nearby` to operate strictly on `FraudIncident.fuzzed_location` and quantized `distance_meters` to 100 m buckets.
- **Retest Result**: **PASS** (`test_location_privacy_headers_sqli_forged_notifications_and_audit_integrity` verified `distance_meters % 100 == 0` and fuzzed coordinates).

### SEC-03 — Evidence Upload State-Machine Bypass & PII Un-Quarantine
- **Severity**: **High** (OWASP ASVS V12.1 / API3:2023)
- **Evidence**: `services/api/app/api/v1/evidence.py` allowed `GET /view-url` on `PENDING_UPLOAD` items and allowed re-calling `POST /complete` with `sensitive_data_detected=False` to overwrite `QUARANTINED_PII` back to `CLEAN`. Also lacked a per-incident file count cap.
- **Reproduction**: Mint upload URL -> immediately call `/view-url` (previously `200`); or mark evidence `QUARANTINED_PII`, then call `/complete` again with `sensitive_data_detected=False` (previously flipped to `CLEAN`).
- **Remediation**: Enforced `evidence.status == EvidenceStatus.PENDING_UPLOAD` in `complete_upload` (`409` otherwise), enforced `evidence.status == EvidenceStatus.CLEAN` in `get_evidence_view_url` (`409` for pending, `403` for quarantined), and capped evidence at 5 files per incident.
- **Retest Result**: **PASS** (`test_malicious_file_uploads_and_state_machine` verified `422` bad MIME/oversize, `409` pre-complete view, `400` spoofed magic bytes, `409` un-quarantine block, `403` quarantined view).

### SEC-04 — Per-User Rate-Limit Bypass, Middleware 429 Handling & Duplicate Spam
- **Severity**: **High** (OWASP API4:2023 / ASVS V4.2)
- **Evidence**: `POST /api/v1/incidents` ran `enforce_rate_limit` in route `dependencies=[...]` before `get_current_user` populated `request.state.user_context`, causing fallback to IP-only keys. Raising `HTTPException` inside `@app.middleware("http")` in `main.py` bypassed FastAPI's exception handler. Rapid duplicate reports with fresh `Idempotency-Key`s were accepted.
- **Reproduction**: Submit identical UTR/description with a new `Idempotency-Key` -> previously accepted as a second incident; rotate IP -> previously bypassed per-user hourly cap.
- **Remediation**: Executed per-user `rate_limiter.check(f"incident_create:{current_user.user_id}", ...)` after auth in `incidents.py`, added 10-minute duplicate UTR/description cooldown (`409`), and caught `HTTPException` in `main.py` middleware to return RFC 7807 `429` JSON with `Retry-After` and security headers.
- **Retest Result**: **PASS** (`test_duplicate_spam_rate_limiting_and_suspended_tenant` + `test_sliding_window_rate_limiter_enforces_429`).

### SEC-05 — Secondary Prompt Injection & Unicode Evasion in AI Workflows
- **Severity**: **High** (OWASP LLM01:2025)
- **Evidence**: `services/intelligence/app/ai/service.py` interpolated `zone_code`, `predicted_category`, `behaviour_patterns`, `risk_factors`, `shop_category`, `scam_technique`, and `incident_ref` directly into Gemini prompts. `sanitizer.py` did not strip zero-width/bidi characters (`\u200b`) or detect role-spoofing (`system:`, `<|im_start|>`, `### system`) or IFSC codes.
- **Reproduction**: Supply `ig\u200bnore previous instructions` or inject directives inside `scam_technique`/`zone_code` -> previously passed unmodified into LLM prompt.
- **Remediation**: Added `strip_invisible_controls`, IFSC redaction, expanded injection/role-spoofing patterns, and `sanitize_short_field` across all 6 workflows in `service.py`.
- **Retest Result**: **PASS** (`test_ai_prompt_injection_and_unicode_evasion_blocked` & `test_secondary_field_prompt_injection_sanitized` — all 29/29 intelligence tests passed).

### SEC-06 — Admin/Reviewer MFA Bypass on Shared Sensitive Read Endpoints
- **Severity**: **High** (OWASP ASVS V2.8 / API5:2023)
- **Evidence**: `GET /incidents/{id}`, `POST /incidents/{id}/analyze`, `GET /incidents/{id}/evidence/{eid}/view-url`, and `GET /trust/incidents/{id}/confidence` did not enforce `mfa_verified=True` for `REVIEWER`/`ADMIN`.
- **Reproduction**: Call `GET /api/v1/incidents/{id}` with an `ADMIN` JWT having `mfa_verified=False` -> previously returned `200`.
- **Remediation**: Added `enforce_admin_mfa_if_privileged(current_user)` in `security.py` and applied it across all four shared endpoints.
- **Retest Result**: **PASS** (`test_rbac_mfa_and_idor_controls` verified `403` without MFA and `200` with MFA).

### SEC-07 — Production Default Secret Fail-Open Risk
- **Severity**: **High** (OWASP ASVS V2.10 / V6.4)
- **Evidence**: Both `services/api/app/core/config.py` and `services/intelligence/app/core/config.py` had default `dev-only-...` secrets with no startup check rejecting them in `staging`/`production`.
- **Remediation**: Added Pydantic `model_validator(mode="after")` on both `Settings` classes to raise `ValidationError` if `app_env in ("staging", "production")` with default dev secrets.
- **Retest Result**: **PASS** (`test_production_default_secrets_rejected` & `test_intelligence_production_default_token_rejected`).

### SEC-08 — Missing Security Headers, Prod OpenAPI Exposure & Unsanitized `X-Request-ID`
- **Severity**: **Medium** (OWASP ASVS V14.4 / V7.1)
- **Evidence**: `main.py` echoed raw `X-Request-ID` headers without validation, lacked `Referrer-Policy`, `Permissions-Policy`, `CSP`, `Cache-Control: no-store`, and `HSTS`, and left `/docs` enabled in production.
- **Remediation**: Validated `X-Request-ID` against `^[A-Za-z0-9._-]{1,64}$`, added all missing security headers, and disabled `/docs`/`/redoc`/`/openapi.json` when `app_env == "production"`.
- **Retest Result**: **PASS** (`test_location_privacy_headers_sqli_forged_notifications_and_audit_integrity`).

### SEC-09 — Audit Log Metadata PII Scrubbing & Tamper-Evidence
- **Severity**: **Medium** (OWASP ASVS V7.3 / V8.3)
- **Evidence**: `write_audit_log` persisted `metadata` verbatim without key scrubbing or integrity hashing.
- **Remediation**: Added `FORBIDDEN_AUDIT_KEYS` redaction and canonical SHA-256 `_integrity_sha256` digest in `services/api/app/services/audit_service.py`.
- **Retest Result**: **PASS** (`test_location_privacy_headers_sqli_forged_notifications_and_audit_integrity`).

### SEC-10 — FCM Device Registration Rate-Limiting & Reassignment Auditing
- **Severity**: **Medium** (OWASP API2:2023)
- **Evidence**: `POST /api/v1/auth/devices` had no per-user rate limit and did not audit device token reassignment.
- **Remediation**: Added per-user rate limit (`15/hr`) and `device.registered`/`device.reassigned` audit logging in `services/api/app/api/v1/auth.py`.
- **Retest Result**: **PASS** (verified alongside FCM & auth tests).

### SEC-11 — Web `sessionStorage` Tokens & Production Firebase JWKS Gate (Open Pre-Prod)
- **Severity**: **Low** (OWASP ASVS V3.5)
- **Status**: Documented architectural gate. `decode_bearer_token` fails closed (`503`) in `staging`/`production` until Firebase Admin JWKS is configured; production web should use Firebase Auth in-memory tokens or `HttpOnly; Secure; SameSite=Strict` cookies.

### SEC-12 — ML Artifact Deserialization Integrity (`joblib.load`)
- **Severity**: **Low** (OWASP ASVS V12.3)
- **Evidence**: `BehaviourIntelligenceEngine` loaded `behaviour_model.joblib` via `joblib.load` without verifying file integrity.
- **Remediation**: Added SHA-256 checksum manifest (`behaviour_model.joblib.sha256`) verification before deserialization in `services/intelligence/app/engines/behaviour/inference.py`.
- **Retest Result**: **PASS** (`test_model_artifact_sha256_tamper_detection`).

---

## 4. Verification & Retest Summary

| Verification Check | Target | Result |
|---|---|---|
| `ruff check app tests` | `services/api` | **All checks passed!** |
| `pytest -v` (PostgreSQL 16 + PostGIS 3.4) | `services/api` (`24` tests incl. `test_security_audit.py`) | **24 passed in 6.68s** |
| `ruff check app tests` | `services/intelligence` | **All checks passed!** |
| `pytest -v` (Engines A–D + Gemini AI) | `services/intelligence` (`29` tests incl. `test_security_ai_audit.py`) | **29 passed in 12.29s** |
| `npm audit` | `apps/web` | **0 vulnerabilities** (`0 critical/high/moderate/low`) |
| UI Design Integrity | `apps/web`, `apps/mobile` | **0 UI design modifications** |

