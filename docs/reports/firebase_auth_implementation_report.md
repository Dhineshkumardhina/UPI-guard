# UPI Guard 2.0 — Firebase Admin Authentication Implementation Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Final Verdict**: **CONDITIONAL (Implementation & Automated Security Tests PASS; Live Staging Token Smoke Test Required Before Production Cutover)**

---

## 1. Implementation Summary

Replaced the HTTP `503` placeholder in `services/api/app/core/security.py` with official **Firebase Admin SDK (`firebase-admin==7.8.0`)** ID token verification.

### Files Created / Modified
- `services/api/pyproject.toml`: Added official `firebase-admin>=6.6.0` dependency.
- `services/api/app/core/firebase_auth.py` *(new)*:
  - Thread-safe lazy initialization via `firebase_admin.initialize_app(...)` supporting `FIREBASE_CREDENTIALS_JSON`, `GOOGLE_APPLICATION_CREDENTIALS`, or GCP Application Default Credentials.
  - Verifies tokens exclusively via official `firebase_admin.auth.verify_id_token(token, app=app, check_revoked=settings.firebase_check_revoked)` (RS256 signature via Google JWKS, `exp`, `iat`, `iss`, `aud`, and revocation check).
  - Defense-in-depth issuer (`https://securetoken.google.com/<FIREBASE_PROJECT_ID>`), audience (`<FIREBASE_PROJECT_ID>`), and subject (`uid`) validation.
  - Extracts MFA verification from Firebase `firebase.sign_in_second_factor` (or explicit `mfa_verified: true` custom claim).
  - Safe fail-closed outage handling (`CertificateFetchError` / initialization failure → `HTTP 503`).
  - Structured security logging (`upi_guard.security.firebase`) that never logs raw tokens or private keys.
- `services/api/app/core/config.py`: Added `firebase_credentials_json`, `firebase_check_revoked` (default `True`), and startup validation requiring `FIREBASE_PROJECT_ID` in `staging`/`production`.
- `services/api/app/core/security.py`: Wired `decode_bearer_token()` to invoke `verify_firebase_id_token()` in `staging`/`production`. Development HS256 JWT verification is strictly restricted to `development`/`test` and can never execute in `staging`/`production`.
- `services/api/tests/test_firebase_auth.py` *(new)*: End-to-end API + PostgreSQL + Firebase Admin SDK security test suite.

---

## 2. Test Matrix & Results (`27 / 27 PASSED`, `ruff check`: `All checks passed!`)

| Test Scenario | Expected Behavior | Verified Result |
|---|---|---|
| Valid Firebase ID token (Merchant) | Maps verified `uid` to `users` row, returns `200` on `/auth/me`, calls `verify_id_token(..., check_revoked=True)` | **PASS** |
| Valid Firebase ID token (Admin + MFA) | Extracts `firebase.sign_in_second_factor`, grants `200` on MFA-gated `/admin/incidents` | **PASS** |
| Invalid signature | `InvalidIdTokenError` → `401 Unauthorized` | **PASS** |
| Expired token | `ExpiredIdTokenError` → `401 Unauthorized` | **PASS** |
| Revoked token | `RevokedIdTokenError` → `401 Unauthorized` | **PASS** |
| Wrong project audience / issuer | Defense-in-depth `aud`/`iss` mismatch → `401 Unauthorized` | **PASS** |
| Missing token | `401 Unauthorized` | **PASS** |
| Malformed `Authorization` header | Non-Bearer scheme or non-3-segment JWT → `401 Unauthorized` | **PASS** |
| Unknown Firebase UID | Valid Firebase UID not provisioned in `users` → `401 Unauthorized` | **PASS** |
| Unauthorized role | Verified Firebase Merchant hitting `/admin/incidents` → `403 Forbidden` | **PASS** |
| Firebase init failure / JWKS outage | `FirebaseAuthUnavailableError` / `CertificateFetchError` → `503 Service Unavailable` (fail-closed) | **PASS** |
| Production dev-auth lockout | `/auth/dev-token` returns `404`; HS256 dev JWT rejected (`401`) in `production` | **PASS** |
| Log confidentiality | Verified raw bearer token never appears in `upi_guard.security.firebase` logs | **PASS** |

---

## 3. Required Staging / Production Environment Setup

Set the following environment variables via your secret manager (never commit credentials to Git):

```bash
APP_ENV=staging # or production
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CHECK_REVOKED=true

# Provide ONE of the following credential mechanisms:
# Option A (recommended on container hosts): mount read-only secret file
GOOGLE_APPLICATION_CREDENTIALS=/run/secrets/firebase-service-account.json
# Option B (secret manager env injection): raw service-account JSON string
FIREBASE_CREDENTIALS_JSON='{"type":"service_account",...}'
```

### Staging Smoke Verification Checklist (Before Removing CONDITIONAL Status)
1. Provision a real Firebase Auth project and mount a least-privilege Firebase Admin service account JSON.
2. Obtain a real Firebase ID token from the web/mobile client (`user.getIdToken()`) and verify `POST /api/v1/auth/session` returns `200`.
3. Revoke the test user's refresh tokens via Firebase Admin and verify the revoked ID token is immediately rejected with `401`.
