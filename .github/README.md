# GitHub Configuration (`.github`)

## Boundary & Responsibilities
Houses GitHub repository governance, pull request templates, issue templates, CODEOWNERS, and CI/CD workflow definitions (`.github/workflows/`).

## Planned CI Pipelines (Introduced per Phase)
- `web-ci.yml`: TypeScript type-check, lint, Vitest, Vite production build (`apps/web`).
- `mobile-ci.yml`: `flutter analyze`, `flutter test`, Android APK & iOS no-codesign build verification (`apps/mobile`).
- `api-ci.yml`: Ruff lint/format, Mypy type-check, Pytest against ephemeral PostGIS container (`services/api`).
- `intelligence-ci.yml`: Ruff, Mypy, Pytest with mocked Gemini/ML fixtures (`services/intelligence`).
- `security-ci.yml`: Secret scanning, dependency audit (`pip-audit`, `npm audit`, Trivy).
