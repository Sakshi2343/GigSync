"""
Job requirement extraction from a free-text job description.

Suggests structured fields for the employer's job form:
required skills, experience, education level, category, pay and shift timings.
The employer reviews every suggestion before saving.
"""

import re
from typing import Dict, List, Optional

from app.services.skill_extractor import extract_from_text

CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "retail": ["retail", "store", "shop", "cashier", "billing", "merchandis", "showroom", "sales associate"],
    "food_service": ["cafe", "café", "restaurant", "barista", "kitchen", "waiter", "server", "food", "chef", "bakery"],
    "tutoring": ["tutor", "tuition", "teach", "students", "classes", "mentor", "coaching", "homework"],
    "delivery": ["delivery", "rider", "courier", "parcel", "bike", "two-wheeler", "deliver"],
    "customer_support": ["customer support", "customer service", "call centre", "call center", "helpdesk", "chat support", "tele"],
    "data_entry": ["data entry", "typing", "spreadsheet", "excel", "records", "back office"],
    "event_staff": ["event", "promoter", "usher", "hostess", "exhibition", "concert", "wedding"],
    "content_writing": ["content", "writer", "writing", "blog", "article", "copywrit", "proofread"],
    "graphic_design": ["graphic", "design", "canva", "photoshop", "illustrator", "poster", "creative"],
    "software_development": ["developer", "software", "programming", "react", "python", "javascript", "web app", "coding"],
    "marketing": ["marketing", "campaign", "brand", "promotion", "lead generation", "seo"],
    "social_media": ["social media", "instagram", "reels", "youtube", "linkedin page", "community manager"],
    "hospitality": ["hotel", "front desk", "reception", "guest", "housekeeping", "hospitality"],
    "warehouse": ["warehouse", "packing", "inventory", "loading", "sorting", "logistics"],
    "research_assistant": ["research", "survey", "lab", "literature", "professor", "data collection"],
}

DAY_WORDS = {
    "sunday": 0, "sun": 0, "monday": 1, "mon": 1, "tuesday": 2, "tue": 2, "tues": 2,
    "wednesday": 3, "wed": 3, "thursday": 4, "thu": 4, "thurs": 4, "friday": 5, "fri": 5,
    "saturday": 6, "sat": 6,
}

TIME_RANGE_RE = re.compile(
    r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)",
    re.IGNORECASE,
)
# Allows up to two words between the duration and "experience", e.g. "3 months tutoring experience".
EXPERIENCE_RE = re.compile(r"(\d+(?:\.\d+)?)\s*\+?\s*(years?|yrs?|months?)\s*(?:of\s+)?(?:[a-z-]+\s+){0,2}?experience", re.IGNORECASE)
FRESHER_RE = re.compile(r"\bfreshers?\b|no (?:prior )?experience (?:required|needed)", re.IGNORECASE)
HOURLY_RE = re.compile(r"(?:₹|rs\.?|inr)\s*(\d[\d,]*)\s*(?:/|per)\s*(?:hour|hr|h)\b", re.IGNORECASE)
MONTHLY_RE = re.compile(r"(?:₹|rs\.?|inr)\s*(\d[\d,]*)\s*(?:/|per)\s*(?:month|mo)\b", re.IGNORECASE)


def _to_24h(hour: int, minute: int, meridiem: Optional[str]) -> str:
    if meridiem:
        meridiem = meridiem.lower()
        if meridiem == "pm" and hour != 12:
            hour += 12
        if meridiem == "am" and hour == 12:
            hour = 0
    return f"{hour % 24:02d}:{minute:02d}"


def guess_category(text: str, title: str = "") -> Dict:
    lowered = text.lower()
    title_l = (title or "").lower()
    scores = {}
    for cat, words in CATEGORY_KEYWORDS.items():
        score = sum(lowered.count(w) for w in words) + 3 * sum(1 for w in words if w in title_l)
        if score:
            scores[cat] = score
    if not scores:
        return {"category": "other", "scores": {}}
    best = max(scores, key=scores.get)
    return {"category": best, "scores": dict(sorted(scores.items(), key=lambda x: -x[1])[:4])}


def guess_days(text: str) -> List[int]:
    lowered = text.lower()
    if "weekend" in lowered:
        return [0, 6]
    if re.search(r"monday\s*(?:to|-|–)\s*friday|weekdays", lowered):
        return [1, 2, 3, 4, 5]
    found = sorted({d for w, d in DAY_WORDS.items() if re.search(rf"\b{w}\b", lowered)})
    return found


def extract_requirements(title: str, description: str) -> Dict:
    text = f"{title or ''}\n{description}"
    notes: List[str] = []

    skills = extract_from_text(text)

    exp_months = None
    m = EXPERIENCE_RE.search(text)
    if m:
        value = float(m.group(1))
        exp_months = int(round(value if m.group(2).lower().startswith("m") else value * 12))
    elif FRESHER_RE.search(text):
        exp_months = 0
        notes.append("Freshers welcome – no experience required.")

    lowered = text.lower()
    education = None
    if re.search(r"\b(post ?graduate|master'?s)\b", lowered):
        education = "master"
    elif re.search(r"\b(graduate|bachelor'?s|degree)\b", lowered) and "undergraduate" not in lowered:
        education = "bachelor"
    elif re.search(r"\b(12th|higher secondary|hsc)\b", lowered):
        education = "high_school"
    elif re.search(r"\b(pursuing|undergraduate|college students?)\b", lowered):
        education = "high_school"
        notes.append("Suitable for students currently pursuing a degree.")

    pay: Dict = {}
    hm = HOURLY_RE.search(text)
    mm = MONTHLY_RE.search(text)
    if hm:
        pay = {"payType": "hourly", "hourlyWage": float(hm.group(1).replace(",", ""))}
    elif mm:
        pay = {"payType": "monthly", "monthlySalary": float(mm.group(1).replace(",", ""))}

    shifts = []
    days = guess_days(text)
    for tm in TIME_RANGE_RE.finditer(text):
        h1, m1, mer1, h2, m2, mer2 = tm.groups()
        start = _to_24h(int(h1), int(m1 or 0), mer1 or mer2)
        end = _to_24h(int(h2), int(m2 or 0), mer2)
        if start != end:
            shifts.append({"recurrence": "weekly", "daysOfWeek": days or [1, 2, 3, 4, 5], "startTime": start, "endTime": end})
    if shifts and not days:
        notes.append("Working days were not mentioned; weekdays were assumed for the suggested shifts.")

    category = guess_category(text, title)
    return {
        "requiredSkills": skills[:15],
        "minExperienceMonths": exp_months,
        "minEducationLevel": education,
        "category": category["category"],
        "categoryScores": category["scores"],
        **pay,
        "suggestedShifts": shifts[:5],
        "notes": notes,
        "method": "keyword and pattern matching with the GigSync skill taxonomy (rule-based)",
    }
