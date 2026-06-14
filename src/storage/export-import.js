/**
 * Export/import for data backup.
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const store = require('./store');

const EXPORTABLE = [
  'profile', 'jobsNormalized', 'drafts', 'applications',
  'submissionHistory', 'portalConfigs', 'settings', 'runs'
];

async function exportAll() {
  const bundle = {};
  for (const name of EXPORTABLE) {
    bundle[name] = await store.get(name);
  }
  bundle.exportedAt = new Date().toISOString();
  bundle.version = '2.0.0';
  return bundle;
}

async function importAll(bundle, mode = 'merge') {
  const results = { imported: [], skipped: [], errors: [] };

  for (const name of EXPORTABLE) {
    if (bundle[name] === undefined) {
      results.skipped.push(name);
      continue;
    }

    try {
      if (mode === 'overwrite') {
        await store.set(name, bundle[name]);
        results.imported.push(name);
      } else {
        // Merge mode: for arrays, append non-duplicate items; for objects, shallow merge
        const existing = await store.get(name);
        if (Array.isArray(existing) && Array.isArray(bundle[name])) {
          const existingIds = new Set(existing.map(item => item.id).filter(Boolean));
          const newItems = bundle[name].filter(item => !item.id || !existingIds.has(item.id));
          if (newItems.length > 0) {
            await store.set(name, [...newItems, ...existing]);
          }
          results.imported.push(`${name} (+${newItems.length})`);
        } else if (typeof existing === 'object' && !Array.isArray(existing)) {
          await store.set(name, { ...existing, ...bundle[name] });
          results.imported.push(name);
        } else {
          await store.set(name, bundle[name]);
          results.imported.push(name);
        }
      }
    } catch (err) {
      results.errors.push({ collection: name, error: err.message });
    }
  }

  return results;
}

module.exports = { exportAll, importAll };
