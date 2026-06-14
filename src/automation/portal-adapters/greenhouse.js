/**
 * Greenhouse ATS form adapter.
 */

const BasePortal = require('./base-portal');

class GreenhousePortal extends BasePortal {
  constructor() { super('greenhouse'); }

  async detectPortal(page) {
    const url = page.url();
    if (/boards\.greenhouse\.io|\.greenhouse\.io/i.test(url)) return true;
    const ghMeta = await page.$('meta[name="greenhouse"]').catch(() => null);
    if (ghMeta) return true;
    const ghForm = await page.$('#application_form, form[action*="greenhouse"]').catch(() => null);
    return Boolean(ghForm);
  }

  async fillForm(page, data, options = {}) {
    const filled = [];

    // First name
    await fillField(page, '#first_name, input[name*="first_name"]', data.firstName || (data.name || '').split(' ')[0], filled);
    // Last name
    await fillField(page, '#last_name, input[name*="last_name"]', data.lastName || (data.name || '').split(' ').slice(1).join(' '), filled);
    // Email
    await fillField(page, '#email, input[name*="email"]', data.email, filled);
    // Phone
    await fillField(page, '#phone, input[name*="phone"]', data.phone, filled);
    // Location
    await fillField(page, 'input[name*="location"], input[id*="location"]', data.location, filled);
    // LinkedIn
    await fillField(page, 'input[name*="linkedin"], input[id*="linkedin"]', data.linkedin, filled);
    // Website
    await fillField(page, 'input[name*="website"], input[name*="portfolio"]', data.website, filled);
    // Cover letter
    await fillField(page, 'textarea[name*="cover_letter"], textarea[id*="cover"]', data.coverLetter, filled);

    // Resume upload
    if (data.resumeFile) {
      const fileInput = await page.$('input[type="file"]');
      if (fileInput) {
        await fileInput.setInputFiles({
          name: data.resumeFile.name || 'resume.pdf',
          mimeType: data.resumeFile.type || 'application/pdf',
          buffer: Buffer.from(data.resumeFile.base64, 'base64')
        });
        filled.push('resume');
      }
    }

    return { filled, portal: this.name };
  }

  getSelectors() {
    return {
      submit: 'input[type="submit"], button[type="submit"]',
      form: '#application_form'
    };
  }
}

async function fillField(page, selector, value, filled) {
  if (!value) return;
  try {
    const el = await page.$(selector);
    if (el) {
      await el.fill(value);
      filled.push(selector);
    }
  } catch {}
}

module.exports = GreenhousePortal;
