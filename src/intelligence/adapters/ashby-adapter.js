/**
 * Ashby ATS Adapter.
 * GraphQL API: https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobBoardWithTeams
 * Teams-based grouping of jobs.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

class AshbyAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('ashby', config);
  }

  detect(url) {
    return /jobs\.ashbyhq\.com/i.test(url);
  }

  getApiUrl() {
    return 'https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobBoardWithTeams';
  }

  getCareerUrl(boardId) {
    return `https://jobs.ashbyhq.com/${boardId}`;
  }

  async fetchJobs(boardId, options = {}) {
    const url = this.getApiUrl();
    const body = JSON.stringify({
      operationName: 'ApiJobBoardWithTeams',
      variables: { organizationHostedJobsPageName: boardId },
      query: `query ApiJobBoardWithTeams($organizationHostedJobsPageName: String!) {
        jobBoard: jobBoardWithTeams(organizationHostedJobsPageName: $organizationHostedJobsPageName) {
          teams {
            name
            parentTeamName
            jobs {
              id
              title
              locationName
              isRemote
              employmentType
              publishedDate
              descriptionPlain
              descriptionHtml
              applicationUrl
              isListed
              compensationTierSummary
              secondaryLocations { locationName }
            }
          }
        }
      }`
    });

    const raw = await this.withRetry(
      () => this.httpPost(url, body),
      boardId
    );

    const data = this.parseJson(raw);
    if (!data?.data?.jobBoard?.teams) return [];

    const allJobs = [];
    for (const team of data.data.jobBoard.teams) {
      for (const j of (team.jobs || [])) {
        if (j.isListed === false) continue;
        allJobs.push(this.normalize(j, boardId, team.name));
      }
    }

    return allJobs;
  }

  normalize(raw, boardId, teamName = '') {
    const description = this.cleanText(raw.descriptionPlain || raw.descriptionHtml || '');
    const salary = this.parseSalary(raw.compensationTierSummary || description);
    const location = raw.locationName || '';

    const secondaryLocs = (raw.secondaryLocations || []).map(l => l.locationName).join(', ');
    const fullLocation = secondaryLocs ? `${location}, ${secondaryLocs}` : location;

    const job = {
      title: raw.title || '',
      company: this.formatCompanyName(boardId),
      location: fullLocation,
      remote: raw.isRemote || this.detectRemote(fullLocation, raw.title, description),
      hybrid: this.detectHybrid(fullLocation, description),
      salaryMin: salary.min,
      salaryMax: salary.max,
      currency: salary.currency,
      department: teamName,
      employmentType: this.mapEmploymentType(raw.employmentType),
      experienceLevel: this.inferExperienceLevel(raw.title),
      skills: this.extractSkills(raw.descriptionPlain || raw.descriptionHtml || ''),
      description: description.slice(0, 3000),
      applicationUrl: raw.applicationUrl || `https://jobs.ashbyhq.com/${boardId}/${raw.id}`,
      source: `intelligence:ashby:${boardId}`,
      sourceType: 'ats-api',
      sourceId: `ashby-${boardId}-${raw.id}`,
      postedAt: raw.publishedDate || new Date().toISOString(),
      metadata: {
        ashbyId: raw.id,
        team: teamName,
        compensationSummary: raw.compensationTierSummary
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
    if (t.includes('contract')) return 'contract';
    return 'full-time';
  }

  formatCompanyName(boardId) {
    return boardId
      .replace(/-/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }
}

module.exports = AshbyAdapter;
