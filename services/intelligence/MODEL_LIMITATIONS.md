# Behaviour Intelligence Engine (Engine A) — Model Card & Limitations

**Model Version**: `behaviour-v1.0.0-synthetic-baseline`  
**Intended Use**: Advisory decision-support for UPI Guard 2.0 human reviewers and merchant triage.  
**Prohibited Use**: Automated criminal accusation, punitive merchant suspension, or claiming verification of actual UPI/bank payment settlement.

---

## 1. Synthetic Development Data Disclosure
- The initial baseline model is trained **exclusively on clearly labelled synthetic development data** (`is_synthetic_dev_data = true`, generated reproducibly in `app/engines/behaviour/synthetic_data.py` with `random_seed = 42`).
- **Synthetic metrics must never be presented as real-world fraud detection accuracy.**
- Before production deployment, the model must be retrained and re-evaluated on human-verified `verification_reviews` outcomes collected with merchant consent.

## 2. Known Model Limitations
1. **Domain Shift & Template Bias**: Synthetic templates cannot capture the full diversity of real Indian retail slang, Tanglish/Hinglish transliteration, typos, or newly emerging UPI scam scripts.
2. **Multilingual Coverage**: The current `TfidfVectorizer` pipeline operates on English and romanized text. Native Tamil (`தமிழ்`) and other regional scripts require multilingual embeddings (e.g., `paraphrase-multilingual-MiniLM-L12-v2`) once justified by real multilingual report volume.
3. **Evidence Metadata Only (No Pixel Forensics Yet)**: In this baseline, evidence analysis inspects structured metadata (EXIF software tag, timestamp delta, aspect ratio, file size, crop flags). True visual tampering detection requires the multimodal Gemini vision triage pipeline.
4. **Probability Calibration**: Confidence scores combine model class probability and top-1/top-2 margin. Probability calibration on synthetic data will drift on real traffic and must be re-calibrated (Platt scaling / isotonic regression) on held-out real moderation data.
5. **False Positives & Merchant Disputes**: Legitimate bank/NPCI network delays closely resemble `payment_not_received` incidents. Therefore, `payment_not_received` predictions must always be treated as **low-certainty advisories** requiring merchant bank-app verification and human review.

## 3. Ethical & Legal Guardrails
- Outputs classify **reported incident characteristics**, never individuals.
- Every API response carries an explicit `advisory_disclaimer` and `trained_on_synthetic_data` boolean flag.
- Narrative inputs mentioning sensitive banking credentials (UPI PIN, OTP, CVV, card number) trigger an immediate `sensitive_credential_warning`.
