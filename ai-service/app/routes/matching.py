"""Matching / recommendation endpoints."""

from datetime import date

from fastapi import APIRouter, Depends

from app.config import ENGINE_NAME
from app.models.schemas import MatchCandidatesRequest, MatchJobsRequest, ScheduleCheckRequest
from app.services.recommender import rank_jobs_for_student, rank_students_for_job
from app.services.schedule import check_shift
from app.utils.security import require_internal_key

router = APIRouter(tags=["matching"], dependencies=[Depends(require_internal_key)])


@router.post("/match/jobs")
def match_jobs(body: MatchJobsRequest):
    """Rank jobs for one student. Incompatible jobs are returned separately in `excluded`."""
    ref = body.referenceDate or date.today().isoformat()
    out = rank_jobs_for_student(body.student, body.jobs, body.weights, ref, body.includeExcluded)
    return {**out, "engine": ENGINE_NAME, "referenceDate": ref}


@router.post("/match/candidates")
def match_candidates(body: MatchCandidatesRequest):
    """Rank students for one job (employer side)."""
    ref = body.referenceDate or date.today().isoformat()
    out = rank_students_for_job(body.job, body.candidates, body.weights, ref)
    return {**out, "engine": ENGINE_NAME, "referenceDate": ref}


@router.post("/schedule/check")
def schedule_check(body: ScheduleCheckRequest):
    """Check a single shift against a list of commitments."""
    result = check_shift(body.shift, body.commitments, from_date=body.referenceDate or date.today().isoformat())
    return {
        "compatible": result.compatible,
        "conflicts": result.conflicts,
        "blockedDates": result.blocked_dates,
        "warnings": result.warnings,
    }
