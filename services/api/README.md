# UPI Guard 2.0 — Core Backend API (`services/api`)

## Boundary & Responsibilities
Authoritative application backend and system of record for UPI Guard 2.0.

- **Stack**: Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (async) + GeoAlchemy2, Alembic, PostgreSQL 16 + PostGIS.
- **Core Responsibilities**:
  - Verify Firebase Authentication JWTs and enforce RBAC (`merchant`, `reviewer`, `admin`).
  - Manage merchants, shops, geolocation zones (`GEOGRAPHY(Point, 4326)`), incidents, corroborations, moderation states, and immutable audit logs.
  - Execute PostGIS spatial queries (radius-based nearby alerts, hotspot clustering, district aggregations).
  - Mint short-lived signed upload/download URLs for Supabase Storage (evidence screenshots, audio notes, generated reports).
  - Dispatch hyperlocal push alerts via Firebase Cloud Messaging (FCM).
  - Orchestrate asynchronous or bounded synchronous calls to `services/intelligence` for AI/ML risk scoring, duplicate detection, and evidence triage.
  - Expose versioned OpenAPI 3.1 contract (`/api/v1/...`) consumed by `apps/web` and `apps/mobile`.

## Strictly Out of Scope
- Training ML models or hosting heavy PyTorch/Sentence-Transformer weights inside the request-serving API process.
- Exposing raw PII (merchant phone numbers, exact home/shop coordinates when anonymous mode is enabled) to unauthenticated or unauthorized clients.

## Planned Internal Structure
```text
services/api/
├── alembic/                # Database schema & PostGIS migrations
├── app/
│   ├── api/v1/             # FastAPI routers (auth, merchants, incidents, alerts, admin, health)
│   ├── core/               # Settings (Pydantic), security, logging, rate limiting
│   ├── db/                 # Async engine, session factory, PostGIS models
│   ├── schemas/            # Pydantic request/response DTOs
│   ├── services/           # Business logic (incident workflow, trust, FCM, Supabase Storage)
│   └── clients/            # HTTP client for services/intelligence
├── tests/                  # Pytest unit & PostGIS integration tests
├── Dockerfile
├── .env.example
└── pyproject.toml
```

## Environment Variables
See [`services/api/.env.example`](./.env.example) and [`docs/ENVIRONMENT_VARIABLES.md`](../../docs/ENVIRONMENT_VARIABLES.md).
