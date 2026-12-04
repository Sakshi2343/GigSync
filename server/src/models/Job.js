const mongoose = require('mongoose');
const { JOB_CATEGORIES, EDUCATION_LEVELS } = require('../config/constants');
const { locationSchema } = require('./location');

const jobSchema = new mongoose.Schema(
  {
    employer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'EmployerProfile', required: true },

    title: { type: String, trim: true, required: true, minlength: 3, maxlength: 120 },
    description: { type: String, trim: true, required: true, minlength: 20, maxlength: 5000 },
    category: { type: String, enum: JOB_CATEGORIES, required: true },

    requiredSkills: { type: [{ type: String, trim: true, lowercase: true, maxlength: 60 }], default: [] },
    preferredQualifications: { type: [{ type: String, trim: true, maxlength: 160 }], default: [] },
    minEducationLevel: { type: String, enum: EDUCATION_LEVELS, default: 'none' },
    minExperienceMonths: { type: Number, min: 0, max: 600, default: 0 },

    payType: { type: String, enum: ['hourly', 'monthly'], default: 'hourly' },
    hourlyWage: { type: Number, min: 0, max: 100000 },
    monthlySalary: { type: Number, min: 0, max: 10000000 },
    currency: { type: String, default: 'INR', maxlength: 3 },

    vacancies: { type: Number, min: 1, max: 1000, default: 1 },
    location: { type: locationSchema, default: () => ({}) },
    isRemote: { type: Boolean, default: false },

    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    applicationDeadline: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
  },
  { timestamps: true }
);

jobSchema.index({ 'location.geo': '2dsphere' });
jobSchema.index({ category: 1, status: 1 });
jobSchema.index({ requiredSkills: 1 });
jobSchema.index(
  { title: 'text', description: 'text', requiredSkills: 'text' },
  { weights: { title: 5, requiredSkills: 3, description: 1 }, name: 'job_text_search' }
);

jobSchema.pre('validate', function checkPay() {
  if (this.payType === 'hourly' && !(this.hourlyWage > 0)) {
    this.invalidate('hourlyWage', 'Hourly wage is required for hourly jobs');
  }
  if (this.payType === 'monthly' && !(this.monthlySalary > 0)) {
    this.invalidate('monthlySalary', 'Monthly salary is required for monthly jobs');
  }
  if (!this.isRemote && !this.location?.geo && !this.location?.city) {
    this.invalidate('location', 'A location (city or coordinates) is required unless the job is remote');
  }
});

module.exports = mongoose.model('Job', jobSchema);
