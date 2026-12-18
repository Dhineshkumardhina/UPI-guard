# UPI Guard 2.0 — Security & Privacy Architecture

**Version**: 2.0-arch-draft  
**Threat Profile**: FinTech-adjacent collaborative fraud reporting platform operating in India (DPDP Act 2023 alignment, high risk of accidental banking credential exposure, brigading/defamation abuse, and mobile network interception).

---

## 1. Role-Based Access Control (RBAC)

Roles are stored authoritatively in PostgreSQL `users.role` and enforced server-side on every FastAPI route.

| Capability / Resource | `merchant_owner` | `merchant_staff` | `reviewer` | `admin` |
| :--- | :---: | :---: | :---: | :---: |
| Manage own merchant profile & shops | Yes | Read-only | Read-only | Read / Suspend |
| Submit incident & upload evidence (own shop) | Yes | Yes | No | No |
| View own merchant incidents & analysis | Yes | Own shop | All | All |
| Corroborate anonymized nearby incidents | Yes (non-own) | Yes (non-own) | No | No |
| View signed evidence URL (clean) | Own merchant | Own shop | Yes (audited) | Yes (audited) |
| View signed evidence URL (`quarantined_pii`) | No (purge/re-upload) | No | No | Break-glass only (audited) |
| Submit `verification_reviews` | No | No | Yes | Yes |
| Publish / retract `community_alerts` | No | No | Yes | Yes |
| Suspend merchants / manage categories | No | No | No | Yes |
| Read / export `audit_logs` | No | No | No | Yes |

### Defense-in-Depth Tenant Isolation
1. **Application Layer**: FastAPI dependency resolves `UserContext` (`user_id`, `role`, `merchant_id`) from verified Firebase JWT + `users` table and injects tenant filters into every repository call.
2. **Database Layer (PostgreSQL RLS)**: Every transactional session sets `SET LOCAL app.current_role` and `SET LOCAL app.current_merchant_id`. RLS policies on `shops`, `merchant_locations`, `fraud_incidents`, `incident_evidence`, and `notification_logs` prevent cross-tenant data leakage even in the event of an application query bug.

---

## 2. Authentication & Authorization

- **Identity Provider**: Firebase Authentication.
  - Merchants: Phone OTP (`+91`) or Google Sign-In.
  - `reviewer` and `admin`: Email/Password **plus mandatory MFA** (enforced via Firebase Identity Platform / custom check on `firebase.sign_in_second_factor` claim before granting admin session).
- **Token Verification**:
  - `services/api` verifies Firebase ID token signature, `iss`, `aud`, `exp`, and `iat` via Firebase Admin SDK.
  - Sensitive admin mutations (`PATCH /admin/merchants/{id}/status`, `GET /admin/audit-logs`, `POST /alerts/{id}/publish`) invoke `check_revoked=True` to honor immediate session revocation.
  - Account suspension immediately calls `firebase_admin.auth.revoke_refresh_tokens(firebase_uid)` and sets `users.status = 'suspended'`.
- **Internal Service Auth**:
  - `services/intelligence` is deployed on a private subnet/Docker network with no public ingress.
  - Requests from `services/api` must carry a rotated `X-Internal-Service-Token` validated via constant-time comparison (`hmac.compare_digest`), upgradable to mTLS in Kubernetes/cloud production.
- **Transport Security**: TLS 1.3 externally; HSTS enabled on web; certificate pinning optional for Flutter production builds.

---

## 3. Rate Limiting & Abuse Protection

Enforced at API Gateway / FastAPI middleware (Redis sliding-window counters in staging/production):

| Endpoint Scope | Limit | Key | Purpose |
| :--- | :--- | :--- | :--- |
| Global authenticated API | 120 req / min | `user_id` | Baseline DoS protection |
| Unauthenticated / Auth session | 20 req / min | Client IP | Brute-force & token-spray defense |
| `POST /api/v1/incidents` | 10 req / hour | `merchant_id` | Prevents spam flooding / brigading |
| `POST /incidents/{id}/evidence/upload-url` | 15 req / hour | `merchant_id` | Protects Supabase Storage & Gemini API quota |
| `POST /incidents/{id}/corroborations` | 20 req / hour | `merchant_id` | Prevents coordinated trust-score gaming |
| `POST /incidents/{id}/analysis/retrigger` | 30 req / hour | `user_id` (`reviewer`/`admin`) | Protects Gemini spend |

- **Anti-Brigading Controls**:
  - Unique `(incident_id, merchant_id)` constraint prevents duplicate corroborations.
  - New accounts (`trust_standing = 'new'`) carry lower corroboration weight in Engine C until verified history is established.
  - Repeated `flag_abuse` outcomes in `verification_reviews` automatically downgrade `merchants.trust_standing` to `restricted` and queue admin review.

---

## 4. Input Validation & AI Prompt-Injection Defense

- **Strict Schema Validation**: Pydantic v2 models with `extra="forbid"`, explicit length bounds (`description` 10–2000 chars), enum enforcement, Indian PIN regex (`^[1-9][0-9]{5}$`), E.164 phone validation, and `amount_paise` bounds (`0` to `100,000,000`).
- **UTR Reference Handling**:
  - Validated against standard 12-digit alphanumeric UTR format.
  - Immediately transformed into `utr_masked` (last 4 characters only) and `utr_hash = HMAC-SHA256(UTR_HASH_PEPPER, normalized_utr)`. Raw UTR is never stored or logged.
- **Image Upload Validation**:
  - Allowed MIME types strictly `image/png`, `image/jpeg`, `image/webp`; max size **5 MB**.
  - On upload completion (`services/intelligence` fetch), verify actual **file magic bytes** match declared MIME type and strip EXIF GPS/device metadata if re-encoding is used.
- **Gemini Prompt-Injection Mitigation**:
  - Merchant `description` and `amount` are passed as structured, clearly delimited untrusted data fields — never interpolated into system instructions.
  - Gemini responses are constrained to a strict JSON schema (`response_schema`) and re-validated via Pydantic before persisting to `incident_analysis`.

---

## 5. Secure Evidence Access & Credential Quarantine

- **Private Buckets Only**: `incident-evidence` in Supabase Storage has public access disabled (`public = false`). Service-role key exists **only** in `services/api`.
- **Short-Lived Signed URLs**:
  - Upload (`PUT`): 5-minute TTL, scoped to exact `{merchant_id}/{incident_id}/{evidence_id}.{ext}`.
  - View (`GET`): 2-minute TTL, issued only after RBAC + ownership verification; every issuance writes an `evidence.signed_url.issued` row in `audit_logs`.
- **Automatic Credential-Exposure Quarantine**:
  - If Engine A detects a visible UPI PIN keypad/digits, banking OTP SMS, CVV, full card number, or banking password (`sensitive_data_detected = true`):
    1. `incident_evidence.status` immediately transitions to `quarantined_pii`.
    2. `retention_expires_at` is shortened to **24 hours**.
    3. Standard reviewer/merchant `view-url` requests return `403 Forbidden` with a localized EN/TA guidance message instructing the merchant to blur sensitive fields and re-upload.
    4. Scheduled purge job permanently deletes the Supabase Storage object upon expiry.

---

## 6. Location Privacy & Hyperlocal Anonymization

- **Dual-Coordinate Storage (`merchant_locations` & `fraud_incidents`)**:
  - `exact_location`: Private `GEOGRAPHY(Point, 4326)` used internally for PostGIS radius matching (`ST_DWithin`). Never serialized in cross-tenant API responses.
  - `fuzzed_location`: Snapped to a ~500m grid / H3 resolution-8 centroid (`zone_code`). Used exclusively in `/api/v1/geo/nearby-incidents`, `/api/v1/geo/clusters`, and public map layers.
- **Zero Reporter PII in Community Payloads**: Nearby incident feeds and `community_alerts` never include reporting merchant name, shop address, owner phone, or raw evidence URLs.
- **k-Anonymity on Analytics**: `/api/v1/analytics/district-trends` suppresses zone-level breakdowns with fewer than **5 incidents** in the selected window so individual shops cannot be re-identified in low-density rural areas.

---

## 7. Audit Logging (`audit_logs`)

- **Mandatory Audited Events**:
  - Auth/RBAC: role changes, merchant suspension/reactivation, failed admin MFA.
  - Evidence: signed GET URL issuance, quarantine overrides, evidence deletion.
  - Moderation: every `verification_reviews` decision, incident status override.
  - Alerts: draft approval, publication, retraction.
  - Exports: police/cybercrime report exports, audit log queries.
- **Tamper Resistance**: Application DB role has `INSERT` and `SELECT` only (`UPDATE` and `DELETE` revoked). All entries carry `request_id` (`X-Request-ID`) for end-to-end log correlation.
- **Log Redaction**: Middleware strips `Authorization`, `X-Internal-Service-Token`, `fcm_token`, `utr_reference`, and base64 image bodies from all application and audit logs.

---

## 8. Data Retention & Compliance (DPDP Act 2023 Readiness)

| Data Class | Default Retention | Purge / Archival Action |
| :--- | :--- | :--- |
| Quarantined PII Evidence (`quarantined_pii`) | **24 hours** | Hard delete from Supabase Storage + `status = 'deleted'` |
| Clean Evidence Screenshots (`incident_evidence`) | **90 days** (or 180 days if tied to verified cluster / legal hold) | Hard delete object from Supabase Storage; retain anonymized `incident_analysis` metadata |
| Inactive FCM Tokens (`user_devices`) | **90 days** without heartbeat | Hard delete token |
| Notification Telemetry (`notification_logs`) | **180 days** | Archive / drop partition |
| Fraud Incidents & Clusters | **3 years** (anonymized after merchant account deletion) | Remove direct `merchant_id`/`shop_id` PII link upon verified account erasure request while retaining aggregate statistical cluster counts |
| Security Audit Logs (`audit_logs`) | **3 years** (cold archive after 1 year) | Partitioned archival; never mutated |
