/**
 * ATS board adapter for public job listing APIs.
 * Supports: Greenhouse, Lever, Ashby, Recruitee, BreezyHR, Workable.
 * These ATS platforms expose public JSON APIs for job board listings.
 */

const https = require('node:https');
const http = require('node:http');
const BaseAdapter = require('./base-adapter');

/**
 * Each ATS board config:
 * - name: Display name
 * - apiPattern: URL pattern, {board} is replaced with company board token
 * - parseJobs: function to extract jobs from API response
 */
const ATS_PLATFORMS = {
  greenhouse: {
    name: 'Greenhouse',
    apiPattern: 'https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true',
    parseJobs(data, board) {
      const jobs = data.jobs || [];
      return jobs.map(j => ({
        sourceId: `greenhouse-${board}-${j.id}`,
        source: `Greenhouse (${board})`,
        title: j.title || '',
        company: board.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        location: j.location?.name || '',
        remote: /remote/i.test(j.location?.name || ''),
        url: j.absolute_url || '',
        applicationUrl: j.absolute_url || '',
        description: (j.content || '').replace(/<[^>]*>/g, ' ').slice(0, 1500),
        requiredSkills: extractSkillsFromDescription(j.content || ''),
        postedAt: j.updated_at || j.created_at || new Date().toISOString(),
        departments: (j.departments || []).map(d => d.name),
        atsType: 'greenhouse'
      }));
    }
  },
  lever: {
    name: 'Lever',
    apiPattern: 'https://api.lever.co/v0/postings/{board}?mode=json',
    parseJobs(data, board) {
      const jobs = Array.isArray(data) ? data : [];
      return jobs.map(j => ({
        sourceId: `lever-${board}-${j.id}`,
        source: `Lever (${board})`,
        title: j.text || '',
        company: board.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        location: j.categories?.location || '',
        remote: /remote/i.test(j.categories?.location || '') || /remote/i.test(j.workplaceType || ''),
        url: j.hostedUrl || j.applyUrl || '',
        applicationUrl: j.applyUrl || j.hostedUrl || '',
        description: (j.descriptionPlain || j.description || '').slice(0, 1500),
        requiredSkills: extractSkillsFromDescription(j.descriptionPlain || j.description || ''),
        postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : new Date().toISOString(),
        departments: j.categories?.team ? [j.categories.team] : [],
        commitment: j.categories?.commitment || '',
        atsType: 'lever'
      }));
    }
  },
  ashby: {
    name: 'Ashby',
    apiPattern: 'https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobBoardWithTeams',
    isGraphql: true,
    getBody(board) {
      return JSON.stringify({
        operationName: 'ApiJobBoardWithTeams',
        variables: { organizationHostedJobsPageName: board },
        query: `query ApiJobBoardWithTeams($organizationHostedJobsPageName: String!) {
          jobBoard: jobBoardWithTeams(organizationHostedJobsPageName: $organizationHostedJobsPageName) {
            teams { name jobs { id title locationName isRemote employmentType publishedDate descriptionPlain applicationUrl } }
          }
        }`
      });
    },
    parseJobs(data, board) {
      const teams = data?.data?.jobBoard?.teams || [];
      const jobs = [];
      for (const team of teams) {
        for (const j of (team.jobs || [])) {
          jobs.push({
            sourceId: `ashby-${board}-${j.id}`,
            source: `Ashby (${board})`,
            title: j.title || '',
            company: board.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
            location: j.locationName || '',
            remote: j.isRemote || false,
            url: j.applicationUrl || `https://jobs.ashbyhq.com/${board}/${j.id}`,
            applicationUrl: j.applicationUrl || '',
            description: (j.descriptionPlain || '').slice(0, 1500),
            requiredSkills: extractSkillsFromDescription(j.descriptionPlain || ''),
            postedAt: j.publishedDate || new Date().toISOString(),
            departments: team.name ? [team.name] : [],
            atsType: 'ashby'
          });
        }
      }
      return jobs;
    }
  }
};

// Well-known company board tokens (examples users can extend)
const KNOWN_BOARDS = {
  greenhouse: [
    'airbnb', 'stripe', 'figma', 'databricks', 'cloudflare',
    'gusto', 'plaid', 'ramp', 'discord', 'instacart', 'doordash',
    'coinbase', 'reddit', 'twitch', 'gitlab', 'hashicorp', 'elastic',
    'squarespace', 'duolingo', 'robinhood', 'affirm', 'brex',
    'flexport', 'airtable', 'webflow', 'retool', 'linear'
  ],
  lever: []
};

class AtsAdapter extends BaseAdapter {
  constructor(config = {}) {
    super('ats-boards', config);
    this.platforms = config.platforms || ['greenhouse', 'lever'];
    this.customBoards = config.customBoards || {};
    this.maxBoardsPerPlatform = config.maxBoardsPerPlatform || 5;
    this.timeout = config.timeout || 15000;
  }

  async search(query) {
    const allJobs = [];
    const promises = [];

    for (const platform of this.platforms) {
      const ats = ATS_PLATFORMS[platform];
      if (!ats) continue;

      const boards = this.getBoardsForQuery(platform, query);

      for (const board of boards.slice(0, this.maxBoardsPerPlatform)) {
        promises.push(
          this.fetchBoard(platform, board, query)
            .catch(err => {
              console.warn(`ATS ${platform}/${board} failed:`, err.message);
              return [];
            })
        );
      }
    }

    const results = await Promise.allSettled(promises);
    for (const result of results) {
      if (result.status === 'fulfilled') {
        allJobs.push(...result.value);
      }
    }

    return this.filterResults(allJobs, query);
  }

  getBoardsForQuery(platform, query) {
    // Use custom boards if specified, otherwise use known boards
    const custom = this.customBoards[platform] || [];
    const known = KNOWN_BOARDS[platform] || [];
    const all = [...new Set([...custom, ...known])];

    // If company is specified in query, filter to matching boards
    if (query.company) {
      const companyLower = query.company.toLowerCase();
      const matched = all.filter(b => b.includes(companyLower));
      if (matched.length > 0) return matched;
    }

    return all;
  }

  async fetchBoard(platform, board, query) {
    const ats = ATS_PLATFORMS[platform];
    const url = ats.apiPattern.replace('{board}', board);

    let raw;
    if (ats.isGraphql) {
      raw = await this.httpPost(url, ats.getBody(board));
    } else {
      raw = await this.httpGet(url);
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }

    const jobs = ats.parseJobs(data, board);

    // Apply keyword/role filter
    if (query.role) {
      const role = query.role.toLowerCase();
      return jobs.filter(j =>
        j.title.toLowerCase().includes(role) ||
        j.description.toLowerCase().includes(role)
      );
    }

    return jobs;
  }

  httpGet(url) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const req = client.get(url, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'ResumePilot/2.0 (Job Search Assistant)',
          'Accept': 'application/json'
        }
      }, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return this.httpGet(res.headers.location).then(resolve).catch(reject);
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    });
  }

  httpPost(url, body) {
    return new Promise((resolve, reject) => {
      const parsed = new URL(url);
      const client = parsed.protocol === 'https:' ? https : http;
      const req = client.request({
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ResumePilot/2.0',
          'Content-Length': Buffer.byteLength(body)
        }
      }, res => {
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
      req.write(body);
      req.end();
    });
  }
}

function extractSkillsFromDescription(text) {
  const skillPatterns = [
    /\b(JavaScript|TypeScript|Python|Java|Go|Rust|Ruby|PHP|Swift|Kotlin|C\+\+|C#)\b/gi,
    /\b(React|Angular|Vue|Svelte|Next\.?js|Node\.?js|Express|Django|Flask|FastAPI|Spring|Rails)\b/gi,
    /\b(PostgreSQL|MySQL|MongoDB|Redis|Elasticsearch|DynamoDB|Cassandra)\b/gi,
    /\b(AWS|Azure|GCP|Docker|Kubernetes|Terraform|Jenkins)\b/gi,
    /\b(GraphQL|REST|gRPC|Kafka|RabbitMQ)\b/gi,
    /\b(TensorFlow|PyTorch|Scikit-learn|Pandas|NumPy)\b/gi,
    /\b(Git|Linux|CI\/CD|Agile|Scrum)\b/gi
  ];

  const skills = new Set();
  for (const pattern of skillPatterns) {
    const matches = text.match(pattern) || [];
    for (const m of matches) skills.add(m);
  }

  return [...skills].slice(0, 15);
}

module.exports = AtsAdapter;
module.exports.ATS_PLATFORMS = ATS_PLATFORMS;
module.exports.KNOWN_BOARDS = KNOWN_BOARDS;
