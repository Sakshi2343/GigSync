"""Resume parsing endpoints."""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.config import settings
from app.models.schemas import ParseTextRequest
from app.services.pdf_extractor import PdfExtractionError, extract_text
from app.services.resume_parser import parse_resume_text
from app.utils.security import require_internal_key

router = APIRouter(prefix="/resume", tags=["resume"], dependencies=[Depends(require_internal_key)])


@router.post("/parse")
async def parse_resume(file: UploadFile = File(...)):
    if file.content_type not in ("application/pdf", "application/octet-stream"):
        raise HTTPException(status_code=415, detail="Only PDF files are supported.")
    data = await file.read(settings.max_pdf_bytes + 1)
    if len(data) > settings.max_pdf_bytes:
        raise HTTPException(status_code=413, detail="The PDF is too large.")
    try:
        text = extract_text(data)
    except PdfExtractionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return parse_resume_text(text)


@router.post("/parse-text")
def parse_text(body: ParseTextRequest):
    """Parse already-extracted text (useful for testing the NLP rules)."""
    return parse_resume_text(body.text)
