/**
 * HTTP API router for ResumePilot v2.
 * Handles all API endpoints and static file serving.
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const { parseJsonBody, sendJson, sendError, createError } = require('./middleware');
const store = require('./storage/store');
const { parseResume, resolveResumeText } = require('./resume/parser');
const { buildProfile, getProfileStrength } = require('./resume/profile-builder');
const { tailorForJob } = require('./resume/tailoring');
const { searchJobs, getStoredJobs } = require('./jobs/discovery');
const { scoreJobs } = require('./scoring/scorer');
const { explainScore, explainJobs } = require('./scoring/explainer');
const { generateDraft, regenerateDraft, getDraft } = require('./drafts/generator');
const { listDrafts } = require('./drafts/versioning');
const { submitApplication } = require('./automation/engine');
const { enqueue, processNext, getQueueStatus, retrySubmission } = require('./queue/submission-queue');
const { runScan, configureScheduler, getSchedulerStatus } = require('./queue/scheduler');
const { getRunSummaries } = require('./queue/run-summary');
const { exportAll, importAll } = require('./storage/export-import');
const audit = require('./logging/audit-log');
const { maskForLog } = require('./security/masking');
const { handleIntelligenceRequest } = require('./intelligence/intelligence-router');
const intelligenceDb = require('./intelligence/db');

const ROOT = process.cwd();

async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const method = req.method;

  // --- Health ---
  if (pathname === '/api/health' && method === 'GET') {
    const apps = await store.get('applications');
    return sendJson(res, 200, {
      ok: true,
      version: '2.0.0',
      applications: apps.length,
      scheduler: getSchedulerStatus(),
      timestamp: new Date().toISOString()
    });
  }

  // --- Intelligence Engine ---
  if (pathname.startsWith('/api/intelligence')) {
    const result = await handleIntelligenceRequest(req, res, pathname, method, url);
    if (result !== false) return;
  }

  // --- Resume ---
  if (pathname === '/api/resume/analyze' && method === 'POST') {
    const body = await parseJsonBody(req);
    const resumeText = await resolveResumeText(body);
    const parsed = parseResume(resumeText);
    const profile = buildProfile(parsed, body.profile || body.preferences || {});
    const strength = getProfileStrength(profile);

    // Store profile
    await store.set('profile', profile);

    // Score against stored jobs
    const jobs = await getStoredJobs();
    const scored = jobs.length > 0 ? explainJobs(scoreJobs(jobs, profile)) : [];

    await audit.log(audit.ACTIONS.PARSE, 'resume', {
      skillsFound: parsed.skills.length,
      sections: parsed.sectionsDetected
    });

    return sendJson(res, 200, {
      parsedProfile: parsed,
      profile,
      strength,
      matchedJobs: scored.slice(0, 50),
      resumeText
    });
  }

  // Legacy analyze endpoint (backward compat)
  if (pathname === '/api/analyze' && method === 'POST') {
    const body = await parseJsonBody(req);
    const resumeText = await resolveResumeText(body);
    const parsed = parseResume(resumeText);
    const profile = buildProfile(parsed, body.profile || {});
    await store.set('profile', profile);

    const jobs = await getStoredJobs();
    const scored = jobs.length > 0 ? scoreJobs(jobs, profile) : [];

    return sendJson(res, 200, { parsedProfile: parsed, matchedJobs: scored, resumeText });
  }

  // --- Job Search ---
  if (pathname === '/api/jobs/search' && method === 'POST') {
    const body = await parseJsonBody(req);
    const query = {
      role: body.role || body.query || '',
      location: body.location || '',
      remote: body.remote !== undefined ? Boolean(body.remote) : true,
      skills: body.skills || [],
      keywords: body.keywords || '',
      company: body.company || '',
      recency: body.recency || 30
    };

    const result = await searchJobs(query, { useCache: body.useCache !== false });

    // Score if profile exists
    const profile = await store.get('profile');
    let scored = result.jobs;
    if (profile && Object.keys(profile).length > 0) {
      scored = explainJobs(scoreJobs(result.jobs, profile));
    }

    return sendJson(res, 200, {
      jobs: scored.slice(0, 2000),
      fromCache: result.fromCache,
      sources: result.sources,
      stats: result.stats
    });
  }

  if (pathname === '/api/jobs' && method === 'GET') {
    const filters = {
      source: url.searchParams.get('source'),
      remote: url.searchParams.get('remote'),
      company: url.searchParams.get('company'),
      title: url.searchParams.get('title'),
      limit: url.searchParams.get('limit') || 2000
    };
    const jobs = await getStoredJobs(filters);

    // Score if profile exists
    const profile = await store.get('profile');
    let scored = jobs;
    if (profile && Object.keys(profile).length > 0) {
      scored = explainJobs(scoreJobs(jobs, profile));
    }

    return sendJson(res, 200, { jobs: scored });
  }

  // Single job
  if (pathname.match(/^\/api\/jobs\/[^/]+$/) && method === 'GET') {
    const jobId = pathname.split('/')[3];
    const jobs = await getStoredJobs();
    const job = jobs.find(j => j.id === jobId);
    if (!job) return sendJson(res, 404, { error: 'Job not found' });

    const profile = await store.get('profile');
    let result = job;
    if (profile && Object.keys(profile).length > 0) {
      const [scored] = scoreJobs([job], profile);
      result = { ...scored, explanation: explainScore(scored) };
    }

    return sendJson(res, 200, { job: result });
  }

  // --- Drafts ---
  if (pathname === '/api/drafts' && method === 'POST') {
    const body = await parseJsonBody(req);
    if (!body.job && !body.jobId) {
      return sendJson(res, 400, { error: 'job or jobId is required' });
    }

    let job = body.job;
    if (!job && body.jobId) {
      const jobs = await getStoredJobs();
      job = jobs.find(j => j.id === body.jobId);
      if (!job) return sendJson(res, 404, { error: 'Job not found' });
    }

    const profile = await store.get('profile');
    const draft = await generateDraft(job, profile, { applicationId: body.applicationId });

    await audit.log(audit.ACTIONS.DRAFT, 'drafts', {
      jobTitle: job.title,
      company: job.company,
      draftId: draft.id
    });

    return sendJson(res, 200, { draft });
  }

  if (pathname === '/api/drafts' && method === 'GET') {
    const filters = {
      jobId: url.searchParams.get('jobId'),
      status: url.searchParams.get('status'),
      limit: url.searchParams.get('limit')
    };
    const drafts = await listDrafts(filters);
    return sendJson(res, 200, { drafts });
  }

  // Delete draft
  if (pathname.match(/^\/api\/drafts\/[^/]+$/) && method === 'DELETE') {
    const draftId = decodeURIComponent(pathname.split('/')[3]);
    const removed = await store.remove('drafts', draftId);
    if (!removed) return sendJson(res, 404, { error: 'Draft not found' });
    await audit.log(audit.ACTIONS.DRAFT, 'drafts', { action: 'deleted', draftId });
    return sendJson(res, 200, { deleted: true, draftId });
  }

  // Draft versions
  if (pathname.match(/^\/api\/drafts\/[^/]+\/versions$/) && method === 'GET') {
    const draftId = pathname.split('/')[3];
    const draft = await getDraft(draftId);
    if (!draft) return sendJson(res, 404, { error: 'Draft not found' });
    return sendJson(res, 200, { draft });
  }

  // --- Applications ---
  if (pathname === '/api/applications' && method === 'GET') {
    const applications = await store.get('applications');
    return sendJson(res, 200, { applications });
  }

  if (pathname === '/api/applications' && method === 'POST') {
    const body = await parseJsonBody(req);
    const application = {
      id: body.id || store.generateId('app'),
      status: body.status || 'Draft ready',
      jobId: body.job?.id || body.jobId || '',
      job: body.job || {},
      draft: body.draft || {},
      resumeFile: body.resumeFile ? { name: body.resumeFile.name, type: body.resumeFile.type } : null,
      portalConfig: body.portalConfig || null,
      portalResult: null,
      createdAt: new Date().toISOString(),
      submittedAt: null
    };

    await store.append('applications', application);

    return sendJson(res, 201, { application });
  }

  // Application delete
  if (pathname.match(/^\/api\/applications\/[^/]+$/) && method === 'DELETE') {
    const id = decodeURIComponent(pathname.split('/')[3]);
    const removed = await store.remove('applications', id);
    if (!removed) return sendJson(res, 404, { error: 'Application not found' });
    return sendJson(res, 200, { deleted: true, id });
  }

  // Application status update
  if (pathname.match(/^\/api\/applications\/[^/]+\/status$/) && method === 'PATCH') {
    const id = pathname.split('/')[3];
    const body = await parseJsonBody(req);
    const updated = await store.update('applications', id, { status: body.status });
    if (!updated) return sendJson(res, 404, { error: 'Application not found' });
    return sendJson(res, 200, { application: updated });
  }

  // Application submit
  if (pathname.match(/^\/api\/applications\/[^/]+\/submit$/) && method === 'POST') {
    const id = pathname.split('/')[3];
    const body = await parseJsonBody(req);

    let application = await store.findById('applications', id);
    if (!application && body.application) {
      application = body.application;
      await store.append('applications', application);
    }
    if (!application) return sendJson(res, 404, { error: 'Application not found' });

    const result = await submitApplication({
      applicationUrl: body.applicationUrl || application.job?.applicationUrl,
      loginUrl: body.loginUrl,
      credentials: body.credentials,
      applicant: body.applicant || {},
      selectors: body.selectors || {},
      resumeFile: body.resumeFile || null,
      resumeText: body.resumeText || '',
      mode: body.mode || (body.dryRun === true ? 'dry-run' : 'submit')
    });

    if (result.submitted) {
      await store.update('applications', id, {
        status: 'Submitted',
        submittedAt: new Date().toISOString(),
        portalResult: result
      });
    }

    await audit.log(
      result.submitted ? audit.ACTIONS.SUBMIT : audit.ACTIONS.FILL,
      'automation',
      { applicationId: id, mode: result.mode, submitted: result.submitted }
    );

    return sendJson(res, 200, { application, result });
  }

  // --- Queue ---
  if (pathname === '/api/queue/submit' && method === 'POST') {
    const body = await parseJsonBody(req);
    if (!body.applicationId) {
      return sendJson(res, 400, { error: 'applicationId is required' });
    }
    const result = await enqueue(body.applicationId, body.payload || body);
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/queue/process' && method === 'POST') {
    const result = await processNext();
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/queue' && method === 'GET') {
    const status = await getQueueStatus();
    return sendJson(res, 200, status);
  }

  // --- Tracker Stats ---
  if (pathname === '/api/tracker-stats' && method === 'GET') {
    const apps = await store.get('applications') || [];
    const stats = { wishlist: 0, applied: 0, interviewing: 0, offer: 0, rejected: 0, archived: 0 };
    for (const app of apps) {
      let s = (app.status || '').toLowerCase();
      if (s === 'submitted') s = 'applied';
      if (stats[s] !== undefined) stats[s]++;
    }
    return sendJson(res, 200, stats);
  }

  // --- Scan ---
  if (pathname === '/api/scan' && method === 'POST') {
    const result = await runScan();
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/scan/status' && method === 'GET') {
    return sendJson(res, 200, getSchedulerStatus());
  }

  if (pathname === '/api/scan/configure' && method === 'POST') {
    const body = await parseJsonBody(req);
    const result = await configureScheduler(body);
    return sendJson(res, 200, { settings: result });
  }

  // --- Logs & Runs ---
  if (pathname === '/api/logs' && method === 'GET') {
    const filters = {
      action: url.searchParams.get('action'),
      module: url.searchParams.get('module'),
      since: url.searchParams.get('since'),
      limit: Number(url.searchParams.get('limit') || 100)
    };
    const logs = await audit.query(filters);
    return sendJson(res, 200, { logs });
  }

  if (pathname === '/api/runs' && method === 'GET') {
    const limit = Number(url.searchParams.get('limit') || 20);
    const runs = await getRunSummaries(limit);
    return sendJson(res, 200, { runs });
  }

  // --- Settings ---
  if (pathname === '/api/settings' && method === 'GET') {
    const settings = await store.get('settings');
    return sendJson(res, 200, { settings: maskForLog(settings) });
  }

  if (pathname === '/api/settings' && method === 'PATCH') {
    const body = await parseJsonBody(req);
    const settings = await store.get('settings');
    const updated = { ...settings, ...body };
    await store.set('settings', updated);
    return sendJson(res, 200, { settings: maskForLog(updated) });
  }

  // --- Profile ---
  if (pathname === '/api/profile' && method === 'GET') {
    const profile = await store.get('profile');
    const strength = getProfileStrength(profile);
    return sendJson(res, 200, { profile, strength });
  }

  if (pathname === '/api/profile' && method === 'PATCH') {
    const body = await parseJsonBody(req);
    const profile = await store.get('profile');
    const updated = { ...profile, ...body, lastUpdated: new Date().toISOString() };
    await store.set('profile', updated);
    return sendJson(res, 200, { profile: updated });
  }

  // --- Export/Import ---
  if (pathname === '/api/export' && method === 'POST') {
    const bundle = await exportAll();
    await audit.log(audit.ACTIONS.EXPORT, 'storage', { collections: Object.keys(bundle) });
    return sendJson(res, 200, bundle);
  }

  if (pathname === '/api/import' && method === 'POST') {
    const body = await parseJsonBody(req);
    const mode = body.mode || 'merge';
    const result = await importAll(body, mode);
    await audit.log(audit.ACTIONS.IMPORT, 'storage', result);
    return sendJson(res, 200, result);
  }

  // --- Static files ---
  const filePath = resolveStaticFile(pathname);
  if (filePath) {
    return sendFile(res, filePath);
  }

  // SPA fallback
  return sendFile(res, path.join(ROOT, 'index.html'));
}

function resolveStaticFile(requestPath) {
  if (requestPath === '/') return path.join(ROOT, 'index.html');
  const candidate = path.join(ROOT, requestPath);
  if (!candidate.startsWith(ROOT)) return null;
  return candidate;
}

async function sendFile(res, filePath) {
  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const types = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon'
    };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    sendJson(res, 404, { error: 'File not found' });
  }
}

module.exports = { handleRequest };
