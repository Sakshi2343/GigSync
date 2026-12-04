const { Router } = require('express');
const ctrl = require('../controllers/recommendationController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate);

router.get('/jobs', authorize('student'), validate({ query: s.recommendationsQuery }), ctrl.jobs);
router.get('/jobs/:jobId', authorize('student'), validate({ params: s.jobIdParam }), ctrl.singleJob);
router.get('/candidates/:jobId', authorize('employer'), validate({ params: s.jobIdParam }), ctrl.candidates);

module.exports = router;
