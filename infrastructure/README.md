# UPI Guard 2.0 — Infrastructure (`infrastructure`)

## Boundary & Responsibilities
Contains declarative local-development orchestration, container build specs, database initialization scripts, and external cloud service configuration references.

## Planned Subdirectories
```text
infrastructure/
├── docker/                 # docker-compose.yml (PostGIS, api, intelligence, web) & init SQL
├── firebase/               # Firebase Auth & FCM configuration docs (no secret JSON keys)
├── supabase/               # Storage bucket policies, retention rules, signed URL conventions
├── .env.example            # Compose-level environment template
└── README.md
```

## Security Rules
- **Never commit** Firebase service account JSON files, Supabase service-role keys, TLS private keys, or `.env` files.
- Database containers must use PostGIS-enabled PostgreSQL (`postgis/postgis:16-3.4-alpine` or equivalent pinned digest).
- All containers must run as non-root users with explicit healthchecks and resource limits in staging/production.
