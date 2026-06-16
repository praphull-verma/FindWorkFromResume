/**
 * Intelligence Scheduler.
 * Orchestrates the complete scan pipeline: fetch → normalize → detect changes → match → notify.
 * Supports concurrent scanning with per-provider rate limiting.
 */

const db = require('./db');
const { getRegistry } = require('./adapters/adapter-registry');
const { detectChanges } = require('./change-detector');

let scanInterval = null;
let isScanning = false;
let lastScanResult = null;
let scanProgress = null;

/**
 * Start the intelligence scheduler with configurable intervals.
 */
async function startIntelligenceScheduler() {
  const enabled = db.settings.get('scanEnabled');
  if (enabled !== 'true') {
    console.log('Intelligence Scheduler: disabled');
    return;
  }

  const intervalHours = parseInt(db.settings.get('scanIntervalHours') || '4');
  const intervalMs = intervalHours * 60 * 60 * 1000;

  console.log(`Intelligence Scheduler: starting (interval: ${intervalHours}h)`);

  // Run first scan after a brief delay
  setTimeout(() => {
    runIntelligenceScan().catch(err => console.error('Initial intelligence scan failed:', err.message));
  }, 5000);

  scanInterval = setInterval(() => {
    runIntelligenceScan().catch(err => console.error('Scheduled intelligence scan failed:', err.message));
  }, intervalMs);
}

/**
 * Stop the scheduler.
 */
function stopIntelligenceScheduler() {
  if (scanInterval) {
    clearInterval(scanInterval);
    scanInterval = null;
  }
}

/**
 * Run a full scan cycle across all active/discovered companies.
 * @param {Object} options - { companyId, maxCompanies, concurrency }
 */
async function runIntelligenceScan(options = {}) {
  if (isScanning) {
    return { skipped: true, reason: 'scan-in-progress', progress: scanProgress };
  }

  isScanning = true;
  scanProgress = { phase: 'starting', companiesScanned: 0, totalCompanies: 0, jobsFound: 0, started: Date.now() };

  const scanId = db.scans.create({
    companyId: options.companyId || null,
    metadata: { trigger: options.trigger || 'manual', options }
  });

  try {
    const maxCompanies = parseInt(options.maxCompanies || db.settings.get('maxCompaniesPerScan') || '50');
    const concurrency = parseInt(options.concurrency || db.settings.get('concurrencyLimit') || '10');

    // Get companies to scan
    let companies;
    if (options.companyId) {
      const company = db.companies.findById(options.companyId);
      companies = company ? [company] : [];
    } else {
      companies = db.companies.getForScan(maxCompanies);
    }

    if (companies.length === 0) {
      db.scans.complete(scanId, { jobsFound: 0, error: 'No companies to scan' });
      return { scanId, companiesScanned: 0, reason: 'no-companies' };
    }

    scanProgress.totalCompanies = companies.length;
    scanProgress.phase = 'scanning';

    const registry = getRegistry();
    const results = {
      scanId,
      companiesScanned: 0,
      companiesFailed: 0,
      totalJobsFound: 0,
      totalNewJobs: 0,
      totalUpdatedJobs: 0,
      totalRemovedJobs: 0,
      companyResults: [],
      errors: []
    };

    // Process companies in concurrent batches
    for (let i = 0; i < companies.length; i += concurrency) {
      const batch = companies.slice(i, i + concurrency);

      const batchResults = await Promise.allSettled(
        batch.map(company => scanCompany(company, registry))
      );

      for (let j = 0; j < batchResults.length; j++) {
        const result = batchResults[j];
        const company = batch[j];

        if (result.status === 'fulfilled') {
          const r = result.value;
          results.companiesScanned++;
          results.totalJobsFound += r.jobsFound;
          results.totalNewJobs += r.newJobs;
          results.totalUpdatedJobs += r.updatedJobs;
          results.totalRemovedJobs += r.removedJobs;
          results.companyResults.push({
            companyId: company.id,
            companyName: company.companyName,
            ...r
          });
        } else {
          results.companiesFailed++;
          results.errors.push({
            companyId: company.id,
            companyName: company.companyName,
            error: result.reason?.message || 'Unknown error'
          });
        }

        scanProgress.companiesScanned = results.companiesScanned + results.companiesFailed;
        scanProgress.jobsFound = results.totalJobsFound;
      }
    }

    scanProgress.phase = 'completed';

    // Update scan record
    db.scans.complete(scanId, {
      jobsFound: results.totalJobsFound,
      jobsNew: results.totalNewJobs,
      jobsRemoved: results.totalRemovedJobs,
      jobsUpdated: results.totalUpdatedJobs,
      metadata: {
        companiesScanned: results.companiesScanned,
        companiesFailed: results.companiesFailed,
        duration: Date.now() - scanProgress.started
      }
    });

    lastScanResult = results;
    return results;

  } catch (err) {
    db.scans.complete(scanId, { error: err.message });
    throw err;
  } finally {
    isScanning = false;
    scanProgress = null;
  }
}

/**
 * Scan a single company: fetch jobs via adapter → detect changes.
 */
async function scanCompany(company, registry) {
  if (!company.atsProvider || !company.atsBoardId) {
    // No standard ATS — try Playwright scraper if we have a career URL
    if (company.careerUrl) {
      return scrapeWithPlaywright(company, registry);
    }
    db.companies.update(company.id, { status: 'dormant' });
    return { jobsFound: 0, newJobs: 0, updatedJobs: 0, removedJobs: 0, status: 'no-adapter' };
  }

  if (!registry.isSupported(company.atsProvider)) {
    return { jobsFound: 0, newJobs: 0, updatedJobs: 0, removedJobs: 0, status: 'unsupported-ats' };
  }

  try {
    // Fetch jobs through the adapter
    const fetchedJobs = await registry.fetchJobs(company);

    // Detect changes (new, updated, removed)
    const changes = detectChanges(company.id, fetchedJobs);

    // Update company metadata
    db.companies.update(company.id, {
      lastScanned: new Date().toISOString(),
      jobCount: fetchedJobs.length,
      status: 'active'
    });

    return {
      jobsFound: fetchedJobs.length,
      newJobs: changes.newJobs.length,
      updatedJobs: changes.updatedJobs.length,
      removedJobs: typeof changes.removedJobs === 'number' ? changes.removedJobs : changes.removedJobs.length,
      events: changes.events.length,
      status: 'success'
    };

  } catch (err) {
    db.companies.update(company.id, { status: 'error' });
    throw err;
  }
}

/**
 * Get current scheduler status.
 */
function getIntelligenceSchedulerStatus() {
  return {
    running: scanInterval !== null,
    scanning: isScanning,
    progress: scanProgress,
    lastScan: lastScanResult ? {
      companiesScanned: lastScanResult.companiesScanned,
      totalJobsFound: lastScanResult.totalJobsFound,
      totalNewJobs: lastScanResult.totalNewJobs,
      errors: lastScanResult.errors.length
    } : null
  };
}

/**
 * Configure the scheduler.
 */
function configureIntelligenceScheduler(config) {
  if (config.scanIntervalHours !== undefined) {
    db.settings.set('scanIntervalHours', config.scanIntervalHours);
  }
  if (config.scanEnabled !== undefined) {
    db.settings.set('scanEnabled', String(config.scanEnabled));
  }
  if (config.maxCompaniesPerScan !== undefined) {
    db.settings.set('maxCompaniesPerScan', config.maxCompaniesPerScan);
  }
  if (config.concurrencyLimit !== undefined) {
    db.settings.set('concurrencyLimit', config.concurrencyLimit);
  }

  // Restart if needed
  stopIntelligenceScheduler();
  if (config.scanEnabled) {
    startIntelligenceScheduler();
  }

  return db.settings.getAll();
}

/**
 * Fallback scraper: use Playwright to extract jobs from a career page.
 * Invoked when a company has no recognised ATS but does have a careerUrl.
 */
async function scrapeWithPlaywright(company, registry) {
  const playwrightAdapter = registry.get('playwright');
  if (!playwrightAdapter) {
    console.warn('Playwright adapter not registered — skipping scrape for', company.companyName);
    db.companies.update(company.id, { status: 'dormant' });
    return { jobsFound: 0, newJobs: 0, updatedJobs: 0, removedJobs: 0, status: 'no-playwright' };
  }

  try {
    console.log(`Playwright scrape: ${company.companyName} → ${company.careerUrl}`);
    const fetchedJobs = await playwrightAdapter.fetchJobs(company.careerUrl, {
      companyName: company.companyName,
    });

    // Feed into the same change-detection pipeline as ATS adapters
    const changes = detectChanges(company.id, fetchedJobs);

    db.companies.update(company.id, {
      lastScanned: new Date().toISOString(),
      jobCount: fetchedJobs.length,
      status: 'active',
      atsProvider: 'playwright',          // Mark as scraped
    });

    return {
      jobsFound: fetchedJobs.length,
      newJobs: changes.newJobs.length,
      updatedJobs: changes.updatedJobs.length,
      removedJobs: typeof changes.removedJobs === 'number' ? changes.removedJobs : changes.removedJobs.length,
      events: changes.events.length,
      status: 'scraped',
    };
  } catch (err) {
    console.error(`Playwright scrape failed for ${company.companyName}:`, err.message);
    db.companies.update(company.id, { status: 'error' });
    throw err;
  }
}

module.exports = {
  startIntelligenceScheduler,
  stopIntelligenceScheduler,
  runIntelligenceScan,
  getIntelligenceSchedulerStatus,
  configureIntelligenceScheduler,
  scanCompany
};
