/**
 * Intelligence Engine — SQLite Database Layer.
 * Uses Node.js 24's built-in node:sqlite module (no external deps).
 * All intelligence data lives in a single SQLite file: data/intelligence.db
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'data')
  : path.join(process.cwd(), 'data');

let db = null;

/**
 * Initialize the database and create all tables.
 */
function initDatabase() {
  if (db) return db;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const dbPath = path.join(DATA_DIR, 'intelligence.db');

  db = new DatabaseSync(dbPath);

  // Enable WAL mode for better concurrent read performance
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');

  createTables();
  return db;
}

function createTables() {
  db.exec(`
    -- Companies discovered by the intelligence engine
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      domain TEXT,
      career_url TEXT,
      ats_provider TEXT,
      ats_board_id TEXT,
      jobs_api_url TEXT,
      discovered_at TEXT NOT NULL,
      last_scanned TEXT,
      job_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'discovered',
      industry TEXT,
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_companies_domain ON companies(domain);
    CREATE INDEX IF NOT EXISTS idx_companies_ats ON companies(ats_provider);
    CREATE INDEX IF NOT EXISTS idx_companies_status ON companies(status);
    CREATE INDEX IF NOT EXISTS idx_companies_name ON companies(company_name COLLATE NOCASE);

    -- Jobs discovered by the intelligence engine
    CREATE TABLE IF NOT EXISTS intelligence_jobs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      company_id TEXT,
      location TEXT DEFAULT '',
      remote INTEGER DEFAULT 0,
      hybrid INTEGER DEFAULT 0,
      salary_min REAL,
      salary_max REAL,
      currency TEXT DEFAULT 'USD',
      department TEXT DEFAULT '',
      employment_type TEXT DEFAULT '',
      experience_level TEXT DEFAULT '',
      skills TEXT DEFAULT '[]',
      description TEXT DEFAULT '',
      application_url TEXT DEFAULT '',
      source TEXT DEFAULT '',
      source_type TEXT DEFAULT '',
      source_id TEXT DEFAULT '',
      posted_at TEXT,
      fetched_at TEXT NOT NULL,
      content_hash TEXT,
      is_active INTEGER DEFAULT 1,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_company ON intelligence_jobs(company_id);
    CREATE INDEX IF NOT EXISTS idx_jobs_title ON intelligence_jobs(title);
    CREATE INDEX IF NOT EXISTS idx_jobs_active ON intelligence_jobs(is_active);
    CREATE INDEX IF NOT EXISTS idx_jobs_posted ON intelligence_jobs(posted_at);
    CREATE INDEX IF NOT EXISTS idx_jobs_source ON intelligence_jobs(source);
    CREATE INDEX IF NOT EXISTS idx_jobs_hash ON intelligence_jobs(content_hash);
    CREATE INDEX IF NOT EXISTS idx_jobs_source_id ON intelligence_jobs(source_id);

    -- Change detection events
    CREATE TABLE IF NOT EXISTS intelligence_events (
      id TEXT PRIMARY KEY,
      job_id TEXT,
      company_id TEXT,
      event_type TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      diff TEXT DEFAULT '{}',
      snapshot TEXT DEFAULT '{}',
      FOREIGN KEY (job_id) REFERENCES intelligence_jobs(id) ON DELETE SET NULL,
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_type ON intelligence_events(event_type);
    CREATE INDEX IF NOT EXISTS idx_events_time ON intelligence_events(timestamp);
    CREATE INDEX IF NOT EXISTS idx_events_company ON intelligence_events(company_id);
    CREATE INDEX IF NOT EXISTS idx_events_job ON intelligence_events(job_id);

    -- User watchlists
    CREATE TABLE IF NOT EXISTS watchlists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      icon TEXT DEFAULT '📋',
      auto_monitor INTEGER DEFAULT 1,
      scan_priority TEXT DEFAULT 'normal',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Watchlist-company junction table
    CREATE TABLE IF NOT EXISTS watchlist_companies (
      watchlist_id TEXT NOT NULL,
      company_id TEXT NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (watchlist_id, company_id),
      FOREIGN KEY (watchlist_id) REFERENCES watchlists(id) ON DELETE CASCADE,
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
    );

    -- Notifications
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT DEFAULT '',
      job_id TEXT,
      company_id TEXT,
      score REAL,
      read INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (job_id) REFERENCES intelligence_jobs(id) ON DELETE SET NULL,
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notif_read ON notifications(read);
    CREATE INDEX IF NOT EXISTS idx_notif_time ON notifications(created_at);
    CREATE INDEX IF NOT EXISTS idx_notif_type ON notifications(type);

    -- Scan history
    CREATE TABLE IF NOT EXISTS intelligence_scans (
      id TEXT PRIMARY KEY,
      company_id TEXT,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      status TEXT DEFAULT 'running',
      jobs_found INTEGER DEFAULT 0,
      jobs_new INTEGER DEFAULT 0,
      jobs_removed INTEGER DEFAULT 0,
      jobs_updated INTEGER DEFAULT 0,
      error TEXT,
      metadata TEXT DEFAULT '{}',
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_scans_company ON intelligence_scans(company_id);
    CREATE INDEX IF NOT EXISTS idx_scans_status ON intelligence_scans(status);

    -- Intelligence settings (key-value store)
    CREATE TABLE IF NOT EXISTS intelligence_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Seed default settings if empty
  const count = db.prepare('SELECT COUNT(*) as cnt FROM intelligence_settings').get();
  if (count.cnt === 0) {
    const defaults = {
      scanIntervalHours: '4',
      scanEnabled: 'false',
      maxCompaniesPerScan: '50',
      concurrencyLimit: '10',
      autoMatchThreshold: '60',
      notifyOnNewMatch: 'true',
      notifyOnDreamCompany: 'true',
      playwrightEnabled: 'false'
    };
    const insert = db.prepare('INSERT INTO intelligence_settings (key, value, updated_at) VALUES (?, ?, ?)');
    const now = new Date().toISOString();
    for (const [key, value] of Object.entries(defaults)) {
      insert.run(key, value, now);
    }
  }
}

// ─── ID Generation ───────────────────────────────────────────────────────────

function generateId(prefix = '') {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(4).toString('hex');
  return prefix ? `${prefix}-${ts}-${rand}` : `${ts}-${rand}`;
}

// ─── Companies ───────────────────────────────────────────────────────────────

const companies = {
  insert(company) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO companies (id, company_name, domain, career_url, ats_provider, ats_board_id,
        jobs_api_url, discovered_at, last_scanned, job_count, status, industry, metadata, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const id = company.id || generateId('comp');
    stmt.run(
      id, company.companyName, company.domain || null, company.careerUrl || null,
      company.atsProvider || null, company.atsBoardId || null, company.jobsApiUrl || null,
      company.discoveredAt || now, company.lastScanned || null, company.jobCount || 0,
      company.status || 'discovered', company.industry || null,
      JSON.stringify(company.metadata || {}), now, now
    );
    return id;
  },

  upsertByDomain(company) {
    const existing = this.findByDomain(company.domain);
    if (existing) {
      this.update(existing.id, company);
      return existing.id;
    }
    return this.insert(company);
  },

  update(id, updates) {
    const now = new Date().toISOString();
    const fields = [];
    const values = [];

    const fieldMap = {
      companyName: 'company_name', domain: 'domain', careerUrl: 'career_url',
      atsProvider: 'ats_provider', atsBoardId: 'ats_board_id', jobsApiUrl: 'jobs_api_url',
      lastScanned: 'last_scanned', jobCount: 'job_count', status: 'status',
      industry: 'industry', metadata: 'metadata'
    };

    for (const [key, col] of Object.entries(fieldMap)) {
      if (updates[key] !== undefined) {
        fields.push(`${col} = ?`);
        values.push(key === 'metadata' ? JSON.stringify(updates[key]) : updates[key]);
      }
    }

    if (fields.length === 0) return;
    fields.push('updated_at = ?');
    values.push(now, id);

    db.prepare(`UPDATE companies SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM companies WHERE id = ?').get(id);
    return row ? deserializeCompany(row) : null;
  },

  findByDomain(domain) {
    if (!domain) return null;
    const row = db.prepare('SELECT * FROM companies WHERE domain = ? COLLATE NOCASE').get(domain);
    return row ? deserializeCompany(row) : null;
  },

  findByName(name) {
    if (!name) return null;
    const row = db.prepare('SELECT * FROM companies WHERE company_name = ? COLLATE NOCASE').get(name);
    return row ? deserializeCompany(row) : null;
  },

  search(query) {
    const pattern = `%${query}%`;
    const rows = db.prepare(
      'SELECT * FROM companies WHERE company_name LIKE ? OR domain LIKE ? ORDER BY company_name COLLATE NOCASE LIMIT 100'
    ).all(pattern, pattern);
    return rows.map(deserializeCompany);
  },

  list({ status, atsProvider, limit = 500, offset = 0 } = {}) {
    let sql = 'SELECT * FROM companies WHERE 1=1';
    const params = [];
    if (status) { sql += ' AND status = ?'; params.push(status); }
    if (atsProvider) { sql += ' AND ats_provider = ?'; params.push(atsProvider); }
    sql += ' ORDER BY updated_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    return db.prepare(sql).all(...params).map(deserializeCompany);
  },

  count(filters = {}) {
    let sql = 'SELECT COUNT(*) as cnt FROM companies WHERE 1=1';
    const params = [];
    if (filters.status) { sql += ' AND status = ?'; params.push(filters.status); }
    if (filters.atsProvider) { sql += ' AND ats_provider = ?'; params.push(filters.atsProvider); }
    return db.prepare(sql).get(...params).cnt;
  },

  delete(id) {
    db.prepare('DELETE FROM companies WHERE id = ?').run(id);
  },

  getForScan(limit = 50) {
    // Priority: watchlisted companies first, then by least-recently-scanned
    return db.prepare(`
      SELECT c.*, EXISTS(SELECT 1 FROM watchlist_companies wc WHERE wc.company_id = c.id) as in_watchlist
      FROM companies c
      WHERE c.status IN ('discovered', 'active', 'error')
      ORDER BY in_watchlist DESC, c.last_scanned ASC NULLS FIRST
      LIMIT ?
    `).all(limit).map(deserializeCompany);
  }
};

function deserializeCompany(row) {
  return {
    id: row.id,
    companyName: row.company_name,
    domain: row.domain,
    careerUrl: row.career_url,
    atsProvider: row.ats_provider,
    atsBoardId: row.ats_board_id,
    jobsApiUrl: row.jobs_api_url,
    discoveredAt: row.discovered_at,
    lastScanned: row.last_scanned,
    jobCount: row.job_count,
    status: row.status,
    industry: row.industry,
    metadata: safeJsonParse(row.metadata, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    inWatchlist: row.in_watchlist === 1
  };
}

// ─── Intelligence Jobs ───────────────────────────────────────────────────────

const jobs = {
  upsert(job) {
    const now = new Date().toISOString();
    const id = job.id || generateId('ijob');
    const existing = job.sourceId ? this.findBySourceId(job.sourceId) : null;

    if (existing) {
      // Update existing job
      const stmt = db.prepare(`
        UPDATE intelligence_jobs SET
          title = ?, company = ?, company_id = ?, location = ?, remote = ?, hybrid = ?,
          salary_min = ?, salary_max = ?, currency = ?, department = ?, employment_type = ?,
          experience_level = ?, skills = ?, description = ?, application_url = ?,
          source = ?, source_type = ?, posted_at = ?, fetched_at = ?, content_hash = ?,
          is_active = 1, last_seen_at = ?, metadata = ?
        WHERE id = ?
      `);
      stmt.run(
        job.title, job.company, job.companyId || null, job.location || '',
        job.remote ? 1 : 0, job.hybrid ? 1 : 0,
        job.salaryMin || null, job.salaryMax || null, job.currency || 'USD',
        job.department || '', job.employmentType || '', job.experienceLevel || '',
        JSON.stringify(job.skills || []), job.description || '', job.applicationUrl || '',
        job.source || '', job.sourceType || '', job.postedAt || null,
        now, job.contentHash || null, now, JSON.stringify(job.metadata || {}),
        existing.id
      );
      return { id: existing.id, isNew: false, previousHash: existing.contentHash };
    }

    // Insert new job
    const stmt = db.prepare(`
      INSERT INTO intelligence_jobs (id, title, company, company_id, location, remote, hybrid,
        salary_min, salary_max, currency, department, employment_type, experience_level,
        skills, description, application_url, source, source_type, source_id, posted_at,
        fetched_at, content_hash, is_active, first_seen_at, last_seen_at, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    stmt.run(
      id, job.title, job.company, job.companyId || null, job.location || '',
      job.remote ? 1 : 0, job.hybrid ? 1 : 0,
      job.salaryMin || null, job.salaryMax || null, job.currency || 'USD',
      job.department || '', job.employmentType || '', job.experienceLevel || '',
      JSON.stringify(job.skills || []), job.description || '', job.applicationUrl || '',
      job.source || '', job.sourceType || '', job.sourceId || '',
      job.postedAt || null, now, job.contentHash || null, now, now,
      JSON.stringify(job.metadata || {})
    );
    return { id, isNew: true, previousHash: null };
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM intelligence_jobs WHERE id = ?').get(id);
    return row ? deserializeJob(row) : null;
  },

  findBySourceId(sourceId) {
    if (!sourceId) return null;
    const row = db.prepare('SELECT * FROM intelligence_jobs WHERE source_id = ?').get(sourceId);
    return row ? deserializeJob(row) : null;
  },

  list({ companyId, active, source, limit = 200, offset = 0, search, sortBy = 'fetched_at' } = {}) {
    let sql = 'SELECT * FROM intelligence_jobs WHERE 1=1';
    const params = [];
    if (companyId) { sql += ' AND company_id = ?'; params.push(companyId); }
    if (active !== undefined) { sql += ' AND is_active = ?'; params.push(active ? 1 : 0); }
    if (source) { sql += ' AND source LIKE ?'; params.push(`%${source}%`); }
    if (search) {
      sql += ' AND (title LIKE ? OR company LIKE ? OR description LIKE ?)';
      const pat = `%${search}%`;
      params.push(pat, pat, pat);
    }
    const validSorts = ['fetched_at', 'posted_at', 'title', 'company'];
    const sort = validSorts.includes(sortBy) ? sortBy : 'fetched_at';
    sql += ` ORDER BY ${sort} DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    return db.prepare(sql).all(...params).map(deserializeJob);
  },

  feed({ limit = 50, since } = {}) {
    let sql = 'SELECT * FROM intelligence_jobs WHERE is_active = 1';
    const params = [];
    if (since) { sql += ' AND first_seen_at > ?'; params.push(since); }
    sql += ' ORDER BY first_seen_at DESC LIMIT ?';
    params.push(limit);
    return db.prepare(sql).all(...params).map(deserializeJob);
  },

  markInactive(companyId, activeSourceIds) {
    // Mark jobs as inactive if they're no longer in the company's listing
    if (!activeSourceIds || activeSourceIds.length === 0) return 0;
    const placeholders = activeSourceIds.map(() => '?').join(',');
    const result = db.prepare(`
      UPDATE intelligence_jobs SET is_active = 0, last_seen_at = ?
      WHERE company_id = ? AND is_active = 1 AND source_id NOT IN (${placeholders})
    `).run(new Date().toISOString(), companyId, ...activeSourceIds);
    return result.changes;
  },

  getActiveSourceIds(companyId) {
    return db.prepare(
      'SELECT source_id FROM intelligence_jobs WHERE company_id = ? AND is_active = 1'
    ).all(companyId).map(r => r.source_id);
  },

  count(filters = {}) {
    let sql = 'SELECT COUNT(*) as cnt FROM intelligence_jobs WHERE 1=1';
    const params = [];
    if (filters.companyId) { sql += ' AND company_id = ?'; params.push(filters.companyId); }
    if (filters.active !== undefined) { sql += ' AND is_active = ?'; params.push(filters.active ? 1 : 0); }
    return db.prepare(sql).get(...params).cnt;
  },

  getByCompanyForMatching(companyId) {
    return db.prepare(
      'SELECT * FROM intelligence_jobs WHERE company_id = ? AND is_active = 1 ORDER BY posted_at DESC'
    ).all(companyId).map(deserializeJob);
  }
};

function deserializeJob(row) {
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    companyId: row.company_id,
    location: row.location,
    remote: row.remote === 1,
    hybrid: row.hybrid === 1,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    currency: row.currency,
    department: row.department,
    employmentType: row.employment_type,
    experienceLevel: row.experience_level,
    skills: safeJsonParse(row.skills, []),
    description: row.description,
    applicationUrl: row.application_url,
    source: row.source,
    sourceType: row.source_type,
    sourceId: row.source_id,
    postedAt: row.posted_at,
    fetchedAt: row.fetched_at,
    contentHash: row.content_hash,
    isActive: row.is_active === 1,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    metadata: safeJsonParse(row.metadata, {})
  };
}

// ─── Events ──────────────────────────────────────────────────────────────────

const events = {
  insert(event) {
    const id = event.id || generateId('evt');
    db.prepare(`
      INSERT INTO intelligence_events (id, job_id, company_id, event_type, timestamp, diff, snapshot)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, event.jobId || null, event.companyId || null, event.eventType,
      event.timestamp || new Date().toISOString(),
      JSON.stringify(event.diff || {}), JSON.stringify(event.snapshot || {})
    );
    return id;
  },

  list({ companyId, eventType, limit = 100, since } = {}) {
    let sql = 'SELECT * FROM intelligence_events WHERE 1=1';
    const params = [];
    if (companyId) { sql += ' AND company_id = ?'; params.push(companyId); }
    if (eventType) { sql += ' AND event_type = ?'; params.push(eventType); }
    if (since) { sql += ' AND timestamp > ?'; params.push(since); }
    sql += ' ORDER BY timestamp DESC LIMIT ?';
    params.push(limit);
    return db.prepare(sql).all(...params).map(row => ({
      id: row.id,
      jobId: row.job_id,
      companyId: row.company_id,
      eventType: row.event_type,
      timestamp: row.timestamp,
      diff: safeJsonParse(row.diff, {}),
      snapshot: safeJsonParse(row.snapshot, {})
    }));
  },

  countByType(since) {
    let sql = 'SELECT event_type, COUNT(*) as cnt FROM intelligence_events';
    const params = [];
    if (since) { sql += ' WHERE timestamp > ?'; params.push(since); }
    sql += ' GROUP BY event_type';
    const rows = db.prepare(sql).all(...params);
    const result = {};
    for (const row of rows) result[row.event_type] = row.cnt;
    return result;
  }
};

// ─── Watchlists ──────────────────────────────────────────────────────────────

const watchlists = {
  create(wl) {
    const now = new Date().toISOString();
    const id = wl.id || generateId('wl');
    db.prepare(`
      INSERT INTO watchlists (id, name, description, icon, auto_monitor, scan_priority, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, wl.name, wl.description || '', wl.icon || '📋',
      wl.autoMonitor !== false ? 1 : 0, wl.scanPriority || 'normal', now, now);
    return id;
  },

  update(id, updates) {
    const now = new Date().toISOString();
    const fields = [];
    const values = [];
    if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name); }
    if (updates.description !== undefined) { fields.push('description = ?'); values.push(updates.description); }
    if (updates.icon !== undefined) { fields.push('icon = ?'); values.push(updates.icon); }
    if (updates.autoMonitor !== undefined) { fields.push('auto_monitor = ?'); values.push(updates.autoMonitor ? 1 : 0); }
    if (updates.scanPriority !== undefined) { fields.push('scan_priority = ?'); values.push(updates.scanPriority); }
    if (fields.length === 0) return;
    fields.push('updated_at = ?');
    values.push(now, id);
    db.prepare(`UPDATE watchlists SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  },

  delete(id) {
    db.prepare('DELETE FROM watchlists WHERE id = ?').run(id);
  },

  list() {
    const rows = db.prepare('SELECT * FROM watchlists ORDER BY created_at DESC').all();
    return rows.map(row => {
      const companyIds = db.prepare(
        'SELECT company_id FROM watchlist_companies WHERE watchlist_id = ?'
      ).all(row.id).map(r => r.company_id);
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        icon: row.icon,
        autoMonitor: row.auto_monitor === 1,
        scanPriority: row.scan_priority,
        companyIds,
        companyCount: companyIds.length,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      };
    });
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM watchlists WHERE id = ?').get(id);
    if (!row) return null;
    const companyIds = db.prepare(
      'SELECT company_id FROM watchlist_companies WHERE watchlist_id = ?'
    ).all(id).map(r => r.company_id);
    return {
      id: row.id, name: row.name, description: row.description, icon: row.icon,
      autoMonitor: row.auto_monitor === 1, scanPriority: row.scan_priority,
      companyIds, companyCount: companyIds.length,
      createdAt: row.created_at, updatedAt: row.updated_at
    };
  },

  addCompany(watchlistId, companyId) {
    const now = new Date().toISOString();
    try {
      db.prepare(
        'INSERT INTO watchlist_companies (watchlist_id, company_id, added_at) VALUES (?, ?, ?)'
      ).run(watchlistId, companyId, now);
    } catch (e) {
      if (!e.message.includes('UNIQUE constraint')) throw e;
      // Already added — ignore
    }
  },

  removeCompany(watchlistId, companyId) {
    db.prepare(
      'DELETE FROM watchlist_companies WHERE watchlist_id = ? AND company_id = ?'
    ).run(watchlistId, companyId);
  },

  getCompaniesInAnyWatchlist() {
    return db.prepare(
      'SELECT DISTINCT company_id FROM watchlist_companies'
    ).all().map(r => r.company_id);
  }
};

// ─── Notifications ───────────────────────────────────────────────────────────

const notifications = {
  create(notif) {
    const id = notif.id || generateId('notif');
    db.prepare(`
      INSERT INTO notifications (id, type, title, body, job_id, company_id, score, read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(id, notif.type, notif.title, notif.body || '', notif.jobId || null,
      notif.companyId || null, notif.score || null, new Date().toISOString());
    return id;
  },

  list({ read, limit = 50, offset = 0 } = {}) {
    let sql = 'SELECT * FROM notifications WHERE 1=1';
    const params = [];
    if (read !== undefined) { sql += ' AND read = ?'; params.push(read ? 1 : 0); }
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    return db.prepare(sql).all(...params).map(row => ({
      id: row.id, type: row.type, title: row.title, body: row.body,
      jobId: row.job_id, companyId: row.company_id, score: row.score,
      read: row.read === 1, createdAt: row.created_at
    }));
  },

  markRead(id) {
    db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(id);
  },

  markAllRead() {
    db.prepare('UPDATE notifications SET read = 1 WHERE read = 0').run();
  },

  unreadCount() {
    return db.prepare('SELECT COUNT(*) as cnt FROM notifications WHERE read = 0').get().cnt;
  }
};

// ─── Scans ───────────────────────────────────────────────────────────────────

const scans = {
  create(scan) {
    const id = scan.id || generateId('scan');
    db.prepare(`
      INSERT INTO intelligence_scans (id, company_id, started_at, status, metadata)
      VALUES (?, ?, ?, 'running', ?)
    `).run(id, scan.companyId || null, new Date().toISOString(), JSON.stringify(scan.metadata || {}));
    return id;
  },

  complete(id, results) {
    db.prepare(`
      UPDATE intelligence_scans SET
        completed_at = ?, status = ?, jobs_found = ?, jobs_new = ?,
        jobs_removed = ?, jobs_updated = ?, error = ?, metadata = ?
      WHERE id = ?
    `).run(
      new Date().toISOString(), results.error ? 'error' : 'completed',
      results.jobsFound || 0, results.jobsNew || 0,
      results.jobsRemoved || 0, results.jobsUpdated || 0,
      results.error || null, JSON.stringify(results.metadata || {}), id
    );
  },

  list({ companyId, limit = 50 } = {}) {
    let sql = 'SELECT * FROM intelligence_scans WHERE 1=1';
    const params = [];
    if (companyId) { sql += ' AND company_id = ?'; params.push(companyId); }
    sql += ' ORDER BY started_at DESC LIMIT ?';
    params.push(limit);
    return db.prepare(sql).all(...params).map(row => ({
      id: row.id, companyId: row.company_id, startedAt: row.started_at,
      completedAt: row.completed_at, status: row.status,
      jobsFound: row.jobs_found, jobsNew: row.jobs_new,
      jobsRemoved: row.jobs_removed, jobsUpdated: row.jobs_updated,
      error: row.error, metadata: safeJsonParse(row.metadata, {})
    }));
  },

  getLatest(companyId) {
    const row = db.prepare(
      'SELECT * FROM intelligence_scans WHERE company_id = ? ORDER BY started_at DESC LIMIT 1'
    ).get(companyId);
    if (!row) return null;
    return {
      id: row.id, companyId: row.company_id, startedAt: row.started_at,
      completedAt: row.completed_at, status: row.status,
      jobsFound: row.jobs_found, jobsNew: row.jobs_new,
      jobsRemoved: row.jobs_removed, jobsUpdated: row.jobs_updated,
      error: row.error
    };
  }
};

// ─── Settings ────────────────────────────────────────────────────────────────

const settings = {
  get(key) {
    const row = db.prepare('SELECT value FROM intelligence_settings WHERE key = ?').get(key);
    return row ? row.value : null;
  },

  getAll() {
    const rows = db.prepare('SELECT * FROM intelligence_settings').all();
    const result = {};
    for (const row of rows) result[row.key] = row.value;
    return result;
  },

  set(key, value) {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO intelligence_settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?
    `).run(key, String(value), now, String(value), now);
  },

  setMany(obj) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO intelligence_settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?
    `);
    for (const [key, value] of Object.entries(obj)) {
      stmt.run(key, String(value), now, String(value), now);
    }
  }
};

// ─── Analytics Queries ───────────────────────────────────────────────────────

const analytics = {
  summary() {
    return {
      totalCompanies: db.prepare('SELECT COUNT(*) as cnt FROM companies').get().cnt,
      activeCompanies: db.prepare("SELECT COUNT(*) as cnt FROM companies WHERE status = 'active'").get().cnt,
      totalJobs: db.prepare('SELECT COUNT(*) as cnt FROM intelligence_jobs').get().cnt,
      activeJobs: db.prepare('SELECT COUNT(*) as cnt FROM intelligence_jobs WHERE is_active = 1').get().cnt,
      totalEvents: db.prepare('SELECT COUNT(*) as cnt FROM intelligence_events').get().cnt,
      totalWatchlists: db.prepare('SELECT COUNT(*) as cnt FROM watchlists').get().cnt,
      unreadNotifications: db.prepare('SELECT COUNT(*) as cnt FROM notifications WHERE read = 0').get().cnt
    };
  },

  companiesByAts() {
    return db.prepare(`
      SELECT ats_provider, COUNT(*) as cnt FROM companies
      WHERE ats_provider IS NOT NULL
      GROUP BY ats_provider ORDER BY cnt DESC
    `).all().map(r => ({ ats: r.ats_provider, count: r.cnt }));
  },

  topHiringCompanies(limit = 20) {
    return db.prepare(`
      SELECT c.id, c.company_name, c.ats_provider, COUNT(j.id) as job_count
      FROM companies c
      LEFT JOIN intelligence_jobs j ON j.company_id = c.id AND j.is_active = 1
      GROUP BY c.id ORDER BY job_count DESC LIMIT ?
    `).all(limit).map(r => ({
      id: r.id, companyName: r.company_name, atsProvider: r.ats_provider, jobCount: r.job_count
    }));
  },

  jobsOverTime(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    return db.prepare(`
      SELECT DATE(first_seen_at) as day, COUNT(*) as cnt
      FROM intelligence_jobs WHERE first_seen_at > ?
      GROUP BY DATE(first_seen_at) ORDER BY day
    `).all(since.toISOString()).map(r => ({ day: r.day, count: r.cnt }));
  },

  eventsByDay(days = 14) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    return db.prepare(`
      SELECT DATE(timestamp) as day, event_type, COUNT(*) as cnt
      FROM intelligence_events WHERE timestamp > ?
      GROUP BY DATE(timestamp), event_type ORDER BY day
    `).all(since.toISOString()).map(r => ({ day: r.day, event: r.event_type, count: r.cnt }));
  },

  scanHealth() {
    const total = db.prepare('SELECT COUNT(*) as cnt FROM intelligence_scans').get().cnt;
    const successful = db.prepare("SELECT COUNT(*) as cnt FROM intelligence_scans WHERE status = 'completed'").get().cnt;
    const failed = db.prepare("SELECT COUNT(*) as cnt FROM intelligence_scans WHERE status = 'error'").get().cnt;
    return { total, successful, failed, successRate: total > 0 ? Math.round((successful / total) * 100) : 0 };
  }
};

// ─── Utilities ───────────────────────────────────────────────────────────────

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(str); } catch { return fallback; }
}

function getDb() {
  if (!db) initDatabase();
  return db;
}

function close() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  close,
  generateId,
  companies,
  jobs,
  events,
  watchlists,
  notifications,
  scans,
  settings,
  analytics
};
