# UPI Guard 2.0 — Fraud Intelligence & AI/ML Service (`services/intelligence`)

## Boundary & Responsibilities
Dedicated internal Python microservice for AI-assisted fraud triage, duplicate/cluster detection, and structured risk scoring. **Not directly exposed to the public internet**; invoked exclusively by `services/api` using internal service authentication.

- **Stack**: Python 3.12+, FastAPI (internal RPC/REST), Pydantic v2, Scikit-learn, XGBoost (when tabular feature volume justifies gradient boosting), Sentence Transformers (when semantic narrative clustering justifies dense embeddings), Google Gemini API (`google-genai`).
- **Core Capabilities**:
  1. **Multimodal Evidence Triage (Gemini API)**: Advisory inspection of uploaded UPI screenshots for visual tampering cues, scam technique classification, and accidental credential exposure (UPI PIN / OTP / CVV) with English and Tamil outputs.
  2. **Incident Risk & Trust Scoring (Scikit-learn / XGBoost)**: Versioned, explainable tabular scoring combining merchant history, corroboration velocity, spatial-temporal density, and evidence signals.
  3. **Semantic Duplicate & Modus-Operandi Clustering (Sentence Transformers)**: Near-duplicate incident matching across bilingual merchant narratives within a spatial-temporal window.
- **Human-in-the-Loop Policy**: All AI/ML outputs are strictly **advisory** with model version metadata and confidence bands. Automated outputs never accuse individuals or trigger punitive actions without human reviewer confirmation.

## Planned Internal Structure
```text
services/intelligence/
├── app/
│   ├── api/                # Internal endpoints (/internal/v1/triage, /score, /cluster, /health)
│   ├── core/               # Settings, internal auth guard, structured logging
│   ├── pipelines/          # Evidence vision (Gemini), tabular risk (sklearn/XGBoost), embeddings
│   ├── schemas/            # Strict Pydantic I/O contracts
│   └── registry/           # Model artifact versioning & metadata loader
├── training/               # Offline evaluation notebooks/scripts (isolated from serving)
├── tests/                  # Deterministic unit tests with mocked Gemini/model fixtures
├── Dockerfile
├── .env.example
└── pyproject.toml
```

## Environment Variables
See [`services/intelligence/.env.example`](./.env.example) and [`docs/ENVIRONMENT_VARIABLES.md`](../../docs/ENVIRONMENT_VARIABLES.md).
