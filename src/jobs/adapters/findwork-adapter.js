const https = require('node:https');
const BaseAdapter = require('./base-adapter');
const { requireSecret } = require('../../security/secrets');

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

class FindworkAdapter extends BaseAdapter {
  constructor(config = {}) {
    super();
    this.name = 'FindWork.dev';
    // Check if key is available, but don't fail immediately in constructor
    // because discovery.js instantiates all adapters.
    try {
      this.apiKey = requireSecret('FINDWORK_API_KEY');
    } catch {
      this.apiKey = null;
    }
  }

  async search(query) {
    if (!this.apiKey) {
      console.warn('FindWorkAdapter skipped: FINDWORK_API_KEY is not set.');
      return [];
    }

    const { role = '', location = '', remote, keywords = '' } = query;
    const searchTerms = [role, keywords].filter(Boolean).join(' ');
    
    const params = new URLSearchParams();
    if (searchTerms) params.append('search', searchTerms);
    if (location) params.append('location', location);
    // FindWork requires string 'true' or 'false' if remote parameter is used
    if (remote === true) params.append('remote', 'true');
    params.append('sort_by', 'relevance');

    const url = `https://findwork.dev/api/jobs/?${params.toString()}`;

    try {
      const data = await this._fetchApi(url);
      const results = data.results || [];
      
      return results.map(job => {
        const desc = job.text || '';
        return {
          sourceId: `findwork-${job.id}`,
          source: 'FindWork',
          title: job.role || 'Unknown Title',
          company: job.company_name || 'Unknown Company',
          location: job.location || '',
          remote: job.remote || false,
          url: job.url || '',
          applicationUrl: job.url || '', // Usually redirects to ATS
          description: desc.slice(0, 1500),
          requiredSkills: extractSkillsFromDescription(desc),
          postedAt: job.date_posted || new Date().toISOString(),
          departments: [],
          atsType: 'findwork'
        };
      });
    } catch (err) {
      console.error(`FindWork API error: ${err.message}`);
      return [];
    }
  }

  _fetchApi(url) {
    return new Promise((resolve, reject) => {
      const options = {
        headers: {
          'Authorization': `Token ${this.apiKey}`,
          'Content-Type': 'application/json'
        }
      };

      const req = https.get(url, options, (res) => {
        if (res.statusCode >= 400) {
          req.destroy();
          return reject(new Error(`API responded with status ${res.statusCode}`));
        }

        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(new Error('Invalid JSON response from FindWork API'));
          }
        });
      });

      req.on('error', reject);
      req.end();
    });
  }
}

module.exports = FindworkAdapter;
