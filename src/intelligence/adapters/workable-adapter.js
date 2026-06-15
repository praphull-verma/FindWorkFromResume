/**
 * Workable ATS Adapter.
 * API: https://apply.workable.com/api/v3/accounts/{company}/jobs
 * POST-based with pagination token.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class WorkableAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('workable', config);
  }

  detect(url) {
    return /\.workable\.com/i.test(url) || /apply\.workable\.com/i.test(url);
  }

  getApiUrl(boardId) {
    return `https://apply.workable.com/api/v3/accounts/${boardId}/jobs`;
  }

  getCareerUrl(boardId) {
    return `https://apply.workable.com/${boardId}`;
  }

  async fetchJobs(boardId, options = {}) {
    const allJobs = [];
    let token = null;
    let hasMore = true;

    while (hasMore) {
      const url = this.getApiUrl(boardId);
      const body = { token, query: '', location: '' };

      const raw = await this.withRetry(
        () => this.httpPost(url, body),
        boardId
      );

      const data = this.parseJson(raw);
      if (!data?.results) break;

      const jobs = data.results.map(j => this.normalize(j, boardId));
      allJobs.push(...jobs);

      token = data.nextPage;
      hasMore = !!token && allJobs.length < 500;
    }

    return allJobs;
  }

  normalize(raw, boardId) {
    const description = this.cleanText(raw.description || '');
    const salary = this.parseSalary(description);
    const location = raw.location?.city
      ? `${raw.location.city}${raw.location.country ? ', ' + raw.location.country : ''}`
      : raw.location?.country || '';

    const job = {
      title: raw.title || '',
      company: this.formatCompanyName(boardId),
      location,
      remote: raw.telecommuting || this.detectRemote(location, raw.title, description),
      hybrid: this.detectHybrid(location, description),
      salaryMin: salary.min,
      salaryMax: salary.max,
      currency: salary.currency,
      department: raw.department || '',
      employmentType: this.mapEmploymentType(raw.type),
      experienceLevel: this.inferExperienceLevel(raw.title),
      skills: this.extractSkills(description),
      description: description.slice(0, 3000),
      applicationUrl: raw.url || `https://apply.workable.com/${boardId}/j/${raw.shortcode || raw.id}`,
      source: `intelligence:workable:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `workable-${boardId}-${raw.shortcode || raw.id}`,
      postedAt: raw.published || new Date().toISOString(),
      metadata: {
        workableId: raw.id,
        shortcode: raw.shortcode,
        telecommuting: raw.telecommuting
      }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  mapEmploymentType(type) {
    if (!type) return 'full-time';
    const t = type.toLowerCase();
    if (t.includes('intern')) return 'internship';
    if (t.includes('part')) return 'part-time';
    if (t.includes('contract') || t.includes('temp')) return 'contract';
    return 'full-time';
  }

  formatCompanyName(boardId) {
    return boardId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = WorkableAdapter;
