/**
 * Rate limiting for sensitive endpoints (login/register, uploads, contact form)
 * to slow down brute-force and spam. Limits are configurable through env vars.
 */
const rateLimit = require('express-rate-limit');
const config = require('../config/env');

const message = (text) => ({ success: false, error: { message: text } });

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many attempts. Please wait a few minutes and try again.'),
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.uploadRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many uploads. Please wait a few minutes and try again.'),
});

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many messages sent. Please try again later.'),
});

module.exports = { authLimiter, uploadLimiter, contactLimiter };
