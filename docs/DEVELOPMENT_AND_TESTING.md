# UPI Guard 2.0 — Development & Testing Guidelines

## 1. Git & Branching Practices
- **Protected `main`**: Never commit directly to `main`. All changes go through pull requests.
- **Branch Naming**: `<type>/<short-kebab-description>`
  - `feat/api-incident-endpoints`
  - `fix/mobile-offline-retry`
  - `chore/v2-monorepo-foundation`
  - `docs/postgis-indexing`
- **Conventional Commits**: `feat(api): add PostGIS nearby alerts query`, `fix(web): handle expired signed URLs`, `test(intelligence): add credential-exposure fixture tests`.
- **Small, Scoped PRs**: Keep PRs focused on a single service or vertical slice; update `.env.example` and OpenAPI docs whenever contracts change.
- **Explicit Approval Before Push/Release**: Do not force-push shared branches or push unreviewed credentials.

---

## 2. Code Quality & Tooling Standards

| Component | Formatter & Linter | Type Checking | Package Manager |
| :--- | :--- | :--- | :--- |
| `apps/web` | ESLint + Prettier | `tsc --noEmit` (strict mode) | `pnpm` (or `npm` lockfile pinned) |
| `apps/mobile` | `dart format` + `flutter analyze` (`flutter_lints`) | Dart sound null-safety | `pub` (`pubspec.lock`) |
| `services/api` | `ruff check` + `ruff format` | `mypy --strict` | `uv` (or `pip` + `pyproject.toml`) |
| `services/intelligence` | `ruff check` + `ruff format` | `mypy` | `uv` (or `pip` + `pyproject.toml`) |

### Universal Rules
- No hardcoded secrets, API keys, or production URLs.
- No fake production behavior or silent `except Exception: pass` blocks.
- Structured JSON logging with request correlation IDs (`X-Request-ID`) across `services/api` and `services/intelligence`.
- Never log raw UPI screenshots, phone numbers, OTPs, or Firebase ID tokens.

---

## 3. Testing Pyramid & Strategy

### 3.1 Unit Tests (Fast, Deterministic, Offline)
- **`services/api/tests/unit`**: Pydantic schema validation, trust-score state transitions, RBAC guards, UTR syntax validators.
- **`services/intelligence/tests/unit`**: Gemini response schema parsing, sensitive-data quarantine triggers, feature extraction, Scikit-learn/XGBoost scorer determinism (using mocked Gemini clients).
- **`apps/web/tests`**: React component behavior, bilingual EN/TA rendering, offline queue reducer logic (`Vitest` + `@testing-library/react`).
- **`apps/mobile/test`**: Dart unit tests for offline queue sync, UTR parser, API client interceptors, and Flutter widget tests.

### 3.2 Integration Tests (Real PostGIS, Mocked External APIs)
- **`services/api/tests/integration`**: Run against an ephemeral Docker PostGIS container (`testcontainers` or CI service container) verifying:
  - Alembic migrations up & down cleanly.
  - `ST_DWithin` radius queries and privacy-fuzzed zone outputs.
  - Idempotent incident creation (`idempotency_key` deduplication).
  - Corroboration uniqueness constraints and audit log immutability.
- **`tests/integration`**: End-to-end `services/api` ↔ `services/intelligence` flow with mocked Gemini responses.

### 3.3 Contract Tests (`tests/contract`)
- Export OpenAPI 3.1 schema from `services/api` in CI and verify `apps/web` TypeScript types and `apps/mobile` Dart models stay in sync without breaking changes.

### 3.4 End-to-End Tests (`tests/e2e` & `apps/mobile/integration_test`)
- Critical merchant journeys:
  1. Sign in → submit fraud report with synthetic screenshot → verify advisory triage status → appear in nearby merchant alert feed.
  2. Offline report submission → reconnect → verify single idempotent sync.
  3. Admin moderation review → status transition → audit log entry verified.

---

## 4. Definition of Done (Per Feature)
1. Clean modular implementation within the owning service boundary.
2. Unit + integration tests passing locally and in CI.
3. Linting, formatting, and static type checks pass with zero errors.
4. No real PII or credentials in code, logs, or test fixtures.
5. Documentation updated (`README`, `.env.example`, or `docs/`).
