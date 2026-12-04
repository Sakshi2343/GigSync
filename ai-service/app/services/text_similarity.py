"""
Text similarity with TF-IDF vectors and cosine similarity.

How it works (beginner-friendly):
  * Each document (student profile / job description) becomes a vector where
    each dimension is a word or 2-word phrase, weighted by TF-IDF:
    frequent in this document but rare across documents => high weight.
  * Cosine similarity = cos(angle) between two vectors: 1 means same direction
    (very similar wording), 0 means no shared terms.

Limitation (stated honestly): TF-IDF is LEXICAL – it matches words, not
meaning. "Waiter" and "server" are unrelated to TF-IDF. We reduce this gap by
appending canonical skill names (from the taxonomy) to each text. A sentence
embedding model could replace `similarities()` later without changing callers.
"""

from typing import List

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.config import settings


def similarities(query: str, documents: List[str]) -> List[float]:
    """Cosine similarity between `query` and each document (0..1)."""
    if not documents:
        return []
    corpus = [query or ""] + [d or "" for d in documents]
    if not any(t.strip() for t in corpus):
        return [0.0] * len(documents)
    vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True, token_pattern=r"(?u)\b[\w+#./-]{2,}\b")
    try:
        matrix = vectorizer.fit_transform(corpus)
    except ValueError:  # empty vocabulary (e.g. only stop words)
        return [0.0] * len(documents)
    sims = cosine_similarity(matrix[0:1], matrix[1:]).ravel()
    return [float(np.clip(s, 0.0, 1.0)) for s in sims]


def to_score(cosine: float) -> float:
    """Scale a raw cosine value to a 0..1 sub-score (see SIMILARITY_SATURATION)."""
    return round(min(1.0, cosine / settings.similarity_saturation), 4)
