/**
 * Schedule conflict engine (JavaScript side).
 *
 * The backend uses this to ENFORCE business rules that must work even if the
 * AI service is offline, e.g. "a student cannot accept a shift that overlaps
 * a mandatory class". The Python AI service has an equivalent implementation
 * used for scoring; both are covered by the same test cases.
 *
 * Idea: turn every block into simple "segments" that never cross midnight:
 *   weekly segment: { kind:'weekly', dow, start, end, validFrom, validUntil }
 *   dated segment:  { kind:'date', date, start, end }
 * (start/end are minutes since midnight). Two segments overlap when they are on
 * the same day and their time ranges intersect.
 */
const { toMinutes, fromMinutes, addDays, dayOfWeek, durationMinutes, today, DAY_NAMES } = require('../utils/time');

const MAX_EXPAND_DAYS = 62; // safety limit for long one-off ranges

/** Plain object with only the scheduling fields of a Mongoose document. */
function toBlock(doc) {
  return {
    recurrence: doc.recurrence,
    daysOfWeek: doc.daysOfWeek ? [...doc.daysOfWeek] : [],
    date: doc.date || null,
    endDate: doc.endDate || null,
    validFrom: doc.validFrom || null,
    validUntil: doc.validUntil || null,
    startTime: doc.startTime,
    endTime: doc.endTime,
  };
}

/** Split a block into same-day pieces (an overnight block becomes two pieces). */
function dayPieces(block) {
  const s = toMinutes(block.startTime);
  const e = toMinutes(block.endTime);
  if (e > s) return [{ offset: 0, start: s, end: e }];
  const pieces = [{ offset: 0, start: s, end: 1440 }];
  if (e > 0) pieces.push({ offset: 1, start: 0, end: e });
  return pieces;
}

function toSegments(block, fromDate = null) {
  const pieces = dayPieces(block);
  const segments = [];

  if (block.recurrence === 'weekly') {
    // Ignore weekly blocks that already ended before the reference date.
    if (fromDate && block.validUntil && block.validUntil < fromDate) return [];
    for (const day of block.daysOfWeek || []) {
      for (const p of pieces) {
        segments.push({
          kind: 'weekly',
          dow: (day + p.offset) % 7,
          start: p.start,
          end: p.end,
          validFrom: block.validFrom ? addDays(block.validFrom, p.offset) : null,
          validUntil: block.validUntil ? addDays(block.validUntil, p.offset) : null,
        });
      }
    }
    return segments;
  }

  if (!block.date) return [];
  const last = block.endDate && block.endDate >= block.date ? block.endDate : block.date;
  let date = block.date;
  for (let i = 0; i < MAX_EXPAND_DAYS && date <= last; i += 1) {
    for (const p of pieces) {
      const segDate = p.offset ? addDays(date, 1) : date;
      if (!fromDate || segDate >= fromDate) {
        segments.push({ kind: 'date', date: segDate, start: p.start, end: p.end });
      }
    }
    date = addDays(date, 1);
  }
  return segments;
}

/** Do two optional date ranges overlap? (null = unbounded) */
function dateRangesOverlap(aFrom, aUntil, bFrom, bUntil) {
  if (aUntil && bFrom && aUntil < bFrom) return false;
  if (bUntil && aFrom && bUntil < aFrom) return false;
  return true;
}

function dateWithin(date, from, until) {
  if (from && date < from) return false;
  if (until && date > until) return false;
  return true;
}

/** Overlap between two segments, or null. */
function segmentOverlap(a, b) {
  if (a.start >= b.end || b.start >= a.end) return null;
  const window = { start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) };

  if (a.kind === 'weekly' && b.kind === 'weekly') {
    if (a.dow !== b.dow || !dateRangesOverlap(a.validFrom, a.validUntil, b.validFrom, b.validUntil)) return null;
    return { ...window, recurring: true, dow: a.dow };
  }
  if (a.kind === 'date' && b.kind === 'date') {
    return a.date === b.date ? { ...window, recurring: false, date: a.date } : null;
  }
  const weekly = a.kind === 'weekly' ? a : b;
  const dated = a.kind === 'date' ? a : b;
  if (dayOfWeek(dated.date) !== weekly.dow || !dateWithin(dated.date, weekly.validFrom, weekly.validUntil)) return null;
  return { ...window, recurring: false, date: dated.date };
}

/** All overlaps between two blocks (empty array = no clash). */
function findOverlaps(blockA, blockB, fromDate = today()) {
  const segA = toSegments(blockA, fromDate);
  const segB = toSegments(blockB, fromDate);
  const overlaps = [];
  for (const a of segA) {
    for (const b of segB) {
      const o = segmentOverlap(a, b);
      if (o) overlaps.push(o);
    }
  }
  return overlaps;
}

function describeOverlap(o) {
  const when = o.recurring ? `every ${DAY_NAMES[o.dow]}` : `on ${o.date}`;
  return `${when} ${fromMinutes(o.start)}–${fromMinutes(o.end === 1440 ? 0 : o.end)}`;
}

/**
 * Check one shift against a student's commitments.
 *
 * commitments: [{ id, title, type, mandatory, block, jobId? }]
 *   type: class | lab | exam | other | unavailable | shift
 *
 * Rules (same as the AI service):
 *   - Hard commitment = mandatory academic entry, "unavailable" period or another accepted shift.
 *   - A recurring clash, or any clash for a one-off shift -> shift INCOMPATIBLE.
 *   - A weekly shift that only clashes on specific dates (e.g. an exam) stays compatible,
 *     but those dates are listed as blocked.
 *   - Clashes with non-mandatory entries are only warnings.
 */
function checkShift(shiftBlock, commitments, { fromDate = today(), ignoreJobId = null } = {}) {
  const conflicts = [];
  const blockedDates = new Set();
  const warnings = [];

  for (const c of commitments) {
    if (ignoreJobId && c.jobId && String(c.jobId) === String(ignoreJobId)) continue;
    const overlaps = findOverlaps(shiftBlock, c.block, fromDate);
    if (overlaps.length === 0) continue;

    const hard = c.mandatory !== false || c.type === 'unavailable' || c.type === 'shift';
    const label = `${c.title} (${c.type})`;

    if (!hard) {
      warnings.push(`Overlaps optional commitment ${label} ${describeOverlap(overlaps[0])}`);
      continue;
    }

    const recurringClash = overlaps.some((o) => o.recurring);
    if (shiftBlock.recurrence === 'once' || recurringClash) {
      conflicts.push({
        withId: c.id ? String(c.id) : undefined,
        withTitle: c.title,
        withType: c.type,
        when: describeOverlap(overlaps.find((o) => o.recurring) || overlaps[0]),
      });
    } else {
      overlaps.forEach((o) => blockedDates.add(o.date));
      warnings.push(`Clashes with ${label} on ${[...new Set(overlaps.map((o) => o.date))].join(', ')}`);
    }
  }

  return {
    compatible: conflicts.length === 0,
    conflicts,
    blockedDates: [...blockedDates].sort(),
    warnings,
  };
}

/** Expand blocks into concrete events for the 7 days starting at weekStart. */
function expandWeek(items, weekStart) {
  const events = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(weekStart, i);
    const dow = dayOfWeek(date);
    for (const item of items) {
      const b = item.block;
      let occurs = false;
      if (b.recurrence === 'weekly') {
        occurs = (b.daysOfWeek || []).includes(dow) && dateWithin(date, b.validFrom, b.validUntil);
      } else if (b.date) {
        const last = b.endDate && b.endDate >= b.date ? b.endDate : b.date;
        occurs = date >= b.date && date <= last;
      }
      if (occurs) {
        events.push({
          ...item.meta,
          date,
          dayOfWeek: dow,
          startTime: b.startTime,
          endTime: b.endTime,
          hours: Math.round((durationMinutes(b.startTime, b.endTime) / 60) * 100) / 100,
        });
      }
    }
  }
  return events;
}

/** Number of occurrences of a block inside [from, to] (inclusive dates). */
function countOccurrences(block, from, to) {
  let count = 0;
  let date = from;
  for (let i = 0; i < 400 && date <= to; i += 1) {
    if (block.recurrence === 'weekly') {
      if ((block.daysOfWeek || []).includes(dayOfWeek(date)) && dateWithin(date, block.validFrom, block.validUntil)) {
        count += 1;
      }
    } else if (block.date) {
      const last = block.endDate && block.endDate >= block.date ? block.endDate : block.date;
      if (date >= block.date && date <= last) count += 1;
    }
    date = addDays(date, 1);
  }
  return count;
}

module.exports = {
  toBlock,
  toSegments,
  findOverlaps,
  checkShift,
  expandWeek,
  countOccurrences,
  describeOverlap,
};
