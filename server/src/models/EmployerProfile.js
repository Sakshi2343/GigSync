const mongoose = require('mongoose');
const { locationSchema } = require('./location');

const employerProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    companyName: { type: String, trim: true, maxlength: 120, required: true },
    industry: { type: String, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 2000 },
    website: { type: String, trim: true, maxlength: 200 },
    phone: { type: String, trim: true, maxlength: 20 },
    companySize: { type: String, enum: ['1-10', '11-50', '51-200', '201-1000', '1000+'], default: '1-10' },
    location: { type: locationSchema, default: () => ({}) },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmployerProfile', employerProfileSchema);
