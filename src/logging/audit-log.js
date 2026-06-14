/**
 * Structured audit logging.
 * Logs every action with timestamp, module, action type, and details.
 */

const store = require('../storage/store');
const { maskForLog } = require('../security/masking');

const ACTIONS = {
  SEARCH: 'search',
  PARSE: 'parse',
  SCORE: 'score',
  DRAFT: 'draft',
  FILL: 'fill',
  SUBMIT: 'submit',
  FAIL: 'fail',
  RETRY: 'retry',
  COMPLETE: 'complete',
  CONFIG_CHANGE: 'config_change',
  SCAN_START: 'scan_start',
  SCAN_END: 'scan_end',
  QUEUE_ADD: 'queue_add',
  QUEUE_PROCESS: 'queue_process',
  EXPORT: 'export',
  IMPORT: 'import',
  LOGIN: 'login',
  CAPTCHA_DETECTED: 'captcha_detected',
  MANUAL_STEP: 'manual_step'
};

async function log(action, module, details = {}, level = 'info') {
  const entry = {
    id: store.generateId('log'),
    timestamp: new Date().toISOString(),
    action,
    module,
    level,
    details: maskForLog(details)
  };

  try {
    await store.append('auditLog', entry);
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
  }

  if (level === 'error') {
    console.error(`[AUDIT] ${entry.timestamp} ${action} ${module}:`, JSON.stringify(entry.details));
  } else if (level === 'warn') {
    console.warn(`[AUDIT] ${entry.timestamp} ${action} ${module}:`, JSON.stringify(entry.details));
  }

  return entry;
}

async function query({ action, module, since, until, limit = 100 } = {}) {
  let logs = await store.get('auditLog');

  if (action) logs = logs.filter(l => l.action === action);
  if (module) logs = logs.filter(l => l.module === module);
  if (since) logs = logs.filter(l => l.timestamp >= since);
  if (until) logs = logs.filter(l => l.timestamp <= until);

  return logs.slice(0, limit);
}

async function getRecent(count = 50) {
  const logs = await store.get('auditLog');
  return logs.slice(0, count);
}

module.exports = { log, query, getRecent, ACTIONS };
