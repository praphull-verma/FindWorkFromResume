const { chromium } = require('playwright');
const { Buffer } = require('node:buffer');
const fs = require('node:fs');
const path = require('node:path');

async function submitApplication(payload) {
  const {
    applicationUrl,
    loginUrl,
    credentials = {},
    applicant = {},
    selectors = {},
    resumeFile = null,
    resumeText = '',
    autoLogin = true,
    fillName = false,
    dryRun = false
  } = payload || {};

  if (!applicationUrl && !loginUrl) {
    throw new Error('applicationUrl or loginUrl is required for portal submission');
  }

  if (dryRun) {
    return {
      mode: 'dry-run',
      submitted: false,
      visited: [loginUrl, applicationUrl].filter(Boolean)
    };
  }

  const context = await chromium.launchPersistentContext(browserProfileDir(), {
    headless: true
  });
  const page = await context.newPage();
  const visited = [];

  try {
    if (applicationUrl) {
      visited.push(applicationUrl);
      await page.goto(applicationUrl, { waitUntil: 'domcontentloaded' });
      if (autoLogin && await isLoginScreen(page)) {
        if (!credentials.username && !credentials.email && !credentials.password) {
          throw new Error('Portal login required, but no credentials were provided');
        }

        if (loginUrl && page.url() !== loginUrl) {
          visited.push(loginUrl);
          await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
        }

        await fillLogin(page, credentials, selectors.login || {});
        await clickSubmit(page, selectors.loginSubmit);

        if (applicationUrl && page.url() !== applicationUrl) {
          visited.push(applicationUrl);
          await page.goto(applicationUrl, { waitUntil: 'domcontentloaded' });
        }

        if (await isLoginScreen(page)) {
          throw new Error('Login was submitted, but the portal still shows a sign-in screen');
        }
      }

      await fillApplication(page, applicant, selectors.application || {}, resumeText, resumeFile, fillName);
      await clickSubmit(page, selectors.submit || selectors.applicationSubmit);
    } else if (loginUrl) {
      visited.push(loginUrl);
      await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
      await fillLogin(page, credentials, selectors.login || {});
      await clickSubmit(page, selectors.loginSubmit);
    }

    return {
      mode: 'browser-automation',
      submitted: true,
      visited,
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

async function fillApplication(page, applicant, selectors, resumeText, resumeFile, fillName) {
  const fullName = fillName ? (applicant.name || '') : '';
  const email = applicant.email || '';
  const phone = applicant.phone || '';
  const coverLetter = applicant.coverLetter || '';

  if (fillName) {
    await fillFirst(page, [selectors.name, 'input[name*="name" i]', 'input[placeholder*="name" i]'], fullName);
  }
  await fillFirst(page, [selectors.email, 'input[type="email"]', 'input[name*="email" i]'], email);
  await fillFirst(page, [selectors.phone, 'input[type="tel"]', 'input[name*="phone" i]'], phone);
  await fillFirst(page, [selectors.coverLetter, 'textarea[name*="cover" i]', 'textarea[placeholder*="cover" i]', 'textarea'], coverLetter);
  await fillFirst(page, [selectors.resume, 'textarea[name*="resume" i]', 'textarea[placeholder*="resume" i]'], resumeText);
  await uploadResume(page, selectors.resumeFile, resumeFile);
}

async function fillFirst(page, selectors, value) {
  if (!value) return;
  for (const selector of selectors.filter(Boolean)) {
    const handle = await page.$(selector);
    if (handle) {
      await handle.fill(value);
      return;
    }
  }
}

async function clickSubmit(page, selector) {
  if (selector) {
    const handle = await page.$(selector);
    if (handle) {
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => null),
        handle.click()
      ]);
      return;
    }
  }

  const fallbackSelectors = [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:has-text("Apply")',
    'button:has-text("Submit")'
  ];

  for (const fallback of fallbackSelectors) {
    const handle = await page.$(fallback);
    if (handle) {
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => null),
        handle.click()
      ]);
      return;
    }
  }

  await page.keyboard.press('Enter');
}

async function uploadResume(page, selector, resumeFile) {
  if (!resumeFile || !resumeFile.base64) return;

  const filePayload = {
    name: resumeFile.name || 'resume.pdf',
    mimeType: resumeFile.type || 'application/octet-stream',
    buffer: Buffer.from(resumeFile.base64, 'base64')
  };

  if (selector) {
    const handle = await page.$(selector);
    if (handle) {
      await handle.setInputFiles(filePayload);
      return;
    }
  }

  const fallbackSelectors = [
    'input[type="file"]',
    'input[name*="resume" i]',
    'input[aria-label*="resume" i]'
  ];

  for (const fallback of fallbackSelectors) {
    const handle = await page.$(fallback);
    if (handle) {
      await handle.setInputFiles(filePayload);
      return;
    }
  }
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

async function isLoginScreen(page) {
  const passwordField = await page.$('input[type="password"]');
  if (passwordField) return true;

  const loginText = await page.locator('body').innerText().catch(() => '');
  return /sign in|log in|login/i.test(loginText);
}

module.exports = {
  submitApplication
};
