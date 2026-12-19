"""
Reproducible Training, Algorithm Comparison & Model Persistence Pipeline.

Run via:
    python -m app.engines.behaviour.training
"""

import inspect
import json
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from app.core.config import get_settings
from app.engines.behaviour.evaluation import compute_classification_metrics
from app.engines.behaviour.features import build_feature_extractor
from app.engines.behaviour.preprocessing import preprocess_training_dataframe
from app.engines.behaviour.schemas import BehaviourCategory
from app.engines.behaviour.synthetic_data import generate_synthetic_dataset

MODEL_VERSION = "behaviour-v1.0.0-synthetic-baseline"


def build_candidate_models(random_seed: int = 42) -> dict[str, Pipeline]:
    lr_reg_kwargs = (
        {"alpha": 1.0 / 1.5}
        if "alpha" in inspect.signature(LogisticRegression).parameters
        else {"C": 1.5}
    )
    return {
        "logistic_regression": Pipeline(
            [
                ("features", build_feature_extractor()),
                (
                    "classifier",
                    LogisticRegression(
                        max_iter=1000,
                        random_state=random_seed,
                        **lr_reg_kwargs,
                    ),
                ),
            ]
        ),
        "calibrated_linear_svc": Pipeline(
            [
                ("features", build_feature_extractor()),
                (
                    "classifier",
                    CalibratedClassifierCV(
                        estimator=LinearSVC(C=1.0, random_state=random_seed),
                        cv=3,
                    ),
                ),
            ]
        ),
        "random_forest": Pipeline(
            [
                ("features", build_feature_extractor()),
                (
                    "classifier",
                    RandomForestClassifier(
                        n_estimators=180,
                        max_depth=18,
                        random_state=random_seed,
                        n_jobs=-1,
                    ),
                ),
            ]
        ),
    }


def run_training_experiment(
    artifact_dir: str | Path | None = None,
    samples_per_class: int = 120,
    random_seed: int = 42,
) -> dict:
    settings = get_settings()
    out_dir = Path(artifact_dir or settings.model_artifact_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    raw_df = generate_synthetic_dataset(
        samples_per_class=samples_per_class,
        random_seed=random_seed,
    )
    df = preprocess_training_dataframe(raw_df)
    labels = [c.value for c in BehaviourCategory]

    train_df, test_df = train_test_split(
        df,
        test_size=0.25,
        stratify=df["label"],
        random_state=random_seed,
    )
    y_train = train_df["label"].to_numpy()
    y_test = test_df["label"].to_numpy()

    candidates = build_candidate_models(random_seed=random_seed)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=random_seed)
    comparison: dict[str, dict] = {}
    fitted_models: dict[str, Pipeline] = {}

    for name, pipe in candidates.items():
        cv_scores = cross_val_score(pipe, train_df, y_train, cv=cv, scoring="f1_macro")
        pipe.fit(train_df, y_train)
        y_pred = pipe.predict(test_df)
        metrics = compute_classification_metrics(y_test, y_pred, labels=labels)
        metrics["cv_macro_f1_mean"] = round(float(np.mean(cv_scores)), 4)
        metrics["cv_macro_f1_std"] = round(float(np.std(cv_scores)), 4)
        comparison[name] = metrics
        fitted_models[name] = pipe

    # Prefer logistic_regression when within 0.01 macro-F1 of best for direct linear explainability
    best_name = max(comparison.keys(), key=lambda k: comparison[k]["macro_f1"])
    if (
        best_name != "logistic_regression"
        and comparison["logistic_regression"]["macro_f1"] >= comparison[best_name]["macro_f1"] - 0.01
    ):
        selected_name = "logistic_regression"
    else:
        selected_name = best_name

    selected_model = fitted_models[selected_name]

    # Build reference similarity matrix from training split (clearly labelled synthetic)
    feature_extractor = selected_model.named_steps["features"]
    ref_matrix = feature_extractor.transform(train_df)
    ref_records = [
        {
            "reference_id": str(row["record_id"]),
            "category": str(row["label"]),
            "snippet": str(row["description"])[:140],
            "is_synthetic_reference": bool(row["is_synthetic_dev_data"]),
        }
        for _, row in train_df.iterrows()
    ]

    report = {
        "model_version": MODEL_VERSION,
        "trained_at_utc": datetime.now(UTC).isoformat(),
        "trained_on_synthetic_data": True,
        "synthetic_data_warning": (
            "Model trained exclusively on labelled synthetic development data. "
            "Metrics do NOT represent real-world production fraud performance."
        ),
        "random_seed": random_seed,
        "dataset_size": int(len(df)),
        "train_size": int(len(train_df)),
        "test_size": int(len(test_df)),
        "selected_algorithm": selected_name,
        "selected_metrics": comparison[selected_name],
        "algorithm_comparison": comparison,
    }

    artifact_bundle = {
        "model_version": MODEL_VERSION,
        "algorithm": selected_name,
        "trained_on_synthetic_data": True,
        "pipeline": selected_model,
        "reference_matrix": ref_matrix,
        "reference_records": ref_records,
        "evaluation_report": report,
    }

    joblib.dump(artifact_bundle, out_dir / "behaviour_model.joblib")
    (out_dir / "evaluation_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    summary = run_training_experiment()
    print(json.dumps(summary, indent=2))
