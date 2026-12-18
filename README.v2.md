# UPI Guard 2.0 — Collaborative Hyperlocal Fraud Intelligence Network

> [!NOTE]
> The existing root `README.md` (AI Studio v1 prototype instructions) has been preserved intact per non-destructive migration rules. Once the v2 monorepo cutover is approved, this document (`README.v2.md`) is intended to replace `README.md`.

## Overview
**UPI Guard 2.0** is a production-oriented web and mobile platform that protects Indian small merchants from fake UPI payment scams (edited success screens, audio soundbox spoofs, fake collect requests, QR sticker swaps, and pending-transaction claims) through **collaborative hyperlocal fraud intelligence**.

Merchants report suspicious incidents with optional screenshot evidence; the platform triages evidence with advisory AI, scores and clusters hyperlocal scam patterns using PostGIS and ML, and broadcasts verified, privacy-preserving alerts to nearby merchants within configurable radii (1 km / 2 km / 5 km).

## Platform Architecture at a Glance
- **Web App (`apps/web`)**: React, TypeScript, Vite, Tailwind CSS — Merchant Dashboard, Hyperlocal Fraud Intelligence Map, Evidence Triage, and Admin Moderation Console.
- **Mobile App (`apps/mobile`)**: Flutter, Dart (Android & iOS) — Counter-first reporting, offline queue with background sync, real-time FCM push alerts, and bilingual (English / Tamil) UX.
- **Core Backend (`services/api`)**: Python, FastAPI, Pydantic v2, PostgreSQL + PostGIS — Authoritative REST API (`/api/v1`), Firebase Auth verification, RBAC, PostGIS spatial queries, Supabase Storage signed URLs, and FCM dispatch.
- **Fraud Intelligence (`services/intelligence`)**: Python, FastAPI (internal), Scikit-learn, XGBoost (when justified), Sentence Transformers (when justified), Gemini API — Advisory screenshot tampering & credential-exposure triage, risk scoring, and duplicate/cluster detection.
- **Infrastructure (`infrastructure`)**: Docker Compose, PostgreSQL + PostGIS, Firebase Auth & FCM, Supabase Storage, GitHub Actions CI/CD.

## Repository Structure
```text
UPI-guard/
├── apps/
│   ├── web/                    # React + TypeScript + Vite + Tailwind CSS
│   └── mobile/                 # Flutter + Dart (Android & iOS)
├── services/
│   ├── api/                    # FastAPI + Pydantic + SQLAlchemy/PostGIS
│   └── intelligence/           # Python AI/ML + Gemini multimodal triage
├── infrastructure/             # Docker, PostGIS init, Firebase & Supabase specs
├── docs/                       # Architecture, Roadmap, Env Vars, Dev & Testing guides
├── scripts/                    # Cross-platform developer & maintenance scripts
├── tests/                      # Cross-service contract, integration & E2E tests
├── .github/                    # PR templates, CODEOWNERS, CI/CD workflows
└── [existing v1 prototype]     # Preserved untouched at root until cutover approval
```

## Documentation Index
| Document | Purpose |
| :--- | :--- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, service boundaries, data & PostGIS design, AI/ML pipeline, security & risks |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Phased delivery roadmap from Foundation to Production Launch |
| [docs/ENVIRONMENT_VARIABLES.md](docs/ENVIRONMENT_VARIABLES.md) | Environment variable naming, secret handling, and per-service matrices |
| [docs/DEVELOPMENT_AND_TESTING.md](docs/DEVELOPMENT_AND_TESTING.md) | Git workflow, code standards, local setup principles, and testing pyramid |
| [docs/REPOSITORY_AUDIT.md](docs/REPOSITORY_AUDIT.md) | Complete audit of the existing v1 prototype and non-destructive migration path |

## Core Engineering Principles
1. **Advisory AI Only**: AI/ML outputs assist human reviewers and merchants; the platform never makes automated criminal accusations or punitive decisions without human verification.
2. **Privacy & Credential Safety**: Automatic detection and warning for accidentally exposed UPI PINs, OTPs, CVVs, or card numbers; strict separation of merchant PII from public/hyperlocal alert payloads.
3. **Hyperlocal First**: Geospatial indexing (`PostGIS`), low-bandwidth offline queuing, and regional language support (English + Tamil first, extensible to Hindi, Telugu, Kannada, Malayalam, etc.).
4. **Zero Hardcoded Secrets**: All credentials injected via environment variables or secret managers; short-lived signed URLs for media uploads.
