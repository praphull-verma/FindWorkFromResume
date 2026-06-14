/**
 * Playwright automation engine.
 * Orchestrates the full application submission flow with portal adapters,
 * CAPTCHA detection, dry-run/preview/submit modes, and failure screenshots.
 */

const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { detectBlocker } = require('./captcha-handler');
const { captureFailure } = require('../logging/screenshots');
const { getConfig } = require('../security/secrets');
const GreenhousePortal = require('./portal-adapters/greenhouse');
const LeverPortal = require('./portal-adapters/lever');
const GenericPortal = require('./portal-adapters/generic');

const PORTAL_ADAPTERS = [
  new GreenhousePortal(),
  new LeverPortal(),
  new GenericPortal() // Fallback — always matches
];

/**
 * Submit an application via browser automation.
 *
 * @param {Object} payload
 * @param {string} payload.applicationUrl - URL of the application page
 * @param {string} payload.loginUrl - Optional login URL
 * @param {Object} payload.credentials - { username, password }
 * @param {Object} payload.applicant - Candidate data
 * @param {Object} payload.selectors - Manual selector overrides
 * @param {Object} payload.resumeFile - { name, type, base64 }
 * @param {string} payload.resumeText
 * @param {string} payload.mode - 'dry-run', 'preview', or 'submit'
 */
async function submitApplication(payload) {
  const {
    applicationUrl,
    loginUrl,
    credentials = {},
    applicant = {},
    selectors = {},
    resumeFile = null,
    resumeText = '',
    mode = 'submit'
  } = payload || {};

  if (!applicationUrl && !loginUrl) {
    throw new Error('applicationUrl or loginUrl is required');
  }

  // Dry-run: just validate inputs, no browser
  if (mode === 'dry-run') {
    return {
      mode: 'dry-run',
      submitted: false,
      visited: [loginUrl, applicationUrl].filter(Boolean),
      message: 'Dry run — no browser actions taken'
    };
  }

  const config = getConfig();
  const profileDir = browserProfileDir();
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: config.browserHeadless
  });

  const page = await context.newPage();
  const visited = [];
  const steps = [];

  try {
    // Step 1: Navigate to application URL
    if (applicationUrl) {
      visited.push(applicationUrl);
      steps.push({ step: 'navigate', url: applicationUrl, time: new Date().toISOString() });
      await page.goto(applicationUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Step 2: Check for blockers (CAPTCHA, bot detection)
      const blocker = await detectBlocker(page);
      if (blocker.detected) {
        steps.push({ step: 'blocker-detected', type: blocker.type, reason: blocker.reason });
        return {
          mode,
          submitted: false,
          paused: true,
          pauseReason: blocker.reason,
          pauseType: blocker.type,
          screenshot: blocker.screenshot,
          visited,
          steps,
          message: `Manual action required: ${blocker.reason}`
        };
      }

      // Step 3: Handle login if needed
      if (await isLoginScreen(page)) {
        steps.push({ step: 'login-detected' });

        if (!credentials.username && !credentials.email && !credentials.password) {
          const capture = await captureFailure(page, 'login-required');
          return {
            mode,
            submitted: false,
            paused: true,
            pauseReason: 'Login required but no credentials provided',
            pauseType: 'login',
            screenshot: capture.screenshotPath,
            visited,
            steps,
            message: 'Portal login required. Please provide credentials.'
          };
        }

        if (loginUrl && page.url() !== loginUrl) {
          visited.push(loginUrl);
          await page.goto(loginUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        }

        await fillLogin(page, credentials, selectors.login || {});
        await clickSubmit(page, selectors.loginSubmit);
        steps.push({ step: 'login-submitted' });

        // Check for post-login blockers
        const postLoginBlocker = await detectBlocker(page);
        if (postLoginBlocker.detected) {
          return {
            mode,
            submitted: false,
            paused: true,
            pauseReason: postLoginBlocker.reason,
            pauseType: postLoginBlocker.type,
            screenshot: postLoginBlocker.screenshot,
            visited,
            steps,
            message: `Manual action required after login: ${postLoginBlocker.reason}`
          };
        }

        // Navigate back to application
        if (applicationUrl && page.url() !== applicationUrl) {
          await page.goto(applicationUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        }

        if (await isLoginScreen(page)) {
          const capture = await captureFailure(page, 'login-failed');
          return {
            mode,
            submitted: false,
            paused: true,
            pauseReason: 'Login failed — still on login screen',
            pauseType: 'login-failed',
            screenshot: capture.screenshotPath,
            visited,
            steps
          };
        }
      }

      // Step 4: Detect portal type and select adapter
      let selectedAdapter = null;
      for (const adapter of PORTAL_ADAPTERS) {
        if (await adapter.detectPortal(page)) {
          selectedAdapter = adapter;
          break;
        }
      }

      steps.push({ step: 'portal-detected', portal: selectedAdapter.name });

      // Step 5: Prepare candidate data
      const candidateData = {
        ...applicant,
        resumeFile,
        resumeText,
        coverLetter: applicant.coverLetter || '',
        linkedin: applicant.linkedin || '',
        website: applicant.website || ''
      };

      // Step 6: Fill the form
      const fillResult = await selectedAdapter.fillForm(page, candidateData, { selectors: selectors.application || selectors });
      steps.push({ step: 'form-filled', result: fillResult });

      // Preview mode: fill but don't submit
      if (mode === 'preview') {
        const capture = await captureFailure(page, 'preview');
        return {
          mode: 'preview',
          submitted: false,
          filled: fillResult,
          screenshot: capture.screenshotPath,
          visited,
          steps,
          finalUrl: page.url(),
          message: 'Preview mode — form filled but not submitted'
        };
      }

      // Step 7: Submit
      const submitSelector = selectors.submit || selectors.applicationSubmit || selectedAdapter.getSelectors().submit;
      await clickSubmit(page, submitSelector);
      steps.push({ step: 'submitted', time: new Date().toISOString() });

      // Step 8: Capture confirmation
      await page.waitForTimeout(2000); // Wait for confirmation page
      const confirmationCapture = await captureFailure(page, 'confirmation');

      // Try to extract submission/confirmation ID
      const confirmationText = await page.locator('body').innerText().catch(() => '');
      const confirmationId = extractConfirmationId(confirmationText);

      return {
        mode: 'submit',
        submitted: true,
        confirmationId,
        screenshot: confirmationCapture.screenshotPath,
        filled: fillResult,
        visited,
        steps,
        finalUrl: page.url(),
        message: 'Application submitted successfully'
      };
    }

    // Login-only flow
    if (loginUrl) {
      visited.push(loginUrl);
      await page.goto(loginUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await fillLogin(page, credentials, selectors.login || {});
      await clickSubmit(page, selectors.loginSubmit);

      return {
        mode,
        submitted: false,
        loggedIn: true,
        visited,
        steps,
        finalUrl: page.url()
      };
    }

  } catch (error) {
    const capture = await captureFailure(page, 'error').catch(() => ({}));
    steps.push({ step: 'error', message: error.message });

    return {
      mode,
      submitted: false,
      error: error.message,
      screenshot: capture.screenshotPath || null,
      visited,
      steps,
      finalUrl: page.url()
    };
  } finally {
    await context.close();
  }
}

async function fillLogin(page, credentials, selectors) {
  const username = credentials.username || credentials.email || '';
  const password = credentials.password || '';

  if (username) {
    await fillFirst(page, [
      selectors.username,
      'input[type="email"]',
      'input[name*="email" i]',
      'input[name*="user" i]',
      'input[type="text"]'
    ], username);
  }

  if (password) {
    await fillFirst(page, [
      selectors.password,
      'input[type="password"]'
    ], password);
  }
}

async function fillFirst(page, selectorList, value) {
  if (!value) return;
  for (const selector of selectorList.filter(Boolean)) {
    try {
      const handle = await page.$(selector);
      if (handle) {
        await handle.fill(value);
        return;
      }
    } catch {
      // Try next selector
    }
  }
}

async function clickSubmit(page, selector) {
  if (selector) {
    try {
      const handle = await page.$(selector);
      if (handle) {
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null),
          handle.click()
        ]);
        return;
      }
    } catch {
      // Fall through to fallback
    }
  }

  const fallbacks = [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:has-text("Apply")',
    'button:has-text("Submit")',
    'button:has-text("Send")',
    'a:has-text("Apply")'
  ];

  for (const fb of fallbacks) {
    try {
      const handle = await page.$(fb);
      if (handle) {
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => null),
          handle.click()
        ]);
        return;
      }
    } catch {
      // Try next
    }
  }

  await page.keyboard.press('Enter');
}

async function isLoginScreen(page) {
  const passwordField = await page.$('input[type="password"]').catch(() => null);
  if (passwordField) {
    const visible = await passwordField.isVisible().catch(() => false);
    if (visible) return true;
  }

  const bodyText = await page.locator('body').innerText().catch(() => '');
  return /sign\s*in|log\s*in|login/i.test(bodyText) && bodyText.length < 5000;
}

function extractConfirmationId(text) {
  const patterns = [
    /confirmation[:\s#]*([A-Z0-9-]+)/i,
    /reference[:\s#]*([A-Z0-9-]+)/i,
    /application[:\s#]*([A-Z0-9-]+)/i,
    /tracking[:\s#]*([A-Z0-9-]+)/i,
    /id[:\s#]*([A-Z0-9-]{6,})/i
  ];

  for (const p of patterns) {
    const match = text.match(p);
    if (match) return match[1];
  }
  return null;
}

function browserProfileDir() {
  const dir = process.env.VERCEL
    ? path.join('/tmp', 'data', 'browser-profile')
    : path.join(process.cwd(), 'data', 'browser-profile');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

module.exports = { submitApplication };
