"""PDF text extraction with pypdf (works for text-based PDFs, not scanned images)."""

import io
import logging

from pypdf import PdfReader
from pypdf.errors import PdfReadError

log = logging.getLogger("gigsync.ai")

MAX_PAGES = 10


class PdfExtractionError(Exception):
    """Raised with a user-friendly message when text cannot be extracted."""


def extract_text(data: bytes) -> str:
    if not data.startswith(b"%PDF-"):
        raise PdfExtractionError("The file is not a valid PDF.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            try:
                reader.decrypt("")
            except Exception as exc:  # noqa: BLE001
                raise PdfExtractionError("The PDF is password-protected.") from exc
        pages = reader.pages[:MAX_PAGES]
        text = "\n".join((page.extract_text() or "") for page in pages)
    except PdfExtractionError:
        raise
    except (PdfReadError, ValueError, KeyError, TypeError) as exc:
        log.info("pypdf failed: %s", exc)
        raise PdfExtractionError("The PDF could not be read (it may be corrupted).") from exc

    if len(text.strip()) < 40:
        raise PdfExtractionError(
            "No readable text was found. The PDF may be a scanned image; please upload a text-based PDF."
        )
    return text
