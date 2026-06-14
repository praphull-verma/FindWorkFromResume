/**
 * Run summary generator.
 */

const store = require('../storage/store');

async function getRunSummaries(limit = 20) {
  const runs = await store.get('runs');
  return runs.slice(0, limit);
}

async function getLatestRun() {
  const runs = await store.get('runs');
  return runs[0] || null;
}

module.exports = { getRunSummaries, getLatestRun };
