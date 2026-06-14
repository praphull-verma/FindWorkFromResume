/**
 * Lever ATS form adapter.
 */

const BasePortal = require('./base-portal');

class LeverPortal extends BasePortal {
  constructor() { super('lever'); }

  async detectPortal(page) {
    const url = page.url();
    if (/jobs\.lever\.co|lever\.co\/.*\/apply/i.test(url)) return true;
    const leverForm = await page.$('.application-form, form[action*="lever"]').catch(() => null);
    return Boolean(leverForm);
  }

  async fillForm(page, data, options = {}) {
    const filled = [];

    await fillField(page, 'input[name="name"], input[placeholder*="Full name"]', data.name, filled);
    await fillField(page, 'input[name="email"], input[type="email"]', data.email, filled);
    await fillField(page, 'input[name="phone"], input[type="tel"]', data.phone, filled);
    await fillField(page, 'input[name*="org"], input[placeholder*="company"]', data.currentCompany, filled);
    await fillField(page, 'input[name*="linkedin"], input[placeholder*="LinkedIn"]', data.linkedin, filled);
    await fillField(page, 'input[name*="website"], input[name*="portfolio"]', data.website, filled);
    await fillField(page, 'textarea[name*="comments"], textarea[name*="cover"]', data.coverLetter, filled);

    // Resume upload
    if (data.resumeFile) {
      const fileInput = await page.$('input[type="file"][name*="resume"], input[type="file"]');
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
      submit: 'button[type="submit"], .postings-btn-submit, button:has-text("Submit")',
      form: '.application-form'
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

module.exports = LeverPortal;
