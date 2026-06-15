/**
 * Jobvite ATS Adapter.
 * Pattern: https://jobs.jobvite.com/{company}/search
 * HTML-based scraping with pagination.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class JobviteAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('jobvite', { ...config, rateLimit: 2 });
  }

  detect(url) {
    return /jobvite\.com/i.test(url);
  }

  getCareerUrl(boardId) {
    return `https://jobs.jobvite.com/${boardId}/search`;
  }

  async fetchJobs(boardId, options = {}) {
    const url = `https://jobs.jobvite.com/${boardId}/search?p=0&nl=100`;

    try {
      const html = await this.withRetry(
        () => this.httpGet(url, { 'Accept': 'text/html' }),
        boardId
      );

      return this.parseJobsFromHtml(html, boardId);
    } catch (err) {
      console.warn(`Jobvite ${boardId}: ${err.message}`);
      return [];
    }
  }

  parseJobsFromHtml(html, boardId) {
    const jobs = [];

    // Jobvite uses table structure for job listings
    const rowPattern = /<tr[^>]*class="[^"]*jv-job-list[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch;

    while ((rowMatch = rowPattern.exec(html)) !== null) {
      const row = rowMatch[1];

      // Extract title and URL
      const titleMatch = row.match(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
      if (!titleMatch) continue;

      const jobUrl = titleMatch[1];
      const title = this.cleanText(titleMatch[2]);
      if (!title || title.length < 3) continue;

      // Extract location
      const locMatch = row.match(/<td[^>]*class="[^"]*jv-job-list-location[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      const location = locMatch ? this.cleanText(locMatch[1]) : '';

      // Extract category/department
      const catMatch = row.match(/<td[^>]*class="[^"]*jv-job-list-category[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      const department = catMatch ? this.cleanText(catMatch[1]) : '';

      // Extract job ID from URL
      const idMatch = jobUrl.match(/\/([^/]+)\/?$/);
      const jobId = idMatch ? idMatch[1] : Date.now().toString();

      jobs.push(this.normalize({ id: jobId, title, url: jobUrl, location, department }, boardId));
    }

    // Fallback pattern for newer Jobvite layouts
    if (jobs.length === 0) {
      const altPattern = /<a[^>]*class="[^"]*jv-job-link[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
      let altMatch;
      while ((altMatch = altPattern.exec(html)) !== null) {
        const jobUrl = altMatch[1];
        const title = this.cleanText(altMatch[2]);
        if (!title || title.length < 3) continue;

        const idMatch = jobUrl.match(/\/([^/]+)\/?$/);
        jobs.push(this.normalize({
          id: idMatch ? idMatch[1] : Date.now().toString(),
          title, url: jobUrl, location: '', department: ''
        }, boardId));
      }
    }

    return jobs;
  }

  normalize(raw, boardId) {
    const fullUrl = raw.url?.startsWith('http') ? raw.url : `https://jobs.jobvite.com${raw.url}`;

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
      applicationUrl: fullUrl,
      source: `intelligence:jobvite:${boardId}`,
      sourceType: 'ats-html',
      sourceId: `jobvite-${boardId}-${raw.id}`,
      postedAt: new Date().toISOString(),
      metadata: { jobviteId: raw.id }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  formatCompanyName(boardId) {
    return boardId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = JobviteAdapter;
