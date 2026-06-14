/**
 * Job search result cache with TTL.
 */

const DEFAULT_TTL = 60 * 60 * 1000; // 1 hour

class JobCache {
  constructor(ttl = DEFAULT_TTL) {
    this.cache = new Map();
    this.ttl = ttl;
  }

  getCacheKey(query) {
    const normalized = {
      role: (query.role || '').toLowerCase().trim(),
      location: (query.location || '').toLowerCase().trim(),
      remote: Boolean(query.remote),
      keywords: (query.keywords || '').toLowerCase().trim(),
      company: (query.company || '').toLowerCase().trim()
    };
    return JSON.stringify(normalized);
  }

  get(query) {
    const key = this.getCacheKey(query);
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data;
  }

  set(query, data) {
    const key = this.getCacheKey(query);
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  clear() {
    this.cache.clear();
  }

  size() {
    return this.cache.size;
  }

  purgeExpired() {
    const now = Date.now();
    for (const [key, entry] of this.cache) {
      if (now - entry.timestamp > this.ttl) {
        this.cache.delete(key);
      }
    }
  }
}

module.exports = JobCache;
