/**
 * Lever ATS Adapter.
 * API: https://api.lever.co/v0/postings/{board}?mode=json
 * Returns all jobs in a single response (no pagination needed).
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class LeverAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('lever', config);
  }

  detect(url) {
    return /(?:jobs|api)\.lever\.co/i.test(url);
  }

  getApiUrl(boardId) {
    return `https://api.lever.co/v0/postings/${boardId}?mode=json`;
  }

  getCareerUrl(boardId) {
    return `https://jobs.lever.co/${boardId}`;
  }

  async fetchJobs(boardId, options = {}) {
    const url = this.getApiUrl(boardId);

    const raw = await this.withRetry(
      () => this.httpGet(url),
      boardId
    );

    const data = this.parseJson(raw);
    if (!data || !Array.isArray(data)) return [];

    return data.map(j => this.normalize(j, boardId));
  }

  async fetchJobDetails(jobId, boardId) {
    // Lever doesn't have a separate job detail endpoint in the public API
    // Individual postings available at /v0/postings/{board}/{id}
    try {
      const url = `https://api.lever.co/v0/postings/${boardId}/${jobId}`;
      const raw = await this.withRetry(() => this.httpGet(url), `job ${jobId}`);
      const data = this.parseJson(raw);
      if (!data) return null;
      return this.normalize(data, boardId);
    } catch {
      return null;
    }
  }

  normalize(raw, boardId) {
    const description = this.cleanText(raw.descriptionPlain || raw.description || '');
    const salary = this.parseSalary(description);
    const location = raw.categories?.location || '';
    const workplaceType = (raw.workplaceType || '').toLowerCase();

    const job = {
      title: raw.text || '',
      company: this.formatCompanyName(boardId),
      location,
      remote: this.detectRemote(location, raw.text, description) || workplaceType === 'remote',
      hybrid: this.detectHybrid(location, description) || workplaceType === 'hybrid',
      salaryMin: salary.min,
      salaryMax: salary.max,
      currency: salary.currency,
      department: raw.categories?.team || raw.categories?.department || '',
      employmentType: this.mapCommitment(raw.categories?.commitment),
      experienceLevel: this.inferExperienceLevel(raw.text),
      skills: this.extractSkills(raw.descriptionPlain || raw.description || ''),
      description: description.slice(0, 3000),
      applicationUrl: raw.applyUrl || raw.hostedUrl || '',
      source: `intelligence:lever:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `lever-${boardId}-${raw.id}`,
      postedAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
      metadata: {
        leverId: raw.id,
        team: raw.categories?.team,
        commitment: raw.categories?.commitment,
        workplaceType: raw.workplaceType,
        hostedUrl: raw.hostedUrl
      }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  mapCommitment(commitment) {
    if (!commitment) return 'full-time';
    const c = commitment.toLowerCase();
    if (c.includes('intern')) return 'internship';
    if (c.includes('part')) return 'part-time';
    if (c.includes('contract') || c.includes('temp')) return 'contract';
    return 'full-time';
  }

  formatCompanyName(boardId) {
    return boardId
      .replace(/-/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = LeverAdapter;
