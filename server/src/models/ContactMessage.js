const mongoose = require('mongoose');

const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true, required: true, maxlength: 120 },
    subject: { type: String, trim: true, maxlength: 140 },
    message: { type: String, trim: true, required: true, maxlength: 3000 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ContactMessage', contactMessageSchema);
