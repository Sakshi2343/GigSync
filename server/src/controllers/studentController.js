const mongoose = require('mongoose');
const { User, Resume, AcademicSchedule, Availability, Application, SavedJob, Shift } = require('../models');
const { getOrCreateStudentProfile, studentCompletion } = require('../services/profileService');
const location = require('../services/locationService');
const matching = require('../services/matchingService');
const earnings = require('../services/earningsService');
const { expandWeek, toBlock } = require('../services/scheduleService');
const { today, addDays } = require('../utils/time');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/response');

const SIMPLE_FIELDS = [
  'headline',
  'bio',
  'phone',
  'college',
  'skills',
  'education',
  'experience',
  'certifications',
  'projects',
  'preferredCategories',
  'preferredLocations',
  'maxTravelDistanceKm',
  'expectedHourlyRate',
  'expectedMonthlyEarnings',
  'maxHoursPerWeek',
  'visibleToEmployers',
];

async function profileResponse(userId, extra = {}) {
  const [user, profile, academicCount, availabilityCount] = await Promise.all([
    User.findById(userId).lean(),
    getOrCreateStudentProfile(userId),
    AcademicSchedule.countDocuments({ student: userId }),
    Availability.countDocuments({ student: userId }),
  ]);
  await profile.populate('resume', 'originalName status createdAt confirmedAt sizeBytes');
  const obj = profile.toObject();
  return {
    user: { id: String(user._id), name: user.name, email: user.email, role: user.role },
    profile: {
      ...obj,
      id: String(obj._id),
      coordinates: location.geoToLatLng(obj.location?.geo),
      experienceMonths: profile.experienceMonths(),
      highestEducationLevel: profile.highestEducationLevel(),
    },
    completion: studentCompletion(profile, { academicCount, availabilityCount }),
    ...extra,
  };
}

async function getProfile(req, res) {
  return ok(res, await profileResponse(req.user.id));
}

async function updateProfile(req, res) {
  const body = req.body;
  const profile = await getOrCreateStudentProfile(req.user.id);
  const warnings = [];

  for (const field of SIMPLE_FIELDS) {
    if (body[field] !== undefined) profile[field] = body[field];
  }
  if (body.skills) {
    // normalise: lower-case, trimmed, unique
    profile.skills = [...new Set(body.skills.map((s) => s.trim().toLowerCase()).filter(Boolean))];
  }

  if (body.location !== undefined) {
    const resolved = await location.resolveLocationInput(body.location);
    profile.location = resolved.location;
    if (resolved.warning) warnings.push(resolved.warning);
    if (resolved.approximate) warnings.push('Location set to the city centre (approximate).');
  }

  if (body.resumeId) {
    const resume = await Resume.findOne({ _id: body.resumeId, student: req.user.id });
    if (!resume) throw ApiError.notFound('Resume not found.');
    resume.confirmedAt = new Date();
    await resume.save();
    profile.resume = resume._id;
  }

  await profile.save();
  if (body.name) await User.updateOne({ _id: req.user.id }, { name: body.name });
  await matching.invalidateStudent(req.user.id);

  return ok(res, await profileResponse(req.user.id, { warnings }));
}

/** Everything the student dashboard needs in one request (except recommendations, loaded separately). */
async function dashboard(req, res) {
  const userId = req.user.id;
  const [profileData, appCounts, savedCount, shifts, academic, earningsSummary] = await Promise.all([
    profileResponse(userId),
    Application.aggregate([
      { $match: { student: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    SavedJob.countDocuments({ student: userId }),
    Shift.find({ assignedStudents: userId, isActive: true })
      .populate({ path: 'job', select: 'title company', populate: { path: 'company', select: 'companyName' } })
      .lean(),
    AcademicSchedule.find({ student: userId }).lean(),
    earnings.summary(userId, { weeksAhead: 1 }),
  ]);

  const start = today();
  const upcomingShifts = expandWeek(
    shifts.map((s) => ({
      block: toBlock(s),
      meta: { kind: 'shift', shiftId: String(s._id), title: s.title, jobId: String(s.job?._id), jobTitle: s.job?.title, companyName: s.job?.company?.companyName },
    })),
    start
  ).slice(0, 8);

  const upcomingAcademic = expandWeek(
    academic.map((a) => ({ block: toBlock(a), meta: { kind: a.type, id: String(a._id), title: a.title, location: a.location } })),
    start
  );

  const counts = Object.fromEntries(appCounts.map((c) => [c._id, c.count]));
  const totalApplications = appCounts.reduce((s, c) => s + c.count, 0);

  return ok(res, {
    ...profileData,
    stats: {
      totalApplications,
      applicationsByStatus: counts,
      activeApplications: (counts.applied || 0) + (counts.shortlisted || 0) + (counts.offered || 0),
      offers: counts.offered || 0,
      hired: counts.hired || 0,
      savedJobs: savedCount,
      acceptedShifts: shifts.length,
    },
    upcomingShifts,
    academicWeek: upcomingAcademic,
    weekRange: { from: start, to: addDays(start, 6) },
    earnings: { thisWeek: earningsSummary.thisWeek, typical: earningsSummary.typical, currency: earningsSummary.currency },
  });
}

module.exports = { getProfile, updateProfile, dashboard };
