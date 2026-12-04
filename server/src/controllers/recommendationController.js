const { Job, Application } = require('../models');
const matching = require('../services/matchingService');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/response');

/** Student: ranked job recommendations (hard schedule constraints respected). */
async function jobs(req, res) {
  const data = await matching.computeJobRecommendations(req.user.id, { refresh: req.validated.query.refresh === true });
  return ok(res, data);
}

/** Student: compatibility with a single job, including per-shift conflicts. */
async function singleJob(req, res) {
  const result = await matching.matchSingleJob(req.user.id, req.params.jobId);
  return ok(res, { match: result });
}

/**
 * Employer: best candidates for one of their jobs.
 * Only non-sensitive fields are returned (no email, phone, address or timetable).
 */
async function candidates(req, res) {
  const job = await Job.findById(req.params.jobId).lean();
  if (!job) throw ApiError.notFound('Job not found.');
  if (String(job.employer) !== req.user.id) throw ApiError.forbidden('You can only view candidates for your own jobs.');

  const [ranked, applied] = await Promise.all([
    matching.rankStudentsForJob(job, null),
    Application.find({ job: job._id }).select('student status').lean(),
  ]);
  const appliedMap = new Map(applied.map((a) => [String(a.student), a.status]));

  const list = [...ranked.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((r) => {
      const p = r.profile;
      const [first, ...rest] = (r.user?.name || 'Student').split(' ');
      const highest = (p.education || []).slice().sort((a, b) => (b.endYear || 0) - (a.endYear || 0))[0];
      return {
        studentId: r.studentId,
        displayName: rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first, // first name + initial only
        headline: p.headline,
        city: p.location?.city,
        skills: p.skills,
        education: highest ? { degree: highest.degree, field: highest.field, institution: highest.institution } : null,
        experienceMonths: p.experienceMonths(),
        score: r.score,
        compatible: r.compatible,
        breakdown: r.breakdown,
        matchedSkills: r.matchedSkills,
        missingSkills: r.missingSkills,
        explanation: r.explanation,
        compatibleShiftCount: (r.shifts || []).filter((s) => s.compatible).length,
        totalShiftCount: (r.shifts || []).length,
        applicationStatus: appliedMap.get(r.studentId) || null,
      };
    });

  return ok(res, { job: { id: String(job._id), title: job.title }, candidates: list });
}

module.exports = { jobs, singleJob, candidates };
