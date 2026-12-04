/**
 * Converts every error into the standard JSON error response.
 * Known errors (validation, bad ids, duplicates, upload limits) get a clear
 * 4xx message; anything unexpected is logged and returned as a generic 500
 * so internal details never leak to the client.
 */
const mongoose = require('mongoose');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const config = require('../config/env');

function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = 500;
  let message = 'Something went wrong on our side. Please try again.';
  let details;

  if (err instanceof ApiError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = `Validation failed – ${details[0]?.message || 'invalid data'}`;
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid value for ${err.path}.`;
  } else if (err && err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = field === 'email' ? 'An account with this email already exists.' : `Duplicate value for ${field}.`;
  } else if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. Maximum size is ${Math.round(config.maxResumeBytes / 1024 / 1024)} MB.`
        : `Upload error: ${err.message}`;
  } else if (err && err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON.';
  } else if (err && err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large.';
  }

  if (status >= 500 && !(err instanceof ApiError)) {
    console.error('[error]', req.method, req.originalUrl, err); // unexpected: log the full stack
  } else if (status >= 500 && !config.isTest) {
    console.warn(`[warn] ${req.method} ${req.originalUrl} -> ${status}: ${message}`);
  }

  res.status(status).json({ success: false, error: { message, ...(details ? { details } : {}) } });
}

module.exports = { notFound, errorHandler };
