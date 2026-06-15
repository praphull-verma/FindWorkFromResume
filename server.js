/**
 * ResumePilot v2 — Server entry point.
 */

const http = require('node:http');
const { handleRequest } = require('./src/router');
const { handleCors, sendError } = require('./src/middleware');
const { getConfig, loadEnv } = require('./src/security/secrets');
const store = require('./src/storage/store');
const { startScheduler } = require('./src/queue/scheduler');
const { initDatabase } = require('./src/intelligence/db');
const { startIntelligenceScheduler } = require('./src/intelligence/intelligence-scheduler');

loadEnv();
const config = getConfig();

const server = http.createServer(async (req, res) => {
  try {
    if (handleCors(req, res)) return;
    await handleRequest(req, res);
  } catch (error) {
    console.error('Unhandled error:', error);
    sendError(res, error);
  }
});

let initialized = false;
let initPromise = null;

async function ensureInitialized() {
  if (initialized) return;
  if (!initPromise) {
    initPromise = store.initializeAll().then(() => {
      initDatabase();
      initialized = true;
    });
  }
  await initPromise;
}

// Request handler exported for Vercel Serverless Functions
const handler = async (req, res) => {
  await ensureInitialized();
  try {
    if (handleCors(req, res)) return;
    await handleRequest(req, res);
  } catch (error) {
    console.error('Unhandled error:', error);
    sendError(res, error);
  }
};

if (require.main === module) {
  store.initializeAll()
    .then(async () => {
      server.listen(config.port, () => {
        console.log(`ResumePilot v2 running at http://localhost:${config.port}`);
        console.log(`Dashboard: http://localhost:${config.port}`);
      });

      // Start scheduler if enabled
      try {
        await startScheduler();
      } catch (err) {
        console.error('Failed to start submission scheduler:', err.message);
      }

      // Start Intelligence Engine
      try {
        initDatabase();
        await startIntelligenceScheduler();
      } catch (err) {
        console.error('Failed to start intelligence scheduler:', err.message);
      }
    })
    .catch((error) => {
      console.error('Failed to initialize:', error);
      process.exit(1);
    });
}

module.exports = handler;

