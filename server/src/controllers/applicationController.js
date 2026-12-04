/**
 * Application workflow
 *
 *   student applies ──▶ applied ──▶ shortlisted ──▶ offered ──▶ hired (student accepts)
 *                          │             │             ├──────▶ declined (student declines)
 *                          └─────────────┴─────────────┴──────▶ rejected (employer)
 *   student can withdraw while applied / shortlisted / offered / hired
 *
 * When a student accepts an offer we re-check conflicts and capacity and only
 * then add the student to the offered shifts.
 */
const { Job, Shift, Application, StudentProfile, AcademicSchedule, Availability, Resume } = require('../models');
const matching = require('../services/matchingService');
const { checkShift, toBlock } = require('../services/scheduleService');
const { notify } = require('../services/notificationService');
const { sendResumeFile } = require('./resumeController');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');

const ACTIVE = ['applied', 'shortlisted', 'offered', 'hired'];

// Which status changes an employer may make, from each current status.
const EMPLOYER_TRANSITIONS = {
  applied: ['shortlisted', 'offered', 'rejected'],
  shortlisted: ['offered', 'rejected'],
  offered: ['rejected'],
  hired: ['rejected'],
};

/** A student's hard commitments, as used by the conflict engine. */
async function studentCommitments(studentId) {
  const [academic, availability, accepted] = await Promise.all([
    AcademicSchedule.find({ student: studentId }).lean(),
    Availability.find({ student: studentId }).lean(),
    Shift.find({ assignedStudents: studentId, isActive: true }).populate('job', 'title').lean(),
  ]);
  return matching
    .commitmentsFor({ academic, availability, acceptedShifts: accepted })
    .map((c) => ({ ...c, block: c }));
}

function serializeShift(s) {
  return { id: String(s._id), title: s.title, recurrence: s.recurrence, daysOfWeek: s.daysOfWeek, date: s.date, startTime: s.startTime, endTime: s.endTime };
}

async function releaseShifts(application) {
  await Shift.updateMany({ job: application.job, assignedStudents: application.student }, { $pull: { assignedStudents: application.student } });
}

// ---------------------------------------------------------------------------
// Student actions
// ---------------------------------------------------------------------------

async function apply(req, res) {
  const { jobId, shiftIds = [], coverLetter } = req.body;
  const job = await Job.findById(jobId).lean();
  if (!job) throw ApiError.notFound('Job not found.');
  if (job.status !== 'open') throw ApiError.badRequest('This job is no longer accepting applications.');

  if (await Application.exists({ job: jobId, student: req.user.id })) {
    throw ApiError.conflict('You have already applied to this job.');
  }

  const shifts = await Shift.find({ _id: { $in: shiftIds }, job: jobId, isActive: true }).lean();
  if (shifts.length !== new Set(shiftIds).size) throw ApiError.badRequest('One or more selected shifts do not belong to this job.');

  // Hard rule: never let a student request shifts that clash with mandatory commitments.
  if (shifts.length) {
    const commitments = await studentCommitments(req.user.id);
    const clashes = shifts
      .map((s) => ({ shift: s, result: checkShift(toBlock(s), commitments, { ignoreJobId: jobId }) }))
      .filter((x) => !x.result.compatible);
    if (clashes.length) {
      throw ApiError.conflict(
        'Some selected shifts clash with your academic schedule or other commitments.',
        clashes.map((c) => ({ shiftId: String(c.shift._id), shiftTitle: c.shift.title, conflicts: c.result.conflicts }))
      );
    }
  }

  // Score snapshot for the employer; the application still works if the AI service is down.
  let matchScore = null;
  try {
    const match = await matching.matchSingleJob(req.user.id, jobId);
    matchScore = typeof match.score === 'number' ? match.score : null;
  } catch (err) {
    console.warn('[applications] match snapshot unavailable:', err.message);
  }

  const application = await Application.create({
    job: jobId,
    student: req.user.id,
    employer: job.employer,
    requestedShifts: shifts.map((s) => s._id),
    coverLetter,
    matchScore,
    statusHistory: [{ status: 'applied', by: 'student' }],
  });

  await notify(job.employer, {
    type: 'application_received',
    title: `New application for ${job.title}`,
    message: `${req.user.name} applied${matchScore !== null ? ` (match score ${matchScore}/100)` : ''}.`,
    link: `/employer/jobs/${job._id}/applicants`,
  });

  return created(res, { application: { id: String(application._id), status: application.status, matchScore } });
}

async function mine(req, res) {
  const apps = await Application.find({ student: req.user.id })
    .sort({ updatedAt: -1 })
    .populate({ path: 'job', select: 'title category location isRemote payType hourlyWage monthlySalary currency status company', populate: { path: 'company', select: 'companyName' } })
    .populate('requestedShifts')
    .populate('offeredShifts')
    .lean();

  return ok(res, {
    applications: apps.map((a) => ({
      id: String(a._id),
      status: a.status,
      matchScore: a.matchScore,
      coverLetter: a.coverLetter,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      statusHistory: a.statusHistory,
      job: a.job ? matching.jobSummary(a.job) : null,
      requestedShifts: (a.requestedShifts || []).map(serializeShift),
      offeredShifts: (a.offeredShifts || []).map(serializeShift),
    })),
  });
}

async function loadStudentApplication(id, studentId) {
  const app = await Application.findOne({ _id: id, student: studentId });
  if (!app) throw ApiError.notFound('Application not found.');
  return app;
}

async function withdraw(req, res) {
  const app = await loadStudentApplication(req.params.id, req.user.id);
  if (!ACTIVE.includes(app.status)) throw ApiError.badRequest(`An application that is "${app.status}" cannot be withdrawn.`);
  if (app.status === 'hired') await releaseShifts(app);
  app.status = 'withdrawn';
  app.statusHistory.push({ status: 'withdrawn', by: 'student' });
  await app.save();

  const job = await Job.findById(app.job).select('title').lean();
  await notify(app.employer, {
    type: 'application_withdrawn',
    title: `Application withdrawn – ${job?.title || 'job'}`,
    message: `${req.user.name} withdrew their application.`,
    link: `/employer/jobs/${app.job}/applicants`,
  });
  return ok(res, { application: { id: String(app._id), status: app.status } });
}

/** Student accepts or declines an offer. */
async function respond(req, res) {
  const app = await loadStudentApplication(req.params.id, req.user.id);
  if (app.status !== 'offered') throw ApiError.badRequest('There is no open offer on this application.');
  const job = await Job.findById(app.job).select('title').lean();

  if (!req.body.accept) {
    app.status = 'declined';
    app.statusHistory.push({ status: 'declined', by: 'student' });
    await app.save();
    await notify(app.employer, {
      type: 'offer_response',
      title: `Offer declined – ${job?.title || 'job'}`,
      message: `${req.user.name} declined your offer.`,
      link: `/employer/jobs/${app.job}/applicants`,
    });
    return ok(res, { application: { id: String(app._id), status: app.status } });
  }

  const shifts = await Shift.find({ _id: { $in: app.offeredShifts }, isActive: true }).lean();
  const commitments = await studentCommitments(req.user.id);

  const problems = [];
  for (const s of shifts) {
    const result = checkShift(toBlock(s), commitments, { ignoreJobId: app.job });
    if (!result.compatible) problems.push({ shiftId: String(s._id), shiftTitle: s.title, conflicts: result.conflicts });
    if (s.assignedStudents.length >= s.capacity && !s.assignedStudents.some((u) => String(u) === req.user.id)) {
      problems.push({ shiftId: String(s._id), shiftTitle: s.title, conflicts: [{ withTitle: 'No spots left', withType: 'capacity' }] });
    }
  }
  if (problems.length) {
    throw ApiError.conflict('This offer cannot be accepted because some shifts clash or are full.', problems);
  }

  // Assign atomically per shift with a capacity guard; roll back if any fails.
  const assigned = [];
  for (const s of shifts) {
    const result = await Shift.updateOne(
      { _id: s._id, $expr: { $lt: [{ $size: '$assignedStudents' }, '$capacity'] } },
      { $addToSet: { assignedStudents: req.user.id } }
    );
    if (result.modifiedCount === 0 && !s.assignedStudents.some((u) => String(u) === req.user.id)) {
      await Shift.updateMany({ _id: { $in: assigned } }, { $pull: { assignedStudents: req.user.id } });
      throw ApiError.conflict(`The shift "${s.title}" just became full. Please contact the employer.`);
    }
    assigned.push(s._id);
  }

  app.status = 'hired';
  app.statusHistory.push({ status: 'hired', by: 'student' });
  await app.save();
  await matching.invalidateStudent(req.user.id);

  await notify(app.employer, {
    type: 'offer_response',
    title: `Offer accepted – ${job?.title || 'job'}`,
    message: `${req.user.name} accepted your offer and was assigned to ${shifts.length} shift(s).`,
    link: `/employer/jobs/${app.job}/applicants`,
  });
  return ok(res, { application: { id: String(app._id), status: app.status }, assignedShifts: shifts.map(serializeShift) });
}

// ---------------------------------------------------------------------------
// Employer actions
// ---------------------------------------------------------------------------

/** Applicants for one of the employer's jobs, with AI ranking and filters. */
async function listForJob(req, res) {
  const job = await Job.findById(req.params.jobId).lean();
  if (!job) throw ApiError.notFound('Job not found.');
  if (String(job.employer) !== req.user.id) throw ApiError.forbidden('You can only view applicants for your own jobs.');

  const q = req.validated.query;
  const filter = { job: job._id };
  if (q.status) filter.status = q.status;

  const [apps, jobShifts] = await Promise.all([
    Application.find(filter).sort({ createdAt: -1 }).populate('student', 'name email').lean(),
    Shift.find({ job: job._id }).lean(),
  ]);
  const studentIds = apps.map((a) => a.student?._id).filter(Boolean);
  const profiles = await StudentProfile.find({ user: { $in: studentIds } }).lean();
  const profileMap = new Map(profiles.map((p) => [String(p.user), p]));

  // Per-applicant shift compatibility (backend engine, works without the AI service).
  const compat = new Map();
  for (const id of studentIds) {
    const commitments = await studentCommitments(id);
    compat.set(
      String(id),
      jobShifts.filter((s) => checkShift(toBlock(s), commitments, { ignoreJobId: job._id }).compatible).map((s) => String(s._id))
    );
  }

  // AI ranking (optional – falls back to the stored snapshot score).
  let aiScores = new Map();
  let aiUnavailable = false;
  if (studentIds.length) {
    try {
      aiScores = await matching.rankStudentsForJob(job, studentIds);
    } catch (err) {
      aiUnavailable = true;
    }
  }

  let items = apps
    .filter((a) => a.student)
    .map((a) => {
      const sid = String(a.student._id);
      const p = profileMap.get(sid) || {};
      const ai = aiScores.get(sid);
      const profileDoc = new StudentProfile(p);
      return {
        id: String(a._id),
        status: a.status,
        createdAt: a.createdAt,
        coverLetter: a.coverLetter,
        statusHistory: a.statusHistory,
        requestedShiftIds: (a.requestedShifts || []).map(String),
        offeredShiftIds: (a.offeredShifts || []).map(String),
        compatibleShiftIds: compat.get(sid) || [],
        matchScore: ai ? ai.score : a.matchScore,
        scoreSource: ai ? 'live' : 'snapshot',
        breakdown: ai?.breakdown,
        matchedSkills: ai?.matchedSkills,
        missingSkills: ai?.missingSkills,
        explanation: ai?.explanation,
        student: {
          id: sid,
          name: a.student.name,
          email: a.student.email, // shared because the student applied to this employer
          headline: p.headline,
          college: p.college,
          city: p.location?.city,
          skills: p.skills || [],
          education: (p.education || []).map((e) => ({ degree: e.degree, field: e.field, institution: e.institution, level: e.level, endYear: e.endYear })),
          experienceMonths: profileDoc.experienceMonths(),
          experience: (p.experience || []).map((e) => ({ title: e.title, organization: e.organization })),
          hasResume: Boolean(p.resume),
        },
      };
    });

  if (q.skill) {
    const skill = q.skill.toLowerCase();
    items = items.filter((i) => i.student.skills.some((s) => s.includes(skill)));
  }
  if (q.shiftId) items = items.filter((i) => i.compatibleShiftIds.includes(q.shiftId));
  if ((q.sort || 'match') === 'match') items.sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));

  return ok(res, {
    job: { id: String(job._id), title: job.title, requiredSkills: job.requiredSkills },
    shifts: jobShifts.map((s) => ({ ...serializeShift(s), capacity: s.capacity, filled: s.assignedStudents.length })),
    applications: items,
    aiUnavailable,
  });
}

async function loadEmployerApplication(id, employerId) {
  const app = await Application.findById(id);
  if (!app) throw ApiError.notFound('Application not found.');
  if (String(app.employer) !== String(employerId)) throw ApiError.forbidden('This application is not for one of your jobs.');
  return app;
}

async function updateStatus(req, res) {
  const app = await loadEmployerApplication(req.params.id, req.user.id);
  const { status, note, shiftIds } = req.body;

  const allowed = EMPLOYER_TRANSITIONS[app.status] || [];
  if (!allowed.includes(status)) {
    throw ApiError.badRequest(`Cannot change an application from "${app.status}" to "${status}".`);
  }

  const job = await Job.findById(app.job).select('title').lean();

  if (status === 'offered') {
    const jobShifts = await Shift.find({ job: app.job, isActive: true }).lean();
    const chosen = shiftIds && shiftIds.length ? shiftIds : app.requestedShifts.map(String);
    const valid = jobShifts.filter((s) => chosen.includes(String(s._id)));
    if (jobShifts.length && valid.length === 0) {
      throw ApiError.badRequest('Select at least one shift of this job to offer.');
    }
    if (valid.length !== chosen.length) throw ApiError.badRequest('Some selected shifts do not belong to this job.');
    const full = valid.filter((s) => s.assignedStudents.length >= s.capacity);
    if (full.length) throw ApiError.conflict(`These shifts are already full: ${full.map((s) => s.title).join(', ')}.`);
    app.offeredShifts = valid.map((s) => s._id);
  }

  if (status === 'rejected' && app.status === 'hired') await releaseShifts(app);

  app.status = status;
  app.statusHistory.push({ status, note, by: 'employer' });
  await app.save();

  const messages = {
    shortlisted: { title: `You were shortlisted for ${job?.title}`, message: 'The employer is interested in your application.' },
    offered: { title: `You received an offer for ${job?.title}!`, message: 'Review the offered shifts and accept or decline the offer.' },
    rejected: { title: `Update on your application for ${job?.title}`, message: 'Unfortunately the employer did not move forward with your application.' },
  };
  await notify(app.student, {
    type: 'application_status',
    ...messages[status],
    message: note ? `${messages[status].message} Note: ${note}` : messages[status].message,
    link: '/student/applications',
  });

  return ok(res, { application: { id: String(app._id), status: app.status, offeredShifts: app.offeredShifts.map(String) } });
}

/** Employer downloads the resume of someone who applied to their job. */
async function applicantResume(req, res) {
  const app = await loadEmployerApplication(req.params.id, req.user.id);
  const profile = await StudentProfile.findOne({ user: app.student }).select('resume').lean();
  if (!profile?.resume) throw ApiError.notFound('This applicant has not uploaded a resume.');
  const resume = await Resume.findById(profile.resume);
  if (!resume) throw ApiError.notFound('Resume not found.');
  return sendResumeFile(res, resume);
}

module.exports = { apply, mine, withdraw, respond, listForJob, updateStatus, applicantResume, studentCommitments };
