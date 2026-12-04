"""
AI service configuration.

Scoring weights are configurable through environment variables
(GIGSYNC_WEIGHT_SKILLS, ...). They are always normalised to sum to 1.

IMPORTANT: these weights are hand-chosen defaults for a transparent rule-based
scoring system. They are NOT learned from data.
"""

import os
from pathlib import Path
from typing import Dict

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

ENGINE_NAME = "gigsync-rule-based-v1 (weighted scoring + TF-IDF cosine similarity + skill taxonomy)"

DEFAULT_WEIGHTS: Dict[str, float] = {
    "skills": 0.35,
    "availability": 0.25,
    "location": 0.15,
    "salary": 0.15,
    "experience": 0.10,
}


def normalise_weights(weights: Dict[str, float]) -> Dict[str, float]:
    cleaned = {k: max(0.0, float(weights.get(k, 0.0))) for k in DEFAULT_WEIGHTS}
    total = sum(cleaned.values())
    if total <= 0:
        return dict(DEFAULT_WEIGHTS)
    return {k: round(v / total, 4) for k, v in cleaned.items()}


def _weights_from_env() -> Dict[str, float]:
    weights = {}
    for key, default in DEFAULT_WEIGHTS.items():
        raw = os.getenv(f"GIGSYNC_WEIGHT_{key.upper()}")
        try:
            weights[key] = float(raw) if raw not in (None, "") else default
        except ValueError:
            weights[key] = default
    return normalise_weights(weights)


class Settings:
    internal_key: str = os.getenv("AI_SERVICE_KEY", "")
    weights: Dict[str, float] = _weights_from_env()
    max_pdf_bytes: int = int(os.getenv("MAX_RESUME_MB", "5")) * 1024 * 1024
    # Raw TF-IDF cosine values for short texts are small (often 0.05-0.4).
    # A cosine of SIMILARITY_SATURATION or more counts as a full text match.
    similarity_saturation: float = float(os.getenv("SIMILARITY_SATURATION", "0.35"))
    related_skill_credit: float = 0.4


settings = Settings()
