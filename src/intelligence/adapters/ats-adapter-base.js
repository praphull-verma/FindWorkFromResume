/**
 * Enhanced ATS Adapter Base Class for the Intelligence Engine.
 * Provides rate limiting, retries, timeout handling, and error recovery.
 */

const https = require('node:https');
const http = require('node:http');

class IntelligenceAdapter {
  constructor(name, config = {}) {
    this.name = name;
    this.config = config;
    this.rateLimit = config.rateLimit || 5; // requests per second
    this.maxRetries = config.maxRetries || 3;
    this.timeout = config.timeout || 15000;
    this.lastRequestTime = 0;
    this.requestCount = 0;
  }

  /** Detect if a URL belongs to this ATS. */
  detect(url) { return false; }

  /** Fetch all jobs from a board. Returns normalized job objects. */
  async fetchJobs(boardId, options = {}) { throw new Error(`${this.name}: fetchJobs() not implemented`); }

  /** Fetch details for a single job. */
  async fetchJobDetails(jobId, boardId) { return null; }

  /** Normalize a raw job from this ATS into the unified schema. */
  normalize(rawJob, boardId) { throw new Error(`${this.name}: normalize() not implemented`); }

  /** Get the public API URL for a board. */
  getApiUrl(boardId) { return null; }

  /** Get the public career page URL for a board. */
  getCareerUrl(boardId) { return null; }

  // ─── Rate Limiting ─────────────────────────────────────────────────────────

  async throttle() {
    const now = Date.now();
    const minInterval = 1000 / this.rateLimit;
    const elapsed = now - this.lastRequestTime;

    if (elapsed < minInterval) {
      const wait = minInterval - elapsed;
      await new Promise(resolve => setTimeout(resolve, wait));
    }

    this.lastRequestTime = Date.now();
    this.requestCount++;
  }

  // ─── Retry Logic ───────────────────────────────────────────────────────────

  async withRetry(fn, context = '') {
    let lastError;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        await this.throttle();
        return await fn();
      } catch (err) {
        lastError = err;
        const isRetryable = this.isRetryableError(err);

        if (!isRetryable || attempt === this.maxRetries) {
          throw err;
        }

        // Exponential backoff: 1s, 2s, 4s
        const delay = Math.pow(2, attempt - 1) * 1000;
        console.warn(`${this.name}${context ? ` [${context}]` : ''}: Attempt ${attempt} failed (${err.message}), retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    throw lastError;
  }

  isRetryableError(err) {
    if (err.message?.includes('Timeout')) return true;
    if (err.message?.includes('429')) return true; // Too Many Requests
    if (err.message?.includes('503')) return true; // Service Unavailable
    if (err.message?.includes('502')) return true; // Bad Gateway
    if (err.message?.includes('ECONNRESET')) return true;
    if (err.message?.includes('ENOTFOUND')) return false;
    if (err.message?.includes('404')) return false;
    return true;
  }

  // ─── HTTP Methods ──────────────────────────────────────────────────────────

  httpGet(url, headers = {}) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const req = client.get(url, {
        timeout: this.timeout,
        headers: {
          'User-Agent': 'ResumePilot/2.0 (Career Intelligence Engine)',
          'Accept': 'application/json, text/html',
          ...headers
        }
      }, (res) => {
        // Follow redirects
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const redirectUrl = res.headers.location.startsWith('http')
            ? res.headers.location
            : new URL(res.headers.location, url).toString();
          return this.httpGet(redirectUrl, headers).then(resolve).catch(reject);
        }

        if (res.statusCode === 429) {
          return reject(new Error('HTTP 429 Too Many Requests'));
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

  httpPost(url, body, headers = {}) {
    return new Promise((resolve, reject) => {
      const parsed = new URL(url);
      const client = parsed.protocol === 'https:' ? https : http;
      const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);

      const req = client.request({
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ResumePilot/2.0 (Career Intelligence Engine)',
          'Accept': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
          ...headers
        }
      }, (res) => {
        if (res.statusCode === 429) {
          return reject(new Error('HTTP 429 Too Many Requests'));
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
      req.write(bodyStr);
      req.end();
    });
  }

  parseJson(raw) {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  // ─── Common Normalization Helpers ──────────────────────────────────────────

  cleanText(text) {
    if (!text) return '';
    return text
      .replace(/<[^>]*>/g, ' ')
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/g, "'")
      .replace(/&[a-z0-9#]+;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  extractSkills(text) {
    if (!text) return [];
    const skillPatterns = [
      /\b(JavaScript|TypeScript|Python|Java|Go|Golang|Rust|Ruby|PHP|Swift|Kotlin|C\+\+|C#|Scala|Elixir|Haskell|R|Julia|Perl|Lua|Dart)\b/gi,
      /\b(React|Angular|Vue|Svelte|Next\.?js|Nuxt|Node\.?js|Express|Django|Flask|FastAPI|Spring|Rails|Laravel|Gin|Fiber|Phoenix|ASP\.NET)\b/gi,
      /\b(PostgreSQL|MySQL|MongoDB|Redis|Elasticsearch|DynamoDB|Cassandra|SQLite|MariaDB|CockroachDB|Neo4j|InfluxDB|TimescaleDB)\b/gi,
      /\b(AWS|Azure|GCP|Docker|Kubernetes|Terraform|Ansible|Pulumi|Jenkins|CircleCI|GitHub Actions|GitLab CI)\b/gi,
      /\b(GraphQL|REST|gRPC|Kafka|RabbitMQ|NATS|WebSocket|tRPC|OpenAPI)\b/gi,
      /\b(TensorFlow|PyTorch|Scikit-learn|Pandas|NumPy|JAX|Keras|XGBoost|LangChain|LlamaIndex|Hugging Face)\b/gi,
      /\b(Git|Linux|Unix|Bash|CI\/CD|Agile|Scrum|Kanban|DevOps|SRE|MLOps)\b/gi,
      /\b(Figma|Sketch|Adobe XD|Photoshop|Illustrator)\b/gi,
      /\b(Vercel|Netlify|Heroku|Railway|Render|Fly\.io|Supabase|Firebase|Prisma|Drizzle)\b/gi
    ];

    const skills = new Set();
    for (const pattern of skillPatterns) {
      const matches = text.match(pattern) || [];
      for (const m of matches) skills.add(m);
    }
    return [...skills].slice(0, 20);
  }

  inferExperienceLevel(title) {
    const t = (title || '').toLowerCase();
    if (/\bintern\b/.test(t)) return 'intern';
    if (/\bjunior\b|\bentry\s*level\b|\bassociate\b|\bjr\.?\b/.test(t)) return 'junior';
    if (/\bsenior\b|\bsr\.?\b|\blead\b/.test(t)) return 'senior';
    if (/\bstaff\b/.test(t)) return 'staff';
    if (/\bprincipal\b/.test(t)) return 'principal';
    if (/\bdirector\b/.test(t)) return 'director';
    if (/\bvp\b|\bvice\s*president\b/.test(t)) return 'vp';
    if (/\bchief\b|\bc[a-z]o\b/.test(t)) return 'c-level';
    return 'mid';
  }

  detectRemote(location, title, description) {
    const text = `${location || ''} ${title || ''} ${description || ''}`.toLowerCase();
    return /\bremote\b|\bwork from home\b|\bwfh\b|\banywhere\b|\bdistributed\b/.test(text);
  }

  detectHybrid(location, description) {
    const text = `${location || ''} ${description || ''}`.toLowerCase();
    return /\bhybrid\b|\bflex\s*office\b/.test(text);
  }

  detectEmploymentType(title, description) {
    const text = `${title || ''} ${description || ''}`.toLowerCase();
    if (/\bintern(ship)?\b/.test(text)) return 'internship';
    if (/\bcontract\b|\bfreelance\b|\bconsultant\b/.test(text)) return 'contract';
    if (/\bpart\s*-?\s*time\b/.test(text)) return 'part-time';
    return 'full-time';
  }

  parseSalary(text) {
    if (!text) return { min: null, max: null, currency: 'USD' };

    // Currency detection
    let currency = 'USD';
    if (/[€]/.test(text) || /\beur\b/i.test(text)) currency = 'EUR';
    else if (/[£]/.test(text) || /\bgbp\b/i.test(text)) currency = 'GBP';
    else if (/\bcad\b/i.test(text)) currency = 'CAD';
    else if (/\baud\b/i.test(text)) currency = 'AUD';
    else if (/\binr\b/i.test(text) || /₹/.test(text)) currency = 'INR';

    // Extract salary ranges
    const patterns = [
      // $120,000 - $160,000 or $120k - $160k
      /[\$€£₹]\s*([\d,]+(?:\.\d+)?)\s*[kK]?\s*(?:[-–—to]+)\s*[\$€£₹]?\s*([\d,]+(?:\.\d+)?)\s*[kK]?/,
      // 120,000 - 160,000 (without currency symbol)
      /(\d{2,3}(?:,\d{3})+)\s*[-–—to]+\s*(\d{2,3}(?:,\d{3})+)/,
      // $120k-$160k
      /([\d.]+)\s*[kK]\s*[-–—to]+\s*([\d.]+)\s*[kK]/,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        let min = parseFloat(match[1].replace(/,/g, ''));
        let max = parseFloat(match[2].replace(/,/g, ''));

        // Handle 'k' notation
        if (min < 1000 && /[kK]/.test(text)) { min *= 1000; max *= 1000; }
        if (min > 0 && max >= min) return { min, max, currency };
      }
    }

    return { min: null, max: null, currency };
  }

  generateContentHash(job) {
    const crypto = require('node:crypto');
    const content = `${job.title}|${job.company}|${job.location}|${job.description?.slice(0, 500)}`;
    return crypto.createHash('md5').update(content).digest('hex');
  }
}

module.exports = IntelligenceAdapter;
