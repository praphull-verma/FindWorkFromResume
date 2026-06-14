/**
 * ResumePilot v2 — Server entry point.
 */

const http = require('node:http');
const { handleRequest } = require('./src/router');
const { handleCors, sendError } = require('./src/middleware');
const { getConfig, loadEnv } = require('./src/security/secrets');
const store = require('./src/storage/store');
const { startScheduler } = require('./src/queue/scheduler');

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
      console.warn('Scheduler initialization skipped:', err.message);
    }
  })
  .catch((error) => {
    console.error('Failed to initialize:', error);
    process.exit(1);
  });
