/**
 * Reusable location sub-document.
 * `geo` is a GeoJSON Point ([longitude, latitude] – note the order!) which lets
 * MongoDB run distance queries with a 2dsphere index.
 */
const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (c) =>
          Array.isArray(c) && c.length === 2 && c[0] >= -180 && c[0] <= 180 && c[1] >= -90 && c[1] <= 90,
        message: 'coordinates must be [longitude, latitude]',
      },
    },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    address: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 80 },
    geo: { type: pointSchema, default: undefined },
  },
  { _id: false }
);

module.exports = { locationSchema };
