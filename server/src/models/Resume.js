const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalName: { type: String, trim: true, maxlength: 200 },
    // Path on the server's disk (outside any public folder). Never sent to clients.
    storedPath: { type: String, required: true, select: false },
    sizeBytes: Number,
    mimeType: { type: String, default: 'application/pdf' },
    status: { type: String, enum: ['uploaded', 'parsed', 'failed'], default: 'uploaded' },
    parseError: String,
    // Structured data returned by the AI service. Only what was actually found.
    parsed: { type: mongoose.Schema.Types.Mixed, default: undefined },
    confirmedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Resume', resumeSchema);
