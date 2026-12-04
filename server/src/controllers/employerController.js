const mongoose = require('mongoose');
const { User, EmployerProfile, Job, Application, Shift } = require('../models');
const location = require('../services/locationService');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/response');

const FIELDS = ['companyName', 'industry', 'description', 'website', 'phone', 'companySize'];

async function loadProfile(userId) {
  const profile = await EmployerProfile.findOne({ user: userId });
  if (!profile) throw ApiError.notFound('Employer profile not found.');
  return profile;
}

function serialize(profile, user) {
  const obj = profile.toObject();
  return {
    user: user ? { id: String(user._id), name: user.name, email: user.email, role: user.role } : undefined,
    profile: { ...obj, id: String(obj._id), coordinates: location.geoToLatLng(obj.location?.geo) },
  };
}

async function getProfile(req, res) {
  const [profile, user] = await Promise.all([loadProfile(req.user.id), User.findById(req.user.id).lean()]);
  return ok(res, serialize(profile, user));
}

async function updateProfile(req, res) {
  const profile = await loadProfile(req.user.id);
  const warnings = [];
  for (const f of FIELDS) {
    if (req.body[f] !== undefined) profile[f] = req.body[f];
  }
  if (req.body.location !== undefined) {
    const resolved = await location.resolveLocationInput(req.body.location);
    profile.location = resolved.location;
    if (resolved.warning) warnings.push(resolved.warning);
  }
  await profile.save();
  if (req.body.name) await User.updateOne({ _id: req.user.id }, { name: req.body.name });
  const user = await User.findById(req.user.id).lean();
  return ok(res, { ...serialize(profile, user), warnings });
}

async function dashboard(req, res) {
  const employerId = new mongoose.Types.ObjectId(req.user.id);
  const [profile, jobs, statusCounts, recentApps, shifts] = await Promise.all([
    EmployerProfile.findOne({ user: employerId }).lean(),
    Job.find({ employer: employerId }).sort({ createdAt: -1 }).lean(),
    Application.aggregate([{ $match: { employer: employerId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Application.find({ employer: employerId })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('student', 'name')
      .populate('job', 'title')
      .lean(),
    Shift.find({ employer: employerId, isActive: true }).select('job capacity assignedStudents').lean(),
  ]);

  const perJob = await Application.aggregate([
    { $match: { employer: employerId } },
    { $group: { _id: '$job', total: { $sum: 1 }, pending: { $sum: { $cond: [{ $eq: ['$status', 'applied'] }, 1, 0] } } } },
  ]);
  const perJobMap = new Map(perJob.map((p) => [String(p._id), p]));

  const counts = Object.fromEntries(statusCounts.map((c) => [c._id, c.count]));
  const totalApplicants = statusCounts.reduce((s, c) => s + c.count, 0);
  const capacity = shifts.reduce((s, sh) => s + sh.capacity, 0);
  const filled = shifts.reduce((s, sh) => s + sh.assignedStudents.length, 0);

  return ok(res, {
    profile: profile ? { companyName: profile.companyName, industry: profile.industry, city: profile.location?.city } : null,
    stats: {
      activeJobs: jobs.filter((j) => j.status === 'open').length,
      totalJobs: jobs.length,
      totalApplicants,
      pending: counts.applied || 0,
      shortlisted: counts.shortlisted || 0,
      offered: counts.offered || 0,
      hired: counts.hired || 0,
      rejected: counts.rejected || 0,
      shiftSlots: capacity,
      shiftSlotsFilled: filled,
    },
    jobs: jobs.slice(0, 8).map((j) => ({
      id: String(j._id),
      title: j.title,
      status: j.status,
      category: j.category,
      createdAt: j.createdAt,
      applicants: perJobMap.get(String(j._id))?.total || 0,
      pending: perJobMap.get(String(j._id))?.pending || 0,
    })),
    recentApplications: recentApps.map((a) => ({
      id: String(a._id),
      status: a.status,
      createdAt: a.createdAt,
      matchScore: a.matchScore,
      studentName: a.student?.name,
      jobId: a.job ? String(a.job._id) : null,
      jobTitle: a.job?.title,
    })),
  });
}

module.exports = { getProfile, updateProfile, dashboard };
