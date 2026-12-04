const { Router } = require('express');
const misc = require('./miscRoutes');

const router = Router();

router.get('/health', misc.health);
router.use('/auth', require('./authRoutes'));
router.use('/students', require('./studentRoutes'));
router.use('/employers', require('./employerRoutes'));
router.use('/resumes', require('./resumeRoutes'));
router.use('/jobs', require('./jobRoutes'));
router.use('/shifts', require('./shiftRoutes'));
router.use('/schedule', require('./scheduleRoutes'));
router.use('/applications', require('./applicationRoutes'));
router.use('/recommendations', require('./recommendationRoutes'));
router.use('/saved-jobs', misc.savedJobs);
router.use('/notifications', misc.notifications);
router.use('/earnings', misc.earnings);
router.use('/location', misc.location);
router.use('/contact', misc.contact);

module.exports = router;
