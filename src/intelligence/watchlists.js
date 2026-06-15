/**
 * Company Watchlists Manager.
 * CRUD operations for user-defined watchlists with pre-built templates.
 */

const db = require('./db');
const { WATCHLIST_TEMPLATES } = require('./company-catalog');

/**
 * Create a new watchlist.
 */
function createWatchlist(data) {
  const id = db.watchlists.create({
    name: data.name,
    description: data.description || '',
    icon: data.icon || '📋',
    autoMonitor: data.autoMonitor !== false,
    scanPriority: data.scanPriority || 'normal'
  });

  // Add companies if provided
  if (data.companyIds && Array.isArray(data.companyIds)) {
    for (const companyId of data.companyIds) {
      db.watchlists.addCompany(id, companyId);
    }
  }

  return db.watchlists.findById(id);
}

/**
 * Create a watchlist from a pre-built template.
 */
async function createFromTemplate(templateName) {
  const template = WATCHLIST_TEMPLATES.find(t =>
    t.name.toLowerCase() === templateName.toLowerCase()
  );
  if (!template) {
    throw new Error(`Template not found: ${templateName}`);
  }

  // Discover or find the companies in the template
  const { discoverCompany } = require('./company-discovery');
  const companyIds = [];

  for (const companyName of template.companies) {
    try {
      const result = await discoverCompany({ companyName });
      if (result.company) {
        companyIds.push(result.company.id);
      }
    } catch (err) {
      console.warn(`Failed to discover ${companyName} for template:`, err.message);
    }
  }

  return createWatchlist({
    name: template.name,
    description: template.description,
    icon: template.icon,
    companyIds
  });
}

/**
 * Update a watchlist.
 */
function updateWatchlist(id, updates) {
  db.watchlists.update(id, updates);
  return db.watchlists.findById(id);
}

/**
 * Delete a watchlist.
 */
function deleteWatchlist(id) {
  db.watchlists.delete(id);
}

/**
 * List all watchlists with company details.
 */
function listWatchlists() {
  const watchlistsData = db.watchlists.list();
  return watchlistsData.map(wl => {
    // Load company summaries for this watchlist
    const companySummaries = wl.companyIds.map(cid => {
      const company = db.companies.findById(cid);
      if (!company) return null;
      return {
        id: company.id,
        companyName: company.companyName,
        domain: company.domain,
        atsProvider: company.atsProvider,
        jobCount: company.jobCount,
        status: company.status
      };
    }).filter(Boolean);

    return {
      ...wl,
      companies: companySummaries,
      totalJobs: companySummaries.reduce((sum, c) => sum + (c.jobCount || 0), 0)
    };
  });
}

/**
 * Get a single watchlist with full details.
 */
function getWatchlist(id) {
  const wl = db.watchlists.findById(id);
  if (!wl) return null;

  const companies = wl.companyIds.map(cid => db.companies.findById(cid)).filter(Boolean);
  return { ...wl, companies };
}

/**
 * Add a company to a watchlist.
 */
function addCompanyToWatchlist(watchlistId, companyId) {
  db.watchlists.addCompany(watchlistId, companyId);
  return db.watchlists.findById(watchlistId);
}

/**
 * Remove a company from a watchlist.
 */
function removeCompanyFromWatchlist(watchlistId, companyId) {
  db.watchlists.removeCompany(watchlistId, companyId);
  return db.watchlists.findById(watchlistId);
}

/**
 * Get available templates.
 */
function getTemplates() {
  return WATCHLIST_TEMPLATES;
}

module.exports = {
  createWatchlist,
  createFromTemplate,
  updateWatchlist,
  deleteWatchlist,
  listWatchlists,
  getWatchlist,
  addCompanyToWatchlist,
  removeCompanyFromWatchlist,
  getTemplates
};
