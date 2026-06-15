/**
 * Recruitee ATS Adapter.
 * API: https://{company}.recruitee.com/api/offers
 * Simple JSON API with all jobs in a single response.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class RecruiteeAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('recruitee', config);
  }

  detect(url) {
    return /\.recruitee\.com/i.test(url);
  }

  getApiUrl(boardId) {
    return `https://${boardId}.recruitee.com/api/offers`;
  }

  getCareerUrl(boardId) {
    return `https://${boardId}.recruitee.com`;
  }

  async fetchJobs(boardId, options = {}) {
    const url = this.getApiUrl(boardId);

    const raw = await this.withRetry(
      () => this.httpGet(url),
      boardId
    );

    const data = this.parseJson(raw);
    if (!data?.offers) return [];

    return data.offers
      .filter(o => o.status === 'published')
      .map(o => this.normalize(o, boardId));
  }

  normalize(raw, boardId) {
    const description = this.cleanText(raw.description || '');
    const salary = this.parseSalary(description);
    const location = raw.location || raw.city || '';

    const job = {
      title: raw.title || '',
      company: raw.company_name || this.formatCompanyName(boardId),
      location,
      remote: raw.remote || this.detectRemote(location, raw.title, description),
      hybrid: this.detectHybrid(location, description),
      salaryMin: raw.min_salary || salary.min,
      salaryMax: raw.max_salary || salary.max,
      currency: raw.salary_currency || salary.currency,
      department: raw.department || '',
      employmentType: this.mapEmploymentType(raw.employment_type_code),
      experienceLevel: this.mapExperienceLevel(raw.experience_code) || this.inferExperienceLevel(raw.title),
      skills: this.extractSkills(raw.description || ''),
      description: description.slice(0, 3000),
      applicationUrl: raw.careers_url || `https://${boardId}.recruitee.com/o/${raw.slug || raw.id}`,
      source: `intelligence:recruitee:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `recruitee-${boardId}-${raw.id}`,
      postedAt: raw.published_at || raw.created_at || new Date().toISOString(),
      metadata: {
        recruiteeId: raw.id,
        slug: raw.slug,
        category: raw.category,
        tags: raw.tags || [],
        positionsCount: raw.positions_count
      }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  mapEmploymentType(code) {
    if (!code) return 'full-time';
    const map = {
      'full_time': 'full-time',
      'part_time': 'part-time',
      'contract': 'contract',
      'internship': 'internship',
      'freelance': 'contract',
      'temporary': 'contract'
    };
    return map[code] || 'full-time';
  }

  mapExperienceLevel(code) {
    if (!code) return null;
    const map = {
      'entry_level': 'junior',
      'junior': 'junior',
      'mid_senior': 'mid',
      'senior': 'senior',
      'director': 'director',
      'executive': 'c-level',
      'internship': 'intern'
    };
    return map[code] || null;
  }

  formatCompanyName(boardId) {
    return boardId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = RecruiteeAdapter;
