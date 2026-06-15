/**
 * SmartRecruiters ATS Adapter.
 * API: https://api.smartrecruiters.com/v1/companies/{company}/postings
 * Supports offset/limit pagination.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class SmartRecruitersAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('smartrecruiters', config);
  }

  detect(url) {
    return /smartrecruiters\.com/i.test(url);
  }

  getApiUrl(boardId) {
    return `https://api.smartrecruiters.com/v1/companies/${boardId}/postings`;
  }

  getCareerUrl(boardId) {
    return `https://jobs.smartrecruiters.com/${boardId}`;
  }

  async fetchJobs(boardId, options = {}) {
    const allJobs = [];
    let offset = 0;
    const limit = 100;
    let hasMore = true;

    while (hasMore) {
      const url = `${this.getApiUrl(boardId)}?offset=${offset}&limit=${limit}`;

      const raw = await this.withRetry(
        () => this.httpGet(url),
        `${boardId} offset ${offset}`
      );

      const data = this.parseJson(raw);
      if (!data?.content) break;

      const jobs = data.content.map(j => this.normalize(j, boardId));
      allJobs.push(...jobs);

      hasMore = data.content.length === limit && offset < 1000;
      offset += limit;
    }

    return allJobs;
  }

  normalize(raw, boardId) {
    const description = this.cleanText(raw.jobAd?.sections?.jobDescription?.text || '');
    const qualifications = this.cleanText(raw.jobAd?.sections?.qualifications?.text || '');
    const fullDesc = `${description}\n${qualifications}`;
    const salary = this.parseSalary(fullDesc);

    const location = raw.location?.city
      ? `${raw.location.city}${raw.location.region ? ', ' + raw.location.region : ''}${raw.location.country ? ', ' + raw.location.country : ''}`
      : raw.location?.country || '';

    const job = {
      title: raw.name || '',
      company: raw.company?.name || this.formatCompanyName(boardId),
      location,
      remote: raw.location?.remote || this.detectRemote(location, raw.name, fullDesc),
      hybrid: this.detectHybrid(location, fullDesc),
      salaryMin: salary.min || raw.compensation?.min || null,
      salaryMax: salary.max || raw.compensation?.max || null,
      currency: salary.currency || raw.compensation?.currency || 'USD',
      department: raw.department?.label || '',
      employmentType: this.mapTypeOfEmployment(raw.typeOfEmployment),
      experienceLevel: this.mapExperienceLevel(raw.experienceLevel) || this.inferExperienceLevel(raw.name),
      skills: this.extractSkills(fullDesc),
      description: fullDesc.slice(0, 3000),
      applicationUrl: raw.applyUrl || `https://jobs.smartrecruiters.com/${boardId}/${raw.id}`,
      source: `intelligence:smartrecruiters:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `sr-${boardId}-${raw.id}`,
      postedAt: raw.releasedDate || raw.createdOn || new Date().toISOString(),
      metadata: {
        smartRecruitersId: raw.id,
        industry: raw.industry?.label,
        function: raw.function?.label,
        refNumber: raw.refNumber
      }
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  mapTypeOfEmployment(type) {
    if (!type) return 'full-time';
    const t = (type.label || type).toLowerCase();
    if (t.includes('intern')) return 'internship';
    if (t.includes('part')) return 'part-time';
    if (t.includes('contract') || t.includes('temp')) return 'contract';
    return 'full-time';
  }

  mapExperienceLevel(level) {
    if (!level) return null;
    const l = (level.label || level).toLowerCase();
    if (l.includes('intern') || l.includes('entry') || l.includes('student')) return 'intern';
    if (l.includes('junior') || l.includes('associate')) return 'junior';
    if (l.includes('senior') || l.includes('lead')) return 'senior';
    if (l.includes('director') || l.includes('executive')) return 'director';
    if (l.includes('mid')) return 'mid';
    return null;
  }

  formatCompanyName(boardId) {
    return boardId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = SmartRecruitersAdapter;
