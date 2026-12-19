# UPI Guard 2.0 — Controlled Deployment & Operations Guide

## 1. Architecture & Network Boundaries
- **Edge (`edge_net`)**: `apps/web` (Nginx 1.27 non-root on port `8080`, bound to `127.0.0.1` behind a TLS-terminating reverse proxy such as Caddy, Nginx Ingress, Cloudflare Tunnel, or AWS ALB). Proxies `/api/` to `services/api:8000`.
- **Private Backend (`backend_net`, `internal: true`)**:
  - `services/api` (FastAPI + Uvicorn, non-root `appuser`) — no direct public exposure.
  - `services/intelligence` (Engines A–D + Gemini AI, non-root `appuser`) — internal network only; authenticated via `X-Internal-Service-Token`.
  - `postgres` (`postgis/postgis:16-3.4-alpine`) — internal network only; zero public ports exposed in production.

## 2. Environment Configuration (Secrets Management)
1. Copy `infrastructure/.env.prod.example` to `.env.prod` on the target host (or inject via cloud Secret Manager / Vault). **Never commit `.env.prod` to Git.**
2. Generate strong random values (`>= 32` chars) for `POSTGRES_PASSWORD`, `JWT_DEV_SECRET`, `UTR_HASH_PEPPER`, `EVIDENCE_SIGNING_SECRET`, and `INTELLIGENCE_INTERNAL_TOKEN`. Both Python services refuse to start in `staging`/`production` if any `dev-only` default secret is present.
3. Restrict `CORS_ORIGINS` strictly to explicit `https://` origins (e.g., `https://app.upiguard.example,https://admin.upiguard.example`). Never use `*`.
4. Terminate TLS 1.2+/1.3 at the edge reverse proxy and forward `X-Forwarded-Proto: https`.

## 3. Controlled Stack Startup & Database Migrations
```bash
# 1. Validate configuration without starting containers
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod config --quiet

# 2. Build images locally or pull signed release digests
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod build

# 3. Start stack (one-shot 'migrations' container runs 'alembic upgrade head' before 'api' starts)
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod up -d

# 4. Verify health endpoints
curl -sf http://127.0.0.1:8080/healthz
curl -sf http://127.0.0.1:8080/api/v1/health
```

## 4. Observability: Structured Logging & Error Monitoring
- **Structured JSON Logs**: Both `services/api` and `services/intelligence` emit single-line JSON logs (`timestamp`, `level`, `service`, `env`, `logger`, `message`, `request_id`) to `stdout` for ingestion by Loki, CloudWatch, or Datadog.
- **Error Monitoring**: Set `SENTRY_DSN` in `.env.prod` and install `sentry-sdk` in the runtime image to enable error tracking. `send_default_pii=False` is hardcoded to prevent banking/merchant PII leakage.
- **Health Checks**: All containers define Docker `HEALTHCHECK` probes (`/api/v1/health`, `/internal/v1/health`, `/healthz`, `pg_isready`).

## 5. Backup & Database Recovery Strategy
- **Automated Logical Backups**: Schedule `./scripts/backup_postgres.sh upi-guard-postgis-prod /var/backups/upi-guard` via cron/systemd timer (recommended: every 6 hours + daily off-site encrypted sync to S3/R2/GCS with KMS).
  - Produces PostgreSQL custom-format `.dump` + `.sha256` checksum and prunes local files older than `BACKUP_RETENTION_DAYS` (default 14 days).
- **Point-in-Time Recovery (PITR) for Production**: For managed PostgreSQL (RDS / Cloud SQL / Neon / Supabase), enable continuous WAL archiving with at least 7–30 days PITR retention.
- **Recovery Drill**:
  ```bash
  ./scripts/restore_postgres.sh /var/backups/upi-guard/upi_guard_YYYYMMDDTHHMMSSZ.dump upi-guard-postgis-prod
  ```
  Verifies SHA-256 integrity, restores in a single transaction (`--single-transaction`), and confirms `PostGIS_Lib_Version()`.

## 6. Mobile Release Instructions

### Android Release Build (`.aab` for Google Play)
Prerequisites: Flutter stable SDK, Android SDK 34+, JDK 17, Play App Signing upload keystore (stored outside Git).
```bash
cd apps/mobile
flutter pub get
flutter analyze
flutter test
# Place android/key.properties (never commit) + google-services.json
flutter build appbundle --release \
  --dart-define=API_BASE_URL=https://api.upiguard.example/api/v1 \
  --obfuscate --split-debug-info=build/symbols/android
```

### iOS Release Requirements (App Store / TestFlight)
Prerequisites: **macOS host**, **Xcode 15+**, Apple Developer Program membership, APNs `.p8` key uploaded to Firebase Console, `GoogleService-Info.plist` placed in `ios/Runner/`, CocoaPods installed.
```bash
cd apps/mobile
flutter pub get
cd ios && pod install && cd ..
flutter build ipa --release \
  --dart-define=API_BASE_URL=https://api.upiguard.example/api/v1 \
  --obfuscate --split-debug-info=build/symbols/ios
```
Verify on physical iOS hardware before release: Keychain session persistence (`flutter_secure_storage`), APNs push delivery, Universal Links, and Location When-In-Use permission denial flows.
