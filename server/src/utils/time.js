/**
 * Small date/time helpers.
 *
 * Convention used across GigSync (backend, AI service and frontend):
 *   - times are local wall-clock strings "HH:mm" (24h)
 *   - dates are "YYYY-MM-DD" strings
 *   - day of week: 0 = Sunday ... 6 = Saturday (same as JavaScript's Date#getDay)
 * Working with plain strings avoids time-zone surprises for timetable data.
 */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function fromMinutes(total) {
  const t = ((total % 1440) + 1440) % 1440;
  const h = String(Math.floor(t / 60)).padStart(2, '0');
  const m = String(t % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/** Duration of a block in minutes. End <= start means the block crosses midnight. */
function durationMinutes(startTime, endTime) {
  const s = toMinutes(startTime);
  const e = toMinutes(endTime);
  return e > s ? e - s : 1440 - s + e;
}

/** Parse "YYYY-MM-DD" as a UTC date (so day arithmetic is not affected by DST). */
function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(str, days) {
  const d = parseDate(str);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDate(d);
}

function dayOfWeek(str) {
  return parseDate(str).getUTCDay();
}

/** Today's date as "YYYY-MM-DD" in the server's local time zone. */
function today() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Monday of the week that contains the given date. */
function startOfWeek(str) {
  const dow = dayOfWeek(str);
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(str, diff);
}

function isValidDateString(str) {
  if (typeof str !== 'string' || !DATE_RE.test(str)) return false;
  const d = parseDate(str);
  return formatDate(d) === str;
}

module.exports = {
  TIME_RE,
  DATE_RE,
  DAY_NAMES,
  toMinutes,
  fromMinutes,
  durationMinutes,
  parseDate,
  formatDate,
  addDays,
  dayOfWeek,
  today,
  startOfWeek,
  isValidDateString,
};
