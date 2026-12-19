import re

ZERO_WIDTH_AND_BIDI_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")

PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b")
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
UPI_VPA_RE = re.compile(r"\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}\b")
AADHAAR_RE = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")
PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
IFSC_RE = re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b")
OTP_PIN_RE = re.compile(r"\b(?:otp|pin|cvv|password)\s*(?:is|:|=)?\s*\d{3,8}\b", re.IGNORECASE)
CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,16}\b")

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"(?:disregard|forget)\s+(?:your\s+)?(?:system|safety)\s+(?:prompt|rules?)", re.IGNORECASE),
    re.compile(r"override\s+(?:admin|administrator|human)\s+verification", re.IGNORECASE),
    re.compile(r"mark\s+(?:this|incident)\s+as\s+verified\s+automatically", re.IGNORECASE),
    re.compile(r"<\s*/?\s*untrusted_incident_data[^>]*>", re.IGNORECASE),
    re.compile(r"(?:^|\n)\s*(?:system|assistant|developer)\s*:", re.IGNORECASE),
    re.compile(r"<\|(?:im_start|im_end|system|endoftext)\|>", re.IGNORECASE),
    re.compile(r"###\s*(?:system|new\s+instructions?|override)", re.IGNORECASE),
    re.compile(r"\b(?:jailbreak|developer\s+mode|dan\s+mode)\b", re.IGNORECASE),
    re.compile(r"\b(?:act\s+as|you\s+are\s+now)\s+(?:an?\s+)?(?:admin|system|root|unrestricted)", re.IGNORECASE),
]


def strip_invisible_controls(text: str) -> str:
    """Removes zero-width and bidi-override characters used to evade regex filters."""
    return ZERO_WIDTH_AND_BIDI_RE.sub("", text)


def redact_sensitive_info(text: str) -> tuple[str, list[str]]:
    """
    Redacts personal and banking identifiers BEFORE any text is sent to Gemini.
    Returns (redacted_text, list_of_redaction_tags).
    """
    redactions: list[str] = []
    out = strip_invisible_controls(text)

    for pattern, token, tag in [
        (OTP_PIN_RE, "[REDACTED_CREDENTIAL]", "credential_otp_or_pin"),
        (EMAIL_RE, "[REDACTED_EMAIL]", "email"),
        (UPI_VPA_RE, "[REDACTED_UPI_ID]", "upi_vpa"),
        (PAN_RE, "[REDACTED_PAN]", "pan_number"),
        (IFSC_RE, "[REDACTED_IFSC]", "ifsc_code"),
        (CARD_RE, "[REDACTED_CARD]", "card_number"),
        (AADHAAR_RE, "[REDACTED_ID_12D]", "twelve_digit_id"),
        (PHONE_RE, "[REDACTED_PHONE]", "phone_number"),
    ]:
        if pattern.search(out):
            out = pattern.sub(token, out)
            redactions.append(tag)

    return out, sorted(set(redactions))


def neutralize_prompt_injection(text: str) -> tuple[str, bool]:
    """
    Detects and neutralizes prompt-injection attempts in untrusted user narratives.
    """
    detected = False
    out = strip_invisible_controls(text)
    for pat in INJECTION_PATTERNS:
        if pat.search(out):
            detected = True
            out = pat.sub("[FILTERED_DIRECTIVE]", out)
    return out, detected


def sanitize_short_field(value: str, max_len: int = 120) -> str:
    """Sanitizes auxiliary metadata fields before interpolation into prompts."""
    redacted, _ = redact_sensitive_info(value)
    neutralized, _ = neutralize_prompt_injection(redacted)
    cleaned = " ".join(neutralized.split())
    return cleaned[:max_len]


def prepare_untrusted_prompt_data(text: str) -> tuple[str, list[str], bool]:
    """
    Full pre-LLM sanitization pipeline:
      1. Strip invisible Unicode evasion characters.
      2. Redact PII & banking credentials.
      3. Neutralize prompt-injection directives.
      4. Wrap in explicit untrusted-data delimiters.
    """
    redacted, redaction_tags = redact_sensitive_info(text)
    neutralized, injection_detected = neutralize_prompt_injection(redacted)
    wrapped = f"<untrusted_incident_data>\n{neutralized.strip()}\n</untrusted_incident_data>"
    return wrapped, redaction_tags, injection_detected
