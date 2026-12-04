const { Router } = require('express');
const jobs = require('../controllers/jobController');
const shifts = require('../controllers/shiftController');
const applications = require('../controllers/applicationController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate);

// Order matters: fixed paths ("/mine") before "/:id".
router.get('/', validate({ query: s.jobSearch }), jobs.search);
router.get('/mine', authorize('employer'), jobs.mine);
router.post('/extract-requirements', authorize('employer'), validate({ body: s.extractRequirements }), jobs.extractRequirements);
router.post('/', authorize('employer'), validate({ body: s.jobCreate }), jobs.create);
router.get('/:id', validate({ params: s.idParam }), jobs.getOne);
router.put('/:id', authorize('employer'), validate({ params: s.idParam, body: s.jobUpdate }), jobs.update);
router.delete('/:id', authorize('employer'), validate({ params: s.idParam }), jobs.remove);

// Shifts of a job
router.get('/:jobId/shifts', validate({ params: s.jobIdParam }), shifts.listForJob);
router.post('/:jobId/shifts', authorize('employer'), validate({ params: s.jobIdParam, body: s.shiftBody }), shifts.create);

// Applicants of a job (employer)
router.get(
  '/:jobId/applications',
  authorize('employer'),
  validate({ params: s.jobIdParam, query: s.applicantsQuery }),
  applications.listForJob
);

module.exports = router;
