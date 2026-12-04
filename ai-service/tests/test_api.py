"""HTTP-level tests for the FastAPI endpoints."""

from fastapi.testclient import TestClient

from main import app


def test_health_is_public(client):
    res = TestClient(app).get("/health")
    assert res.status_code == 200
    assert "rule-based" in res.json()["engine"]


def test_internal_key_required():
    res = TestClient(app).post("/jobs/extract", json={"description": "Need a tutor"})
    assert res.status_code == 401
    res = TestClient(app, headers={"X-Internal-Key": "wrong"}).post("/jobs/extract", json={"description": "Need a tutor"})
    assert res.status_code == 401


def test_resume_upload_pdf(client, sample_pdf):
    res = client.post("/resume/parse", files={"file": ("resume.pdf", sample_pdf, "application/pdf")})
    assert res.status_code == 200
    body = res.json()
    assert "python" in {s["name"] for s in body["skills"]}
    assert body["education"][0]["degree"] == "B.Tech"


def test_resume_rejects_non_pdf(client):
    res = client.post("/resume/parse", files={"file": ("a.txt", b"hello", "text/plain")})
    assert res.status_code == 415
    res = client.post("/resume/parse", files={"file": ("a.pdf", b"not really a pdf", "application/pdf")})
    assert res.status_code == 422
    assert "not a valid PDF" in res.json()["detail"]


def test_match_jobs_endpoint(client):
    payload = {
        "student": {
            "id": "s1",
            "skills": ["React", "javascript"],
            "commitments": [{"title": "OS", "type": "class", "recurrence": "weekly", "daysOfWeek": [1], "startTime": "10:00", "endTime": "12:00"}],
        },
        "jobs": [
            {"id": "a", "title": "React intern", "requiredSkills": ["react"], "shifts": [{"id": "x", "recurrence": "weekly", "daysOfWeek": [1], "startTime": "13:00", "endTime": "16:00"}]},
            {"id": "b", "title": "Clashing job", "shifts": [{"id": "y", "recurrence": "weekly", "daysOfWeek": [1], "startTime": "11:00", "endTime": "13:00"}]},
        ],
        "referenceDate": "2026-12-01",
    }
    res = client.post("/match/jobs", json=payload)
    assert res.status_code == 200
    body = res.json()
    assert [r["jobId"] for r in body["results"]] == ["a"]
    assert body["excluded"][0]["jobId"] == "b"
    assert body["results"][0]["matchedSkills"] == ["react"]


def test_match_jobs_validates_input(client):
    res = client.post("/match/jobs", json={"student": {"id": "s"}, "jobs": [{"id": "j", "title": "x", "shifts": [{"id": "s", "startTime": "25:00", "endTime": "10:00"}]}]})
    assert res.status_code == 422


def test_schedule_check_endpoint(client):
    res = client.post(
        "/schedule/check",
        json={
            "shift": {"recurrence": "once", "date": "2026-12-07", "startTime": "10:00", "endTime": "12:00"},
            "commitments": [{"title": "Exam", "type": "exam", "recurrence": "once", "date": "2026-12-07", "startTime": "11:00", "endTime": "13:00"}],
            "referenceDate": "2026-12-01",
        },
    )
    assert res.status_code == 200 and res.json()["compatible"] is False


def test_candidates_endpoint(client):
    res = client.post(
        "/match/candidates",
        json={
            "job": {"id": "j", "title": "Tutor", "requiredSkills": ["mathematics"]},
            "candidates": [{"id": "a", "skills": ["maths"]}, {"id": "b", "skills": ["cooking"]}],
        },
    )
    assert res.status_code == 200
    assert res.json()["results"][0]["studentId"] == "a"
