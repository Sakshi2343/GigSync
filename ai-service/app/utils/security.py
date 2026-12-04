"""Shared-secret check so only the GigSync backend can call this service."""

import hmac
import logging

from fastapi import Header, HTTPException

from app.config import settings

log = logging.getLogger("gigsync.ai")
_warned = False


def require_internal_key(x_internal_key: str = Header(default="")) -> None:
    global _warned
    expected = settings.internal_key
    if not expected:
        if not _warned:
            log.warning("AI_SERVICE_KEY is not set: accepting unauthenticated requests (development only).")
            _warned = True
        return
    if not hmac.compare_digest(x_internal_key.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Invalid internal service key")
