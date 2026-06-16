/**
 * ATS Adapter Registry.
 * Central registry mapping ATS provider names to adapter instances.
 * Auto-selects the correct adapter for a given company/URL.
 */

const GreenhouseAdapter = require('./greenhouse-adapter');
const LeverAdapter = require('./lever-adapter');
const AshbyAdapter = require('./ashby-adapter');
const WorkdayAdapter = require('./workday-adapter');
const SmartRecruitersAdapter = require('./smartrecruiters-adapter');
const ICIMSAdapter = require('./icims-adapter');
const WorkableAdapter = require('./workable-adapter');
const TeamtailorAdapter = require('./teamtailor-adapter');
const JobviteAdapter = require('./jobvite-adapter');
const RecruiteeAdapter = require('./recruitee-adapter');
const PlaywrightAdapter = require('./playwright-adapter');

class AdapterRegistry {
  constructor(config = {}) {
    this.adapters = new Map();
    this.config = config;
    this.registerDefaults();
  }

  registerDefaults() {
    this.register('greenhouse', new GreenhouseAdapter(this.config.greenhouse));
    this.register('lever', new LeverAdapter(this.config.lever));
    this.register('ashby', new AshbyAdapter(this.config.ashby));
    this.register('workday', new WorkdayAdapter(this.config.workday));
    this.register('smartrecruiters', new SmartRecruitersAdapter(this.config.smartrecruiters));
    this.register('icims', new ICIMSAdapter(this.config.icims));
    this.register('workable', new WorkableAdapter(this.config.workable));
    this.register('teamtailor', new TeamtailorAdapter(this.config.teamtailor));
    this.register('jobvite', new JobviteAdapter(this.config.jobvite));
    this.register('recruitee', new RecruiteeAdapter(this.config.recruitee));
    this.register('playwright', new PlaywrightAdapter(this.config.playwright));
  }

  register(name, adapter) {
    this.adapters.set(name, adapter);
  }

  /**
   * Get adapter by ATS provider name.
   * @param {string} atsProvider
   * @returns {IntelligenceAdapter|null}
   */
  get(atsProvider) {
    return this.adapters.get(atsProvider) || null;
  }

  /**
   * Find the right adapter for a URL.
   * @param {string} url
   * @returns {{ adapter: IntelligenceAdapter, atsProvider: string }|null}
   */
  findForUrl(url) {
    for (const [name, adapter] of this.adapters) {
      if (adapter.detect(url)) {
        return { adapter, atsProvider: name };
      }
    }
    return null;
  }

  /**
   * Fetch jobs for a company using the appropriate adapter.
   * @param {Object} company - { atsProvider, atsBoardId, ... }
   * @returns {Promise<Array>} Normalized job objects
   */
  async fetchJobs(company) {
    if (!company.atsProvider || !company.atsBoardId) {
      return [];
    }

    const adapter = this.get(company.atsProvider);
    if (!adapter) {
      console.warn(`No adapter for ATS provider: ${company.atsProvider}`);
      return [];
    }

    try {
      const jobs = await adapter.fetchJobs(company.atsBoardId);
      // Set company ID on all jobs
      return jobs.map(j => ({ ...j, companyId: company.id }));
    } catch (err) {
      console.error(`Adapter ${company.atsProvider} failed for ${company.companyName}:`, err.message);
      throw err;
    }
  }

  /**
   * Get all registered adapter names.
   */
  listAdapters() {
    return [...this.adapters.entries()].map(([name, adapter]) => ({
      name,
      displayName: adapter.name,
      type: adapter.constructor.name
    }));
  }

  /**
   * Check which ATS providers are supported (have adapters).
   */
  isSupported(atsProvider) {
    return this.adapters.has(atsProvider);
  }

  /**
   * Get supported ATS providers.
   */
  getSupportedProviders() {
    return [...this.adapters.keys()];
  }
}

// Singleton instance
let instance = null;

function getRegistry(config = {}) {
  if (!instance) {
    instance = new AdapterRegistry(config);
  }
  return instance;
}

module.exports = { AdapterRegistry, getRegistry };
