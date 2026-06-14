/**
 * CAPTCHA and OTP detection handler.
 * Detects CAPTCHA, reCAPTCHA, hCaptcha, and MFA prompts.
 * Pauses automation and prompts user for manual action.
 */

const { captureFailure } = require('../logging/screenshots');

const CAPTCHA_INDICATORS = [
  // reCAPTCHA
  'iframe[src*="recaptcha"]',
  'iframe[src*="google.com/recaptcha"]',
  '.g-recaptcha',
  '#recaptcha',
  // hCaptcha
  'iframe[src*="hcaptcha"]',
  '.h-captcha',
  // Cloudflare Turnstile
  'iframe[src*="challenges.cloudflare.com"]',
  '.cf-turnstile',
  // Generic
  '[class*="captcha" i]',
  '[id*="captcha" i]',
  'img[src*="captcha" i]'
];

const OTP_INDICATORS = [
  'input[name*="otp" i]',
  'input[name*="code" i]',
  'input[name*="verification" i]',
  'input[name*="2fa" i]',
  'input[name*="mfa" i]',
  'input[autocomplete="one-time-code"]'
];

const BOT_DETECTION_TEXT = [
  /verify you are human/i,
  /are you a robot/i,
  /bot detection/i,
  /please verify/i,
  /security check/i,
  /unusual activity/i,
  /access denied/i,
  /blocked.*automated/i
];

/**
 * Check if the page has any CAPTCHA, OTP, or bot detection.
 * @returns {{ detected: boolean, type: string, screenshot: string? }}
 */
async function detectBlocker(page) {
  // Check for CAPTCHA elements
  for (const selector of CAPTCHA_INDICATORS) {
    try {
      const element = await page.$(selector);
      if (element) {
        const visible = await element.isVisible().catch(() => false);
        if (visible) {
          const capture = await captureFailure(page, 'captcha-detected');
          return {
            detected: true,
            type: 'captcha',
            reason: `CAPTCHA detected: ${selector}`,
            screenshot: capture.screenshotPath
          };
        }
      }
    } catch {
      // Selector not found
    }
  }

  // Check for OTP/MFA
  for (const selector of OTP_INDICATORS) {
    try {
      const element = await page.$(selector);
      if (element) {
        const visible = await element.isVisible().catch(() => false);
        if (visible) {
          const capture = await captureFailure(page, 'otp-detected');
          return {
            detected: true,
            type: 'otp',
            reason: `OTP/MFA verification required: ${selector}`,
            screenshot: capture.screenshotPath
          };
        }
      }
    } catch {
      // Selector not found
    }
  }

  // Check page text for bot detection messages
  try {
    const bodyText = await page.locator('body').innerText().catch(() => '');
    for (const pattern of BOT_DETECTION_TEXT) {
      if (pattern.test(bodyText)) {
        const capture = await captureFailure(page, 'bot-detection');
        return {
          detected: true,
          type: 'bot-detection',
          reason: `Bot detection triggered: ${pattern}`,
          screenshot: capture.screenshotPath
        };
      }
    }
  } catch {
    // Text extraction failed
  }

  return { detected: false, type: null, reason: null, screenshot: null };
}

module.exports = { detectBlocker, CAPTCHA_INDICATORS, OTP_INDICATORS };
