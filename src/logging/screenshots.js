/**
 * Failure screenshot and HTML snapshot capture.
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const { getConfig } = require('../security/secrets');

async function captureFailure(page, label = 'failure') {
  const config = getConfig();
  const dir = path.resolve(config.screenshotsDir);
  await fs.mkdir(dir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const baseName = `${label}-${timestamp}`;

  let screenshotPath = null;
  let htmlPath = null;

  try {
    screenshotPath = path.join(dir, `${baseName}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
  } catch (err) {
    console.error('Screenshot capture failed:', err.message);
    screenshotPath = null;
  }

  try {
    htmlPath = path.join(dir, `${baseName}.html`);
    const html = await page.content();
    await fs.writeFile(htmlPath, html, 'utf8');
  } catch (err) {
    console.error('HTML snapshot capture failed:', err.message);
    htmlPath = null;
  }

  return { screenshotPath, htmlPath, timestamp: new Date().toISOString() };
}

async function listScreenshots() {
  const config = getConfig();
  const dir = path.resolve(config.screenshotsDir);
  try {
    const files = await fs.readdir(dir);
    return files
      .filter(f => f.endsWith('.png'))
      .map(f => ({
        name: f,
        path: path.join(dir, f),
        label: f.replace(/\.png$/, '')
      }))
      .sort((a, b) => b.name.localeCompare(a.name));
  } catch {
    return [];
  }
}

module.exports = { captureFailure, listScreenshots };
