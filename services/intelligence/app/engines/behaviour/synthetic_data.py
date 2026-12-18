"""
SYNTHETIC DEVELOPMENT DATASET GENERATOR — NOT REAL FRAUD DATA.

Generates clearly labelled synthetic merchant incident reports across the 6
Behaviour Intelligence categories with realistic cross-class narrative overlap
and feature noise so evaluation metrics remain honest and non-trivial.
"""

import numpy as np
import pandas as pd

from app.engines.behaviour.schemas import BehaviourCategory, TrainingRecordSchema

SYNTHETIC_TEMPLATES: dict[BehaviourCategory, list[str]] = {
    BehaviourCategory.FAKE_PAYMENT_SCREENSHOT: [
        "Customer showed green UPI success screenshot for Rs {amt} at counter but no bank SMS or soundbox alert arrived",
        "Buyer flashed a payment completed screen on phone and hurried out; merchant app shows no credit of Rs {amt}",
        "Displayed a cropped payment success image with mismatched rupee font and missing 12 digit UTR reference",
        "Showed pre-saved UPI confirmation screen from gallery for Rs {amt}; no settlement visible in ledger",
        "Customer insisted Rs {amt} paid showing green tick screenshot during evening rush but zero credit received",
    ],
    BehaviourCategory.PAYMENT_NOT_RECEIVED: [
        "Customer scanned shop QR for Rs {amt} claimed network slow and left counter before bank confirmation arrived",
        "Payment pending shown on buyer app for Rs {amt}; waited 20 minutes still no credit in merchant settlement",
        "Buyer said amount Rs {amt} debited from their bank and walked away quickly; no UPI credit reflected",
        "Transaction stuck in processing state during peak hour; customer refused to wait for SMS confirmation",
        "Customer claimed UPI transfer of Rs {amt} succeeded but neither soundbox nor merchant bank app updated",
    ],
    BehaviourCategory.SUSPICIOUS_PAYMENT_CONFIRMATION: [
        "Audio chime played from customer phone speaker mimicking soundbox for Rs {amt} without merchant soundbox alert",
        "Buyer showed a spoofed SMS confirmation message on their phone claiming Rs {amt} credited to shop account",
        "Fake voice confirmation played near counter while merchant soundbox remained silent for Rs {amt} order",
        "Customer forwarded a suspicious text confirmation instead of live UPI transaction history for Rs {amt}",
        "Unusual third-party confirmation screen and fake audio beep noticed at billing desk; no bank credit",
    ],
    BehaviourCategory.REPEATED_SUSPICIOUS_BEHAVIOUR: [
        "Same visitor attempted rushed exit again this week after showing unclear payment screen for Rs {amt}",
        "Repeated distraction at counter during 7 PM rush with multiple failed QR scans and hurried departure",
        "Third time this person claimed network delay for Rs {amt} snack order and left before confirmation",
        "Recurring suspicious behaviour across counter shifts: asks staff to pack fast while faking scan attempts",
        "Known repeat visitor distracted cashier with change requests while avoiding merchant bank confirmation",
    ],
    BehaviourCategory.MANIPULATED_EVIDENCE: [
        "Uploaded screenshot shows editing app metadata and mismatched timestamp from two days earlier for Rs {amt}",
        "Receipt image has altered amount overlay and blurred UTR line suggesting manual photo manipulation",
        "Screenshot status bar cropped with inconsistent battery icon and edited rupee digits for Rs {amt}",
        "Evidence photo carries photo-editor software tag and misaligned green tick banner over old receipt",
        "Altered payment slip image submitted where date header was overwritten and UTR digits look spliced",
    ],
    BehaviourCategory.OTHER_SUSPICIOUS_INCIDENTS: [
        "Caller sent a UPI collect request asking staff to enter UPI PIN to receive Rs {amt} advance refund",
        "Noticed someone trying to paste a different QR sticker over our laminated counter standee near entrance",
        "Unknown person asked cashier to approve collect link claiming bulk catering advance of Rs {amt}",
        "Suspicious phone call requesting OTP and screen-sharing app installation to resolve fake settlement hold",
        "Attempted QR code swap on shop counter noticed by helper before any customer scanned for Rs {amt}",
    ],
}

NOISE_PHRASES = [
    "during busy counter shift",
    "at evening rush hour",
    "near main market road",
    "customer seemed in a hurry",
    "merchant checked bank app afterwards",
    "no credit seen in settlement list",
]


def generate_synthetic_dataset(
    samples_per_class: int = 120,
    random_seed: int = 42,
) -> pd.DataFrame:
    """
    Produces a deterministic, clearly labelled synthetic development dataset.
    Intentionally includes realistic feature noise and ~8% cross-class lexical overlap
    so model metrics reflect realistic uncertainty rather than artificial 100% accuracy.
    """
    rng = np.random.default_rng(random_seed)
    categories = list(BehaviourCategory)
    rows: list[dict] = []
    idx = 0

    for category in categories:
        templates = SYNTHETIC_TEMPLATES[category]
        for _ in range(samples_per_class):
            idx += 1
            amt = float(rng.choice([80, 120, 180, 240, 350, 480, 650, 950, 1400, 2200]))
            base_text = str(rng.choice(templates)).format(amt=int(amt))
            extra = str(rng.choice(NOISE_PHRASES))

            # Inject realistic cross-class narrative ambiguity & lexical dropout (~18%)
            # so evaluation reflects honest generalization & non-trivial FPR on borderline cases
            if rng.random() < 0.18:
                other_cat = categories[int(rng.integers(0, len(categories)))]
                other_phrase = str(rng.choice(SYNTHETIC_TEMPLATES[other_cat])).format(amt=int(amt))
                words = base_text.split()
                kept = " ".join(w for w in words if rng.random() > 0.35)
                description = f"{kept} {extra}. {other_phrase}"
            else:
                words = base_text.split()
                kept = " ".join(w for w in words if rng.random() > 0.15)
                description = f"{kept} {extra}."

            # Category-correlated but noisy behavioral & evidence metadata features
            has_evidence = int(
                rng.random()
                < (
                    0.88
                    if category in (BehaviourCategory.FAKE_PAYMENT_SCREENSHOT, BehaviourCategory.MANIPULATED_EVIDENCE)
                    else 0.45
                )
            )
            has_editing_tag = int(
                has_evidence
                and rng.random()
                < (
                    0.78
                    if category == BehaviourCategory.MANIPULATED_EVIDENCE
                    else 0.18
                    if category == BehaviourCategory.FAKE_PAYMENT_SCREENSHOT
                    else 0.04
                )
            )
            exif_mismatch = int(
                has_evidence
                and rng.random()
                < (
                    0.72
                    if category == BehaviourCategory.MANIPULATED_EVIDENCE
                    else 0.30
                    if category == BehaviourCategory.FAKE_PAYMENT_SCREENSHOT
                    else 0.08
                )
            )
            status_bar_cropped = int(
                has_evidence
                and rng.random()
                < (
                    0.68
                    if category in (BehaviourCategory.FAKE_PAYMENT_SCREENSHOT, BehaviourCategory.MANIPULATED_EVIDENCE)
                    else 0.12
                )
            )
            rushed_exit = int(
                rng.random()
                < (
                    0.82
                    if category
                    in (
                        BehaviourCategory.PAYMENT_NOT_RECEIVED,
                        BehaviourCategory.REPEATED_SUSPICIOUS_BEHAVIOUR,
                    )
                    else 0.42
                )
            )
            repeat_count = int(
                rng.integers(2, 6)
                if category == BehaviourCategory.REPEATED_SUSPICIOUS_BEHAVIOUR and rng.random() < 0.85
                else rng.choice([0, 0, 0, 1, 2])
            )
            has_utr = int(rng.random() < (0.35 if category == BehaviourCategory.PAYMENT_NOT_RECEIVED else 0.25))
            utr_valid = int(has_utr and rng.random() < 0.55)
            soundbox = int(rng.random() < (0.12 if category == BehaviourCategory.SUSPICIOUS_PAYMENT_CONFIRMATION else 0.05))
            bank_sms = int(rng.random() < 0.04)
            occurred_hour = int(rng.choice([10, 11, 13, 17, 18, 19, 20, 21]))
            prior_zone = int(rng.integers(0, 7))
            file_size_kb = float(round(rng.uniform(45, 950), 1)) if has_evidence else 0.0
            aspect_ratio = (
                float(round(rng.uniform(0.45, 0.92), 2))
                if (has_evidence and status_bar_cropped)
                else float(round(rng.uniform(0.44, 0.52), 2))
                if has_evidence
                else 0.0
            )

            record = TrainingRecordSchema(
                record_id=f"SYN-DEV-{idx:04d}",
                is_synthetic_dev_data=True,
                label=category,
                description=description,
                amount_inr=amt,
                occurred_hour=occurred_hour,
                has_utr=has_utr,
                utr_valid_format=utr_valid,
                soundbox_triggered=soundbox,
                bank_sms_received=bank_sms,
                rushed_exit_reported=rushed_exit,
                repeat_visitor_count_7d=repeat_count,
                prior_similar_zone_reports_24h=prior_zone,
                has_evidence=has_evidence,
                file_size_kb=file_size_kb,
                aspect_ratio=aspect_ratio,
                has_editing_software_tag=has_editing_tag,
                exif_timestamp_mismatch=exif_mismatch,
                status_bar_cropped=status_bar_cropped,
            )
            rows.append(record.model_dump())

    df = pd.DataFrame(rows)
    df["label"] = df["label"].astype(str)
    return df
