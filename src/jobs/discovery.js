/**
 * Job discovery orchestrator.
 * Coordinates all adapters, normalizes, deduplicates, caches, and stores results.
 */

const RssAdapter = require('./adapters/rss-adapter');
const AtsAdapter = require('./adapters/ats-adapter');
const FindworkAdapter = require('./adapters/findwork-adapter');
const { normalizeJobs } = require('./normalizer');
const { deduplicateJobs } = require('./deduplicator');
const JobCache = require('./cache');
const store = require('../storage/store');
const audit = require('../logging/audit-log');

const cache = new JobCache();

// Initialize adapters
function createAdapters(config = {}) {
  return [
    new RssAdapter(config.rss || {}),
    new AtsAdapter(config.ats || {}),
    new FindworkAdapter()
  ];
}

/**
 * Search for jobs across all sources.
 * @param {Object} query - { role, location, remote, skills, keywords, company, recency }
 * @param {Object} options - { useCache, config }
 */
async function searchJobs(query = {}, options = {}) {
  const { useCache = true, config = {} } = options;

  // Check cache first
  if (useCache) {
    const cached = cache.get(query);
    if (cached) {
      return { jobs: cached, fromCache: true, sources: [] };
    }
  }

  const adapters = createAdapters(config);
  const allRawJobs = [];
  const sourceResults = [];

  // Run all adapters in parallel
  const results = await Promise.allSettled(
    adapters.map(async adapter => {
      const startTime = Date.now();
      try {
        const jobs = await adapter.search(query);
        const elapsed = Date.now() - startTime;
        sourceResults.push({
          name: adapter.name,
          count: jobs.length,
          elapsed,
          status: 'ok'
        });
        return jobs;
      } catch (err) {
        const elapsed = Date.now() - startTime;
        sourceResults.push({
          name: adapter.name,
          count: 0,
          elapsed,
          status: 'error',
          error: err.message
        });
        return [];
      }
    })
  );

  for (const result of results) {
    if (result.status === 'fulfilled') {
      allRawJobs.push(...result.value);
    }
  }

  // Store raw jobs
  const existingRaw = await store.get('jobsRaw');
  const mergedRaw = [...allRawJobs, ...existingRaw].slice(0, 5000); // Keep last 5000
  await store.set('jobsRaw', mergedRaw);

  // Normalize
  const normalized = normalizeJobs(allRawJobs);

  // Deduplicate against existing stored jobs
  const existingNormalized = await store.get('jobsNormalized');
  const allNormalized = deduplicateJobs([...normalized, ...existingNormalized]);

  // Apply recency filter
  let filtered = allNormalized;
  if (query.recency) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(query.recency));
    filtered = allNormalized.filter(j => new Date(j.postedAt) >= cutoff);
  }

  // Store normalized jobs
  await store.set('jobsNormalized', allNormalized.slice(0, 5000));

  // Cache results
  cache.set(query, filtered);

  // Audit log
  await audit.log(audit.ACTIONS.SEARCH, 'discovery', {
    query,
    totalRaw: allRawJobs.length,
    normalized: normalized.length,
    deduplicated: filtered.length,
    sources: sourceResults
  });

  return {
    jobs: filtered,
    fromCache: false,
    sources: sourceResults,
    stats: {
      rawFetched: allRawJobs.length,
      normalized: normalized.length,
      deduplicated: allNormalized.length,
      filtered: filtered.length
    }
  };
}

/**
 * Get all stored jobs (no new fetching).
 */
async function getStoredJobs(filters = {}) {
  let jobs = await store.get('jobsNormalized');

  if (filters.source) {
    jobs = jobs.filter(j => j.source.toLowerCase().includes(filters.source.toLowerCase()));
  }
  if (filters.remote === true || filters.remote === 'true') {
    jobs = jobs.filter(j => j.remote);
  }
  if (filters.company) {
    jobs = jobs.filter(j => j.company.toLowerCase().includes(filters.company.toLowerCase()));
  }
  if (filters.title) {
    jobs = jobs.filter(j => j.title.toLowerCase().includes(filters.title.toLowerCase()));
  }
  if (filters.limit) {
    jobs = jobs.slice(0, Number(filters.limit));
  }

  return jobs;
}

function clearCache() {
  cache.clear();
}

module.exports = { searchJobs, getStoredJobs, clearCache, createAdapters };
