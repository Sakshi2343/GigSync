/** Smaller controllers: saved jobs, notifications, earnings, location, contact, health. */
const mongoose = require('mongoose');
const { Job, SavedJob, Notification, ContactMessage, Shift } = require('../models');
const matching = require('../services/matchingService');
const earnings = require('../services/earningsService');
const location = require('../services/locationService');
const aiClient = require('../services/aiClient');
const ApiError = require('../utils/ApiError');
const { ok, created, pagination } = require('../utils/response');

// ---------- saved jobs ----------

const savedJobs = {
  async list(req, res) {
    const saved = await SavedJob.find({ student: req.user.id })
      .sort({ createdAt: -1 })
      .populate({ path: 'job', populate: { path: 'company', select: 'companyName' } })
      .lean();
    const valid = saved.filter((s) => s.job);
    const shifts = await Shift.find({ job: { $in: valid.map((s) => s.job._id) }, isActive: true }).lean();
    return ok(res, {
      items: valid.map((s) => ({
        savedAt: s.createdAt,
        job: matching.jobSummary(s.job, shifts.filter((x) => String(x.job) === String(s.job._id))),
      })),
    });
  },
  async add(req, res) {
    const job = await Job.exists({ _id: req.params.jobId });
    if (!job) throw ApiError.notFound('Job not found.');
    await SavedJob.updateOne(
      { student: req.user.id, job: req.params.jobId },
      { $setOnInsert: { student: req.user.id, job: req.params.jobId } },
      { upsert: true }
    );
    return created(res, { saved: true });
  },
  async remove(req, res) {
    await SavedJob.deleteOne({ student: req.user.id, job: req.params.jobId });
    return ok(res, { saved: false });
  },
};

// ---------- notifications ----------

const notifications = {
  async list(req, res) {
    const q = req.validated.query;
    const { page, limit, skip } = pagination(q, 20, 50);
    const filter = { user: req.user.id, ...(q.unread ? { read: false } : {}) };
    const [items, total, unread] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user.id, read: false }),
    ]);
    return ok(res, { items: items.map((n) => ({ ...n, id: String(n._id) })), total, unread, page, limit });
  },
  async unreadCount(req, res) {
    return ok(res, { unread: await Notification.countDocuments({ user: req.user.id, read: false }) });
  },
  async markRead(req, res) {
    const result = await Notification.updateOne({ _id: req.params.id, user: req.user.id }, { read: true });
    if (result.matchedCount === 0) throw ApiError.notFound('Notification not found.');
    return ok(res, { read: true });
  },
  async markAllRead(req, res) {
    const result = await Notification.updateMany({ user: req.user.id, read: false }, { read: true });
    return ok(res, { updated: result.modifiedCount });
  },
};

// ---------- earnings ----------

const earningsCtrl = {
  async summary(req, res) {
    return ok(res, await earnings.summary(req.user.id));
  },
  async estimate(req, res) {
    return ok(res, earnings.estimate(req.body));
  },
};

// ---------- location ----------

const locationCtrl = {
  async status(_req, res) {
    return ok(res, location.status());
  },
  async cities(_req, res) {
    return ok(res, { cities: location.listCities() });
  },
  async geocode(req, res) {
    const result = await location.geocode(req.validated.query.address);
    if (!result) throw ApiError.notFound('Location not found. Try a city name, or use your current location.');
    return ok(res, result);
  },
  async distance(req, res) {
    const { origin, destinations } = req.body;
    return ok(res, { results: await location.travelInfo(origin, destinations), provider: location.status().provider });
  },
  async staticMap(req, res) {
    const { lat, lng, markers } = req.validated.query;
    const points = (markers || '')
      .split(';')
      .map((pair) => pair.split(',').map(Number))
      .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
      .map(([a, b]) => ({ lat: a, lng: b }));
    const image = await location.staticMap({ center: { lat, lng }, markers: points });
    res.setHeader('Content-Type', image.contentType);
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.send(image.buffer);
  },
};

// ---------- contact & health ----------

async function contact(req, res) {
  await ContactMessage.create(req.body);
  return created(res, { message: 'Thanks for reaching out! We will get back to you soon.' });
}

async function health(_req, res) {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const ai = await aiClient.health();
  return ok(res, {
    status: 'ok',
    database: states[mongoose.connection.readyState] || 'unknown',
    aiService: ai.ok ? 'up' : 'down',
    aiEngine: ai.engine,
    location: location.status().provider,
    time: new Date().toISOString(),
  });
}

module.exports = { savedJobs, notifications, earnings: earningsCtrl, location: locationCtrl, contact, health };
