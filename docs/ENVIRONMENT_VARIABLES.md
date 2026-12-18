# UPI Guard 2.0 — Environment Variable Conventions

## 1. Core Principles
1. **Zero Hardcoded Secrets**: Never commit real API keys, database passwords, JWT secrets, Firebase Admin service accounts, or Supabase service-role keys.
2. **Fail-Fast Validation**: Both `services/api` and `services/intelligence` validate all required variables at startup via `pydantic-settings`. Missing or malformed secrets terminate startup immediately with a clear error message.
3. **Strict Client vs. Server Boundary**:
   - `apps/web` exposes **only** `VITE_*` variables to the browser. Never put `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or `DATABASE_URL` in `apps/web`.
   - `apps/mobile` injects non-secret compile-time config via `--dart-define-from-file`. Native Firebase config files (`google-services.json`, `GoogleService-Info.plist`) and signing keystores are excluded from Git.
4. **Template Parity**: Every app/service owns a committed `.env.example` documenting every supported variable with safe placeholder values (`CHANGE_ME` or empty string).

---

## 2. Naming Conventions
- Use `UPPER_SNAKE_CASE`.
- Prefix by domain/vendor where applicable: `DATABASE_*`, `FIREBASE_*`, `SUPABASE_*`, `GEMINI_*`, `INTELLIGENCE_*`, `VITE_*`.
- Environment identifier is standardized as `APP_ENV` (`development | test | staging | production`) — or `VITE_APP_ENV` in `apps/web`.

---

## 3. Environment Variable Matrix

### `services/api` (`services/api/.env.example`)
| Variable | Required | Sensitivity | Description |
| :--- | :--- | :--- | :--- |
| `APP_ENV` | Yes | Public | `development`, `test`, `staging`, or `production` |
| `APP_HOST` | Yes | Public | Bind host (default `0.0.0.0`) |
| `APP_PORT` | Yes | Public | HTTP port (default `8000`) |
| `LOG_LEVEL` | No | Public | `DEBUG`, `INFO`, `WARNING`, `ERROR` |
| `CORS_ORIGINS` | Yes | Public | Comma-separated allowed web origins |
| `DATABASE_URL` | Yes | **Secret** | Async PostgreSQL/PostGIS DSN (`postgresql+asyncpg://...`) |
| `FIREBASE_PROJECT_ID` | Yes | Public | Firebase project ID for JWT audience/issuer validation |
| `GOOGLE_APPLICATION_CREDENTIALS` | Yes | **Secret** | Filesystem path to Firebase Admin service account JSON |
| `SUPABASE_URL` | Yes | Public | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Secret** | Server-side key for minting short-lived signed Storage URLs |
| `SUPABASE_EVIDENCE_BUCKET` | Yes | Public | Private bucket name (default `incident-evidence`) |
| `INTELLIGENCE_SERVICE_URL` | Yes | Internal | Base URL of `services/intelligence` |
| `INTELLIGENCE_INTERNAL_TOKEN` | Yes | **Secret** | Shared internal auth token for API → Intelligence calls |
| `INTELLIGENCE_TIMEOUT_SECONDS` | No | Public | Request timeout in seconds (default `15`) |

### `services/intelligence` (`services/intelligence/.env.example`)
| Variable | Required | Sensitivity | Description |
| :--- | :--- | :--- | :--- |
| `APP_ENV` | Yes | Public | Runtime environment |
| `APP_HOST` / `APP_PORT` | Yes | Public | Internal bind address (default `0.0.0.0:8001`) |
| `INTELLIGENCE_INTERNAL_TOKEN` | Yes | **Secret** | Must match `services/api` |
| `GEMINI_API_KEY` | Yes | **Secret** | Google Gemini API key (server-side only) |
| `GEMINI_VISION_MODEL` | Yes | Public | Pinned Gemini model ID (e.g., `gemini-2.5-flash`) |
| `ENABLE_EMBEDDING_CLUSTERING` | No | Public | Feature flag (`false` until Stage C) |
| `ENABLE_XGBOOST_SCORER` | No | Public | Feature flag (`false` until Stage B) |
| `EMBEDDING_MODEL_NAME` | No | Public | HuggingFace model identifier when embeddings are enabled |
| `MODEL_ARTIFACT_DIR` | No | Public | Local/mounted directory for versioned `.joblib` / `.json` models |

### `apps/web` (`apps/web/.env.example`)
| Variable | Required | Sensitivity | Description |
| :--- | :--- | :--- | :--- |
| `VITE_APP_ENV` | Yes | Public | Client runtime environment |
| `VITE_API_BASE_URL` | Yes | Public | Base URL for `services/api` (`/api/v1`) |
| `VITE_FIREBASE_*` | Yes | Public | Firebase Web SDK client config & VAPID key for Web Push |
| `VITE_MAP_TILE_URL` | No | Public | Map tile server URL |
| `VITE_SENTRY_DSN` | No | Public | Optional client error telemetry DSN |

### `apps/mobile` (`apps/mobile/.env.example`)
| Variable | Required | Sensitivity | Description |
| :--- | :--- | :--- | :--- |
| `APP_ENV` | Yes | Public | Flavor environment (`development`, `staging`, `production`) |
| `API_BASE_URL` | Yes | Public | Backend URL (`http://10.0.2.2:8000/api/v1` for Android emulator) |
| `DEFAULT_LOCALE` | No | Public | `en` or `ta` |
| `ENABLE_OFFLINE_QUEUE` | No | Public | Toggle local offline report queue |
| `SENTRY_DSN` | No | Public | Optional crash reporting DSN |

---

## 4. Secret Management by Environment
- **Local Development**: Untracked `.env` files per module (copied from `.env.example`).
- **CI (GitHub Actions)**: GitHub Actions Secrets scoped by environment (`staging`, `production`); unit/integration tests use dummy tokens and mocked external APIs.
- **Staging / Production**: Cloud secret manager (e.g., GCP Secret Manager / AWS Secrets Manager / Vault) injected at runtime; rotate `INTELLIGENCE_INTERNAL_TOKEN` and API keys on a regular schedule.
