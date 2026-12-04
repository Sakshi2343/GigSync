"""
Batch recommendation logic.

  rank_jobs_for_student   – student dashboard / recommendations page
  rank_students_for_job   – employer "recommended candidates" and applicant ranking

Sorting respects hard constraints: incompatible jobs are moved to `excluded`
(with reasons) and never appear in the normal ranked list.
"""

from typing import Dict, List, Optional

from app.config import normalise_weights, settings
from app.models.schemas import JobIn, StudentIn
from app.services.scoring import job_text, prepare_student, score_pair
from app.services.text_similarity import similarities


def _weights(override: Optional[Dict[str, float]]) -> Dict[str, float]:
    return normalise_weights(override) if override else dict(settings.weights)


def rank_jobs_for_student(
    student: StudentIn,
    jobs: List[JobIn],
    weights: Optional[Dict[str, float]] = None,
    reference_date: Optional[str] = None,
    include_excluded: bool = True,
) -> Dict:
    w = _weights(weights)
    prepared = prepare_student(student)
    cosines = similarities(prepared.text, [job_text(j) for j in jobs])

    results, excluded = [], []
    for job, cos in zip(jobs, cosines):
        r = score_pair(prepared, job, cos, w, reference_date, job.distanceKm, job.travelMinutes)
        if r["compatible"]:
            results.append(r)
        elif include_excluded:
            excluded.append({"jobId": job.id, "score": r["score"], "reasons": r["reasons"], "detail": r})

    # Highest score first; ties broken by distance (closer first).
    results.sort(key=lambda r: (-r["score"], r["breakdown"]["location"]["details"].get("distanceKm") or 1e9))
    return {"results": results, "excluded": excluded, "weights": w}


def rank_students_for_job(
    job: JobIn,
    candidates: List[StudentIn],
    weights: Optional[Dict[str, float]] = None,
    reference_date: Optional[str] = None,
) -> Dict:
    w = _weights(weights)
    prepared = [prepare_student(c) for c in candidates]
    cosines = similarities(job_text(job), [p.text for p in prepared])
    results = [
        score_pair(p, job, cos, w, reference_date, p.student.distanceKm, p.student.travelMinutes, ignore_capacity=True)
        for p, cos in zip(prepared, cosines)
    ]
    # Compatible candidates first, then by score.
    results.sort(key=lambda r: (not r["compatible"], -r["score"]))
    return {"results": results, "weights": w}
