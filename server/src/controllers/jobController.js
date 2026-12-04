const { Job, Shift, EmployerProfile, Application, SavedJob, StudentProfile } = require('../models');
const location = require('../services/locationService');
const matching = require('../services/matchingService');
const aiClient = require('../services/aiClient');
const { notifyMany } = require('../services/notificationService');
const { ROLES } = require('../config/constants');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');

const SEARCH_CAP = 500; // max documents considered by one search (fine for this project's scale)
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Load a job and make sure the logged-in employer owns it. */
async function loadOwnedJob(jobId, userId) {
  const job = await Job.findById(jobId);
  if (!job) throw ApiError.notFound('Job not found.');
  if (String(job.employer) !== String(userId)) throw ApiError.forbidden('You can only manage your own job listings.');
  return job;
}

function shiftView(s, { includeAssigned = false } = {}) {
  const assigned = s.assignedStudents || [];
  return {
    id: String(s._id),
    title: s.title,
    recurrence: s.recurrence,
    daysOfWeek: s.daysOfWeek || [],
    date: s.date,
    endDate: s.endDate,
    validFrom: s.validFrom,
    validUntil: s.validUntil,
    startTime: s.startTime,
    endTime: s.endTime,
    capacity: s.capacity,
    filled: assigned.length,
    spotsLeft: Math.max(0, s.capacity - assigned.length),
    hoursPerOccurrence: matching.shiftWeeklyHours({ ...s, recurrence: 'once' }),
    weeklyHours: matching.shiftWeeklyHours(s),
    isActive: s.isActive,
    ...(includeAssigned
      ? { assignedStudents: assigned.map((u) => (u && u.name ? { id: String(u._id), name: u.name } : { id: String(u) })) }
      : {}),
  };
}

async function buildJobDoc(body, employerId, existing) {
  const warnings = [];
  const doc = { ...body };
  delete doc.shifts;
  delete doc.location;
  if (body.requiredSkills) {
    doc.requiredSkills = [...new Set(body.requiredSkills.map((s) => s.trim().toLowerCase()).filter(Boolean))];
  }
  if (body.location !== undefined) {
    const resolved = await location.resolveLocationInput(body.location);
    doc.location = resolved.location;
    if (resolved.warning) warnings.push(resolved.warning);
  } else if (!existing && !body.isRemote) {
    // Default to the company location when no job location was given.
    const company = await EmployerProfile.findOne({ user: employerId }).lean();
    if (company?.location) doc.location = company.location;
  }
  return { doc, warnings };
}

/** Let students who might be interested know about a new job (best effort). */
async function notifyMatchingStudents(job) {
  const or = [{ preferredCategories: job.category }];
  if (job.requiredSkills.length) or.push({ skills: { $in: job.requiredSkills } });
  const students = await StudentProfile.find({ $or: or, visibleToEmployers: true }).select('user').limit(100).lean();
  await notifyMany(
    students.map((s) => s.user),
    {
      type: 'job_match',
      title: `New job that may suit you: ${job.title}`,
      message: 'A new job matching your skills or preferred category was posted. Check your compatibility score.',
      link: `/jobs/${job._id}`,
    }
  );
}

// ---------------------------------------------------------------------------

async function create(req, res) {
  const company = await EmployerProfile.findOne({ user: req.user.id });
  if (!company) throw ApiError.badRequest('Please complete your company profile first.');

  const { doc, warnings } = await buildJobDoc(req.body, req.user.id);
  const job = await Job.create({ ...doc, employer: req.user.id, company: company._id });

  let shifts = [];
  if (req.body.shifts?.length) {
    try {
      shifts = await Shift.insertMany(req.body.shifts.map((s) => ({ ...s, job: job._id, employer: req.user.id })));
    } catch (err) {
      await Job.deleteOne({ _id: job._id }); // do not leave a half-created job behind
      throw err;
    }
  }

  await matching.invalidateAll();
  notifyMatchingStudents(job).catch((e) => console.error('[jobs] notify failed', e.message));

  return created(res, { job: { ...job.toObject(), id: String(job._id) }, shifts: shifts.map((s) => shiftView(s.toObject())), warnings });
}

async function update(req, res) {
  const job = await loadOwnedJob(req.params.id, req.user.id);
  const { doc, warnings } = await buildJobDoc(req.body, req.user.id, job);
  Object.entries(doc).forEach(([k, v]) => {
    if (v !== undefined) job.set(k, v);
  });
  await job.save();
  await matching.invalidateAll();
  return ok(res, { job: { ...job.toObject(), id: String(job._id) }, warnings });
}

async function remove(req, res) {
  const job = await loadOwnedJob(req.params.id, req.user.id);
  const activeApps = await Application.find({
    job: job._id,
    status: { $in: ['applied', 'shortlisted', 'offered', 'hired'] },
  })
    .select('student')
    .lean();

  await Promise.all([
    Shift.deleteMany({ job: job._id }),
    SavedJob.deleteMany({ job: job._id }),
    Application.deleteMany({ job: job._id }),
    Job.deleteOne({ _id: job._id }),
  ]);
  await matching.invalidateAll();
  await notifyMany(
    activeApps.map((a) => a.student),
    {
      type: 'job_removed',
      title: `Job removed: ${job.title}`,
      message: 'The employer removed this job listing. Any related applications and shifts were cancelled.',
      link: '/student/applications',
    }
  );
  return ok(res, { message: 'Job deleted.' });
}

async function mine(req, res) {
  const jobs = await Job.find({ employer: req.user.id }).sort({ createdAt: -1 }).lean();
  const ids = jobs.map((j) => j._id);
  const [apps, shifts] = await Promise.all([
    Application.aggregate([
      { $match: { job: { $in: ids } } },
      { $group: { _id: { job: '$job', status: '$status' }, count: { $sum: 1 } } },
    ]),
    Shift.find({ job: { $in: ids } }).select('job capacity assignedStudents').lean(),
  ]);
  const counts = new Map();
  apps.forEach((a) => {
    const key = String(a._id.job);
    if (!counts.has(key)) counts.set(key, {});
    counts.get(key)[a._id.status] = a.count;
  });
  return ok(res, {
    jobs: jobs.map((j) => {
      const c = counts.get(String(j._id)) || {};
      const js = shifts.filter((s) => String(s.job) === String(j._id));
      return {
        ...matching.jobSummary(j, js),
        applicants: Object.values(c).reduce((s, n) => s + n, 0),
        applicationsByStatus: c,
        shiftSlots: js.reduce((s, x) => s + x.capacity, 0),
        shiftSlotsFilled: js.reduce((s, x) => s + x.assignedStudents.length, 0),
      };
    }),
  });
}

async function getOne(req, res) {
  const job = await Job.findById(req.params.id).populate('company', 'companyName industry description website location companySize').lean();
  if (!job) throw ApiError.notFound('Job not found.');
  const isOwner = String(job.employer) === req.user.id;

  const shiftsQuery = Shift.find({ job: job._id, ...(isOwner ? {} : { isActive: true }) }).sort({ createdAt: 1 });
  if (isOwner) shiftsQuery.populate('assignedStudents', 'name');
  const shifts = await shiftsQuery.lean();

  const extra = {};
  if (req.user.role === ROLES.STUDENT) {
    const [saved, application] = await Promise.all([
      SavedJob.exists({ student: req.user.id, job: job._id }),
      Application.findOne({ student: req.user.id, job: job._id }).select('status createdAt').lean(),
    ]);
    extra.saved = Boolean(saved);
    extra.application = application ? { id: String(application._id), status: application.status } : null;
  }

  return ok(res, {
    job: {
      ...matching.jobSummary(job, shifts),
      description: job.description,
      preferredQualifications: job.preferredQualifications,
      minEducationLevel: job.minEducationLevel,
      minExperienceMonths: job.minExperienceMonths,
      applicationDeadline: job.applicationDeadline,
      employerId: String(job.employer),
      company: job.company
        ? {
            name: job.company.companyName,
            industry: job.company.industry,
            description: job.company.description,
            website: job.company.website,
            companySize: job.company.companySize,
            city: job.company.location?.city,
          }
        : null,
      isOwner,
    },
    shifts: shifts.map((s) => shiftView(s, { includeAssigned: isOwner })),
    ...extra,
  });
}

/**
 * Search & filter jobs.
 * Filters: text query, category, city, minimum hourly wage, remote, skills,
 * distance from a point (or the student's saved location) and working day.
 */
async function search(req, res) {
  const q = req.validated.query;
  const and = [{ status: 'open' }];

  if (q.q) and.push({ $text: { $search: q.q } });
  if (q.category) and.push({ category: q.category });
  if (q.city) and.push({ 'location.city': new RegExp(`^${escapeRegex(q.city)}`, 'i') });
  if (q.minWage !== undefined) and.push({ payType: 'hourly', hourlyWage: { $gte: q.minWage } });
  if (q.remote !== undefined) and.push({ isRemote: q.remote });
  if (q.skills) {
    const skills = q.skills.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (skills.length) and.push({ requiredSkills: { $in: skills } });
  }
  if (q.day !== undefined) {
    const jobIds = await Shift.distinct('job', { isActive: true, recurrence: 'weekly', daysOfWeek: q.day });
    and.push({ _id: { $in: jobIds } });
  }

  // Origin for distance: explicit lat/lng, else the student's saved location.
  let origin = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : null;
  if (!origin && req.user.role === ROLES.STUDENT) {
    const profile = await StudentProfile.findOne({ user: req.user.id }).select('location').lean();
    origin = location.geoToLatLng(profile?.location?.geo);
  }
  if (q.maxDistanceKm && !origin) {
    throw ApiError.badRequest('Set your location (or allow location access) to filter by distance.');
  }
  if (q.maxDistanceKm && origin) {
    and.push({
      $or: [
        { 'location.geo': { $geoWithin: { $centerSphere: [[origin.lng, origin.lat], q.maxDistanceKm / 6378.1] } } },
        ...(q.remote === false ? [] : [{ isRemote: true }]),
      ],
    });
  }

  const docs = await Job.find({ $and: and })
    .sort({ createdAt: -1 })
    .limit(SEARCH_CAP)
    .populate('company', 'companyName')
    .lean();

  let items = docs.map((j) => {
    const point = location.geoToLatLng(j.location?.geo);
    const est = origin && point && !j.isRemote ? location.estimateTravel(origin, point) : null;
    return { doc: j, distanceKm: est?.distanceKm ?? null };
  });

  const sort = q.sort || (origin ? 'distance' : 'newest');
  if (sort === 'distance') {
    items.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  } else if (sort === 'wage') {
    items.sort((a, b) => (b.doc.hourlyWage || 0) - (a.doc.hourlyWage || 0));
  }

  const page = q.page || 1;
  const limit = q.limit || 12;
  const total = items.length;
  items = items.slice((page - 1) * limit, page * limit);

  // Travel times for the visible page only (Google if configured, else estimate).
  const travel = await location.travelInfo(
    origin,
    items.map((i) => (i.doc.isRemote ? null : location.geoToLatLng(i.doc.location?.geo)))
  );

  const pageIds = items.map((i) => i.doc._id);
  const [shifts, saved, applied] = await Promise.all([
    Shift.find({ job: { $in: pageIds }, isActive: true }).lean(),
    req.user.role === ROLES.STUDENT ? SavedJob.find({ student: req.user.id, job: { $in: pageIds } }).lean() : [],
    req.user.role === ROLES.STUDENT ? Application.find({ student: req.user.id, job: { $in: pageIds } }).lean() : [],
  ]);
  const savedSet = new Set(saved.map((s) => String(s.job)));
  const appliedMap = new Map(applied.map((a) => [String(a.job), a.status]));

  return ok(res, {
    items: items.map((i, idx) => {
      const js = shifts.filter((s) => String(s.job) === String(i.doc._id));
      return {
        ...matching.jobSummary(i.doc, js),
        descriptionPreview: i.doc.description.slice(0, 180),
        shifts: js.map((s) => shiftView(s)),
        distanceKm: travel[idx]?.distanceKm ?? null,
        travelMinutes: travel[idx]?.travelMinutes ?? null,
        travelSource: travel[idx]?.source ?? null,
        saved: savedSet.has(String(i.doc._id)),
        applicationStatus: appliedMap.get(String(i.doc._id)) || null,
      };
    }),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    origin,
    locationProvider: location.status().provider,
  });
}

async function extractRequirements(req, res) {
  const result = await aiClient.extractJobRequirements(req.body);
  return ok(res, result);
}

module.exports = { create, update, remove, mine, getOne, search, extractRequirements, loadOwnedJob, shiftView };
