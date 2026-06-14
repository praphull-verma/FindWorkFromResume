/**
 * Base portal adapter for ATS form automation.
 */

class BasePortal {
  constructor(name) {
    this.name = name;
  }

  async detectPortal(page) { return false; }
  async fillForm(page, candidateData, options = {}) { throw new Error('Not implemented'); }
  getSelectors() { return {}; }
}

module.exports = BasePortal;
