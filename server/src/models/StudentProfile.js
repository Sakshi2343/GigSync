const mongoose = require('mongoose');
const { JOB_CATEGORIES, EDUCATION_LEVELS } = require('../config/constants');
const { locationSchema } = require('./location');

// Small lists owned by the profile are EMBEDDED (they are always read together
// with the profile and never queried on their own).
const educationSchema = new mongoose.Schema(
  {
    degree: { type: String, trim: true, maxlength: 120, required: true },
    field: { type: String, trim: true, maxlength: 120 },
    institution: { type: String, trim: true, maxlength: 160 },
    level: { type: String, enum: EDUCATION_LEVELS, default: 'bachelor' },
    startYear: { type: Number, min: 1950, max: 2100 },
    endYear: { type: Number, min: 1950, max: 2100 },
  },
  { _id: true }
);

const experienceSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, maxlength: 120, required: true },
    organization: { type: String, trim: true, maxlength: 160 },
    startDate: { type: String, match: /^\d{4}-\d{2}$/ }, // YYYY-MM
    endDate: { type: String, match: /^\d{4}-\d{2}$/ },
    current: { type: Boolean, default: false },
    description: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: true }
);

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 120, required: true },
    description: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: true }
);

const studentProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    headline: { type: String, trim: true, maxlength: 140 },
    bio: { type: String, trim: true, maxlength: 1500 },
    phone: { type: String, trim: true, maxlength: 20 },
    college: { type: String, trim: true, maxlength: 160 },

    // Skills are stored lower-case so matching is case-insensitive.
    skills: { type: [{ type: String, trim: true, lowercase: true, maxlength: 60 }], default: [] },
    education: { type: [educationSchema], default: [] },
    experience: { type: [experienceSchema], default: [] },
    certifications: { type: [{ type: String, trim: true, maxlength: 160 }], default: [] },
    projects: { type: [projectSchema], default: [] },

    // Preferences used by the recommendation engine
    preferredCategories: { type: [{ type: String, enum: JOB_CATEGORIES }], default: [] },
    preferredLocations: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    location: { type: locationSchema, default: () => ({}) },
    maxTravelDistanceKm: { type: Number, min: 1, max: 200, default: 10 },
    expectedHourlyRate: { type: Number, min: 0, max: 100000 },
    expectedMonthlyEarnings: { type: Number, min: 0, max: 10000000 },
    maxHoursPerWeek: { type: Number, min: 1, max: 60, default: 20 },

    // Privacy: students can hide themselves from employer candidate search.
    visibleToEmployers: { type: Boolean, default: true },

    resume: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume' },
  },
  { timestamps: true }
);

studentProfileSchema.index({ 'location.geo': '2dsphere' });
studentProfileSchema.index({ skills: 1 });

/** Total months of experience across all entries (used for matching). */
studentProfileSchema.methods.experienceMonths = function experienceMonths() {
  const now = new Date();
  const nowStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return this.experience.reduce((sum, e) => {
    if (!e.startDate) return sum;
    const end = e.current || !e.endDate ? nowStr : e.endDate;
    const [sy, sm] = e.startDate.split('-').map(Number);
    const [ey, em] = end.split('-').map(Number);
    const months = (ey - sy) * 12 + (em - sm) + 1;
    return sum + Math.max(0, months);
  }, 0);
};

/** Highest education level the student has listed. */
studentProfileSchema.methods.highestEducationLevel = function highestEducationLevel() {
  return this.education.reduce((best, e) => {
    return EDUCATION_LEVELS.indexOf(e.level) > EDUCATION_LEVELS.indexOf(best) ? e.level : best;
  }, 'none');
};

module.exports = mongoose.model('StudentProfile', studentProfileSchema);
