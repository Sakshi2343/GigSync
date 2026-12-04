const { Router } = require('express');
const ctrl = require('../controllers/resumeController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadLimiter } = require('../middleware/rateLimiters');
const { resumeUpload } = require('../middleware/upload');

const router = Router();
router.use(authenticate, authorize('student'));

router.post('/', uploadLimiter, resumeUpload, ctrl.upload);
router.get('/me', ctrl.getMine);
router.get('/me/file', ctrl.downloadMine);

module.exports = router;
