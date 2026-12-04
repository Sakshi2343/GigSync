/**
 * Earnings estimates.
 *
 *   Expected earnings = total working hours × hourly wage
 *
 * Hours come from the student's ACCEPTED shifts. For monthly-salary jobs we
 * convert to an effective hourly wage using the job's typical weekly hours.
 * Shift dates that clash with a mandatory class/exam or an "unavailable" block
 * (e.g. an exam on one Friday of a weekly shift) are left out of the totals,
 * because the student would not be able to work them.
 * These are estimates only – GigSync does not process payments or payroll.
 */
const Shift = require('../models/Shift');
const StudentProfile = require('../models/StudentProfile');
const AcademicSchedule = require('../models/AcademicSchedule');
const Availability = require('../models/Availability');
const { countOccurrences, checkShift, toBlock } = require('./scheduleService');
const { effectiveHourlyWage, shiftWeeklyHours, commitmentsFor } = require('./matchingService');
const { today, startOfWeek, addDays, durationMinutes } = require('../utils/time');

const WEEKS_PER_MONTH = 52 / 12; // ≈ 4.33
const round2 = (n) => Math.round(n * 100) / 100;

function estimate({ hourlyWage, hoursPerWeek }) {
  const weekly = hourlyWage * hoursPerWeek;
  return {
    hourlyWage,
    hoursPerWeek,
    weeklyEarnings: round2(weekly),
    monthlyEarnings: round2(weekly * WEEKS_PER_MONTH),
    formula: 'earnings = hours × hourly wage; monthly = weekly × 52 / 12',
  };
}

function monthRange(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
}

async function summary(userId, { weeksAhead = 8 } = {}) {
  const [shifts, profile, academic, availability] = await Promise.all([
    Shift.find({ assignedStudents: userId, isActive: true })
      .populate({ path: 'job', select: 'title payType hourlyWage monthlySalary currency company', populate: { path: 'company', select: 'companyName' } })
      .lean(),
    StudentProfile.findOne({ user: userId }).select('maxHoursPerWeek').lean(),
    AcademicSchedule.find({ student: userId }).lean(),
    Availability.find({ student: userId, kind: 'unavailable' }).lean(),
  ]);

  const now = today();
  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 6);
  const month = monthRange(now);

  // Dates on which each shift clashes with a hard commitment (exam days etc.).
  const commitments = commitmentsFor({ academic, availability }).map((c) => ({ ...c, block: c }));
  const blocked = new Map(
    shifts.map((s) => [String(s._id), checkShift(toBlock(s), commitments, { fromDate: weekStart }).blockedDates])
  );
  const hoursOf = (s, from, to) => {
    const skipped = (blocked.get(String(s._id)) || []).filter((d) => d >= from && d <= to).length;
    return Math.max(0, countOccurrences(s, from, to) - skipped) * (durationMinutes(s.startTime, s.endTime) / 60);
  };

  // Group shifts by job so monthly salaries can be converted per job.
  const byJob = new Map();
  shifts.forEach((s) => {
    if (!s.job) return;
    const key = String(s.job._id);
    if (!byJob.has(key)) byJob.set(key, { job: s.job, shifts: [] });
    byJob.get(key).shifts.push(s);
  });

  const jobs = [...byJob.values()].map(({ job, shifts: jobShifts }) => {
    const rate = effectiveHourlyWage(job, jobShifts) || 0;
    const hoursIn = (from, to) => jobShifts.reduce((sum, s) => sum + hoursOf(s, from, to), 0);
    const weekHours = hoursIn(weekStart, weekEnd);
    const monthHours = hoursIn(month.from, month.to);
    const typicalWeeklyHours = jobShifts.reduce((sum, s) => sum + (s.recurrence === 'weekly' ? shiftWeeklyHours(s) : 0), 0);
    return {
      jobId: String(job._id),
      title: job.title,
      companyName: job.company?.companyName,
      payType: job.payType,
      hourlyRate: round2(rate),
      rateIsEstimated: job.payType === 'monthly',
      shiftCount: jobShifts.length,
      typicalWeeklyHours: round2(typicalWeeklyHours),
      weekHours: round2(weekHours),
      weekEarnings: round2(weekHours * rate),
      monthHours: round2(monthHours),
      monthEarnings: round2(monthHours * rate),
    };
  });

  const weeks = [];
  for (let i = 0; i < weeksAhead; i += 1) {
    const from = addDays(weekStart, i * 7);
    const to = addDays(from, 6);
    let hours = 0;
    let earnings = 0;
    [...byJob.values()].forEach(({ job, shifts: jobShifts }) => {
      const rate = effectiveHourlyWage(job, jobShifts) || 0;
      jobShifts.forEach((s) => {
        const h = hoursOf(s, from, to);
        hours += h;
        earnings += h * rate;
      });
    });
    weeks.push({ weekStart: from, hours: round2(hours), earnings: round2(earnings) });
  }

  const sum = (key) => round2(jobs.reduce((s, j) => s + j[key], 0));
  const typicalWeeklyHours = sum('typicalWeeklyHours');
  const typicalWeeklyEarnings = round2(jobs.reduce((s, j) => s + j.typicalWeeklyHours * j.hourlyRate, 0));
  const maxHours = profile?.maxHoursPerWeek || null;

  return {
    currency: shifts[0]?.job?.currency || 'INR',
    thisWeek: { from: weekStart, to: weekEnd, hours: sum('weekHours'), earnings: sum('weekEarnings') },
    thisMonth: { from: month.from, to: month.to, hours: sum('monthHours'), earnings: sum('monthEarnings') },
    typical: {
      weeklyHours: typicalWeeklyHours,
      weeklyEarnings: typicalWeeklyEarnings,
      monthlyEarnings: round2(typicalWeeklyEarnings * WEEKS_PER_MONTH),
    },
    maxHoursPerWeek: maxHours,
    overWeeklyLimit: maxHours ? sum('weekHours') > maxHours : false,
    byJob: jobs,
    weeks,
    skippedDates: [...new Set([...blocked.values()].flat())].sort(),
    note: 'Estimates based on accepted shifts, leaving out dates that clash with an exam or other mandatory commitment. Actual pay depends on hours worked and your employer.',
  };
}

module.exports = { estimate, summary, WEEKS_PER_MONTH };
