/** Saved jobs, notifications, earnings, location, contact and health routes. */
const { Router } = require('express');
const ctrl = require('../controllers/miscController');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { contactLimiter } = require('../middleware/rateLimiters');
const s = require('../validators/schemas');

const savedJobs = Router();
savedJobs.use(authenticate, authorize('student'));
savedJobs.get('/', ctrl.savedJobs.list);
savedJobs.post('/:jobId', validate({ params: s.jobIdParam }), ctrl.savedJobs.add);
savedJobs.delete('/:jobId', validate({ params: s.jobIdParam }), ctrl.savedJobs.remove);

const notifications = Router();
notifications.use(authenticate);
notifications.get('/', validate({ query: s.notificationsQuery }), ctrl.notifications.list);
notifications.get('/unread-count', ctrl.notifications.unreadCount);
notifications.patch('/read-all', ctrl.notifications.markAllRead);
notifications.patch('/:id/read', validate({ params: s.idParam }), ctrl.notifications.markRead);

const earnings = Router();
earnings.use(authenticate);
earnings.get('/summary', authorize('student'), ctrl.earnings.summary);
earnings.post('/estimate', validate({ body: s.earningsEstimate }), ctrl.earnings.estimate);

const location = Router();
location.use(authenticate);
location.get('/status', ctrl.location.status);
location.get('/cities', ctrl.location.cities);
location.get('/geocode', validate({ query: s.geocodeQuery }), ctrl.location.geocode);
location.post('/distance', validate({ body: s.distanceBody }), ctrl.location.distance);
location.get('/static-map', validate({ query: s.staticMapQuery }), ctrl.location.staticMap);

const contact = Router();
contact.post('/', contactLimiter, validate({ body: s.contact }), ctrl.contact);

module.exports = { savedJobs, notifications, earnings, location, contact, health: ctrl.health };
