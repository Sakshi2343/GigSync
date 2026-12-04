const { Router } = require('express');
const ctrl = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiters');
const s = require('../validators/schemas');

const router = Router();

router.post('/register', authLimiter, validate({ body: s.register }), ctrl.register);
router.post('/login', authLimiter, validate({ body: s.login }), ctrl.login);
router.get('/me', authenticate, ctrl.me);
router.patch('/password', authenticate, authLimiter, validate({ body: s.changePassword }), ctrl.changePassword);

module.exports = router;
