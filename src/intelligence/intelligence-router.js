/**
 * Intelligence API Router.
 * All /api/intelligence/* endpoints for the Career Intelligence Engine.
 */

const { sendJson } = require('../middleware');
const { parseJsonBody } = require('../middleware');
const db = require('./db');
const { discoverCompany, discoverCompanies } = require('./company-discovery');
const { runIntelligenceScan, getIntelligenceSchedulerStatus, configureIntelligenceScheduler } = require('./intelligence-scheduler');
const { listWatchlists, getWatchlist, createWatchlist, updateWatchlist, deleteWatchlist, addCompanyToWatchlist, removeCompanyFromWatchlist, createFromTemplate, getTemplates } = require('./watchlists');
const { scoreIntelligenceJobs, getMatchedJobs } = require('./intelligence-matcher');
const { getNotifications, markRead, markAllRead, getUnreadCount, getProviders } = require('./notifications');
const { getDashboardAnalytics, getQuickStats } = require('./analytics');
const { getRecentEvents, getEventSummary } = require('./change-detector');
const { COMPANY_CATALOG, getIndustries, getCompaniesByIndustry } = require('./company-catalog');
const store = require('../storage/store');

/**
 * Handle intelligence API requests.
 * @returns {boolean} true if request was handled, false if not an intelligence route
 */
async function handleIntelligenceRequest(req, res, pathname, method, url) {
  // Strip the prefix
  const path = pathname.replace(/^\/api\/intelligence/, '');

  // ─── Quick Stats ─────────────────────────────────────────────────────────
  if (path === '/stats' && method === 'GET') {
    return sendJson(res, 200, getQuickStats());
  }

  // ─── Companies ───────────────────────────────────────────────────────────

  if (path === '/companies/discover' && method === 'POST') {
    const body = await parseJsonBody(req);
    try {
      const result = await discoverCompany({
        companyName: body.companyName || body.name,
        domain: body.domain,
        industry: body.industry
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (path === '/companies/bulk' && method === 'POST') {
    const body = await parseJsonBody(req);
    if (!Array.isArray(body.companies)) {
      return sendJson(res, 400, { error: 'companies array is required' });
    }
    const results = await discoverCompanies(body.companies);
    return sendJson(res, 200, { results });
  }

  if (path === '/companies' && method === 'GET') {
    const status = url.searchParams.get('status');
    const ats = url.searchParams.get('ats');
    const search = url.searchParams.get('search');
    const limit = parseInt(url.searchParams.get('limit') || '100');

    let companies;
    if (search) {
      companies = db.companies.search(search);
    } else {
      companies = db.companies.list({ status, atsProvider: ats, limit });
    }
    const total = db.companies.count({ status, atsProvider: ats });
    return sendJson(res, 200, { companies, total });
  }

  if (path.match(/^\/companies\/[^/]+$/) && method === 'GET') {
    const id = path.split('/')[2];
    const company = db.companies.findById(id);
    if (!company) return sendJson(res, 404, { error: 'Company not found' });

    // Include jobs and recent scans
    const jobs = db.jobs.list({ companyId: id, limit: 100 });
    const scans = db.scans.list({ companyId: id, limit: 10 });
    const events = db.events.list({ companyId: id, limit: 20 });

    return sendJson(res, 200, { company, jobs, scans, events });
  }

  if (path.match(/^\/companies\/[^/]+$/) && method === 'DELETE') {
    const id = path.split('/')[2];
    db.companies.delete(id);
    return sendJson(res, 200, { deleted: true });
  }

  // ─── Catalog ─────────────────────────────────────────────────────────────

  if (path === '/catalog' && method === 'GET') {
    return sendJson(res, 200, {
      companies: COMPANY_CATALOG,
      total: COMPANY_CATALOG.length,
      industries: getIndustries()
    });
  }

  if (path === '/catalog/industries' && method === 'GET') {
    return sendJson(res, 200, { industries: getIndustries() });
  }

  if (path.match(/^\/catalog\/industries\/[^/]+$/) && method === 'GET') {
    const industry = decodeURIComponent(path.split('/')[3]);
    const companies = getCompaniesByIndustry(industry);
    return sendJson(res, 200, { industry, companies });
  }

  // ─── Scanning ────────────────────────────────────────────────────────────

  if (path === '/scan' && method === 'POST') {
    const body = await parseJsonBody(req);
    try {
      const result = await runIntelligenceScan({
        companyId: body.companyId,
        maxCompanies: body.maxCompanies,
        concurrency: body.concurrency,
        trigger: 'manual'
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (path === '/scan/status' && method === 'GET') {
    return sendJson(res, 200, getIntelligenceSchedulerStatus());
  }

  if (path === '/scan/configure' && method === 'POST') {
    const body = await parseJsonBody(req);
    const settings = configureIntelligenceScheduler(body);
    return sendJson(res, 200, { settings });
  }

  if (path === '/scan/history' && method === 'GET') {
    const limit = parseInt(url.searchParams.get('limit') || '20');
    const scans = db.scans.list({ limit });
    return sendJson(res, 200, { scans });
  }

  // ─── Jobs ────────────────────────────────────────────────────────────────

  if (path === '/jobs' && method === 'GET') {
    const companyId = url.searchParams.get('companyId');
    const source = url.searchParams.get('source');
    const search = url.searchParams.get('search');
    const active = url.searchParams.get('active');
    const limit = parseInt(url.searchParams.get('limit') || '200');
    const offset = parseInt(url.searchParams.get('offset') || '0');
    const sortBy = url.searchParams.get('sortBy') || 'fetched_at';

    const jobs = db.jobs.list({
      companyId, source, search,
      active: active !== null ? active === 'true' : undefined,
      limit, offset, sortBy
    });
    const total = db.jobs.count({ companyId, active: active !== null ? active === 'true' : undefined });
    return sendJson(res, 200, { jobs, total });
  }

  if (path === '/jobs/feed' && method === 'GET') {
    const limit = parseInt(url.searchParams.get('limit') || '50');
    const since = url.searchParams.get('since');
    const jobs = db.jobs.feed({ limit, since });
    return sendJson(res, 200, { jobs });
  }

  if (path === '/jobs/matched' && method === 'GET') {
    const profile = await store.get('profile');
    if (!profile || Object.keys(profile).length === 0) {
      return sendJson(res, 200, { jobs: [], message: 'No profile configured' });
    }
    const minScore = parseInt(url.searchParams.get('minScore') || '0');
    const limit = parseInt(url.searchParams.get('limit') || '100');
    const jobs = getMatchedJobs(profile, { minScore, limit });
    return sendJson(res, 200, { jobs, profileName: profile.name });
  }

  if (path.match(/^\/jobs\/[^/]+$/) && method === 'GET') {
    const id = path.split('/')[2];
    const job = db.jobs.findById(id);
    if (!job) return sendJson(res, 404, { error: 'Job not found' });

    // Score against profile if available
    const profile = await store.get('profile');
    let scored = job;
    if (profile && Object.keys(profile).length > 0) {
      const [matched] = scoreIntelligenceJobs([job], profile);
      scored = matched;
    }

    return sendJson(res, 200, { job: scored });
  }

  // ─── Watchlists ──────────────────────────────────────────────────────────

  if (path === '/watchlists' && method === 'GET') {
    return sendJson(res, 200, { watchlists: listWatchlists() });
  }

  if (path === '/watchlists' && method === 'POST') {
    const body = await parseJsonBody(req);
    if (!body.name) return sendJson(res, 400, { error: 'name is required' });
    const watchlist = createWatchlist(body);
    return sendJson(res, 201, { watchlist });
  }

  if (path === '/watchlists/templates' && method === 'GET') {
    return sendJson(res, 200, { templates: getTemplates() });
  }

  if (path === '/watchlists/from-template' && method === 'POST') {
    const body = await parseJsonBody(req);
    if (!body.templateName) return sendJson(res, 400, { error: 'templateName is required' });
    try {
      const watchlist = await createFromTemplate(body.templateName);
      return sendJson(res, 201, { watchlist });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (path.match(/^\/watchlists\/[^/]+$/) && method === 'GET') {
    const id = path.split('/')[2];
    const watchlist = getWatchlist(id);
    if (!watchlist) return sendJson(res, 404, { error: 'Watchlist not found' });
    return sendJson(res, 200, { watchlist });
  }

  if (path.match(/^\/watchlists\/[^/]+$/) && method === 'PATCH') {
    const id = path.split('/')[2];
    const body = await parseJsonBody(req);
    const watchlist = updateWatchlist(id, body);
    return sendJson(res, 200, { watchlist });
  }

  if (path.match(/^\/watchlists\/[^/]+$/) && method === 'DELETE') {
    const id = path.split('/')[2];
    deleteWatchlist(id);
    return sendJson(res, 200, { deleted: true });
  }

  if (path.match(/^\/watchlists\/[^/]+\/companies$/) && method === 'POST') {
    const wlId = path.split('/')[2];
    const body = await parseJsonBody(req);
    if (!body.companyId) return sendJson(res, 400, { error: 'companyId is required' });
    const watchlist = addCompanyToWatchlist(wlId, body.companyId);
    return sendJson(res, 200, { watchlist });
  }

  if (path.match(/^\/watchlists\/[^/]+\/companies\/[^/]+$/) && method === 'DELETE') {
    const parts = path.split('/');
    const wlId = parts[2];
    const companyId = parts[4];
    const watchlist = removeCompanyFromWatchlist(wlId, companyId);
    return sendJson(res, 200, { watchlist });
  }

  // ─── Events ──────────────────────────────────────────────────────────────

  if (path === '/events' && method === 'GET') {
    const limit = parseInt(url.searchParams.get('limit') || '100');
    const type = url.searchParams.get('type');
    const companyId = url.searchParams.get('companyId');
    const since = url.searchParams.get('since');
    const events = getRecentEvents({ companyId, eventType: type, limit, since });
    const summary = getEventSummary();
    return sendJson(res, 200, { events, summary });
  }

  // ─── Notifications ───────────────────────────────────────────────────────

  if (path === '/notifications' && method === 'GET') {
    const read = url.searchParams.get('read');
    const limit = parseInt(url.searchParams.get('limit') || '50');
    const notifications = getNotifications({
      read: read !== null ? read === 'true' : undefined,
      limit
    });
    const unread = getUnreadCount();
    return sendJson(res, 200, { notifications, unread });
  }

  if (path.match(/^\/notifications\/[^/]+$/) && method === 'PATCH') {
    const id = path.split('/')[2];
    markRead(id);
    return sendJson(res, 200, { success: true });
  }

  if (path === '/notifications/read-all' && method === 'POST') {
    markAllRead();
    return sendJson(res, 200, { success: true });
  }

  if (path === '/notifications/providers' && method === 'GET') {
    return sendJson(res, 200, { providers: getProviders() });
  }

  // ─── Analytics ───────────────────────────────────────────────────────────

  if (path === '/analytics' && method === 'GET') {
    return sendJson(res, 200, getDashboardAnalytics());
  }

  // ─── Settings ────────────────────────────────────────────────────────────

  if (path === '/settings' && method === 'GET') {
    return sendJson(res, 200, { settings: db.settings.getAll() });
  }

  if (path === '/settings' && method === 'PATCH') {
    const body = await parseJsonBody(req);
    db.settings.setMany(body);
    return sendJson(res, 200, { settings: db.settings.getAll() });
  }

  // Not an intelligence route
  return false;
}

module.exports = { handleIntelligenceRequest };
