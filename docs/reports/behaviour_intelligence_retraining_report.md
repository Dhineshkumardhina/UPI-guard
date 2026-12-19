# UPI Guard 2.0 — Behaviour Intelligence (Engine A) Retraining Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Production Model Retraining Status**: **BLOCKED (Awaiting Real Human-Reviewed, Consented, Anonymized Merchant Dataset)**
- **Existing Model Status**: `services/intelligence/artifacts/behaviour_model.joblib` (`behaviour-v1.0.0-synthetic-baseline`) was **NOT replaced**, per deployment gate rules.

---

## 1. Step 1 — Data & Pipeline Audit Findings

Inspected `services/intelligence/app/engines/behaviour/` (`preprocessing.py`, `features.py`, `training.py`, `synthetic_data.py`, `evaluation.py`, `inference.py`) and `services/intelligence/artifacts/`:

1. **Synthetic-Only Training Corpus**: The active baseline (`behaviour-v1.0.0-synthetic-baseline`, `random_forest`, `n=720` synthetic rows, macro-F1 `0.9163`, macro-FPR `0.0167`) is trained exclusively on `synthetic_data.py` (English + limited romanized templates). Zero real human-reviewed merchant reports exist in the repository.
2. **Critical Tamil Unicode Stripping Bug in Baseline `preprocessing.py`**: Line 20 (`NON_TEXT_RE = re.compile(r"[^a-zA-Z0-9\s₹.,/-]+")`) stripped **all** Tamil Unicode characters (`U+0B80–U+0BFF`), silently blanking native Tamil incident descriptions.
3. **English-Only Feature Extractor in Baseline `features.py`**: Word-level `TfidfVectorizer(stop_words="english")` lacked character n-gram features needed for Tamil agglutinative suffixes and Tanglish spelling variations.
4. **Missing FNR, Per-Language Breakdown, Calibration & Rollback Registry**: Baseline `evaluation.py` measured precision/recall/F1/FPR but lacked False-Negative Rate (FNR), per-language evaluation, Brier/ECE calibration, merchant-grouped leakage-free splitting, and a versioned rollback registry.

---

## 2. Steps 2–5 — Multilingual Retraining, Evaluation & Governance Pipeline Implemented

Implemented in `services/intelligence/app/engines/behaviour/retraining_pipeline.py` (verified via `tests/test_behaviour_retraining_pipeline.py`):

- **Tamil-Safe Multilingual Preprocessing**: `clean_multilingual_incident_text()` applies PII/OTP/phone/UPI/IFSC redaction and preserves Tamil Unicode (`U+0B80–U+0BFF`), English, Tamil-English code-mixed (`ta_en_mixed`), and romanized Tamil (`ta_romanized`).
- **Strict Real-Data Provenance Gate**: `ReviewedIncidentRecord` & `validate_real_training_dataset()` require `is_synthetic=False`, `human_reviewed=True`, `consent_verified=True`, `anonymized=True`, minimum class support (`>=20/class`), and `>=3` distinct merchant groups. Synthetic records are hard-rejected.
- **Recommended Model Progression (Avoiding Unnecessary Heavy LLMs)**:
  1. *Baseline*: Existing English word TF-IDF + RandomForest (`behaviour-v1.0.0-synthetic-baseline`).
  2. *Next Production Candidate (Classical Multilingual — Implemented)*: Unicode word TF-IDF + character n-gram (`char_wb` 3–5) TF-IDF + standardized behavioral numeric signals + calibrated LogisticRegression / LightGBM / RandomForest (`build_multilingual_feature_extractor()`). Fast CPU inference (`<20ms`), handles Tamil morphology and code-mixing cleanly.
  3. *Future Phase (Compact Multilingual Embeddings)*: Lightweight `paraphrase-multilingual-MiniLM-L12-v2` (~420 MB) or `intfloat/multilingual-e5-small` ONLY if classical multilingual char-ngram TF-IDF underperforms on Tamil-English code-mixed recall after real data collection. Avoid multi-GB decoder LLMs on the synchronous scoring path.
- **Leakage-Resistant Evaluation**: `leakage_resistant_group_split()` uses `GroupShuffleSplit` on `merchant_group_hash` (zero merchant overlap across train/val/test). `evaluate_multilingual_predictions()` computes Precision, Recall, Macro-F1, Macro-FPR, Macro-FNR, Confusion Matrix, per-language Macro-F1/Accuracy (`en`, `ta`, `ta_en_mixed`, `ta_romanized`), and Brier Score + ECE calibration.
- **Safety, Deployment Gate & Rollback**: `evaluate_deployment_gate()` blocks promotion unless `trained_on_real_reviewed_data=True`, macro-F1 improves by `>= 0.01`, `FPR <= 0.05`, `FNR <= 0.15`, and `ECE <= 0.12`. `ModelRegistry` records SHA-256 checksums and supports instant rollback to `previous_version`.

---

## 3. Step 6 — Deployment Decision & Blocker

- **Decision**: **BLOCKED — Model NOT Replaced.**
- **Blocker**: Real-world human-reviewed, consented, anonymized merchant incident reports (covering English, Tamil script, Tamil-English mixed, and romanized Tamil, minimum `>=20` reviewed records per category across independent merchants) are not yet available. No fabricated real-world labels were created.
- **Next Action**: Once pilot merchants and human reviewers accumulate consented, anonymized, adjudicated reports in PostgreSQL (`verification_reviews` + `fraud_incidents`), export them through `ReviewedIncidentRecord`, run the leakage-resistant retraining & calibration evaluation, and promote only if `evaluate_deployment_gate()` returns `approved=True`.
