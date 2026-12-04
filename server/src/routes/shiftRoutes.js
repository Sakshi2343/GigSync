const { Router } = require('express');
const ctrl = require('../controllers/shiftController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate);

router.get('/mine', authorize('student'), ctrl.mine);
router.post('/:id/drop', authorize('student'), validate({ params: s.idParam }), ctrl.drop);
router.put('/:id', authorize('employer'), validate({ params: s.idParam, body: s.shiftBody }), ctrl.update);
router.delete('/:id', authorize('employer'), validate({ params: s.idParam }), ctrl.remove);

module.exports = router;
