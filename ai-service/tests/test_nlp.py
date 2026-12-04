"""Skill extraction, resume parsing, job requirement extraction and text similarity."""

import pytest

from app.services.job_extractor import extract_requirements
from app.services.pdf_extractor import PdfExtractionError, extract_text
from app.services.resume_parser import parse_resume_text
from app.services.skill_extractor import extract_from_skills_section, extract_from_text, normalise_list
from app.services.text_similarity import similarities
from app.utils.skills_taxonomy import are_related, canonical


def test_aliases_map_to_canonical_names():
    assert canonical("ReactJS") == "react"
    assert canonical("MS Excel") == "excel"
    assert canonical("  Node JS ") == "node.js"
    assert canonical("Underwater Basket Weaving") == "underwater basket weaving"


def test_text_extraction_handles_symbols_and_boundaries():
    found = extract_from_text("Worked with C++, Node.js and UI/UX design. JavaScript developer.")
    assert {"c++", "node.js", "ui/ux design", "javascript"} <= set(found)
    assert "java" not in found  # "JavaScript" must not count as Java


def test_ambiguous_skills_only_from_skills_section():
    assert "go" not in extract_from_text("I want to go to the gym")
    assert "r" not in extract_from_text("R. K. Puram")
    pairs = extract_from_skills_section(["Languages: C, R, Go"])
    assert {"c", "r", "go"} <= {p[0] for p in pairs}


def test_unknown_skills_kept_but_marked():
    pairs = dict(extract_from_skills_section(["Skills: Python, Pottery, Advanced"]))
    assert pairs["python"] is True
    assert pairs["pottery"] is False
    assert "advanced" not in pairs  # noise word


def test_related_skills():
    assert are_related("django", "flask")  # same group
    assert are_related("react", "javascript")  # explicit link
    assert not are_related("communication", "teamwork")  # soft group excluded
    assert not are_related("python", "python")


def test_normalise_list_deduplicates():
    assert normalise_list(["React", "reactjs", "Python"]) == ["react", "python"]


def test_parse_resume_sample_pdf(sample_pdf):
    text = extract_text(sample_pdf)
    result = parse_resume_text(text)
    skills = {s["name"] for s in result["skills"]}
    assert {"python", "react", "excel", "tutoring", "communication"} <= skills
    btech = result["education"][0]
    assert btech["degree"] == "B.Tech" and btech["level"] == "bachelor"
    assert btech["startYear"] == 2023 and btech["endYear"] == 2027
    assert "Pune Institute of Technology" in btech["institution"]
    class12 = result["education"][1]
    assert class12["level"] == "high_school" and class12["endYear"] == 2023 and "startYear" not in class12
    tutor = result["experience"][0]
    assert tutor["title"] == "Maths Tutor" and tutor["organization"] == "Bright Minds Tuition Centre"
    assert tutor["startDate"] == "2024-06" and tutor["current"] is True
    intern = result["experience"][1]
    assert intern["startDate"] == "2023-05" and intern["endDate"] == "2023-07" and intern["months"] == 3
    assert [p["name"] for p in result["projects"]] == ["Campus Canteen Ordering App", "Exam Timetable Planner"]
    assert len(result["certifications"]) == 2
    assert result["contact"]["email"] == "ananya.rao.sample@example.com"


def test_parser_does_not_invent_missing_sections():
    result = parse_resume_text("John Doe\nSkills\nPython, Excel\n")
    assert result["education"] == []
    assert result["experience"] == []
    assert any("experience" in w.lower() for w in result["warnings"])


def test_pdf_errors_are_friendly():
    with pytest.raises(PdfExtractionError, match="not a valid PDF"):
        extract_text(b"hello world")
    with pytest.raises(PdfExtractionError):
        extract_text(b"%PDF-1.4 broken")


def test_job_requirement_extraction():
    out = extract_requirements(
        "Weekend Barista",
        "Cafe near FC Road needs a barista for weekends 8 am - 1 pm. Freshers welcome. "
        "Good communication and customer service. Pay Rs 150 per hour.",
    )
    assert out["category"] == "food_service"
    assert {"barista", "communication", "customer service"} <= set(out["requiredSkills"])
    assert out["minExperienceMonths"] == 0
    assert out["payType"] == "hourly" and out["hourlyWage"] == 150
    assert out["suggestedShifts"][0] == {"recurrence": "weekly", "daysOfWeek": [0, 6], "startTime": "08:00", "endTime": "13:00"}


def test_experience_years_extraction():
    out = extract_requirements("Python developer", "Need 1.5 years of experience in Python and Django. Monday to Friday 6pm-9pm.")
    assert out["minExperienceMonths"] == 18
    assert out["suggestedShifts"][0]["daysOfWeek"] == [1, 2, 3, 4, 5]
    assert out["suggestedShifts"][0]["startTime"] == "18:00"


def test_tfidf_similarity_ranks_relevant_text_higher():
    sims = similarities(
        "python developer react web apps",
        ["Looking for a react and python web developer", "Barista needed for coffee shop weekends"],
    )
    assert sims[0] > sims[1]
    assert similarities("", []) == []


def test_experience_with_words_between():
    out = extract_requirements("Tutor", "Need at least 3 months tutoring experience. Teach maths on Saturdays.")
    assert out["minExperienceMonths"] == 3
    # A number far away from the word "experience" must not be picked up.
    out = extract_requirements("Barista", "Open 7 days a week for students with barista experience.")
    assert out["minExperienceMonths"] is None
