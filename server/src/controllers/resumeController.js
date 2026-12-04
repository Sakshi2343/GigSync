/**
 * Resume upload workflow:
 *   1. validate file (type, size, real PDF signature)
 *   2. store it on disk (private folder, random file name)
 *   3. send it to the AI service for text extraction + NLP
 *   4. return the structured result so the student can REVIEW and EDIT it
 *   5. the student confirms via PUT /students/me/profile (with resumeId)
 * If extraction fails, the upload is still kept and the student can fill the
 * profile manually.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config/env');
const { Resume } = require('../models');
const { getOrCreateStudentProfile } = require('../services/profileService');
const aiClient = require('../services/aiClient');
const { isPdfBuffer } = require('../middleware/upload');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');

function publicResume(r) {
  return {
    id: String(r._id),
    originalName: r.originalName,
    sizeBytes: r.sizeBytes,
    status: r.status,
    parseError: r.parseError,
    parsed: r.parsed,
    confirmedAt: r.confirmedAt,
    createdAt: r.createdAt,
  };
}

async function upload(req, res) {
  if (!req.file) throw ApiError.badRequest('Please choose a PDF file to upload (form field "resume").');
  if (!isPdfBuffer(req.file.buffer)) throw ApiError.badRequest('This file is not a valid PDF.');

  const dir = path.join(config.uploadDir, 'resumes', req.user.id);
  await fs.promises.mkdir(dir, { recursive: true });
  const storedPath = path.join(dir, `${crypto.randomUUID()}.pdf`);
  await fs.promises.writeFile(storedPath, req.file.buffer);

  const resume = await Resume.create({
    student: req.user.id,
    originalName: req.file.originalname.slice(0, 200),
    storedPath,
    sizeBytes: req.file.size,
  });

  try {
    const parsed = await aiClient.parseResume(req.file.buffer, req.file.originalname);
    resume.status = 'parsed';
    resume.parsed = parsed;
  } catch (err) {
    resume.status = 'failed';
    resume.parseError =
      err.status === 503
        ? 'Automatic extraction is unavailable right now. Your resume was saved – please fill in your profile manually.'
        : `We could not read this resume: ${err.message} You can fill in your profile manually.`;
  }
  await resume.save();

  const profile = await getOrCreateStudentProfile(req.user.id);
  profile.resume = resume._id;
  await profile.save();

  return created(res, { resume: publicResume(resume) });
}

async function getMine(req, res) {
  const resume = await Resume.findOne({ student: req.user.id }).sort({ createdAt: -1 });
  return ok(res, { resume: resume ? publicResume(resume) : null });
}

async function sendResumeFile(res, resume) {
  const full = await Resume.findById(resume._id).select('+storedPath');
  if (!full || !fs.existsSync(full.storedPath)) throw ApiError.notFound('Resume file not found.');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${(full.originalName || 'resume.pdf').replace(/[^\w.\- ]/g, '_')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(full.storedPath).pipe(res);
}

async function downloadMine(req, res) {
  const resume = await Resume.findOne({ student: req.user.id }).sort({ createdAt: -1 });
  if (!resume) throw ApiError.notFound('You have not uploaded a resume yet.');
  return sendResumeFile(res, resume);
}

module.exports = { upload, getMine, downloadMine, sendResumeFile };
