const { Router } = require('express');
const ctrl = require('../controllers/studentController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate, authorize('student'));

router.get('/me/profile', ctrl.getProfile);
router.put('/me/profile', validate({ body: s.studentProfile }), ctrl.updateProfile);
router.get('/me/dashboard', ctrl.dashboard);

module.exports = router;
