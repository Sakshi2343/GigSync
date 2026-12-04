/**
 * A shift belongs to a job. It is a separate collection (not embedded in Job)
 * because shifts are also queried on their own: a student's calendar needs
 * "all shifts I am assigned to" across many jobs.
 */
const mongoose = require('mongoose');
const { timeBlockFields, addTimeBlockValidation } = require('./timeBlock');
const { durationMinutes } = require('../utils/time');

const shiftSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
    employer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, trim: true, maxlength: 80, default: 'Shift' },
    ...timeBlockFields,
    capacity: { type: Number, min: 1, max: 500, default: 1 },
    assignedStudents: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

addTimeBlockValidation(shiftSchema);
shiftSchema.index({ assignedStudents: 1 });

shiftSchema.virtual('hoursPerOccurrence').get(function hours() {
  if (!this.startTime || !this.endTime) return 0;
  return Math.round((durationMinutes(this.startTime, this.endTime) / 60) * 100) / 100;
});

shiftSchema.virtual('spotsLeft').get(function spotsLeft() {
  return Math.max(0, (this.capacity || 0) - (this.assignedStudents?.length || 0));
});

module.exports = mongoose.model('Shift', shiftSchema);
