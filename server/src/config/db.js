/**
 * MongoDB connection.
 *
 * - If MONGODB_URI is set (e.g. MongoDB Atlas), we connect to it.
 * - In development, if it is NOT set, we start an embedded MongoDB server
 *   (mongodb-memory-server) that stores its data in server/.data/db so it
 *   survives restarts. This lets the project run without installing MongoDB.
 * - In production MONGODB_URI is mandatory.
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const config = require('./env');

let embeddedServer = null;

async function startEmbeddedMongo() {
  // Lazy require: this package is a dev dependency and is never loaded in production.
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const dbPath = path.resolve(__dirname, '../../.data/db');
  fs.mkdirSync(dbPath, { recursive: true });

  embeddedServer = await MongoMemoryServer.create({
    instance: {
      dbPath,
      storageEngine: 'wiredTiger',
      port: config.embeddedDbPort,
      dbName: 'gigsync',
    },
  });
  return embeddedServer.getUri('gigsync');
}

async function connectDB() {
  let uri = config.mongoUri;
  let mode = 'external';

  if (!uri) {
    if (config.isProd) {
      throw new Error('MONGODB_URI is required in production.');
    }
    uri = await startEmbeddedMongo();
    mode = 'embedded';
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  // Build indexes declared in the schemas (2dsphere, text, unique...).
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  if (mode === 'embedded') {
    console.warn(
      `[db] Using EMBEDDED development MongoDB at ${uri} (data in server/.data/db). ` +
        'Set MONGODB_URI in server/.env to use MongoDB Atlas.'
    );
  } else {
    console.log(`[db] Connected to MongoDB (${mongoose.connection.host}).`);
  }
  return mode;
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (embeddedServer) {
    // doCleanup:false keeps the data folder so the next start sees the same data.
    await embeddedServer.stop({ doCleanup: false });
    embeddedServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
