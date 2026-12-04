/**
 * Availability entries:
 *   kind "available"   -> windows when the student WANTS to work (soft preference)
 *   kind "unavailable" -> periods the student CANNOT work (hard constraint, e.g. trip, family event)
 */
const mongoose = require('mongoose');
const { timeBlockFields, addTimeBlockValidation } = require('./timeBlock');

const availabilitySchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['available', 'unavailable'], default: 'available' },
    ...timeBlockFields,
    note: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: true }
);

addTimeBlockValidation(availabilitySchema);

module.exports = mongoose.model('Availability', availabilitySchema);
