/**
 * Workday ATS Adapter.
 * Pattern: https://{company}.wd{N}.myworkdayjobs.com/wday/cxs/{company}/{site}/jobs
 * POST-based pagination with offset/limit.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class WorkdayAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('workday', { ...config, rateLimit: 2 }); // Workday is rate-sensitive
  }

  detect(url) {
    return /\.wd\d+\.myworkdayjobs\.com/i.test(url) || /myworkdayjobs\.com/i.test(url);
  }

  getCareerUrl(boardId) {
    // Workday URLs are company-specific and hard to predict
    return `https://${boardId}.wd5.myworkdayjobs.com/en-US/External`;
  }

  async fetchJobs(boardId, options = {}) {
    // Try common Workday instance patterns
    const instances = [1, 3, 5, 12];
    const sites = ['External', 'en-US/External', 'Careers', 'SearchJobs'];

    for (const wd of instances) {
      for (const site of sites) {
        try {
          const jobs = await this.fetchFromInstance(boardId, wd, site);
          if (jobs.length > 0) return jobs;
        } catch {
          // Try next instance
        }
      }
    }

    return [];
  }

  async fetchFromInstance(boardId, wdInstance, site) {
    const allJobs = [];
    let offset = 0;
    const limit = 20; // Workday typically limits to 20
    let hasMore = true;

    while (hasMore) {
      const url = `https://${boardId}.wd${wdInstance}.myworkdayjobs.com/wday/cxs/${boardId}/${site}/jobs`;
      const body = {
        appliedFacets: {},
        limit,
        offset,
        searchText: ''
      };

      const raw = await this.withRetry(
        () => this.httpPost(url, body),
        `${boardId} offset ${offset}`
      );

      const data = this.parseJson(raw);
      if (!data?.jobPostings) break;

      const jobs = data.jobPostings.map(j => this.normalize(j, boardId, wdInstance, site));
      allJobs.push(...jobs);

      hasMore = data.jobPostings.length === limit && offset < 500;
      offset += limit;
    }

    return allJobs;
  }

  normalize(raw, boardId, wdInstance, site) {
    const description = this.cleanText(raw.bulletFields?.join(' ') || '');
    const title = raw.title || '';
    const location = raw.locationsText || '';
    const postedDate = raw.postedOn || raw.bulletFields?.[0] || '';

    const job = {
      title,
      company: this.formatCompanyName(boardId),
      location,
      remote: this.detectRemote(location, title, description),
      hybrid: this.detectHybrid(location, description),
      salaryMin: null,
      salaryMax: null,
      currency: 'USD',
      department: '',
      employmentType: this.detectEmploymentType(title, description),
      experienceLevel: this.inferExperienceLevel(title),
      skills: this.extractSkills(description),
      description: description.slice(0, 3000),
      applicationUrl: raw.externalPath
        ? `https://${boardId}.wd${wdInstance}.myworkdayjobs.com/en-US/${site}${raw.externalPath}`
        : '',
      source: `intelligence:workday:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `workday-${boardId}-${raw.bulletFields?.[1] || raw.externalPath || Date.now()}`,
      postedAt: this.parseWorkdayDate(postedDate),
      metadata: {
        workdayInstance: wdInstance,
        site,
        externalPath: raw.externalPath
      }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  parseWorkdayDate(text) {
    if (!text) return new Date().toISOString();
    // Workday formats: "Posted 3 Days Ago", "Posted Today", "Posted 30+ Days Ago"
    const match = text.match(/(\d+)\s*(day|week|month)/i);
    if (match) {
      const num = parseInt(match[1]);
      const unit = match[2].toLowerCase();
      const d = new Date();
      if (unit.startsWith('day')) d.setDate(d.getDate() - num);
      else if (unit.startsWith('week')) d.setDate(d.getDate() - num * 7);
      else if (unit.startsWith('month')) d.setMonth(d.getMonth() - num);
      return d.toISOString();
    }
    if (/today/i.test(text)) return new Date().toISOString();
    try {
      const d = new Date(text);
      if (!isNaN(d.getTime())) return d.toISOString();
    } catch {}
    return new Date().toISOString();
  }

  formatCompanyName(boardId) {
    return boardId
      .replace(/-/g, ' ')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = WorkdayAdapter;
