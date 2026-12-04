"""
Skill extraction.

Two complementary techniques:
  1. Dictionary (taxonomy) matching over the whole text, using regular
     expressions with custom word boundaries so "c++", "node.js" and "ui/ux"
     are matched correctly.
  2. Tokens from an explicit "Skills" section, split on commas/bullets. Known
     tokens are normalised; unknown but skill-like tokens are kept (marked
     known=False) so the student can review them.
"""

import re
from functools import lru_cache
from typing import Dict, Iterable, List, Optional, Pattern, Tuple

from app.utils.skills_taxonomy import ALIAS_TO_CANONICAL, CANONICAL_TO_GROUP, STRICT, canonical

# Words that often appear in skills sections but are not skills.
NOISE = {
    "skills", "technical skills", "soft skills", "languages", "tools", "technologies", "others", "other",
    "frameworks", "libraries", "databases", "and", "etc", "basic", "intermediate", "advanced", "proficient",
    "familiar", "knowledge", "good", "excellent", "strong", "working knowledge", "beginner", "expert",
}

SPLIT_RE = re.compile(r"[,;|•·▪●►•/\n]|\s{2,}|\s-\s")
LABEL_RE = re.compile(r"^[A-Za-z &]{2,30}:\s*")


@lru_cache(maxsize=1)
def _patterns() -> List[Tuple[str, Pattern]]:
    """One compiled regex per (non-strict) alias, longest aliases first."""
    items = []
    for alias, canon in ALIAS_TO_CANONICAL.items():
        if alias in STRICT:  # ambiguous words are only trusted inside a Skills section
            continue
        escaped = re.escape(alias).replace(r"\ ", r"[\s\-]+")
        pattern = re.compile(rf"(?<![a-z0-9+#.]){escaped}(?![a-z0-9+#]|\.[a-z])", re.IGNORECASE)
        items.append((canon, pattern))
    items.sort(key=lambda x: -len(x[1].pattern))
    return items


def extract_from_text(text: str) -> List[str]:
    """Canonical skills mentioned anywhere in free text, in order of first appearance."""
    lowered = text.lower()
    found: Dict[str, int] = {}
    for canon, pattern in _patterns():
        m = pattern.search(lowered)
        if m and (canon not in found or m.start() < found[canon]):
            found[canon] = m.start()
    return [s for s, _ in sorted(found.items(), key=lambda x: x[1])]


def _looks_like_skill(token: str) -> bool:
    words = token.split()
    return (
        1 <= len(words) <= 4
        and 2 <= len(token) <= 40
        and token.lower() not in NOISE
        and re.search(r"[a-zA-Z]", token) is not None
        and not re.search(r"\d{4}", token)  # years -> probably not a skill
    )


def extract_from_skills_section(lines: Iterable[str]) -> List[Tuple[str, bool]]:
    """(skill, known) pairs from the lines of a Skills section."""
    results: List[Tuple[str, bool]] = []
    seen = set()
    for raw in lines:
        line = LABEL_RE.sub("", raw.strip())  # "Languages: Python, Java" -> "Python, Java"
        for token in SPLIT_RE.split(line):
            token = token.strip(" .:()[]-*\t")
            if not token:
                continue
            canon = canonical(token)
            # Known skills are always accepted (even 1-letter ones like "C" or "R").
            if canon not in CANONICAL_TO_GROUP and not _looks_like_skill(token):
                continue
            if canon in seen:
                continue
            seen.add(canon)
            results.append((canon, canon in CANONICAL_TO_GROUP))
    return results


def extract_skills(text: str, skills_section: Optional[List[str]] = None) -> List[Dict]:
    """Combined result: [{name, known, source}] without duplicates."""
    out: List[Dict] = []
    seen = set()
    for name, known in extract_from_skills_section(skills_section or []):
        seen.add(name)
        out.append({"name": name, "known": known, "source": "skills_section"})
    for name in extract_from_text(text):
        if name not in seen:
            seen.add(name)
            out.append({"name": name, "known": True, "source": "text"})
    return out


def normalise_list(skills: Iterable[str]) -> List[str]:
    """Canonicalise a list of skills typed by users (keeps unknown skills)."""
    seen, out = set(), []
    for s in skills:
        c = canonical(s)
        if c and c not in seen:
            seen.add(c)
            out.append(c)
    return out
