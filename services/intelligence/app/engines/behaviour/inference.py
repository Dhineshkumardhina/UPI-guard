import hashlib
from pathlib import Path

import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import get_settings
from app.engines.behaviour.features import (
    assess_evidence_metadata,
    identify_behaviour_patterns,
)
from app.engines.behaviour.preprocessing import request_to_dataframe
from app.engines.behaviour.schemas import (
    CATEGORY_DISPLAY_LABELS,
    BehaviourAnalysisResponse,
    BehaviourCategory,
    FeatureContribution,
    IncidentAnalysisRequest,
    ModelInfoResponse,
    SimilarIncidentMatch,
)
from app.engines.behaviour.training import run_training_experiment


class BehaviourIntelligenceEngine:
    """Loads persisted Behaviour Intelligence artifact and serves explainable advisory inference."""

    def __init__(self, artifact_path: Path | None = None) -> None:
        settings = get_settings()
        self._artifact_path = artifact_path or (Path(settings.model_artifact_dir) / "behaviour_model.joblib")
        self._bundle: dict | None = None

    def ensure_loaded(self) -> dict:
        if self._bundle is None:
            if not self._artifact_path.exists():
                run_training_experiment(artifact_dir=self._artifact_path.parent)
            checksum_path = self._artifact_path.with_suffix(".joblib.sha256")
            digest = hashlib.sha256(self._artifact_path.read_bytes()).hexdigest()
            if checksum_path.exists():
                expected = checksum_path.read_text(encoding="utf-8").strip()
                if expected != digest:
                    raise RuntimeError(
                        "Model artifact SHA-256 integrity check failed; refusing to deserialize."
                    )
            else:
                checksum_path.write_text(digest, encoding="utf-8")
            self._bundle = joblib.load(self._artifact_path)
        return self._bundle

    def _explain_prediction(
        self,
        bundle: dict,
        transformed_row,
        predicted_class_idx: int,
        top_k: int = 5,
    ) -> list[FeatureContribution]:
        pipeline = bundle["pipeline"]
        extractor = pipeline.named_steps["features"]
        classifier = pipeline.named_steps["classifier"]
        feature_names = extractor.get_feature_names_out()
        row_dense = transformed_row.toarray()[0] if hasattr(transformed_row, "toarray") else np.asarray(transformed_row)[0]

        # Direct linear feature attribution for LogisticRegression (x_i * w_{c,i})
        if hasattr(classifier, "coef_"):
            weights = classifier.coef_[predicted_class_idx]
            contributions = row_dense * weights
        elif hasattr(classifier, "feature_importances_"):
            # Tree-based fallback: magnitude weighted by active non-zero feature value
            contributions = row_dense * classifier.feature_importances_
        else:
            # CalibratedClassifierCV wrapping LinearSVC: average base estimator coefs
            coefs = [
                cal.estimator.coef_[predicted_class_idx]
                for cal in getattr(classifier, "calibrated_classifiers_", [])
                if hasattr(cal.estimator, "coef_")
            ]
            if coefs:
                mean_weights = np.mean(coefs, axis=0)
                contributions = row_dense * mean_weights
            else:
                contributions = np.zeros_like(row_dense)

        nonzero_indices = np.where(np.abs(contributions) > 1e-6)[0]
        ranked = sorted(nonzero_indices, key=lambda idx: abs(float(contributions[idx])), reverse=True)[:top_k]

        explanations: list[FeatureContribution] = []
        for idx in ranked:
            val = round(float(contributions[idx]), 4)
            clean_name = str(feature_names[idx]).replace("text_tfidf__", "text:").replace("num_signals__", "signal:")
            explanations.append(
                FeatureContribution(
                    feature=clean_name,
                    contribution=val,
                    direction="supports_prediction" if val >= 0 else "opposes_prediction",
                )
            )
        return explanations

    def find_similar_incidents(
        self,
        req: IncidentAnalysisRequest,
        top_k: int = 3,
    ) -> list[SimilarIncidentMatch]:
        bundle = self.ensure_loaded()
        pipeline = bundle["pipeline"]
        extractor = pipeline.named_steps["features"]
        df_row = request_to_dataframe(req)
        vec = extractor.transform(df_row)

        sims = cosine_similarity(vec, bundle["reference_matrix"])[0]
        top_indices = np.argsort(sims)[::-1][:top_k]
        matches: list[SimilarIncidentMatch] = []
        for idx in top_indices:
            ref = bundle["reference_records"][int(idx)]
            score = float(np.clip(sims[int(idx)], 0.0, 1.0))
            matches.append(
                SimilarIncidentMatch(
                    reference_id=ref["reference_id"],
                    category=BehaviourCategory(ref["category"]),
                    similarity_score=round(score, 4),
                    is_synthetic_reference=ref["is_synthetic_reference"],
                    snippet=ref["snippet"],
                )
            )
        return matches

    def analyze(self, req: IncidentAnalysisRequest) -> BehaviourAnalysisResponse:
        bundle = self.ensure_loaded()
        pipeline = bundle["pipeline"]
        extractor = pipeline.named_steps["features"]
        classifier = pipeline.named_steps["classifier"]

        df_row = request_to_dataframe(req)
        transformed = extractor.transform(df_row)
        proba = classifier.predict_proba(transformed)[0]
        classes = [str(c) for c in classifier.classes_]

        sorted_idx = np.argsort(proba)[::-1]
        top_idx = int(sorted_idx[0])
        second_idx = int(sorted_idx[1]) if len(sorted_idx) > 1 else top_idx

        top_prob = float(proba[top_idx])
        margin = max(0.0, top_prob - float(proba[second_idx]))
        # Confidence combines calibrated top probability and decision margin
        confidence_score = round(min(100.0, (0.75 * top_prob + 0.25 * margin) * 100.0), 2)
        confidence_band = "high" if confidence_score >= 70.0 else "medium" if confidence_score >= 45.0 else "low"

        predicted_cat = BehaviourCategory(classes[top_idx])
        class_probs = {cls: round(float(p), 4) for cls, p in zip(classes, proba, strict=True)}

        return BehaviourAnalysisResponse(
            predicted_category=predicted_cat,
            predicted_category_label=CATEGORY_DISPLAY_LABELS[predicted_cat],
            confidence_score=confidence_score,
            confidence_band=confidence_band,
            class_probabilities=class_probs,
            behaviour_patterns=identify_behaviour_patterns(req),
            evidence_assessment=assess_evidence_metadata(req),
            top_explanations=self._explain_prediction(bundle, transformed, top_idx, top_k=5),
            similar_incidents=self.find_similar_incidents(req, top_k=3),
            model_version=bundle["model_version"],
            trained_on_synthetic_data=bool(bundle["trained_on_synthetic_data"]),
        )

    def get_model_info(self) -> ModelInfoResponse:
        bundle = self.ensure_loaded()
        report = bundle["evaluation_report"]
        sel = report["selected_metrics"]
        return ModelInfoResponse(
            model_version=bundle["model_version"],
            algorithm=bundle["algorithm"],
            trained_on_synthetic_data=bool(bundle["trained_on_synthetic_data"]),
            dataset_size=int(report["dataset_size"]),
            macro_f1=float(sel["macro_f1"]),
            macro_false_positive_rate=float(sel["macro_false_positive_rate"]),
            limitations_summary=[
                (
                    "Trained on synthetic development data only; must be retrained on "
                    "human-reviewed merchant reports before production."
                ),
                (
                    "TF-IDF text features currently cover English/romanized narratives; "
                    "native Tamil script requires multilingual embeddings in a future phase."
                ),
                (
                    "Outputs are strictly advisory incident characteristics and never prove "
                    "fraud or bank settlement status."
                ),
            ],
        )


behaviour_engine = BehaviourIntelligenceEngine()
