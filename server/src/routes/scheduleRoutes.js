const { Router } = require('express');
const ctrl = require('../controllers/scheduleController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const s = require('../validators/schemas');

const router = Router();
router.use(authenticate, authorize('student'));

router.get('/academic', ctrl.academic.list);
router.post('/academic', validate({ body: s.academicBody }), ctrl.academic.create);
router.put('/academic/:id', validate({ params: s.idParam, body: s.academicBody }), ctrl.academic.update);
router.delete('/academic/:id', validate({ params: s.idParam }), ctrl.academic.remove);

router.get('/availability', ctrl.availability.list);
router.post('/availability', validate({ body: s.availabilityBody }), ctrl.availability.create);
router.put('/availability/:id', validate({ params: s.idParam, body: s.availabilityBody }), ctrl.availability.update);
router.delete('/availability/:id', validate({ params: s.idParam }), ctrl.availability.remove);

router.get('/week', validate({ query: s.weekQuery }), ctrl.week);
router.get('/conflicts', ctrl.conflicts);

module.exports = router;
