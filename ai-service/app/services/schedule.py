"""
Shift compatibility / conflict detection (Python side).

Same rules as server/src/services/scheduleService.js:
  * Every block becomes "segments" that never cross midnight:
      weekly segment: (dow, start, end, valid_from, valid_until)
      dated segment:  (date, start, end)
  * Two segments clash if they are on the same day and their minutes overlap.
  * HARD commitments: mandatory classes/labs/exams, "unavailable" periods,
    and other accepted shifts. SOFT: non-mandatory entries (warnings only).
  * A recurring clash, or any clash of a one-off shift => INCOMPATIBLE.
  * A weekly shift that clashes only on specific dates (e.g. an exam) stays
    compatible, but those dates are reported as blocked.

Day of week convention: 0 = Sunday ... 6 = Saturday.
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Tuple

from app.models.schemas import Commitment, TimeBlock
from app.utils.text import DAY_NAMES, add_days, day_of_week, from_minutes, overlap, to_minutes

MAX_EXPAND_DAYS = 62


@dataclass
class Segment:
    kind: str  # "weekly" | "date"
    start: int
    end: int
    dow: Optional[int] = None
    date: Optional[str] = None
    valid_from: Optional[str] = None
    valid_until: Optional[str] = None


@dataclass
class Overlap:
    start: int
    end: int
    recurring: bool
    dow: Optional[int] = None
    date: Optional[str] = None

    def describe(self) -> str:
        when = f"every {DAY_NAMES[self.dow]}" if self.recurring else f"on {self.date}"
        return f"{when} {from_minutes(self.start)}–{from_minutes(self.end)}"


@dataclass
class ShiftCheck:
    compatible: bool
    conflicts: List[Dict] = field(default_factory=list)
    blocked_dates: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


def _day_pieces(block: TimeBlock) -> List[Tuple[int, int, int]]:
    """(day offset, start, end) pieces; overnight blocks are split at midnight."""
    s, e = to_minutes(block.startTime), to_minutes(block.endTime)
    if e > s:
        return [(0, s, e)]
    pieces = [(0, s, 1440)]
    if e > 0:
        pieces.append((1, 0, e))
    return pieces


def to_segments(block: TimeBlock, from_date: Optional[str] = None) -> List[Segment]:
    pieces = _day_pieces(block)
    segments: List[Segment] = []
    if block.recurrence == "weekly":
        if from_date and block.validUntil and block.validUntil < from_date:
            return []
        for day in block.daysOfWeek:
            for offset, s, e in pieces:
                segments.append(
                    Segment(
                        kind="weekly",
                        dow=(day + offset) % 7,
                        start=s,
                        end=e,
                        valid_from=add_days(block.validFrom, offset) if block.validFrom else None,
                        valid_until=add_days(block.validUntil, offset) if block.validUntil else None,
                    )
                )
        return segments

    if not block.date:
        return []
    last = block.endDate if block.endDate and block.endDate >= block.date else block.date
    current = block.date
    for _ in range(MAX_EXPAND_DAYS):
        if current > last:
            break
        for offset, s, e in pieces:
            seg_date = add_days(current, 1) if offset else current
            if not from_date or seg_date >= from_date:
                segments.append(Segment(kind="date", date=seg_date, start=s, end=e))
        current = add_days(current, 1)
    return segments


def _ranges_overlap(a_from, a_until, b_from, b_until) -> bool:
    if a_until and b_from and a_until < b_from:
        return False
    if b_until and a_from and b_until < a_from:
        return False
    return True


def _within(date: str, start: Optional[str], end: Optional[str]) -> bool:
    return (not start or date >= start) and (not end or date <= end)


def segment_overlap(a: Segment, b: Segment) -> Optional[Overlap]:
    if overlap((a.start, a.end), (b.start, b.end)) == 0:
        return None
    window = (max(a.start, b.start), min(a.end, b.end))
    if a.kind == "weekly" and b.kind == "weekly":
        if a.dow != b.dow or not _ranges_overlap(a.valid_from, a.valid_until, b.valid_from, b.valid_until):
            return None
        return Overlap(*window, recurring=True, dow=a.dow)
    if a.kind == "date" and b.kind == "date":
        return Overlap(*window, recurring=False, date=a.date) if a.date == b.date else None
    weekly, dated = (a, b) if a.kind == "weekly" else (b, a)
    if day_of_week(dated.date) != weekly.dow or not _within(dated.date, weekly.valid_from, weekly.valid_until):
        return None
    return Overlap(*window, recurring=False, date=dated.date)


def find_overlaps(a: TimeBlock, b: TimeBlock, from_date: Optional[str] = None) -> List[Overlap]:
    sa, sb = to_segments(a, from_date), to_segments(b, from_date)
    found = []
    for x in sa:
        for y in sb:
            o = segment_overlap(x, y)
            if o:
                found.append(o)
    return found


def is_hard(c: Commitment) -> bool:
    return c.mandatory or c.type in ("unavailable", "shift")


def check_shift(
    shift: TimeBlock,
    commitments: Sequence[Commitment],
    from_date: Optional[str] = None,
    ignore_job_id: Optional[str] = None,
) -> ShiftCheck:
    result = ShiftCheck(compatible=True)
    blocked = set()
    for c in commitments:
        if ignore_job_id and c.jobId and c.jobId == ignore_job_id:
            continue
        overlaps = find_overlaps(shift, c, from_date)
        if not overlaps:
            continue
        label = f"{c.title} ({c.type})"
        if not is_hard(c):
            result.warnings.append(f"Overlaps optional commitment {label} {overlaps[0].describe()}")
            continue
        recurring = [o for o in overlaps if o.recurring]
        if shift.recurrence == "once" or recurring:
            o = (recurring or overlaps)[0]
            result.conflicts.append({"withId": c.id, "withTitle": c.title, "withType": c.type, "when": o.describe()})
        else:
            dates = sorted({o.date for o in overlaps})
            blocked.update(dates)
            result.warnings.append(f"Clashes with {label} on {', '.join(dates)}")
    result.compatible = not result.conflicts
    result.blocked_dates = sorted(blocked)
    return result


def _merge(intervals: List[Tuple[int, int]]) -> List[Tuple[int, int]]:
    merged: List[Tuple[int, int]] = []
    for s, e in sorted(intervals):
        if merged and s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    return merged


def availability_fit(shift: TimeBlock, windows: Sequence[TimeBlock], from_date: Optional[str] = None) -> Optional[float]:
    """
    Share (0..1) of the shift's time that lies inside the student's declared
    available windows. None if the student has not declared any windows.
    """
    if not windows:
        return None
    shift_segments = to_segments(shift, from_date)
    total = sum(s.end - s.start for s in shift_segments)
    if total == 0:
        return None
    window_segments = [seg for w in windows for seg in to_segments(w, from_date)]
    covered = 0
    for s in shift_segments:
        ranges = []
        for w in window_segments:
            o = segment_overlap(s, w)
            if o:
                ranges.append((o.start, o.end))
        covered += sum(e - st for st, e in _merge(ranges))
    return round(min(1.0, covered / total), 4)


def weekly_hours(block: TimeBlock) -> float:
    s, e = to_minutes(block.startTime), to_minutes(block.endTime)
    minutes = e - s if e > s else 1440 - s + e
    hours = minutes / 60
    return round(hours * len(block.daysOfWeek), 2) if block.recurrence == "weekly" else round(hours, 2)
