const { Router } = require('express');
const ctrl = require('../controllers/applicationController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate);

// Student
router.post('/', authorize('student'), validate({ body: s.applicationCreate }), ctrl.apply);
router.get('/mine', authorize('student'), ctrl.mine);
router.patch('/:id/withdraw', authorize('student'), validate({ params: s.idParam }), ctrl.withdraw);
router.post('/:id/respond', authorize('student'), validate({ params: s.idParam, body: s.applicationRespond }), ctrl.respond);

// Employer
router.patch('/:id/status', authorize('employer'), validate({ params: s.idParam, body: s.applicationStatus }), ctrl.updateStatus);
router.get('/:id/resume', authorize('employer'), validate({ params: s.idParam }), ctrl.applicantResume);

module.exports = router;
