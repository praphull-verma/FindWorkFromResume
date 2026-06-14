/**
 * Base adapter interface for job discovery sources.
 */

class BaseAdapter {
  constructor(name, config = {}) {
    this.name = name;
    this.config = config;
    this.enabled = config.enabled !== false;
  }

  /**
   * Search for jobs matching the query.
   * @param {Object} query - { role, location, remote, skills, keywords, recency }
   * @returns {Promise<Array>} Raw job objects
   */
  async search(query) {
    throw new Error(`${this.name}: search() not implemented`);
  }

  /**
   * Get adapter metadata.
   */
  getMeta() {
    return {
      name: this.name,
      enabled: this.enabled,
      type: this.constructor.name
    };
  }

  /**
   * Filter results by query criteria (post-fetch filtering).
   */
  filterResults(jobs, query) {
    let filtered = jobs;

    if (query.role) {
      const tokens = query.role.toLowerCase().split(/\s+/).filter(t => t.length > 1);
      if (tokens.length > 0) {
        filtered = filtered.filter(j => {
          const text = ((j.title || '') + ' ' + (j.description || '')).toLowerCase();
          return tokens.every(t => text.includes(t));
        });
      }
    }

    if (query.location && !query.remote) {
      const loc = query.location.toLowerCase();
      filtered = filtered.filter(j =>
        (j.location || '').toLowerCase().includes(loc)
      );
    }

    if (query.remote) {
      filtered = filtered.filter(j =>
        j.remote === true ||
        /remote/i.test(j.location || '') ||
        /remote/i.test(j.title || '')
      );
    }

    return filtered;
  }
}

module.exports = BaseAdapter;
