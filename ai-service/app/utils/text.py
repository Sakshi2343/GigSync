"""Text helpers shared by the NLP modules."""

import re
from datetime import date, timedelta
from typing import Tuple

BULLET_RE = re.compile(r"^[\s•●▪‣⁃∙\-\*•·▪►➢✓–]+")


def normalise_whitespace(text: str) -> str:
    return re.sub(r"[ \t ]+", " ", text).strip()


def strip_bullet(line: str) -> str:
    return BULLET_RE.sub("", line).strip()


def to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def from_minutes(total: int) -> str:
    total %= 1440
    return f"{total // 60:02d}:{total % 60:02d}"


def parse_date(s: str) -> date:
    y, m, d = (int(x) for x in s.split("-"))
    return date(y, m, d)


def add_days(s: str, days: int) -> str:
    return (parse_date(s) + timedelta(days=days)).isoformat()


def day_of_week(s: str) -> int:
    """0 = Sunday ... 6 = Saturday (same convention as JavaScript and the backend)."""
    return (parse_date(s).weekday() + 1) % 7


def duration_minutes(start: str, end: str) -> int:
    s, e = to_minutes(start), to_minutes(end)
    return e - s if e > s else 1440 - s + e


DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def overlap(a: Tuple[int, int], b: Tuple[int, int]) -> int:
    """Length of overlap between two [start, end) minute ranges."""
    return max(0, min(a[1], b[1]) - max(a[0], b[0]))
