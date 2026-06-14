/**
 * Unified JSON-file store with atomic writes.
 * Manages separate JSON files for each data collection.
 */

const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'data')
  : path.join(process.cwd(), 'data');

const collections = {
  profile: { file: 'profile.json', default: {} },
  jobsRaw: { file: 'jobs-raw.json', default: [] },
  jobsNormalized: { file: 'jobs-normalized.json', default: [] },
  drafts: { file: 'drafts.json', default: [] },
  applications: { file: 'applications.json', default: [] },
  submissionHistory: { file: 'submission-history.json', default: [] },
  portalConfigs: { file: 'portal-configs.json', default: [] },
  auditLog: { file: 'audit-log.json', default: [] },
  runs: { file: 'runs.json', default: [] },
  settings: { file: 'settings.json', default: {
    scanIntervalHours: 6,
    maxRetries: 3,
    browserHeadless: true,
    scanEnabled: false,
    scanSources: ['remoteok', 'weworkremotely', 'greenhouse', 'lever', 'hnwhoshiring'],
    scanQuery: { role: '', location: '', remote: true, keywords: '' }
  }}
};

const cache = {};

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

function filePath(collectionName) {
  const col = collections[collectionName];
  if (!col) throw new Error(`Unknown collection: ${collectionName}`);
  return path.join(DATA_DIR, col.file);
}

async function load(collectionName) {
  if (cache[collectionName] !== undefined) return cache[collectionName];

  const fp = filePath(collectionName);
  try {
    const raw = await fs.readFile(fp, 'utf8');
    const data = JSON.parse(raw);
    cache[collectionName] = data;
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') {
      const def = JSON.parse(JSON.stringify(collections[collectionName].default));
      cache[collectionName] = def;
      return def;
    }
    throw err;
  }
}

async function save(collectionName, data) {
  await ensureDir();
  const fp = filePath(collectionName);
  const tmp = fp + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  const content = JSON.stringify(data, null, 2);
  
  await fs.writeFile(tmp, content, 'utf8');
  try {
    await fs.rename(tmp, fp);
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EBUSY') {
      // Windows workaround: if rename fails due to file locks (antivirus/nodemon), 
      // fallback to a direct write and clean up the temp file.
      await fs.writeFile(fp, content, 'utf8');
      await fs.unlink(tmp).catch(() => {});
    } else {
      throw err;
    }
  }
  
  cache[collectionName] = data;
}

async function get(collectionName) {
  return load(collectionName);
}

async function set(collectionName, data) {
  await save(collectionName, data);
}

async function append(collectionName, item) {
  const data = await load(collectionName);
  if (!Array.isArray(data)) throw new Error(`${collectionName} is not an array collection`);
  data.unshift(item);
  await save(collectionName, data);
  return item;
}

async function update(collectionName, id, updates) {
  const data = await load(collectionName);
  if (!Array.isArray(data)) throw new Error(`${collectionName} is not an array collection`);
  const index = data.findIndex(item => item.id === id);
  if (index === -1) return null;
  Object.assign(data[index], updates);
  await save(collectionName, data);
  return data[index];
}

async function findById(collectionName, id) {
  const data = await load(collectionName);
  if (!Array.isArray(data)) return null;
  return data.find(item => item.id === id) || null;
}

async function remove(collectionName, id) {
  const data = await load(collectionName);
  if (!Array.isArray(data)) throw new Error(`${collectionName} is not an array collection`);
  const index = data.findIndex(item => item.id === id);
  if (index === -1) return false;
  data.splice(index, 1);
  await save(collectionName, data);
  return true;
}

async function clear(collectionName) {
  const def = JSON.parse(JSON.stringify(collections[collectionName].default));
  await save(collectionName, def);
}

async function initializeAll() {
  await ensureDir();
  // Migrate legacy applications.json if it exists and the new format hasn't been initialized
  const legacyFile = path.join(DATA_DIR, 'applications.json');
  try {
    const raw = await fs.readFile(legacyFile, 'utf8');
    const data = JSON.parse(raw);
    if (Array.isArray(data) && data.length > 0 && data[0].job) {
      // Legacy format detected — migrate
      const migrated = data.map(app => ({
        id: app.id || `legacy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        status: app.status || 'Draft ready',
        jobId: app.job?.id || '',
        job: app.job || {},
        draft: app.draft || {},
        resumeFile: app.resumeFile || null,
        portalConfig: app.portalConfig || null,
        portalResult: app.portalResult || null,
        createdAt: app.createdAt || new Date().toISOString(),
        submittedAt: app.submittedAt || null
      }));
      cache.applications = migrated;
      // Don't overwrite yet, let first save handle it
    }
  } catch {
    // No legacy file or not parseable
  }

  for (const name of Object.keys(collections)) {
    await load(name);
  }
}

function generateId(prefix = '') {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(4).toString('hex');
  return prefix ? `${prefix}-${ts}-${rand}` : `${ts}-${rand}`;
}

module.exports = {
  ensureDir,
  load,
  save,
  get,
  set,
  append,
  update,
  findById,
  remove,
  clear,
  initializeAll,
  generateId,
  DATA_DIR
};
