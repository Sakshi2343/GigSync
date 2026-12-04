/**
 * Cached recommendation results for a student.
 * Computing recommendations calls the AI service and (optionally) Google Maps,
 * so we keep the latest result for a short time. The TTL index makes MongoDB
 * delete expired documents automatically. The cache is also cleared whenever
 * the student's profile/schedule changes or jobs are created/edited.
 */
const mongoose = require('mongoose');

const resultSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    score: Number,
    breakdown: mongoose.Schema.Types.Mixed,
    matchedSkills: [String],
    missingSkills: [String],
    explanation: [String],
    shifts: mongoose.Schema.Types.Mixed, // per-shift compatibility
    distanceKm: Number,
    travelMinutes: Number,
    travelSource: String,
  },
  { _id: false }
);

const recommendationSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    results: { type: [resultSchema], default: [] },
    excluded: { type: [mongoose.Schema.Types.Mixed], default: [] },
    weights: mongoose.Schema.Types.Mixed,
    engine: String,
    generatedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: false }
);

recommendationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Recommendation', recommendationSchema);
