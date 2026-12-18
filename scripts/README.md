# UPI Guard 2.0 — Automation & Developer Scripts (`scripts`)

## Boundary & Responsibilities
Repeatable, idempotent scripts for local developer onboarding, database seeding (non-production only), OpenAPI client generation, and pre-commit checks.

## Guidelines
- Support cross-platform execution (Windows PowerShell + POSIX Bash or Python scripts).
- Never embed credentials or production connection strings.
- Guard destructive scripts (e.g., database reset/seed) with explicit `APP_ENV=development` checks.
