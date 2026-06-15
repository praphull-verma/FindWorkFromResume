/**
 * iCIMS ATS Adapter.
 * Pattern: https://careers-{company}.icims.com/jobs/search
 * HTML scraping based — iCIMS doesn't expose a public JSON API.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class ICIMSAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('icims', { ...config, rateLimit: 2 });
  }

  detect(url) {
    return /icims\.com/i.test(url);
  }

  getCareerUrl(boardId) {
    return `https://careers-${boardId}.icims.com/jobs/search`;
  }

  async fetchJobs(boardId, options = {}) {
    const allJobs = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const url = `https://careers-${boardId}.icims.com/jobs/search?pr=${page}&schemaRecordCount=25&o=1`;

      try {
        const html = await this.withRetry(
          () => this.httpGet(url, { 'Accept': 'text/html' }),
          `${boardId} page ${page}`
        );

        const jobs = this.parseJobsFromHtml(html, boardId);
        if (jobs.length === 0) break;

        allJobs.push(...jobs);
        hasMore = jobs.length >= 20 && page < 10;
        page++;
      } catch {
        break;
      }
    }

    return allJobs;
  }

  parseJobsFromHtml(html, boardId) {
    const jobs = [];

    // Extract job listings from iCIMS HTML structure
    // Look for job title links and associated metadata
    const jobPattern = /<a[^>]*class="[^"]*iCIMS_Anchor[^"]*"[^>]*href="([^"]*)"[^>]*>([^<]+)<\/a>/gi;
    let match;

    while ((match = jobPattern.exec(html)) !== null) {
      const url = match[1];
      const title = this.cleanText(match[2]);

      if (!title || title.length < 3) continue;
      if (!url.includes('/jobs/')) continue;

      // Extract job ID from URL
      const idMatch = url.match(/\/jobs\/(\d+)/);
      const jobId = idMatch ? idMatch[1] : Date.now().toString();

      jobs.push(this.normalize({
        id: jobId,
        title,
        url: url.startsWith('http') ? url : `https://careers-${boardId}.icims.com${url}`
      }, boardId));
    }

    // Fallback: try alternate iCIMS HTML structure
    if (jobs.length === 0) {
      const altPattern = /class="[^"]*iCIMS_JobTitle[^"]*"[^>]*>[\s\S]*?<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
      while ((match = altPattern.exec(html)) !== null) {
        const url = match[1];
        const title = this.cleanText(match[2]);
        if (!title || title.length < 3) continue;

        const idMatch = url.match(/\/jobs\/(\d+)/);
        const jobId = idMatch ? idMatch[1] : Date.now().toString();

        jobs.push(this.normalize({ id: jobId, title, url: url.startsWith('http') ? url : `https://careers-${boardId}.icims.com${url}` }, boardId));
      }
    }

    return jobs;
  }

  normalize(raw, boardId) {
    const job = {
      title: raw.title || '',
      company: this.formatCompanyName(boardId),
      location: raw.location || '',
      remote: this.detectRemote(raw.location, raw.title, ''),
      hybrid: this.detectHybrid(raw.location, ''),
      salaryMin: null,
      salaryMax: null,
      currency: 'USD',
      department: raw.department || '',
      employmentType: this.detectEmploymentType(raw.title, ''),
      experienceLevel: this.inferExperienceLevel(raw.title),
      skills: [],
      description: '',
      applicationUrl: raw.url || '',
      source: `intelligence:icims:${boardId}`,
      sourceType: 'ats-html',
      sourceId: `icims-${boardId}-${raw.id}`,
      postedAt: new Date().toISOString(),
      metadata: { icimsId: raw.id }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  formatCompanyName(boardId) {
    return boardId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = ICIMSAdapter;
