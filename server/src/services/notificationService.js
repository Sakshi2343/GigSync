/**
 * In-app notifications. A failure to create a notification must never break
 * the main action (e.g. submitting an application), so errors are logged.
 */
const Notification = require('../models/Notification');

async function notify(userId, { type = 'system', title, message, link }) {
  try {
    return await Notification.create({ user: userId, type, title, message, link });
  } catch (err) {
    console.error('[notify] failed to create notification:', err.message);
    return null;
  }
}

async function notifyMany(userIds, payload) {
  const unique = [...new Set(userIds.map(String))];
  if (unique.length === 0) return;
  try {
    await Notification.insertMany(unique.map((user) => ({ user, ...payload })));
  } catch (err) {
    console.error('[notify] failed to create notifications:', err.message);
  }
}

module.exports = { notify, notifyMany };
