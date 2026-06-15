/**
 * Greenhouse ATS Adapter.
 * API: https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true
 * Supports pagination via page parameter.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class GreenhouseAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('greenhouse', config);
  }

  detect(url) {
    return /boards(-api)?\.greenhouse\.io/i.test(url);
  }

  getApiUrl(boardId) {
    return `https://boards-api.greenhouse.io/v1/boards/${boardId}/jobs?content=true`;
  }

  getCareerUrl(boardId) {
    return `https://boards.greenhouse.io/${boardId}`;
  }

  async fetchJobs(boardId, options = {}) {
    const allJobs = [];
    let page = 1;
    const perPage = 100;
    let hasMore = true;

    while (hasMore) {
      const url = `https://boards-api.greenhouse.io/v1/boards/${boardId}/jobs?content=true&page=${page}&per_page=${perPage}`;

      const raw = await this.withRetry(
        () => this.httpGet(url),
        `${boardId} page ${page}`
      );

      const data = this.parseJson(raw);
      if (!data || !data.jobs) break;

      const jobs = data.jobs.map(j => this.normalize(j, boardId));
      allJobs.push(...jobs);

      hasMore = data.jobs.length === perPage;
      page++;

      if (page > 20) break; // Safety limit: 2000 jobs max
    }

    return allJobs;
  }

  async fetchJobDetails(jobId, boardId) {
    const url = `https://boards-api.greenhouse.io/v1/boards/${boardId}/jobs/${jobId}`;
    const raw = await this.withRetry(() => this.httpGet(url), `job ${jobId}`);
    const data = this.parseJson(raw);
    if (!data) return null;
    return this.normalize(data, boardId);
  }

  normalize(raw, boardId) {
    const description = this.cleanText(raw.content || '');
    const salary = this.parseSalary(description);
    const location = raw.location?.name || '';

    const job = {
      title: raw.title || '',
      company: this.formatCompanyName(boardId),
      location,
      remote: this.detectRemote(location, raw.title, description),
      hybrid: this.detectHybrid(location, description),
      salaryMin: salary.min,
      salaryMax: salary.max,
      currency: salary.currency,
      department: (raw.departments || []).map(d => d.name).join(', '),
      employmentType: this.detectEmploymentType(raw.title, description),
      experienceLevel: this.inferExperienceLevel(raw.title),
      skills: this.extractSkills(raw.content || ''),
      description: description.slice(0, 3000),
      applicationUrl: raw.absolute_url || `https://boards.greenhouse.io/${boardId}/jobs/${raw.id}`,
      source: `intelligence:greenhouse:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `greenhouse-${boardId}-${raw.id}`,
      postedAt: raw.updated_at || raw.created_at || new Date().toISOString(),
      metadata: {
        greenhouseId: raw.id,
        offices: (raw.offices || []).map(o => o.name),
        departments: (raw.departments || []).map(d => d.name),
        requisitionId: raw.requisition_id
      }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  formatCompanyName(boardId) {
    return boardId
      .replace(/-/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = GreenhouseAdapter;
