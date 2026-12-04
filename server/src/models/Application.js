const mongoose = require('mongoose');
const { APPLICATION_STATUSES } = require('../config/constants');

const statusEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: APPLICATION_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 500 },
    by: { type: String, enum: ['student', 'employer', 'system'] },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Stored to make "all applications for my jobs" a single indexed query.
    employer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    requestedShifts: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Shift' }], default: [] },
    offeredShifts: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Shift' }], default: [] },
    coverLetter: { type: String, trim: true, maxlength: 2000 },

    status: { type: String, enum: APPLICATION_STATUSES, default: 'applied', index: true },
    statusHistory: { type: [statusEventSchema], default: [] },

    // Score snapshot when the student applied (null if the AI service was unavailable).
    matchScore: { type: Number, min: 0, max: 100, default: null },
  },
  { timestamps: true }
);

// A student can apply to a job only once.
applicationSchema.index({ job: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('Application', applicationSchema);
