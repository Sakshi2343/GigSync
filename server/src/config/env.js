/**
 * Central configuration.
 *
 * Every secret (database URI, JWT secret, API keys) is read from environment
 * variables (the server/.env file in development). Nothing sensitive is
 * hardcoded in the source code.
 */
const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';
const isTest = env === 'test';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProd) {
    throw new Error('JWT_SECRET must be set in production.');
  }
  // Development convenience only: a random secret means tokens stop working
  // after every restart, which is a strong hint to set JWT_SECRET in .env.
  jwtSecret = crypto.randomBytes(32).toString('hex');
  if (!isTest) {
    console.warn('[config] JWT_SECRET is not set. Using a temporary random secret (logins reset on restart).');
  }
}

const config = {
  env,
  isProd,
  isTest,
  port: Number(process.env.PORT) || 5050,

  // Database
  mongoUri: process.env.MONGODB_URI || '',
  embeddedDbPort: Number(process.env.EMBEDDED_DB_PORT) || 27027,

  // Auth
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || (isTest ? 4 : 12),

  // CORS: comma separated list of allowed browser origins
  clientOrigins: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),

  // Rate limiting (requests per 15 minutes per IP)
  authRateLimit: Number(process.env.AUTH_RATE_LIMIT) || 30,
  uploadRateLimit: Number(process.env.UPLOAD_RATE_LIMIT) || 20,

  // AI service (Python FastAPI)
  aiServiceUrl: (process.env.AI_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, ''),
  aiServiceKey: process.env.AI_SERVICE_KEY || '',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 20000,

  // Location services
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  googleTravelMode: process.env.GOOGLE_TRAVEL_MODE || 'transit',
  avgCitySpeedKmh: Number(process.env.AVG_CITY_SPEED_KMH) || 22,

  // Uploads
  uploadDir: process.env.UPLOAD_DIR_OVERRIDE || path.resolve(__dirname, '../../uploads'),
  maxResumeBytes: (Number(process.env.MAX_RESUME_MB) || 5) * 1024 * 1024,

  // Recommendation cache lifetime
  recommendationTtlMinutes: Number(process.env.RECOMMENDATION_TTL_MINUTES) || 30,
};

module.exports = config;
