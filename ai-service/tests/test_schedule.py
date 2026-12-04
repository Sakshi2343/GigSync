"""Conflict detection tests. 2026-12-07 is a Monday (dow 1)."""

from app.models.schemas import Commitment, TimeBlock
from app.services.schedule import availability_fit, check_shift, find_overlaps, weekly_hours
from app.utils.text import day_of_week

REF = "2026-12-01"


def weekly(days, start, end, **kw):
    return TimeBlock(recurrence="weekly", daysOfWeek=days, startTime=start, endTime=end, **kw)


def once(date, start, end, **kw):
    return TimeBlock(recurrence="once", date=date, startTime=start, endTime=end, **kw)


def commitment(block: TimeBlock, **kw):
    return Commitment(**block.model_dump(), **kw)


def test_day_of_week_convention_sunday_is_zero():
    assert day_of_week("2026-12-06") == 0  # Sunday
    assert day_of_week("2026-12-07") == 1  # Monday


def test_weekly_overlap_same_day():
    assert find_overlaps(weekly([1], "10:00", "12:00"), weekly([1, 3], "11:00", "13:00"), REF)


def test_touching_blocks_do_not_overlap():
    assert not find_overlaps(weekly([1], "10:00", "12:00"), weekly([1], "12:00", "14:00"), REF)


def test_different_days_do_not_overlap():
    assert not find_overlaps(weekly([1], "10:00", "12:00"), weekly([2], "10:00", "12:00"), REF)


def test_overnight_shift_clashes_with_early_class_next_day():
    shift = weekly([5], "22:00", "02:00")  # Friday night -> Saturday 02:00
    morning_class = weekly([6], "01:00", "03:00")  # Saturday
    overlaps = find_overlaps(shift, morning_class, REF)
    assert overlaps and overlaps[0].dow == 6


def test_class_clash_makes_weekly_shift_incompatible():
    shift = weekly([1, 3], "16:00", "20:00")
    lab = commitment(weekly([3], "15:00", "17:00"), title="Physics Lab", type="lab")
    result = check_shift(shift, [lab], REF)
    assert not result.compatible
    assert result.conflicts[0]["withTitle"] == "Physics Lab"
    assert "Wednesday" in result.conflicts[0]["when"]


def test_exam_only_blocks_one_date_of_weekly_shift():
    shift = weekly([1], "10:00", "14:00")
    exam = commitment(once("2026-12-07", "09:00", "12:00"), title="DBMS Exam", type="exam")
    result = check_shift(shift, [exam], REF)
    assert result.compatible
    assert result.blocked_dates == ["2026-12-07"]


def test_exam_clash_makes_one_off_shift_incompatible():
    shift = once("2026-12-07", "10:00", "14:00")
    exam = commitment(once("2026-12-07", "09:00", "12:00"), title="DBMS Exam", type="exam")
    assert not check_shift(shift, [exam], REF).compatible


def test_unavailable_period_is_hard_constraint_even_if_not_mandatory():
    shift = once("2026-12-12", "10:00", "14:00")
    trip = commitment(once("2026-12-11", "00:00", "23:59", endDate="2026-12-13"), title="Family trip", type="unavailable", mandatory=False)
    assert not check_shift(shift, [trip], REF).compatible


def test_optional_commitment_only_warns():
    shift = weekly([2], "18:00", "20:00")
    club = commitment(weekly([2], "19:00", "20:00"), title="Coding club", type="other", mandatory=False)
    result = check_shift(shift, [club], REF)
    assert result.compatible and result.warnings


def test_expired_class_is_ignored():
    shift = weekly([1], "10:00", "12:00")
    old = commitment(weekly([1], "10:00", "12:00", validUntil="2026-05-30"), title="Old semester", type="class")
    assert check_shift(shift, [old], REF).compatible


def test_same_job_commitments_are_ignored():
    shift = weekly([1], "10:00", "12:00")
    mine = commitment(weekly([1], "10:00", "12:00"), title="Cafe – Morning", type="shift", jobId="job1")
    assert check_shift(shift, [mine], REF, ignore_job_id="job1").compatible
    assert not check_shift(shift, [mine], REF, ignore_job_id="job2").compatible


def test_availability_fit_partial_and_none():
    shift = weekly([6], "10:00", "14:00")
    assert availability_fit(shift, [weekly([6], "09:00", "12:00")], REF) == 0.5
    assert availability_fit(shift, [], REF) is None
    # overlapping windows are merged, not double counted
    assert availability_fit(shift, [weekly([6], "09:00", "13:00"), weekly([6], "11:00", "15:00")], REF) == 1.0


def test_weekly_hours():
    assert weekly_hours(weekly([1, 3, 5], "18:00", "21:00")) == 9
    assert weekly_hours(weekly([5], "22:00", "02:00")) == 4
