const { Job, Shift, Application } = require('../models');
const { loadOwnedJob, shiftView } = require('./jobController');
const matching = require('../services/matchingService');
const { notify, notifyMany } = require('../services/notificationService');
const { expandWeek, toBlock } = require('../services/scheduleService');
const { today, addDays } = require('../utils/time');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');

async function loadOwnedShift(shiftId, userId) {
  const shift = await Shift.findById(shiftId);
  if (!shift) throw ApiError.notFound('Shift not found.');
  if (String(shift.employer) !== String(userId)) throw ApiError.forbidden('You can only manage shifts of your own jobs.');
  return shift;
}

async function listForJob(req, res) {
  const job = await Job.findById(req.params.jobId).lean();
  if (!job) throw ApiError.notFound('Job not found.');
  const isOwner = String(job.employer) === req.user.id;
  const shifts = await Shift.find({ job: job._id, ...(isOwner ? {} : { isActive: true }) }).lean();
  return ok(res, { shifts: shifts.map((s) => shiftView(s)) });
}

async function create(req, res) {
  const job = await loadOwnedJob(req.params.jobId, req.user.id);
  const shift = await Shift.create({ ...req.body, job: job._id, employer: req.user.id });
  await matching.invalidateAll();
  return created(res, { shift: shiftView(shift.toObject()) });
}

const TIME_FIELDS = ['recurrence', 'daysOfWeek', 'date', 'endDate', 'validFrom', 'validUntil', 'startTime', 'endTime'];

async function update(req, res) {
  const shift = await loadOwnedShift(req.params.id, req.user.id);
  const before = JSON.stringify(TIME_FIELDS.map((f) => shift[f]));

  if (req.body.capacity !== undefined && req.body.capacity < shift.assignedStudents.length) {
    throw ApiError.badRequest(`Capacity cannot be lower than the ${shift.assignedStudents.length} students already assigned.`);
  }
  // A full replace of the time fields keeps weekly/once data consistent.
  TIME_FIELDS.forEach((f) => shift.set(f, req.body[f]));
  ['title', 'capacity', 'isActive'].forEach((f) => {
    if (req.body[f] !== undefined) shift.set(f, req.body[f]);
  });
  await shift.save();
  await matching.invalidateAll();

  const changed = before !== JSON.stringify(TIME_FIELDS.map((f) => shift[f]));
  if (changed && shift.assignedStudents.length) {
    const job = await Job.findById(shift.job).select('title').lean();
    await notifyMany(shift.assignedStudents, {
      type: 'shift_changed',
      title: `Shift time changed: ${job?.title || ''} – ${shift.title}`,
      message: 'Your employer changed the timing of a shift you accepted. Please check your schedule for conflicts.',
      link: '/student/shifts',
    });
  }
  return ok(res, { shift: shiftView(shift.toObject()) });
}

async function remove(req, res) {
  const shift = await loadOwnedShift(req.params.id, req.user.id);
  const job = await Job.findById(shift.job).select('title').lean();
  await Promise.all([
    Application.updateMany({ job: shift.job }, { $pull: { requestedShifts: shift._id, offeredShifts: shift._id } }),
    Shift.deleteOne({ _id: shift._id }),
  ]);
  await matching.invalidateAll();
  await notifyMany(shift.assignedStudents, {
    type: 'shift_changed',
    title: `Shift cancelled: ${job?.title || ''} – ${shift.title}`,
    message: 'Your employer removed a shift you were assigned to.',
    link: '/student/shifts',
  });
  return ok(res, { message: 'Shift deleted.' });
}

/** Student: accepted shifts + concrete upcoming occurrences for the next 14 days. */
async function mine(req, res) {
  const shifts = await Shift.find({ assignedStudents: req.user.id, isActive: true })
    .populate({ path: 'job', select: 'title payType hourlyWage monthlySalary currency location company', populate: { path: 'company', select: 'companyName' } })
    .lean();

  const start = today();
  const occurrences = [];
  for (const offset of [0, 7]) {
    occurrences.push(
      ...expandWeek(
        shifts.map((s) => ({
          block: toBlock(s),
          meta: { shiftId: String(s._id), title: s.title, jobId: String(s.job?._id), jobTitle: s.job?.title, companyName: s.job?.company?.companyName },
        })),
        addDays(start, offset)
      )
    );
  }

  return ok(res, {
    shifts: shifts.map((s) => ({
      ...shiftView(s),
      job: s.job
        ? {
            id: String(s.job._id),
            title: s.job.title,
            companyName: s.job.company?.companyName,
            payType: s.job.payType,
            hourlyWage: s.job.hourlyWage,
            monthlySalary: s.job.monthlySalary,
            currency: s.job.currency,
            city: s.job.location?.city,
          }
        : null,
    })),
    upcoming: occurrences.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime)),
  });
}

/** Student gives up an accepted shift. */
async function drop(req, res) {
  const shift = await Shift.findOne({ _id: req.params.id, assignedStudents: req.user.id });
  if (!shift) throw ApiError.notFound('You are not assigned to this shift.');
  shift.assignedStudents.pull(req.user.id);
  await shift.save();
  await matching.invalidateStudent(req.user.id);

  const job = await Job.findById(shift.job).select('title employer').lean();
  await notify(shift.employer, {
    type: 'shift_dropped',
    title: `${req.user.name} dropped a shift`,
    message: `${req.user.name} is no longer available for "${shift.title}" (${job?.title || 'job'}). One spot is open again.`,
    link: `/employer/jobs/${shift.job}/applicants`,
  });
  return ok(res, { message: 'You have been removed from this shift.' });
}

module.exports = { listForJob, create, update, remove, mine, drop };
