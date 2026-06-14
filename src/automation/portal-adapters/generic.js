/**
 * Generic fallback form adapter.
 * Uses intelligent field-mapper heuristics when no ATS-specific adapter matches.
 */

const BasePortal = require('./base-portal');
const { discoverFields, fillDiscoveredFields } = require('../field-mapper');

class GenericPortal extends BasePortal {
  constructor() { super('generic'); }

  async detectPortal(page) {
    // Generic always returns true as fallback
    return true;
  }

  async fillForm(page, data, options = {}) {
    const overrides = options.selectors || {};
    const discovered = await discoverFields(page, overrides);
    const result = await fillDiscoveredFields(page, discovered, data);

    // Upload resume
    if (data.resumeFile && discovered.resume) {
      try {
        const fileInput = await page.$(discovered.resume.selector);
        if (fileInput) {
          await fileInput.setInputFiles({
            name: data.resumeFile.name || 'resume.pdf',
            mimeType: data.resumeFile.type || 'application/pdf',
            buffer: Buffer.from(data.resumeFile.base64, 'base64')
          });
          result.filled.push({ field: 'resume', selector: discovered.resume.selector });
        }
      } catch (err) {
        result.skipped.push({ field: 'resume', reason: err.message });
      }
    }

    return {
      filled: result.filled.map(f => f.selector || f.field),
      skipped: result.skipped,
      discovered: Object.keys(discovered),
      portal: this.name
    };
  }

  getSelectors() {
    return {
      submit: 'button[type="submit"], input[type="submit"], button:has-text("Apply"), button:has-text("Submit")'
    };
  }
}

module.exports = GenericPortal;
