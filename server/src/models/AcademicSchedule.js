const mongoose = require('mongoose');
const { SCHEDULE_TYPES } = require('../config/constants');
const { timeBlockFields, addTimeBlockValidation } = require('./timeBlock');

const academicScheduleSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, trim: true, required: true, maxlength: 120 },
    type: { type: String, enum: SCHEDULE_TYPES, default: 'class' },
    ...timeBlockFields,
    location: { type: String, trim: true, maxlength: 120 },
    // Mandatory commitments are HARD constraints: shifts may never overlap them.
    isMandatory: { type: Boolean, default: true },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

addTimeBlockValidation(academicScheduleSchema);

module.exports = mongoose.model('AcademicSchedule', academicScheduleSchema);
