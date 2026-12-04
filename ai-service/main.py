"""
GigSync AI service (FastAPI).

Run:  .venv/bin/uvicorn main:app --port 8000 --reload
Docs: http://localhost:8000/docs
"""

import logging

from fastapi import FastAPI

from app.config import ENGINE_NAME
from app.routes import health, jobs, matching, resume

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

app = FastAPI(
    title="GigSync AI Service",
    version="1.0.0",
    description=f"Resume parsing, job requirement extraction and job/shift matching. Engine: {ENGINE_NAME}",
)

app.include_router(health.router)
app.include_router(resume.router)
app.include_router(jobs.router)
app.include_router(matching.router)
