/**
 * Resume upload handling (multer).
 *
 * The file is kept in memory first so we can validate it *before* writing it to
 * disk: size limit, declared MIME type, and the real file signature ("%PDF-"),
 * because the MIME type sent by the browser can be faked.
 */
const multer = require('multer');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxResumeBytes, files: 1 },
  fileFilter(_req, file, cb) {
    const isPdfName = /\.pdf$/i.test(file.originalname || '');
    if (file.mimetype !== 'application/pdf' || !isPdfName) {
      return cb(ApiError.badRequest('Only PDF files are allowed.'));
    }
    return cb(null, true);
  },
}).single('resume');

function isPdfBuffer(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length > 4 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

module.exports = { resumeUpload, isPdfBuffer };
