/**
 * Glue between the database and the AI scoring engine.
 *
 * The AI service is stateless, so this module:
 *   1. loads the student's profile, timetable, availability and accepted shifts,
 *   2. loads candidate jobs and their shifts,
 *   3. adds distance / travel time from the location service,
 *   4. sends everything to the AI service and caches/hydrates the result.
 */
const mongoose = require('mongoose');
const config = require('../config/env');
const {
  StudentProfile,
  AcademicSchedule,
  Availability,
  Shift,
  Job,
  Recommendation,
  SavedJob,
  Application,
  User,
} = require('../models');
const aiClient = require('./aiClient');
const location = require('./locationService');
const { toBlock } = require('./scheduleService');
const { today, durationMinutes } = require('../utils/time');
const ApiError = require('../utils/ApiError');

const MAX_CANDIDATE_JOBS = 300;
const MAX_CANDIDATE_STUDENTS = 300;

// ---------------------------------------------------------------------------
// Payload builders
// ---------------------------------------------------------------------------

function blockPayload(doc) {
  const b = toBlock(doc);
  // Drop nulls so the Python side receives clean optional fields.
  return Object.fromEntries(Object.entries(b).filter(([, v]) => v !== null && v !== undefined));
}

function commitmentsFor({ academic = [], availability = [], acceptedShifts = [] }) {
  const list = [];
  academic.forEach((a) =>
    list.push({ id: String(a._id), title: a.title, type: a.type, mandatory: a.isMandatory !== false, ...blockPayload(a) })
  );
  availability
    .filter((a) => a.kind === 'unavailable')
    .forEach((a) =>
      list.push({ id: String(a._id), title: a.note || 'Unavailable', type: 'unavailable', mandatory: true, ...blockPayload(a) })
    );
  acceptedShifts.forEach((s) =>
    list.push({
      id: String(s._id),
      title: `${s.job?.title || 'Job'} – ${s.title}`,
      type: 'shift',
      mandatory: true,
      jobId: String(s.job?._id || s.job),
      ...blockPayload(s),
    })
  );
  return list;
}

function profileText(profile, user) {
  const parts = [
    profile.headline,
    profile.bio,
    (profile.skills || []).join(', '),
    ...(profile.experience || []).map((e) => `${e.title} ${e.organization || ''} ${e.description || ''}`),
    ...(profile.projects || []).map((p) => `${p.name} ${p.description || ''}`),
    ...(profile.education || []).map((e) => `${e.degree} ${e.field || ''}`),
    ...(profile.certifications || []),
  ];
  return parts.filter(Boolean).join('. ').slice(0, 8000) || user?.name || '';
}

function studentPayload({ user, profile, academic, availability, acceptedShifts }, extra = {}) {
  const doc = profile instanceof StudentProfile ? profile : new StudentProfile(profile);
  return {
    id: String(user._id || user.id),
    name: user.name,
    skills: profile.skills || [],
    profileText: profileText(profile, user),
    educationLevel: doc.highestEducationLevel(),
    experienceMonths: doc.experienceMonths(),
    certifications: profile.certifications || [],
    preferredCategories: profile.preferredCategories || [],
    preferredLocations: profile.preferredLocations || [],
    city: profile.location?.city || undefined,
    expectedHourlyRate: profile.expectedHourlyRate || undefined,
    maxHoursPerWeek: profile.maxHoursPerWeek || undefined,
    maxTravelDistanceKm: profile.maxTravelDistanceKm || undefined,
    commitments: commitmentsFor({ academic, availability, acceptedShifts }),
    availability: availability.filter((a) => a.kind === 'available').map(blockPayload),
    ...extra,
  };
}

/** Weekly hours of a shift (one-off shifts count as one occurrence). */
function shiftWeeklyHours(shift) {
  const hours = durationMinutes(shift.startTime, shift.endTime) / 60;
  return shift.recurrence === 'weekly' ? hours * (shift.daysOfWeek || []).length : hours;
}

/** Hourly wage, converting monthly salaries using the job's typical weekly hours. */
function effectiveHourlyWage(job, shifts) {
  if (job.payType === 'hourly') return job.hourlyWage;
  if (!job.monthlySalary) return undefined;
  const weekly = shifts.length ? shifts.reduce((s, sh) => s + shiftWeeklyHours(sh), 0) / shifts.length : 20;
  return Math.round((job.monthlySalary / Math.max(1, (weekly * 52) / 12)) * 100) / 100;
}

function jobPayload(job, shifts, travel) {
  return {
    id: String(job._id),
    title: job.title,
    description: job.description,
    category: job.category,
    requiredSkills: job.requiredSkills || [],
    preferredQualifications: job.preferredQualifications || [],
    minEducationLevel: job.minEducationLevel || 'none',
    minExperienceMonths: job.minExperienceMonths || 0,
    hourlyWage: effectiveHourlyWage(job, shifts),
    isRemote: Boolean(job.isRemote),
    city: job.location?.city || undefined,
    distanceKm: travel ? travel.distanceKm : undefined,
    travelMinutes: travel ? travel.travelMinutes : undefined,
    shifts: shifts.map((s) => ({
      id: String(s._id),
      title: s.title,
      spotsLeft: Math.max(0, (s.capacity || 1) - (s.assignedStudents || []).length),
      ...blockPayload(s),
    })),
  };
}

// ---------------------------------------------------------------------------
// Loading helpers
// ---------------------------------------------------------------------------

async function loadStudentContext(userId) {
  const [user, profile, academic, availability, acceptedShifts] = await Promise.all([
    User.findById(userId).lean(),
    StudentProfile.findOne({ user: userId }),
    AcademicSchedule.find({ student: userId }).lean(),
    Availability.find({ student: userId }).lean(),
    Shift.find({ assignedStudents: userId, isActive: true }).populate('job', 'title').lean(),
  ]);
  if (!user) throw ApiError.notFound('Student not found.');
  return { user, profile: profile || new StudentProfile({ user: userId }), academic, availability, acceptedShifts };
}

async function shiftsByJob(jobIds) {
  const shifts = await Shift.find({ job: { $in: jobIds }, isActive: true }).lean();
  const map = new Map();
  shifts.forEach((s) => {
    const key = String(s.job);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(s);
  });
  return map;
}

function jobSummary(job, shifts = []) {
  return {
    id: String(job._id),
    title: job.title,
    category: job.category,
    companyName: job.company?.companyName,
    city: job.location?.city,
    address: job.location?.address,
    coordinates: location.geoToLatLng(job.location?.geo),
    isRemote: job.isRemote,
    payType: job.payType,
    hourlyWage: job.hourlyWage,
    monthlySalary: job.monthlySalary,
    currency: job.currency,
    vacancies: job.vacancies,
    requiredSkills: job.requiredSkills,
    status: job.status,
    createdAt: job.createdAt,
    shiftCount: shifts.length,
  };
}

// ---------------------------------------------------------------------------
// Student-side recommendations
// ---------------------------------------------------------------------------

async function hydrateRecommendation(rec, userId) {
  const jobIds = [...rec.results.map((r) => r.job), ...rec.excluded.map((e) => e.jobId)];
  const [jobs, saved, applied] = await Promise.all([
    Job.find({ _id: { $in: jobIds } }).populate('company', 'companyName').lean(),
    SavedJob.find({ student: userId, job: { $in: jobIds } }).select('job').lean(),
    Application.find({ student: userId, job: { $in: jobIds } }).select('job status').lean(),
  ]);
  const jobMap = new Map(jobs.map((j) => [String(j._id), j]));
  const savedSet = new Set(saved.map((s) => String(s.job)));
  const appliedMap = new Map(applied.map((a) => [String(a.job), a.status]));

  const results = rec.results
    .filter((r) => jobMap.has(String(r.job)) && jobMap.get(String(r.job)).status === 'open')
    .map((r) => {
      const plain = typeof r.toObject === 'function' ? r.toObject() : r;
      return {
        ...plain,
        job: jobSummary(jobMap.get(String(r.job))),
        saved: savedSet.has(String(r.job)),
        applicationStatus: appliedMap.get(String(r.job)) || null,
      };
    });

  const excluded = rec.excluded
    .filter((e) => jobMap.has(String(e.jobId)))
    .map((e) => ({ ...e, job: jobSummary(jobMap.get(String(e.jobId))) }));

  return {
    generatedAt: rec.generatedAt,
    weights: rec.weights,
    engine: rec.engine,
    travelSource: location.status().provider,
    results,
    excluded,
  };
}

async function computeJobRecommendations(userId, { refresh = false } = {}) {
  if (!refresh) {
    const cached = await Recommendation.findOne({ student: userId, expiresAt: { $gt: new Date() } });
    if (cached) return hydrateRecommendation(cached, userId);
  }

  const ctx = await loadStudentContext(userId);
  const jobs = await Job.find({ status: 'open' }).sort({ createdAt: -1 }).limit(MAX_CANDIDATE_JOBS).lean();
  const shiftMap = await shiftsByJob(jobs.map((j) => j._id));

  const origin = location.geoToLatLng(ctx.profile.location?.geo);
  const travel = await location.travelInfo(
    origin,
    jobs.map((j) => (j.isRemote ? null : location.geoToLatLng(j.location?.geo)))
  );

  const ai = await aiClient.matchJobs({
    student: studentPayload(ctx),
    jobs: jobs.map((j, i) => jobPayload(j, shiftMap.get(String(j._id)) || [], travel[i])),
    referenceDate: today(),
    includeExcluded: true,
  });

  const travelByJob = new Map(jobs.map((j, i) => [String(j._id), travel[i]]));
  const doc = {
    student: userId,
    results: ai.results.map((r) => ({
      job: r.jobId,
      score: r.score,
      breakdown: r.breakdown,
      matchedSkills: r.matchedSkills,
      missingSkills: r.missingSkills,
      explanation: r.explanation,
      shifts: r.shifts,
      distanceKm: travelByJob.get(r.jobId)?.distanceKm,
      travelMinutes: travelByJob.get(r.jobId)?.travelMinutes,
      travelSource: travelByJob.get(r.jobId)?.source,
    })),
    excluded: (ai.excluded || []).map((e) => ({ jobId: e.jobId, reasons: e.reasons, score: e.score })),
    weights: ai.weights,
    engine: ai.engine,
    generatedAt: new Date(),
    expiresAt: new Date(Date.now() + config.recommendationTtlMinutes * 60 * 1000),
  };
  const saved = await Recommendation.findOneAndReplace({ student: userId }, doc, {
    upsert: true,
    returnDocument: 'after',
  });
  return hydrateRecommendation(saved, userId);
}

/** Fresh match for one job (job details page / application snapshot). */
async function matchSingleJob(userId, jobId) {
  const job = await Job.findById(jobId).lean();
  if (!job) throw ApiError.notFound('Job not found.');
  const ctx = await loadStudentContext(userId);
  const shifts = (await shiftsByJob([job._id])).get(String(job._id)) || [];
  const origin = location.geoToLatLng(ctx.profile.location?.geo);
  const [travel] = await location.travelInfo(origin, [job.isRemote ? null : location.geoToLatLng(job.location?.geo)]);

  const ai = await aiClient.matchJobs({
    student: studentPayload(ctx),
    jobs: [jobPayload(job, shifts, travel)],
    referenceDate: today(),
    includeExcluded: true,
  });
  const result = ai.results[0];
  if (result) return { ...result, compatible: true, distanceKm: travel?.distanceKm, travelMinutes: travel?.travelMinutes, travelSource: travel?.source, weights: ai.weights };
  const ex = ai.excluded?.[0];
  return {
    ...(ex?.detail || {}),
    jobId: String(job._id),
    compatible: false,
    reasons: ex?.reasons || [],
    distanceKm: travel?.distanceKm,
    travelMinutes: travel?.travelMinutes,
    travelSource: travel?.source,
    weights: ai.weights,
  };
}

/** Any change to a student's data makes their cached recommendations stale. */
async function invalidateStudent(userId) {
  await Recommendation.deleteOne({ student: userId });
}

/** Job changes affect every student's ranking. */
async function invalidateAll() {
  await Recommendation.deleteMany({});
}

// ---------------------------------------------------------------------------
// Employer-side candidate ranking
// ---------------------------------------------------------------------------

/**
 * Rank students for a job.
 * studentIds: rank only these (e.g. applicants); null = search visible students.
 * Returns a Map studentId -> AI result.
 */
async function rankStudentsForJob(job, studentIds = null) {
  const filter = studentIds
    ? { user: { $in: studentIds } }
    : { visibleToEmployers: true, $or: [{ 'skills.0': { $exists: true } }, { 'education.0': { $exists: true } }] };
  const profiles = await StudentProfile.find(filter).sort({ updatedAt: -1 }).limit(MAX_CANDIDATE_STUDENTS);
  if (profiles.length === 0) return new Map();

  const userIds = profiles.map((p) => p.user);
  const [users, academic, availability, accepted, jobShifts] = await Promise.all([
    User.find({ _id: { $in: userIds }, isActive: true }).lean(),
    AcademicSchedule.find({ student: { $in: userIds } }).lean(),
    Availability.find({ student: { $in: userIds } }).lean(),
    Shift.find({ assignedStudents: { $in: userIds }, isActive: true }).populate('job', 'title').lean(),
    Shift.find({ job: job._id, isActive: true }).lean(),
  ]);

  const group = (items, key) => {
    const m = new Map();
    items.forEach((it) => {
      const ids = Array.isArray(it[key]) ? it[key] : [it[key]];
      ids.forEach((id) => {
        const k = String(id);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(it);
      });
    });
    return m;
  };
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const acadMap = group(academic, 'student');
  const availMap = group(availability, 'student');
  const accMap = group(accepted, 'assignedStudents');

  const jobPoint = job.isRemote ? null : location.geoToLatLng(job.location?.geo);
  const activeProfiles = profiles.filter((p) => userMap.has(String(p.user)));
  const travel = await location.travelInfo(
    jobPoint,
    activeProfiles.map((p) => location.geoToLatLng(p.location?.geo)),
    { googleLimit: 0 } // candidate lists use estimates only, to keep Google costs predictable
  );

  const candidates = activeProfiles.map((p, i) => {
    const key = String(p.user);
    return studentPayload(
      {
        user: userMap.get(key),
        profile: p,
        academic: acadMap.get(key) || [],
        availability: availMap.get(key) || [],
        acceptedShifts: accMap.get(key) || [],
      },
      { distanceKm: travel[i]?.distanceKm, travelMinutes: travel[i]?.travelMinutes }
    );
  });

  const ai = await aiClient.matchCandidates({
    job: jobPayload(job, jobShifts, null),
    candidates,
    referenceDate: today(),
  });

  const profileMap = new Map(activeProfiles.map((p) => [String(p.user), p]));
  const out = new Map();
  ai.results.forEach((r) => out.set(r.studentId, { ...r, profile: profileMap.get(r.studentId), user: userMap.get(r.studentId) }));
  return out;
}

module.exports = {
  computeJobRecommendations,
  matchSingleJob,
  invalidateStudent,
  invalidateAll,
  rankStudentsForJob,
  loadStudentContext,
  commitmentsFor,
  effectiveHourlyWage,
  shiftWeeklyHours,
  jobSummary,
  isValidObjectId: (id) => mongoose.isValidObjectId(id),
};
