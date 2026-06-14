/**
 * Job scan scheduler.
 * Runs job searches on a configurable interval, scores results,
 * drafts for top matches, and queues them for review.
 */

const store = require('../storage/store');
const { searchJobs } = require('../jobs/discovery');
const { scoreJobs } = require('../scoring/scorer');
const { explainJobs } = require('../scoring/explainer');
const { buildProfile } = require('../resume/profile-builder');
const { generateDraft } = require('../drafts/generator');
const audit = require('../logging/audit-log');

let scanInterval = null;
let isScanning = false;
let lastScanResult = null;

async function startScheduler() {
  const settings = await store.get('settings');
  if (!settings.scanEnabled) {
    console.log('Scheduler: scanning is disabled');
    return;
  }

  const intervalMs = (settings.scanIntervalHours || 6) * 60 * 60 * 1000;
  console.log(`Scheduler: starting with interval ${settings.scanIntervalHours}h`);

  // Run immediately, then on interval
  runScan().catch(err => console.error('Initial scan failed:', err.message));

  scanInterval = setInterval(() => {
    runScan().catch(err => console.error('Scheduled scan failed:', err.message));
  }, intervalMs);

  await audit.log(audit.ACTIONS.SCAN_START, 'scheduler', {
    intervalHours: settings.scanIntervalHours,
    sources: settings.scanSources
  });
}

function stopScheduler() {
  if (scanInterval) {
    clearInterval(scanInterval);
    scanInterval = null;
  }
  console.log('Scheduler: stopped');
}

async function runScan() {
  if (isScanning) {
    console.log('Scheduler: scan already in progress, skipping');
    return { skipped: true };
  }

  isScanning = true;
  const scanStart = Date.now();

  try {
    await audit.log(audit.ACTIONS.SCAN_START, 'scheduler', { triggered: 'auto' });

    const settings = await store.get('settings');
    const profile = await store.get('profile');

    if (!profile || Object.keys(profile).length === 0) {
      console.log('Scheduler: no profile configured, skipping scan');
      return { skipped: true, reason: 'no-profile' };
    }

    // Build the search query from profile/settings
    const query = {
      role: settings.scanQuery?.role || (profile.targetRoles || [])[0] || '',
      location: settings.scanQuery?.location || (profile.targetLocations || [])[0] || '',
      remote: settings.scanQuery?.remote !== false,
      keywords: settings.scanQuery?.keywords || '',
      recency: 7 // Only last 7 days
    };

    // Search
    const searchResult = await searchJobs(query, { useCache: false });

    // Score
    const scored = scoreJobs(searchResult.jobs, profile);
    const explained = explainJobs(scored);

    // Filter top matches (score >= 50)
    const topMatches = explained.filter(j => j.score >= 50);

    // Auto-draft for top matches (score >= 70)
    const autoDrafted = [];
    const highMatches = topMatches.filter(j => j.score >= 70);

    for (const job of highMatches.slice(0, 5)) { // Max 5 auto-drafts per scan
      try {
        const existingDrafts = (await store.get('drafts')).filter(d => d.jobId === job.id);
        if (existingDrafts.length === 0) {
          const draft = await generateDraft(job, profile);
          autoDrafted.push({ jobId: job.id, draftId: draft.id, title: job.title });
        }
      } catch (err) {
        console.error(`Failed to auto-draft for ${job.title}:`, err.message);
      }
    }

    const scanResult = {
      id: store.generateId('run'),
      timestamp: new Date().toISOString(),
      duration: Date.now() - scanStart,
      query,
      stats: {
        totalFetched: searchResult.stats?.rawFetched || 0,
        normalized: searchResult.stats?.normalized || 0,
        deduplicated: searchResult.stats?.deduplicated || 0,
        scored: scored.length,
        topMatches: topMatches.length,
        autoDrafted: autoDrafted.length
      },
      sources: searchResult.sources,
      topJobs: topMatches.slice(0, 10).map(j => ({
        id: j.id,
        title: j.title,
        company: j.company,
        score: j.score,
        source: j.source
      })),
      autoDrafted,
      status: 'completed'
    };

    await store.append('runs', scanResult);
    lastScanResult = scanResult;

    await audit.log(audit.ACTIONS.SCAN_END, 'scheduler', {
      jobsFound: topMatches.length,
      drafted: autoDrafted.length,
      duration: scanResult.duration
    });

    console.log(`Scheduler: scan complete — ${topMatches.length} matches, ${autoDrafted.length} auto-drafted`);
    return scanResult;

  } finally {
    isScanning = false;
  }
}

async function configureScheduler(config) {
  const settings = await store.get('settings');
  const updated = {
    ...settings,
    ...(config.scanIntervalHours !== undefined && { scanIntervalHours: config.scanIntervalHours }),
    ...(config.scanEnabled !== undefined && { scanEnabled: config.scanEnabled }),
    ...(config.scanSources && { scanSources: config.scanSources }),
    ...(config.scanQuery && { scanQuery: { ...settings.scanQuery, ...config.scanQuery } })
  };
  await store.set('settings', updated);

  // Restart scheduler if running
  stopScheduler();
  if (updated.scanEnabled) {
    await startScheduler();
  }

  return updated;
}

function getSchedulerStatus() {
  return {
    running: scanInterval !== null,
    scanning: isScanning,
    lastScan: lastScanResult,
    nextScanIn: scanInterval ? 'interval-based' : 'not-scheduled'
  };
}

module.exports = { startScheduler, stopScheduler, runScan, configureScheduler, getSchedulerStatus };
