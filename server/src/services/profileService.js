const StudentProfile = require('../models/StudentProfile');
const EmployerProfile = require('../models/EmployerProfile');

/** Returns the student's profile, creating an empty one the first time. */
async function getOrCreateStudentProfile(userId) {
  let profile = await StudentProfile.findOne({ user: userId });
  if (!profile) profile = await StudentProfile.create({ user: userId });
  return profile;
}

async function getEmployerProfile(userId) {
  return EmployerProfile.findOne({ user: userId });
}

/**
 * Profile completion indicator for the student dashboard.
 * Each item has a weight; the percentage is the sum of completed weights.
 */
function studentCompletion(profile, { academicCount = 0, availabilityCount = 0 } = {}) {
  const items = [
    { key: 'headline', label: 'Add a short headline', weight: 10, done: Boolean(profile.headline) },
    { key: 'skills', label: 'Add at least 3 skills', weight: 20, done: (profile.skills || []).length >= 3 },
    { key: 'education', label: 'Add your education', weight: 15, done: (profile.education || []).length > 0 },
    { key: 'location', label: 'Set your location', weight: 15, done: Boolean(profile.location?.geo) },
    {
      key: 'categories',
      label: 'Choose preferred job categories',
      weight: 10,
      done: (profile.preferredCategories || []).length > 0,
    },
    { key: 'pay', label: 'Set your expected hourly pay', weight: 10, done: profile.expectedHourlyRate > 0 },
    { key: 'resume', label: 'Upload your resume', weight: 10, done: Boolean(profile.resume) },
    { key: 'academic', label: 'Add your class timetable', weight: 5, done: academicCount > 0 },
    { key: 'availability', label: 'Add your available hours', weight: 5, done: availabilityCount > 0 },
  ];
  const percent = items.reduce((sum, i) => sum + (i.done ? i.weight : 0), 0);
  return { percent, missing: items.filter((i) => !i.done).map(({ key, label }) => ({ key, label })) };
}

module.exports = { getOrCreateStudentProfile, getEmployerProfile, studentCompletion };
