"""
Resume parsing: turns raw resume text into structured profile data.

Pipeline:
  1. split text into lines and detect section headings (Education, Skills...)
  2. skills    -> skill_extractor (taxonomy + Skills section tokens)
  3. education -> degree keywords, institution keywords, years, CGPA
  4. experience-> date ranges ("Jun 2024 – Aug 2024", "2023 - Present") + title/organisation
  5. projects, certifications, contact details

Everything is heuristic (rule-based NLP). We only return what we actually find
– missing information is left empty, never invented – and the student reviews
and edits the result before it is saved.
"""

import re
from datetime import date
from typing import Dict, List, Optional, Tuple

from app.services.skill_extractor import extract_skills
from app.utils.text import normalise_whitespace, strip_bullet

SECTION_ALIASES: Dict[str, List[str]] = {
    "summary": ["summary", "professional summary", "objective", "career objective", "profile", "about me", "about"],
    "education": ["education", "academic background", "academics", "educational qualifications", "qualifications", "academic qualifications", "education details"],
    "experience": ["experience", "work experience", "professional experience", "employment", "employment history", "internships", "internship", "work history", "internship experience"],
    "skills": ["skills", "technical skills", "key skills", "core skills", "core competencies", "skill set", "skills & tools", "skills and tools", "technologies", "tools & technologies"],
    "projects": ["projects", "academic projects", "personal projects", "key projects"],
    "certifications": ["certifications", "certificates", "courses", "certifications & courses", "licenses & certifications", "training"],
    "achievements": ["achievements", "awards", "honors", "honours", "accomplishments"],
    "activities": ["extracurricular activities", "extra-curricular activities", "activities", "positions of responsibility", "volunteering", "volunteer experience"],
    "languages": ["languages", "languages known"],
    "interests": ["interests", "hobbies", "hobbies & interests"],
    "contact": ["contact", "contact details", "personal details", "personal information"],
}
_HEADING_LOOKUP = {alias: name for name, aliases in SECTION_ALIASES.items() for alias in aliases}

MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}
MONTH_RE = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
DATE_TOKEN = rf"(?:{MONTH_RE}\s*,?\s*\d{{4}}|\d{{1,2}}/\d{{4}}|\d{{4}})"
RANGE_RE = re.compile(
    rf"(?P<start>{DATE_TOKEN})\s*(?:-|–|—|to|till|until)\s*(?P<end>{DATE_TOKEN}|present|current|now|ongoing|date)",
    re.IGNORECASE,
)

DEGREES: List[Tuple[str, str, str]] = [
    # (regex, display name, education level)
    (r"\bph\.?\s?d\b|doctor of philosophy", "PhD", "doctorate"),
    (r"\bm\.?\s?tech\b|master of technology", "M.Tech", "master"),
    (r"\bm\.?\s?e\.?(?=\s|$|,)|master of engineering", "M.E.", "master"),
    (r"\bmca\b|master of computer applications", "MCA", "master"),
    (r"\bmba\b|master of business administration", "MBA", "master"),
    (r"\bm\.?\s?sc\b|master of science", "M.Sc", "master"),
    (r"\bm\.?\s?com\b|master of commerce", "M.Com", "master"),
    (r"\bm\.?\s?a\.(?=\s)|master of arts", "M.A.", "master"),
    (r"\bb\.?\s?tech\b|bachelor of technology", "B.Tech", "bachelor"),
    (r"\bb\.?\s?e\.(?=\s|,)|\bbe\s+in\b|bachelor of engineering", "B.E.", "bachelor"),
    (r"\bbca\b|bachelor of computer applications", "BCA", "bachelor"),
    (r"\bbba\b|bachelor of business administration", "BBA", "bachelor"),
    (r"\bb\.?\s?sc\b|bachelor of science", "B.Sc", "bachelor"),
    (r"\bb\.?\s?com\b|bachelor of commerce", "B.Com", "bachelor"),
    (r"\bb\.?\s?a\.(?=\s)|bachelor of arts", "B.A.", "bachelor"),
    (r"\bdiploma\b", "Diploma", "diploma"),
    (r"\b(?:12th|xii|class\s*12|hsc|higher secondary|senior secondary|intermediate)\b", "Class 12 (Higher Secondary)", "high_school"),
    (r"\b(?:10th|class\s*10|ssc|secondary school certificate|matriculation)\b", "Class 10 (Secondary)", "high_school"),
]
INSTITUTION_RE = re.compile(r"(university|college|institute|school|iit|nit|iiit|academy|vidyalaya|polytechnic)", re.IGNORECASE)
FIELD_RE = re.compile(r"\b(?:in|of)\s+([A-Z][A-Za-z&\s]{3,60}?)(?:\s*[,(|\-–]|\s+\d|$)")
YEAR_RE = re.compile(r"\b(19[89]\d|20[0-4]\d)\b")
SCORE_RE = re.compile(r"((?:cgpa|gpa|sgpa)\s*[:\-]?\s*\d{1,2}(?:\.\d{1,2})?(?:\s*/\s*10)?|\d{1,2}(?:\.\d{1,2})?\s*(?:cgpa|gpa)|\d{2}(?:\.\d{1,2})?\s*%)", re.IGNORECASE)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,11}\d")
LINK_RE = re.compile(r"(?:https?://)?(?:www\.)?(?:linkedin\.com/in/|github\.com/)[A-Za-z0-9_\-/]+", re.IGNORECASE)


def _heading_name(line: str) -> Optional[str]:
    cleaned = re.sub(r"[^a-z&\s-]", "", line.lower()).strip()
    cleaned = " ".join(cleaned.split())
    if not cleaned or len(cleaned) > 40 or len(line.strip()) > 45:
        return None
    return _HEADING_LOOKUP.get(cleaned)


def split_sections(lines: List[str]) -> Tuple[List[str], Dict[str, List[str]]]:
    """Returns (header lines before first section, {section: lines})."""
    header: List[str] = []
    sections: Dict[str, List[str]] = {}
    current: Optional[str] = None
    for line in lines:
        name = _heading_name(line)
        if name:
            current = name
            sections.setdefault(current, [])
            continue
        if current is None:
            header.append(line)
        else:
            sections[current].append(line)
    return header, sections


def _parse_date_token(token: str, is_end: bool = False) -> Optional[str]:
    t = token.strip().lower()
    if t in ("present", "current", "now", "ongoing", "date"):
        return None
    m = re.match(rf"({MONTH_RE})\s*,?\s*(\d{{4}})", t)
    if m:
        month = MONTHS.get(m.group(1)[:3])
        return f"{m.group(2)}-{month:02d}" if month else None
    m = re.match(r"(\d{1,2})/(\d{4})", t)
    if m and 1 <= int(m.group(1)) <= 12:
        return f"{m.group(2)}-{int(m.group(1)):02d}"
    m = re.match(r"(\d{4})", t)
    if m:
        return f"{m.group(1)}-{'12' if is_end else '01'}"
    return None


def parse_education(lines: List[str]) -> List[Dict]:
    entries: List[Dict] = []
    clean = [strip_bullet(l) for l in lines if l.strip()]
    for i, line in enumerate(clean):
        for pattern, name, level in DEGREES:
            if not re.search(pattern, line, re.IGNORECASE):
                continue
            entry: Dict = {"degree": name, "level": level, "raw": line[:200]}
            nearby = [line] + clean[i + 1 : i + 3]
            if i > 0 and not any(re.search(p, clean[i - 1], re.IGNORECASE) for p, _, _ in DEGREES):
                nearby.append(clean[i - 1])
            field_match = FIELD_RE.search(line)
            if field_match and level in ("bachelor", "master", "doctorate", "diploma"):
                field = field_match.group(1).strip()
                if not INSTITUTION_RE.search(field):
                    entry["field"] = field
            for candidate in nearby:
                if INSTITUTION_RE.search(candidate):
                    # keep the part of the line that names the institution
                    parts = [p.strip() for p in re.split(r"[|,–\-]{1}\s", candidate)]
                    inst = next((p for p in parts if INSTITUTION_RE.search(p)), candidate)
                    entry["institution"] = YEAR_RE.sub("", inst).strip(" ,-–()")[:160]
                    break
            # Years: from the degree line itself, otherwise from the line right after it.
            years = [int(y) for y in YEAR_RE.findall(line)]
            if not years and i + 1 < len(clean) and not any(re.search(p, clean[i + 1], re.IGNORECASE) for p, _, _ in DEGREES):
                years = [int(y) for y in YEAR_RE.findall(clean[i + 1])]
            if len(years) >= 2:
                entry["startYear"], entry["endYear"] = min(years[:2]), max(years[:2])
            elif len(years) == 1:
                entry["endYear"] = years[0]
            score = next((SCORE_RE.search(c).group(1) for c in nearby[:2] if SCORE_RE.search(c)), None)
            if score:
                entry["score"] = score.strip()
            entries.append(entry)
            break
    # de-duplicate same degree mentioned twice
    unique, seen = [], set()
    for e in entries:
        key = (e["degree"], e.get("institution"))
        if key not in seen:
            seen.add(key)
            unique.append(e)
    return unique


def _months_between(start: str, end: Optional[str]) -> int:
    sy, sm = (int(x) for x in start.split("-"))
    if end:
        ey, em = (int(x) for x in end.split("-"))
    else:
        today = date.today()
        ey, em = today.year, today.month
    return max(0, (ey - sy) * 12 + (em - sm) + 1)


def parse_experience(lines: List[str]) -> List[Dict]:
    entries: List[Dict] = []
    current: Optional[Dict] = None
    previous_plain: Optional[str] = None
    for raw in lines:
        if not raw.strip():
            continue
        is_bullet = strip_bullet(raw) != raw.strip()
        line = strip_bullet(raw)
        match = RANGE_RE.search(line)
        if match and not is_bullet:
            start = _parse_date_token(match.group("start"))
            end_token = match.group("end")
            end = _parse_date_token(end_token, is_end=True)
            header = normalise_whitespace((line[: match.start()] + " " + line[match.end() :]).strip(" |,–-()"))
            if not header and previous_plain:
                header = previous_plain
            parts = [p.strip() for p in re.split(r"\s+(?:at|@)\s+|\s*[|,–—]\s*|\s+-\s+", header) if p.strip()]
            current = {
                "title": parts[0][:120] if parts else "Experience",
                "raw": line[:200],
            }
            if len(parts) > 1:
                current["organization"] = parts[1][:160]
            if start:
                current["startDate"] = start
                current["current"] = end is None
                if end:
                    current["endDate"] = end
                current["months"] = _months_between(start, end)
            current["description"] = ""
            entries.append(current)
            previous_plain = None
        elif current is not None and (is_bullet or len(line) > 60):
            current["description"] = (current["description"] + " " + line).strip()[:1000]
        elif not is_bullet:
            # A plain line before a date line is usually "Title – Company".
            previous_plain = line
            if current is not None and len(line) <= 60 and "organization" not in current:
                current["organization"] = line[:160]
    for e in entries:
        if not e.get("description"):
            e.pop("description", None)
    return entries


def parse_projects(lines: List[str]) -> List[Dict]:
    projects: List[Dict] = []
    for raw in lines:
        if not raw.strip():
            continue
        is_bullet = strip_bullet(raw) != raw.strip()
        line = strip_bullet(raw)
        if not is_bullet and len(line) <= 90 and (not projects or projects[-1].get("description")):
            name = re.split(r"\s+[|–—-]\s+|:\s", line)[0].strip()
            projects.append({"name": name[:120], "description": ""})
        elif projects:
            projects[-1]["description"] = (projects[-1]["description"] + " " + line).strip()[:1000]
        else:
            projects.append({"name": line[:120], "description": ""})
    for p in projects:
        if not p["description"]:
            p.pop("description")
    return projects[:15]


def parse_list(lines: List[str], max_items: int = 20) -> List[str]:
    items = [strip_bullet(l) for l in lines if strip_bullet(l)]
    return [i[:160] for i in items][:max_items]


def _guess_name(header: List[str]) -> Optional[str]:
    for line in header[:3]:
        candidate = line.strip()
        if re.fullmatch(r"[A-Za-z][A-Za-z.'\- ]{2,40}", candidate) and 2 <= len(candidate.split()) <= 4:
            return candidate.title() if candidate.isupper() else candidate
    return None


def parse_resume_text(text: str) -> Dict:
    lines = [normalise_whitespace(l) for l in text.splitlines()]
    lines = [l for l in lines if l]
    header, sections = split_sections(lines)
    warnings: List[str] = []

    skills = extract_skills(text, sections.get("skills"))

    edu_lines = sections.get("education") or lines  # fall back to whole text
    education = parse_education(edu_lines)

    experience = parse_experience(sections.get("experience", []))
    projects = parse_projects(sections.get("projects", []))
    certifications = parse_list(sections.get("certifications", []))

    email = EMAIL_RE.search(text)
    phone = next((p for p in PHONE_RE.findall(text) if len(re.sub(r"\D", "", p)) >= 10), None)
    links = sorted({l.rstrip("/.,") for l in LINK_RE.findall(text)})

    summary_lines = sections.get("summary", [])
    summary = " ".join(strip_bullet(l) for l in summary_lines)[:600] or None

    if not sections:
        warnings.append("No standard section headings (Education, Skills, Experience…) were detected; results may be incomplete.")
    if not skills:
        warnings.append("No skills were recognised. Please add your skills manually.")
    if "experience" not in sections:
        warnings.append("No work experience section found. Add internships or part-time jobs manually if you have any.")

    return {
        "name": _guess_name(header),
        "contact": {
            "email": email.group(0) if email else None,
            "phone": phone.strip() if phone else None,
            "links": links,
        },
        "summary": summary,
        "skills": skills,
        "education": education,
        "experience": experience,
        "totalExperienceMonths": sum(e.get("months", 0) for e in experience),
        "projects": projects,
        "certifications": certifications,
        "sectionsFound": sorted(sections.keys()),
        "textLength": len(text),
        "warnings": warnings,
        "method": "pypdf text extraction + section detection + regex/keyword rules + skill taxonomy (rule-based NLP, no trained model)",
    }
