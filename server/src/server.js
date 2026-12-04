/** Entry point: connect to MongoDB, then start the HTTP server. */
const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');

async function start() {
  try {
    await connectDB();
  } catch (err) {
    console.error('[startup] Could not connect to MongoDB:', err.message);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[server] GigSync API listening on http://localhost:${config.port}/api (${config.env})`);
    if (!config.aiServiceKey) console.warn('[server] AI_SERVICE_KEY is empty – set the same value in server/.env and ai-service/.env.');
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received, shutting down...`);
    server.close();
    await disconnectDB().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
