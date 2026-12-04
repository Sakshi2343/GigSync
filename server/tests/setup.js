/**
 * Runs before every test file: start a throw-away in-memory MongoDB, connect
 * mongoose, and wipe all collections after each test.
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.MONGODB_URI = '';
process.env.AI_SERVICE_URL = 'http://127.0.0.1:9'; // closed port -> "AI unavailable" unless mocked
process.env.AI_SERVICE_KEY = 'test-key';
process.env.AUTH_RATE_LIMIT = '1000';
process.env.UPLOAD_RATE_LIMIT = '1000';
process.env.GOOGLE_MAPS_API_KEY = '';

const path = require('path');
const os = require('os');
process.env.UPLOAD_DIR_OVERRIDE = path.join(os.tmpdir(), `gigsync-test-uploads-${process.pid}`);

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
require('../src/models');

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  // MongoDB driver 7 loads the 'os' module with a dynamic import(), which Jest's
  // sandbox does not support. Injecting it directly avoids a broken handshake.
  await mongoose.connect(mongo.getUri(), { runtimeAdapters: { os: require('os') } });
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
});

afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
