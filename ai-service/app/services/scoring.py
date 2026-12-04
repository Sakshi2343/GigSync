"""
Compatibility scoring (0–100) between one student and one job.

score = 100 × Σ weight_i × subscore_i   (subscores are 0..1)

Sub-scores
  skills       = 0.60·skill overlap + 0.25·text similarity + 0.15·category preference
  availability = share of the best compatible shift inside the student's available hours
  location     = 1 for remote, otherwise decays with distance vs. max travel distance
  salary       = offered hourly wage ÷ expected hourly wage
  experience   = 0.50·experience + 0.35·education level + 0.15·preferred qualifications

Hard constraint
  A job whose shifts ALL clash with mandatory commitments (or are full) is
  "incompatible" and excluded from normal recommendations.

This is a transparent rule-based model. Weights are configurable defaults,
not values learned from data.
"""

from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from app.config import settings
from app.models.schemas import JobIn, StudentIn
from app.services.schedule import availability_fit, check_shift, weekly_hours
from app.services.skill_extractor import extract_from_text, normalise_list
from app.services.text_similarity import to_score
from app.utils.skills_taxonomy import are_related

EDUCATION_ORDER = ["none", "high_school", "diploma", "bachelor", "master", "doctorate"]
EDUCATION_LABEL = {
    "none": "no formal requirement",
    "high_school": "Class 12",
    "diploma": "a diploma",
    "bachelor": "a bachelor's degree",
    "master": "a master's degree",
    "doctorate": "a doctorate",
}


def _level(value: str) -> int:
    return EDUCATION_ORDER.index(value) if value in EDUCATION_ORDER else 0


def _fmt_money(x: float) -> str:
    return f"{x:,.0f}" if x >= 10 else f"{x:.2f}"


@dataclass
class Prepared:
    """Student data processed once and reused for every job."""

    student: StudentIn
    skills: List[str]
    text: str
    accepted_weekly_hours: float


def prepare_student(student: StudentIn) -> Prepared:
    skills = normalise_list(student.skills)
    # Skills mentioned in free text also count (e.g. in project descriptions).
    for s in extract_from_text(student.profileText):
        if s not in skills:
            skills.append(s)
    text = f"{student.profileText} {' '.join(skills)} {' '.join(student.certifications)}"
    accepted = sum(weekly_hours(c) for c in student.commitments if c.type == "shift" and c.recurrence == "weekly")
    return Prepared(student=student, skills=skills, text=text, accepted_weekly_hours=accepted)


def job_text(job: JobIn) -> str:
    return f"{job.title}. {job.title}. {job.description} {' '.join(normalise_list(job.requiredSkills))} {job.category.replace('_', ' ')}"


# ---------------------------------------------------------------------------
# Sub-scores
# ---------------------------------------------------------------------------


def score_skills(p: Prepared, job: JobIn, cosine: float) -> Tuple[float, Dict, List[str]]:
    required = normalise_list(job.requiredSkills)
    student_set = set(p.skills)
    matched, related, missing = [], [], []
    credit = 0.0
    for req in required:
        if req in student_set:
            matched.append(req)
            credit += 1
        else:
            via = next((s for s in p.skills if are_related(req, s)), None)
            if via:
                related.append({"skill": req, "via": via})
                credit += settings.related_skill_credit
            else:
                missing.append(req)

    text_score = to_score(cosine)
    prefs = p.student.preferredCategories
    category_score = 0.5 if not prefs else (1.0 if job.category in prefs else 0.0)

    notes: List[str] = []
    if required:
        overlap = credit / len(required)
        value = 0.60 * overlap + 0.25 * text_score + 0.15 * category_score
        notes.append(f"You have {len(matched)} of {len(required)} required skills" + (f" ({', '.join(matched)})." if matched else "."))
        if related:
            notes.append("Partial credit for related skills: " + ", ".join(f"{r['skill']} (you know {r['via']})" for r in related) + ".")
        if missing:
            notes.append(f"Skills to learn for this job: {', '.join(missing)}.")
    else:
        overlap = None
        value = 0.75 * text_score + 0.25 * category_score
        notes.append("The employer listed no specific skills, so we compared your profile text with the job description.")

    if prefs and job.category in prefs:
        notes.append(f"Matches your preferred category ({job.category.replace('_', ' ')}).")

    detail = {
        "skillOverlap": None if overlap is None else round(overlap, 4),
        "textSimilarity": round(cosine, 4),
        "textScore": text_score,
        "categoryMatch": category_score,
        "matchedSkills": matched,
        "relatedSkills": related,
        "missingSkills": missing,
    }
    return round(value, 4), detail, notes


def evaluate_shifts(p: Prepared, job: JobIn, reference_date: Optional[str], ignore_capacity: bool) -> List[Dict]:
    s = p.student
    results = []
    for shift in job.shifts:
        check = check_shift(shift, s.commitments, from_date=reference_date, ignore_job_id=job.id)
        full = (not ignore_capacity) and shift.spotsLeft is not None and shift.spotsLeft <= 0
        fit = availability_fit(shift, s.availability, from_date=reference_date)
        hours = weekly_hours(shift)
        reasons = [f"Clashes with {c['withTitle']} ({c['withType']}) {c['when']}" for c in check.conflicts]
        if full:
            reasons.append("No spots left on this shift")
        compatible = check.compatible and not full
        status = "conflict" if not check.compatible else ("full" if full else ("partial" if check.blocked_dates else "compatible"))
        results.append(
            {
                "shiftId": shift.id,
                "title": shift.title,
                "compatible": compatible,
                "status": status,
                "reasons": reasons,
                "blockedDates": check.blocked_dates,
                "warnings": check.warnings,
                "availabilityFit": fit,
                "weeklyHours": hours,
            }
        )
    return results


def score_availability(p: Prepared, job: JobIn, shifts: List[Dict]) -> Tuple[float, Dict, List[str], Optional[str]]:
    s = p.student
    notes: List[str] = []
    if not job.shifts:
        notes.append("The employer has not listed shift timings yet – confirm hours before accepting.")
        return 0.5, {"bestShiftId": None, "compatibleShifts": 0, "totalShifts": 0}, notes, None

    compatible = [x for x in shifts if x["compatible"]]
    if not compatible:
        return 0.0, {"bestShiftId": None, "compatibleShifts": 0, "totalShifts": len(shifts)}, notes, None

    def shift_value(x: Dict) -> float:
        fit = x["availabilityFit"]
        base = 0.6 if fit is None else fit
        base -= min(0.2, 0.05 * len(x["blockedDates"]))
        if x["warnings"] and not x["blockedDates"]:
            base -= 0.05
        if s.maxHoursPerWeek and p.accepted_weekly_hours + x["weeklyHours"] > s.maxHoursPerWeek:
            base -= 0.3
        return max(0.0, base)

    best = max(compatible, key=shift_value)
    value = shift_value(best)
    notes.append(f"{len(compatible)} of {len(shifts)} shifts fit around your classes and commitments.")
    if best["availabilityFit"] is None:
        notes.append("Add your available hours to get a more precise availability score.")
    else:
        notes.append(f"Best shift “{best['title']}” is {round(best['availabilityFit'] * 100)}% inside your available hours.")
    if best["blockedDates"]:
        notes.append(f"You would need leave on {', '.join(best['blockedDates'][:3])} (exam or unavailable dates).")
    if s.maxHoursPerWeek and p.accepted_weekly_hours + best["weeklyHours"] > s.maxHoursPerWeek:
        notes.append(
            f"Taking “{best['title']}” ({best['weeklyHours']} h/week) would exceed your limit of {s.maxHoursPerWeek:g} h/week."
        )
    detail = {
        "bestShiftId": best["shiftId"],
        "compatibleShifts": len(compatible),
        "totalShifts": len(shifts),
        "bestShiftFit": best["availabilityFit"],
    }
    return round(value, 4), detail, notes, best["shiftId"]


def score_location(student: StudentIn, job: JobIn, distance_km: Optional[float], travel_minutes: Optional[float]) -> Tuple[float, Dict, List[str]]:
    notes: List[str] = []
    prefs = [c.lower() for c in student.preferredLocations]
    preferred_city = bool(job.city and job.city.lower() in prefs)
    max_d = student.maxTravelDistanceKm or 10.0

    if job.isRemote:
        value = 1.0
        notes.append("Remote job – no commute needed.")
    elif distance_km is None:
        same_city = bool(job.city and student.city and job.city.lower() == student.city.lower())
        value = 0.7 if (same_city or preferred_city) else 0.4
        notes.append(
            "Same city as you (exact distance unknown)." if same_city else "Set your location to get distance-based matching."
        )
    else:
        if distance_km <= max_d:
            value = 1.0 - 0.3 * (distance_km / max_d)
        elif distance_km <= 2 * max_d:
            value = 0.7 * (1 - (distance_km - max_d) / max_d)
        else:
            value = 0.0
        travel = f", about {round(travel_minutes)} min" if travel_minutes else ""
        within = "within" if distance_km <= max_d else "beyond"
        notes.append(f"{distance_km:.1f} km away{travel} – {within} your {max_d:g} km travel limit.")
    if preferred_city and not job.isRemote:
        value = min(1.0, value + 0.1)
        notes.append(f"{job.city} is one of your preferred locations.")
    return round(max(0.0, value), 4), {"distanceKm": distance_km, "travelMinutes": travel_minutes, "maxTravelDistanceKm": max_d}, notes


def score_salary(student: StudentIn, job: JobIn) -> Tuple[float, Dict, List[str]]:
    wage, expected = job.hourlyWage, student.expectedHourlyRate
    if wage is None:
        return 0.5, {"hourlyWage": None, "expectedHourlyRate": expected}, ["Pay is not specified."]
    if not expected:
        return 0.7, {"hourlyWage": wage, "expectedHourlyRate": None}, [
            f"Pays about {_fmt_money(wage)}/hour. Set your expected pay for a better comparison."
        ]
    ratio = wage / expected
    value = 1.0 if ratio >= 1 else max(0.0, (ratio - 0.5) / 0.5)
    if ratio >= 1:
        note = f"Pays about {_fmt_money(wage)}/hour – meets your expected {_fmt_money(expected)}/hour."
    else:
        note = f"Pays about {_fmt_money(wage)}/hour – {round((1 - ratio) * 100)}% below your expected {_fmt_money(expected)}/hour."
    return round(value, 4), {"hourlyWage": wage, "expectedHourlyRate": expected, "ratio": round(ratio, 3)}, [note]


def score_experience(p: Prepared, job: JobIn) -> Tuple[float, Dict, List[str]]:
    s = p.student
    notes: List[str] = []
    req = job.minExperienceMonths or 0
    exp_score = 1.0 if req == 0 else min(1.0, s.experienceMonths / req)
    if req:
        notes.append(f"Needs {req} months of experience; you have {s.experienceMonths}.")

    req_level, have_level = _level(job.minEducationLevel), _level(s.educationLevel)
    if req_level == 0 or have_level >= req_level:
        edu_score = 1.0
    elif have_level == req_level - 1:
        edu_score = 0.5
    else:
        edu_score = 0.0
    if req_level > 0:
        ok = "meets" if have_level >= req_level else "is below"
        notes.append(f"Requires {EDUCATION_LABEL[job.minEducationLevel]}; your education {ok} this.")

    quals = job.preferredQualifications
    if quals:
        text = p.text.lower()
        hits = [q for q in quals if any(w in text for w in q.lower().split() if len(w) > 3)]
        qual_score = len(hits) / len(quals)
    else:
        qual_score = 1.0

    value = 0.5 * exp_score + 0.35 * edu_score + 0.15 * qual_score
    return round(value, 4), {"experienceScore": round(exp_score, 4), "educationScore": edu_score, "qualificationScore": round(qual_score, 4)}, notes


# ---------------------------------------------------------------------------
# Combined
# ---------------------------------------------------------------------------


def score_pair(
    p: Prepared,
    job: JobIn,
    cosine: float,
    weights: Dict[str, float],
    reference_date: Optional[str] = None,
    distance_km: Optional[float] = None,
    travel_minutes: Optional[float] = None,
    ignore_capacity: bool = False,
) -> Dict:
    shifts = evaluate_shifts(p, job, reference_date, ignore_capacity)
    skills_v, skills_d, skills_n = score_skills(p, job, cosine)
    avail_v, avail_d, avail_n, best_shift = score_availability(p, job, shifts)
    loc_v, loc_d, loc_n = score_location(p.student, job, distance_km, travel_minutes)
    sal_v, sal_d, sal_n = score_salary(p.student, job)
    exp_v, exp_d, exp_n = score_experience(p, job)

    parts = {
        "skills": (skills_v, skills_d),
        "availability": (avail_v, avail_d),
        "location": (loc_v, loc_d),
        "salary": (sal_v, sal_d),
        "experience": (exp_v, exp_d),
    }
    breakdown = {
        key: {"score": value, "weight": weights[key], "points": round(100 * weights[key] * value, 1), "details": detail}
        for key, (value, detail) in parts.items()
    }
    total = round(sum(b["points"] for b in breakdown.values()))

    compatible = not job.shifts or any(x["compatible"] for x in shifts)
    exclusion_reasons: List[str] = []
    if not compatible:
        for x in shifts:
            exclusion_reasons.extend(f"“{x['title']}”: {r}" for r in x["reasons"])

    return {
        "jobId": job.id,
        "studentId": p.student.id,
        "score": int(max(0, min(100, total))),
        "compatible": compatible,
        "breakdown": breakdown,
        "matchedSkills": skills_d["matchedSkills"],
        "missingSkills": skills_d["missingSkills"],
        "relatedSkills": skills_d["relatedSkills"],
        "explanation": skills_n + avail_n + loc_n + sal_n + exp_n,
        "shifts": shifts,
        "bestShiftId": best_shift,
        "reasons": exclusion_reasons,
    }
