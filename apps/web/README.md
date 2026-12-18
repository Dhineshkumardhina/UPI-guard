# UPI Guard 2.0 — Web Application (`apps/web`)

## Boundary & Responsibilities
The web application serves merchant desktop/tablet dashboards, hyperlocal fraud intelligence maps, evidence triage views, and administrator moderation consoles.

- **Stack**: React 19, TypeScript, Vite, Tailwind CSS.
- **Auth**: Firebase Authentication client SDK (ID token passed as `Authorization: Bearer <token>` to `services/api`).
- **Storage**: Uploads evidence directly to Supabase Storage via short-lived signed upload URLs issued by `services/api` (never embeds service-role keys).
- **Internationalization**: Bilingual English (`en`) and Tamil (`ta`) foundation, extensible to additional Indian regional languages.

## Strictly Out of Scope
- Direct database connections to PostgreSQL/PostGIS.
- Direct Gemini API calls or client-side storage of `GEMINI_API_KEY`.
- Authoritative trust score, duplicate clustering, or geospatial radius calculations (delegated to `services/api` and `services/intelligence`).

## Planned Internal Structure
```text
apps/web/
├── public/                 # Static assets and PWA manifest icons
├── src/
│   ├── app/                # Router, providers, app shell
│   ├── features/           # Domain-sliced modules (auth, incidents, map, alerts, admin)
│   ├── shared/             # Reusable UI primitives, API client, i18n, hooks
│   └── types/              # OpenAPI-generated DTO types from services/api
├── tests/                  # Component and integration tests (Vitest + RTL)
├── .env.example
└── package.json
```

## Environment Variables
See [`apps/web/.env.example`](./.env.example) and [`docs/ENVIRONMENT_VARIABLES.md`](../../docs/ENVIRONMENT_VARIABLES.md).
Only variables prefixed with `VITE_` are exposed to the browser bundle. Never place secrets in `VITE_*` variables.
