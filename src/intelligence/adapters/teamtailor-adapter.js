/**
 * Teamtailor ATS Adapter.
 * Scrapes job listings from Teamtailor-powered career pages.
 * Extracts JSON-LD structured data when available.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class TeamtailorAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('teamtailor', config);
  }

  detect(url) {
    return /teamtailor\.com/i.test(url);
  }

  getCareerUrl(boardId) {
    return `https://${boardId}.teamtailor.com/jobs`;
  }

  async fetchJobs(boardId, options = {}) {
    const url = `https://${boardId}.teamtailor.com/jobs`;

    try {
      const html = await this.withRetry(
        () => this.httpGet(url, { 'Accept': 'text/html' }),
        boardId
      );

      // Try JSON-LD extraction first
      const jsonLdJobs = this.extractJsonLd(html, boardId);
      if (jsonLdJobs.length > 0) return jsonLdJobs;

      // Fall back to HTML parsing
      return this.parseJobsFromHtml(html, boardId);
    } catch (err) {
      console.warn(`Teamtailor ${boardId}: ${err.message}`);
      return [];
    }
  }

  extractJsonLd(html, boardId) {
    const jobs = [];
    const scriptPattern = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let match;

    while ((match = scriptPattern.exec(html)) !== null) {
      try {
        const data = JSON.parse(match[1]);
        const items = Array.isArray(data) ? data : (data['@graph'] || [data]);

        for (const item of items) {
          if (item['@type'] === 'JobPosting') {
            jobs.push(this.normalizeJsonLd(item, boardId));
          }
        }
      } catch {}
    }

    return jobs;
  }

  normalizeJsonLd(raw, boardId) {
    const description = this.cleanText(raw.description || '');
    const salary = this.parseSalaryFromJsonLd(raw.baseSalary);
    const location = raw.jobLocation?.address
      ? `${raw.jobLocation.address.addressLocality || ''}${raw.jobLocation.address.addressRegion ? ', ' + raw.jobLocation.address.addressRegion : ''}${raw.jobLocation.address.addressCountry ? ', ' + raw.jobLocation.address.addressCountry : ''}`
      : '';

    const job = {
      title: raw.title || '',
      company: raw.hiringOrganization?.name || this.formatCompanyName(boardId),
      location: location.replace(/^,\s*/, ''),
      remote: raw.jobLocationType === 'TELECOMMUTE' || this.detectRemote(location, raw.title, description),
      hybrid: this.detectHybrid(location, description),
      salaryMin: salary.min,
      salaryMax: salary.max,
      currency: salary.currency,
      department: raw.department || '',
      employmentType: this.mapJsonLdEmploymentType(raw.employmentType),
      experienceLevel: this.inferExperienceLevel(raw.title),
      skills: this.extractSkills(description),
      description: description.slice(0, 3000),
      applicationUrl: raw.url || `https://${boardId}.teamtailor.com/jobs`,
      source: `intelligence:teamtailor:${boardId}`,
      sourceType: 'ats-jsonld',
      sourceId: `teamtailor-${boardId}-${raw.identifier?.value || raw.url || Date.now()}`,
      postedAt: raw.datePosted || new Date().toISOString(),
      metadata: { validThrough: raw.validThrough }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  parseJobsFromHtml(html, boardId) {
    const jobs = [];
    // Generic pattern for Teamtailor job links
    const linkPattern = /<a[^>]*href="(\/jobs\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let match;

    while ((match = linkPattern.exec(html)) !== null) {
      const path = match[1];
      const title = this.cleanText(match[2]);
      if (!title || title.length < 3 || title.length > 200) continue;

      jobs.push({
        title,
        company: this.formatCompanyName(boardId),
        location: '',
        remote: this.detectRemote('', title, ''),
        hybrid: false,
        salaryMin: null, salaryMax: null, currency: 'USD',
        department: '', employmentType: 'full-time',
        experienceLevel: this.inferExperienceLevel(title),
        skills: [],
        description: '',
        applicationUrl: `https://${boardId}.teamtailor.com${path}`,
        source: `intelligence:teamtailor:${boardId}`,
        sourceType: 'ats-html',
        sourceId: `teamtailor-${boardId}-${path.replace(/\//g, '-')}`,
        postedAt: new Date().toISOString(),
        contentHash: '',
        metadata: {}
      });
    }

    // Deduplicate by title
    const seen = new Set();
    return jobs.filter(j => {
      const key = j.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  parseSalaryFromJsonLd(baseSalary) {
    if (!baseSalary?.value) return { min: null, max: null, currency: 'USD' };
    return {
      min: baseSalary.value.minValue || null,
      max: baseSalary.value.maxValue || null,
      currency: baseSalary.currency || 'USD'
    };
  }

  mapJsonLdEmploymentType(type) {
    if (!type) return 'full-time';
    const t = (Array.isArray(type) ? type[0] : type).toUpperCase();
    if (t === 'INTERN') return 'internship';
    if (t === 'PART_TIME') return 'part-time';
    if (t === 'CONTRACTOR' || t === 'TEMPORARY') return 'contract';
    return 'full-time';
  }

  formatCompanyName(boardId) {
    return boardId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = TeamtailorAdapter;
