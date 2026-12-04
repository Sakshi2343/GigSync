const { AcademicSchedule, Availability, Shift } = require('../models');
const matching = require('../services/matchingService');
const { expandWeek, checkShift, toBlock } = require('../services/scheduleService');
const { today, startOfWeek, addDays } = require('../utils/time');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');

/**
 * Generic CRUD for the student's own time-block collections.
 * The same logic serves AcademicSchedule and Availability.
 */
function crud(Model, label) {
  return {
    async list(req, res) {
      const items = await Model.find({ student: req.user.id }).sort({ recurrence: -1, startTime: 1 }).lean();
      return ok(res, { items });
    },
    async create(req, res) {
      const item = await Model.create({ ...req.body, student: req.user.id });
      await matching.invalidateStudent(req.user.id);
      return created(res, { item });
    },
    async update(req, res) {
      const item = await Model.findOne({ _id: req.params.id, student: req.user.id });
      if (!item) throw ApiError.notFound(`${label} entry not found.`);
      // Replace all editable fields (missing optional fields are cleared).
      Object.keys(Model.schema.paths)
        .filter((p) => !['_id', '__v', 'student', 'createdAt', 'updatedAt'].includes(p))
        .forEach((p) => item.set(p, req.body[p]));
      await item.save();
      await matching.invalidateStudent(req.user.id);
      return ok(res, { item });
    },
    async remove(req, res) {
      const result = await Model.deleteOne({ _id: req.params.id, student: req.user.id });
      if (result.deletedCount === 0) throw ApiError.notFound(`${label} entry not found.`);
      await matching.invalidateStudent(req.user.id);
      return ok(res, { message: `${label} entry deleted.` });
    },
  };
}

const academic = crud(AcademicSchedule, 'Academic schedule');
const availability = crud(Availability, 'Availability');

async function loadAll(userId) {
  const [acad, avail, shifts] = await Promise.all([
    AcademicSchedule.find({ student: userId }).lean(),
    Availability.find({ student: userId }).lean(),
    Shift.find({ assignedStudents: userId, isActive: true })
      .populate({ path: 'job', select: 'title company', populate: { path: 'company', select: 'companyName' } })
      .lean(),
  ]);
  return { acad, avail, shifts };
}

/** Conflicts between each accepted shift and the student's other commitments. */
function computeConflicts({ acad, avail, shifts }) {
  const base = matching.commitmentsFor({ academic: acad, availability: avail, acceptedShifts: [] }).map((c) => ({
    ...c,
    block: c,
  }));
  const shiftCommitments = shifts.map((s) => ({
    id: String(s._id),
    title: `${s.job?.title || 'Job'} – ${s.title}`,
    type: 'shift',
    mandatory: true,
    block: toBlock(s),
  }));

  return shifts
    .map((s) => {
      const others = [...base, ...shiftCommitments.filter((c) => c.id !== String(s._id))];
      const result = checkShift(toBlock(s), others);
      return {
        shiftId: String(s._id),
        shiftTitle: s.title,
        jobId: s.job ? String(s.job._id) : null,
        jobTitle: s.job?.title,
        ...result,
      };
    })
    .filter((r) => !r.compatible || r.blockedDates.length || r.warnings.length);
}

/** Calendar data for one week: classes, exams, availability and accepted shifts. */
async function week(req, res) {
  const start = startOfWeek(req.validated.query.start || today());
  const data = await loadAll(req.user.id);

  const items = [
    ...data.acad.map((a) => ({
      block: toBlock(a),
      meta: { id: String(a._id), source: 'academic', kind: a.type, title: a.title, location: a.location, isMandatory: a.isMandatory },
    })),
    ...data.avail.map((a) => ({
      block: toBlock(a),
      meta: { id: String(a._id), source: 'availability', kind: a.kind, title: a.note || (a.kind === 'available' ? 'Available' : 'Unavailable') },
    })),
    ...data.shifts.map((s) => ({
      block: toBlock(s),
      meta: {
        id: String(s._id),
        source: 'shift',
        kind: 'shift',
        title: `${s.job?.title || 'Shift'} · ${s.title}`,
        jobId: s.job ? String(s.job._id) : null,
        companyName: s.job?.company?.companyName,
      },
    })),
  ];

  const conflicts = computeConflicts(data);
  const conflictShiftIds = new Set(conflicts.filter((c) => !c.compatible).map((c) => c.shiftId));
  const blocked = new Map(conflicts.map((c) => [c.shiftId, new Set(c.blockedDates)]));

  const events = expandWeek(items, start).map((e) => ({
    ...e,
    conflict: e.source === 'shift' && (conflictShiftIds.has(e.id) || Boolean(blocked.get(e.id)?.has(e.date))),
  }));

  const workHours = events.filter((e) => e.source === 'shift').reduce((s, e) => s + e.hours, 0);
  const classHours = events.filter((e) => e.source === 'academic').reduce((s, e) => s + e.hours, 0);

  return ok(res, {
    weekStart: start,
    weekEnd: addDays(start, 6),
    events,
    conflicts,
    totals: { workHours: Math.round(workHours * 100) / 100, classHours: Math.round(classHours * 100) / 100 },
  });
}

async function conflicts(req, res) {
  const data = await loadAll(req.user.id);
  return ok(res, { conflicts: computeConflicts(data) });
}

module.exports = { academic, availability, week, conflicts, loadAll };
