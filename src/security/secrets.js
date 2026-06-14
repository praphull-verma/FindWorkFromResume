/**
 * Environment-based secrets manager.
 * Reads configuration from environment variables with defaults.
 */

const path = require('node:path');

let loaded = false;

function loadEnv() {
  if (loaded) return;
  loaded = true;
  // Try to load .env file if it exists
  try {
    const fs = require('node:fs');
    const envPath = path.join(process.cwd(), '.env');
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      const value = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // No .env file, use environment variables directly
  }
}

function getConfig() {
  loadEnv();
  return {
    port: Number(process.env.PORT || 3000),
    scanIntervalHours: Number(process.env.SCAN_INTERVAL_HOURS || 6),
    maxRetries: Number(process.env.MAX_RETRIES || 3),
    browserHeadless: process.env.BROWSER_HEADLESS !== 'false',
    screenshotsDir: process.env.SCREENSHOTS_DIR || (process.env.VERCEL ? '/tmp/data/screenshots' : 'data/screenshots'),
    logLevel: process.env.LOG_LEVEL || 'info'
  };
}

function requireSecret(name) {
  loadEnv();
  const value = process.env[name];
  if (!value) {
    console.warn(`Warning: Required secret ${name} is not set`);
  }
  return value || '';
}

module.exports = { loadEnv, getConfig, requireSecret };
