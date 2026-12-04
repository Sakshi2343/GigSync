"""Compatibility scoring and ranking tests."""

from app.config import DEFAULT_WEIGHTS, normalise_weights
from app.models.schemas import JobIn, StudentIn
from app.services.recommender import rank_jobs_for_student, rank_students_for_job
from app.services.scoring import prepare_student, score_location, score_salary

REF = "2026-12-01"


def student(**kw):
    base = dict(
        id="s1",
        skills=["python", "excel", "communication"],
        profileText="Computer science student, tutoring maths, data entry in excel",
        educationLevel="bachelor",
        experienceMonths=6,
        preferredCategories=["tutoring"],
        expectedHourlyRate=150,
        maxHoursPerWeek=15,
        maxTravelDistanceKm=10,
        commitments=[
            {"title": "Data Structures", "type": "class", "recurrence": "weekly", "daysOfWeek": [1, 2, 3, 4, 5], "startTime": "09:00", "endTime": "16:00"}
        ],
        availability=[
            {"recurrence": "weekly", "daysOfWeek": [1, 2, 3, 4, 5], "startTime": "17:00", "endTime": "21:00"},
            {"recurrence": "weekly", "daysOfWeek": [0, 6], "startTime": "09:00", "endTime": "18:00"},
        ],
    )
    base.update(kw)
    return StudentIn(**base)


def job(id, **kw):
    base = dict(
        id=id,
        title="Maths tutor",
        description="Teach maths to school students in the evenings.",
        category="tutoring",
        requiredSkills=["mathematics", "communication"],
        hourlyWage=200,
        distanceKm=3,
        travelMinutes=10,
        shifts=[{"id": f"{id}-s1", "title": "Evening", "recurrence": "weekly", "daysOfWeek": [1, 3], "startTime": "17:00", "endTime": "19:00"}],
    )
    base.update(kw)
    return JobIn(**base)


def test_weights_are_normalised():
    assert abs(sum(DEFAULT_WEIGHTS.values()) - 1) < 1e-9
    assert normalise_weights({"skills": 2, "availability": 2}) == {"skills": 0.5, "availability": 0.5, "location": 0.0, "salary": 0.0, "experience": 0.0}
    assert normalise_weights({}) == DEFAULT_WEIGHTS


def test_score_is_0_to_100_and_breakdown_adds_up():
    out = rank_jobs_for_student(student(), [job("j1")], reference_date=REF)
    r = out["results"][0]
    assert 0 <= r["score"] <= 100
    assert abs(sum(b["points"] for b in r["breakdown"].values()) - r["score"]) <= 1
    # "maths" in the profile text is recognised as the skill "mathematics"
    assert sorted(r["matchedSkills"]) == ["communication", "mathematics"]
    assert r["missingSkills"] == []
    assert r["explanation"]


def test_job_clashing_with_classes_is_excluded():
    clash = job("clash", shifts=[{"id": "c1", "title": "Day shift", "recurrence": "weekly", "daysOfWeek": [2], "startTime": "10:00", "endTime": "14:00"}])
    out = rank_jobs_for_student(student(), [job("ok"), clash], reference_date=REF)
    assert [r["jobId"] for r in out["results"]] == ["ok"]
    assert out["excluded"][0]["jobId"] == "clash"
    assert "Data Structures" in out["excluded"][0]["reasons"][0]


def test_job_with_one_good_shift_is_kept():
    mixed = job(
        "mixed",
        shifts=[
            {"id": "m1", "title": "Day", "recurrence": "weekly", "daysOfWeek": [2], "startTime": "10:00", "endTime": "14:00"},
            {"id": "m2", "title": "Weekend", "recurrence": "weekly", "daysOfWeek": [6], "startTime": "10:00", "endTime": "14:00"},
        ],
    )
    out = rank_jobs_for_student(student(), [mixed], reference_date=REF)
    r = out["results"][0]
    assert r["bestShiftId"] == "m2"
    statuses = {s["shiftId"]: s["status"] for s in r["shifts"]}
    assert statuses == {"m1": "conflict", "m2": "compatible"}


def test_full_shift_is_not_recommended():
    full = job("full", shifts=[{"id": "f1", "title": "Evening", "recurrence": "weekly", "daysOfWeek": [1], "startTime": "17:00", "endTime": "19:00", "spotsLeft": 0}])
    out = rank_jobs_for_student(student(), [full], reference_date=REF)
    assert out["results"] == [] and out["excluded"][0]["jobId"] == "full"


def test_better_matching_job_ranks_first():
    good = job("good", requiredSkills=["python", "excel"], category="data_entry", title="Data entry assistant", description="Excel and python data entry work")
    weak = job("weak", requiredSkills=["barista", "cooking"], category="food_service", title="Barista", description="Coffee shop barista", hourlyWage=100, distanceKm=25)
    out = rank_jobs_for_student(student(), [weak, good], reference_date=REF)
    assert [r["jobId"] for r in out["results"]] == ["good", "weak"]


def test_related_skill_gets_partial_credit():
    s = student(skills=["flask"])
    j = job("dj", requiredSkills=["django"])
    r = rank_jobs_for_student(s, [j], reference_date=REF)["results"][0]
    assert r["relatedSkills"] == [{"skill": "django", "via": "flask"}]
    assert r["breakdown"]["skills"]["details"]["skillOverlap"] == 0.4


def test_location_scores():
    s = student()
    assert score_location(s, job("r", isRemote=True), None, None)[0] == 1.0
    near = score_location(s, job("n"), 2, 8)[0]
    far = score_location(s, job("f"), 18, 50)[0]
    very_far = score_location(s, job("v"), 40, 100)[0]
    assert near > far > very_far == 0.0


def test_salary_scores():
    s = student(expectedHourlyRate=200)
    assert score_salary(s, job("a", hourlyWage=250))[0] == 1.0
    assert score_salary(s, job("b", hourlyWage=150))[0] == 0.5
    assert score_salary(s, job("c", hourlyWage=90))[0] == 0.0
    assert score_salary(student(expectedHourlyRate=None), job("d"))[0] == 0.7


def test_weekly_hour_limit_lowers_availability():
    heavy = job("heavy", shifts=[{"id": "h", "title": "Long weekend", "recurrence": "weekly", "daysOfWeek": [0, 6], "startTime": "09:00", "endTime": "18:00"}])
    light = job("light", shifts=[{"id": "l", "title": "Short", "recurrence": "weekly", "daysOfWeek": [6], "startTime": "09:00", "endTime": "12:00"}])
    out = rank_jobs_for_student(student(), [heavy, light], reference_date=REF)
    scores = {r["jobId"]: r["breakdown"]["availability"]["score"] for r in out["results"]}
    assert scores["light"] > scores["heavy"]


def test_prepare_student_adds_skills_from_text():
    p = prepare_student(student(skills=[], profileText="I tutor mathematics and know react"))
    assert {"tutoring", "mathematics", "react"} <= set(p.skills)


def test_candidates_ranked_compatible_first():
    busy = student(id="busy", commitments=[{"title": "Evening lab", "type": "lab", "recurrence": "weekly", "daysOfWeek": [1, 3], "startTime": "16:00", "endTime": "20:00"}])
    free = student(id="free", skills=["mathematics", "communication"])
    out = rank_students_for_job(job("j"), [busy, free], reference_date=REF)
    assert [r["studentId"] for r in out["results"]] == ["free", "busy"]
    assert out["results"][1]["compatible"] is False
