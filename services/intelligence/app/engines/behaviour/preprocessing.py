import re

import pandas as pd

from app.engines.behaviour.schemas import IncidentAnalysisRequest

EDITING_SOFTWARE_KEYWORDS = (
    "photoshop",
    "picsart",
    "canva",
    "snapseed",
    "gimp",
    "lightroom",
    "pixlr",
    "inshot",
    "editor",
)

WHITESPACE_RE = re.compile(r"\s+")
NON_TEXT_RE = re.compile(r"[^a-zA-Z0-9\s₹.,/-]+")


def clean_incident_text(raw_text: str) -> str:
    """Normalizes incident narrative text while preserving rupee/amount/UTR cues."""
    text = raw_text.strip().lower()
    text = text.replace("rs.", "rs ").replace("₹", "rs ")
    text = NON_TEXT_RE.sub(" ", text)
    text = WHITESPACE_RE.sub(" ", text).strip()
    return text


def detect_editing_software_tag(software_tag: str | None) -> int:
    if not software_tag:
        return 0
    lowered = software_tag.lower()
    return int(any(k in lowered for k in EDITING_SOFTWARE_KEYWORDS))


def request_to_dataframe(req: IncidentAnalysisRequest) -> pd.DataFrame:
    """Converts a validated inference request into a single-row model feature DataFrame."""
    ev = req.evidence_metadata
    file_size_kb = round((ev.file_size_bytes or 0) / 1024.0, 2) if ev.has_evidence else 0.0
    if ev.has_evidence and ev.image_width and ev.image_height:
        aspect_ratio = round(ev.image_width / ev.image_height, 3)
    else:
        aspect_ratio = 0.0

    exif_mismatch = int(
        ev.has_evidence and ev.exif_timestamp_delta_minutes is not None and abs(ev.exif_timestamp_delta_minutes) > 15
    )

    row = {
        "clean_text": clean_incident_text(req.description),
        "amount_inr": float(req.amount_inr or 0.0),
        "occurred_hour": int(req.occurred_hour),
        "has_utr": int(req.has_utr),
        "utr_valid_format": int(req.utr_valid_format),
        "soundbox_triggered": int(req.soundbox_triggered),
        "bank_sms_received": int(req.bank_sms_received),
        "rushed_exit_reported": int(req.rushed_exit_reported),
        "repeat_visitor_count_7d": int(req.repeat_visitor_count_7d),
        "prior_similar_zone_reports_24h": int(req.prior_similar_zone_reports_24h),
        "has_evidence": int(ev.has_evidence),
        "file_size_kb": file_size_kb,
        "aspect_ratio": aspect_ratio,
        "has_editing_software_tag": detect_editing_software_tag(ev.exif_software_tag),
        "exif_timestamp_mismatch": exif_mismatch,
        "status_bar_cropped": int(ev.has_evidence and ev.status_bar_cropped),
    }
    return pd.DataFrame([row])


def preprocess_training_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["clean_text"] = out["description"].astype(str).map(clean_incident_text)
    return out
