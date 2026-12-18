# UPI Guard 2.0 — Cross-Service & System Tests (`tests`)

## Boundary & Responsibilities
System-level test suites that span multiple components of the monorepo. Component-scoped unit tests remain colocated inside each app/service (`apps/web/tests`, `apps/mobile/test`, `services/api/tests`, `services/intelligence/tests`).

## Planned Subdirectories
```text
tests/
├── contract/               # OpenAPI schema contract checks between services/api and web/mobile
├── integration/            # API <-> Intelligence <-> PostGIS end-to-end service tests
├── e2e/                    # Browser (Playwright) & full-stack smoke suites
└── fixtures/               # Synthetic, PII-free test images, UTR payloads, and PostGIS zones
```

## Rules
- Never store real merchant phone numbers, real UPI screenshots containing customer PII, or real bank credentials in `tests/fixtures/`.
- All tests in `tests/` must be deterministic and runnable offline (Gemini API and FCM mocked at boundary unless explicitly running nightly live smoke tests).
