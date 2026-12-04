/**
 * Shared "time block" fields used by Shift, AcademicSchedule and Availability.
 *
 * A block is either:
 *   - weekly: repeats on daysOfWeek (0=Sun..6=Sat) between optional validFrom/validUntil dates
 *   - once:   happens on `date` (and every day until `endDate`, if given)
 * startTime/endTime are "HH:mm". If endTime <= startTime the block runs past
 * midnight (e.g. 22:00–02:00), which matters for late restaurant shifts.
 */
const { TIME_RE, isValidDateString } = require('../utils/time');

const dateString = {
  type: String,
  validate: {
    validator: (v) => v == null || v === '' || isValidDateString(v),
    message: 'must be a date in YYYY-MM-DD format',
  },
};

const timeBlockFields = {
  recurrence: { type: String, enum: ['weekly', 'once'], required: true, default: 'weekly' },
  daysOfWeek: {
    type: [{ type: Number, min: 0, max: 6 }],
    default: undefined,
  },
  date: dateString,
  endDate: dateString,
  validFrom: dateString,
  validUntil: dateString,
  startTime: { type: String, required: true, match: [TIME_RE, 'must be HH:mm'] },
  endTime: { type: String, required: true, match: [TIME_RE, 'must be HH:mm'] },
};

/** Schema-level checks that depend on more than one field. */
function addTimeBlockValidation(schema) {
  schema.pre('validate', function checkBlock() {
    if (this.startTime && this.endTime && this.startTime === this.endTime) {
      this.invalidate('endTime', 'End time must be different from start time');
    }
    if (this.recurrence === 'weekly') {
      if (!this.daysOfWeek || this.daysOfWeek.length === 0) {
        this.invalidate('daysOfWeek', 'Choose at least one day for a weekly entry');
      } else {
        this.daysOfWeek = [...new Set(this.daysOfWeek)].sort((a, b) => a - b);
      }
      if (this.validFrom && this.validUntil && this.validUntil < this.validFrom) {
        this.invalidate('validUntil', 'validUntil must be on or after validFrom');
      }
    } else if (this.recurrence === 'once') {
      if (!this.date) this.invalidate('date', 'A date is required for a one-off entry');
      if (this.endDate && this.date && this.endDate < this.date) {
        this.invalidate('endDate', 'endDate must be on or after date');
      }
    }
  });
}

module.exports = { timeBlockFields, addTimeBlockValidation };
