from fastapi import APIRouter

from app.config import ENGINE_NAME, settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    return {"status": "ok", "engine": ENGINE_NAME, "weights": settings.weights}
