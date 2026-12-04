const { Router } = require('express');
const ctrl = require('../controllers/employerController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate, authorize('employer'));

router.get('/me/profile', ctrl.getProfile);
router.put('/me/profile', validate({ body: s.employerProfile }), ctrl.updateProfile);
router.get('/me/dashboard', ctrl.dashboard);

module.exports = router;
