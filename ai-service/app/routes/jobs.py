from fastapi import APIRouter, Depends

from app.models.schemas import JobExtractRequest
from app.services.job_extractor import extract_requirements
from app.utils.security import require_internal_key

router = APIRouter(prefix="/jobs", tags=["jobs"], dependencies=[Depends(require_internal_key)])


@router.post("/extract")
def extract(body: JobExtractRequest):
    """Suggest structured requirements (skills, experience, pay, shifts) from a job description."""
    return extract_requirements(body.title or "", body.description)
