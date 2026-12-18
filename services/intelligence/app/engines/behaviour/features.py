from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import StandardScaler

from app.engines.behaviour.preprocessing import detect_editing_software_tag
from app.engines.behaviour.schemas import (
    EvidenceMetadataAssessment,
    IncidentAnalysisRequest,
)

NUMERIC_FEATURES = [
    "amount_inr",
    "occurred_hour",
    "has_utr",
    "utr_valid_format",
    "soundbox_triggered",
    "bank_sms_received",
    "rushed_exit_reported",
    "repeat_visitor_count_7d",
    "prior_similar_zone_reports_24h",
    "has_evidence",
    "file_size_kb",
    "aspect_ratio",
    "has_editing_software_tag",
    "exif_timestamp_mismatch",
    "status_bar_cropped",
]

SENSITIVE_CREDENTIAL_PATTERNS = (
    "upi pin",
    "my pin",
    "otp is",
    "bank otp",
    "cvv",
    "card number",
    "netbanking password",
)


def build_feature_extractor() -> ColumnTransformer:
    """
    Modular Scikit-learn ColumnTransformer combining:
      1. TF-IDF unigrams + bigrams over normalized merchant incident narrative.
      2. Standardized behavioral + evidence metadata numeric signals.
    """
    return ColumnTransformer(
        transformers=[
            (
                "text_tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    max_features=800,
                    min_df=2,
                    sublinear_tf=True,
                    stop_words="english",
                ),
                "clean_text",
            ),
            ("num_signals", StandardScaler(), NUMERIC_FEATURES),
        ],
        remainder="drop",
        sparse_threshold=0.3,
    )


def identify_behaviour_patterns(req: IncidentAnalysisRequest) -> list[str]:
    """Deterministic, explainable behavioural pattern indicators for reviewer triage."""
    patterns: list[str] = []
    text = req.description.lower()

    if req.rushed_exit_reported or any(k in text for k in ("hurried", "rushed", "walked away", "left quickly")):
        patterns.append("rushed_counter_exit_pattern")
    if not req.bank_sms_received and not req.soundbox_triggered:
        patterns.append("no_merchant_settlement_signal")
    if req.repeat_visitor_count_7d >= 2 or any(k in text for k in ("again", "third time", "repeat")):
        patterns.append("repeat_visitor_pattern")
    if any(k in text for k in ("screenshot", "green tick", "success screen", "cropped")):
        patterns.append("screenshot_presentation_cue")
    if any(k in text for k in ("audio", "speaker", "soundbox", "voice", "spoofed sms")):
        patterns.append("confirmation_spoof_cue")
    if any(k in text for k in ("collect request", "collect link", "qr sticker", "qr swap")):
        patterns.append("collect_or_qr_tamper_cue")
    if req.has_utr and not req.utr_valid_format:
        patterns.append("invalid_utr_format_cue")
    if 17 <= req.occurred_hour <= 21:
        patterns.append("peak_evening_rush_window")
    if req.prior_similar_zone_reports_24h >= 2:
        patterns.append("elevated_zone_activity_24h")

    return patterns or ["general_suspicious_report"]


def assess_evidence_metadata(req: IncidentAnalysisRequest) -> EvidenceMetadataAssessment:
    """Advisory assessment of uploaded evidence metadata and accidental credential mentions."""
    ev = req.evidence_metadata
    anomalies: list[str] = []
    text = req.description.lower()

    credential_warning: str | None = None
    if any(p in text for p in SENSITIVE_CREDENTIAL_PATTERNS):
        credential_warning = (
            "Narrative mentions sensitive banking credentials (PIN/OTP/CVV). "
            "Ensure no credentials are visible in uploaded evidence."
        )

    if not ev.has_evidence:
        return EvidenceMetadataAssessment(
            has_evidence=False,
            anomalies_detected=[],
            sensitive_credential_warning=credential_warning,
            metadata_risk_signal="none",
        )

    if detect_editing_software_tag(ev.exif_software_tag):
        anomalies.append(f"Image metadata contains editing software tag ({ev.exif_software_tag}).")
    if ev.exif_timestamp_delta_minutes is not None and abs(ev.exif_timestamp_delta_minutes) > 15:
        anomalies.append(f"Image EXIF timestamp differs from reported time by {ev.exif_timestamp_delta_minutes} minutes.")
    if ev.status_bar_cropped:
        anomalies.append("Top device status bar appears cropped or missing.")
    if ev.image_width and ev.image_height:
        ratio = ev.image_width / ev.image_height
        if ratio > 0.72:
            anomalies.append(f"Unusual screenshot aspect ratio ({ratio:.2f}) compared to standard mobile viewport.")
    if ev.file_size_bytes is not None and ev.file_size_bytes < 25_000:
        anomalies.append("Very small file size (<25 KB) may indicate heavy re-compression or synthetic export.")

    risk = "elevated" if len(anomalies) >= 2 else "low" if len(anomalies) == 1 else "none"
    return EvidenceMetadataAssessment(
        has_evidence=True,
        anomalies_detected=anomalies,
        sensitive_credential_warning=credential_warning,
        metadata_risk_signal=risk,
    )
