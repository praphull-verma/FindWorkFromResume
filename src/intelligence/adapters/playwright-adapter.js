/**
 * Playwright Scraping Adapter (Phase 2).
 * Fallback adapter for companies that don't use a recognised ATS.
 * Launches headless Chromium, navigates to the career page, scrolls to
 * trigger lazy-loading, then heuristically extracts job links from the DOM.
 */

const IntelligenceAdapter = require('./ats-adapter-base');

// Lazy-load playwright so the rest of the app can start without browsers installed.
let chromium;
function getChromium() {
  if (!chromium) {
    try {
      chromium = require('playwright').chromium;
    } catch {
      throw new Error('Playwright is not installed. Run: npx playwright install chromium');
    }
  }
  return chromium;
}

// ─── Heuristic Patterns ──────────────────────────────────────────────────────

/** URL segments that typically indicate a single-job link. */
const JOB_URL_PATTERNS = [
  /\/job\/\d+/i,
  /\/job_details\/\d+/i,
  /\/jobs\/\w+-\w+/i,
  /\/positions?\/\d+/i,
  /\/openings?\/\d+/i,
  /\/requisition\/\d+/i,
  /\/posting\/\d+/i,
  /\/role\/\d+/i,
  /[?&]id=\d+/i,
  /[?&]jid=\d+/i,
  /[?&]req(?:id)?=\w+/i,
];

/** Title keywords that strongly suggest "this is a job listing link". */
const JOB_TITLE_KEYWORDS = [
  'engineer', 'developer', 'designer', 'manager', 'analyst', 'architect',
  'scientist', 'specialist', 'coordinator', 'director', 'lead', 'intern',
  'associate', 'consultant', 'administrator', 'officer', 'technician',
  'strategist', 'recruiter', 'advisor', 'operator', 'researcher', 'writer',
  'accountant', 'planner', 'counsel', 'support', 'representative', 'assistant',
  'mechanic', 'electrician', 'pilot', 'navigator', 'astronaut', 'programmer',
];

/** Generic / noise link text we should skip. */
const NOISE_PATTERNS = [
  /home|about|contact|faq|login|sign in|blog|news|press|privacy|terms|cookie|menu|close|back|next|prev/i,
  /read more|learn more|see all|view all|show more|load more|expand/i,
  /benefits|policy|podcast|investors|media gallery|brand resources|accommodations|community standards/i,
  /^jobs?$/i,
  /^careers?$/i,
  /^apply(?: now)?$/i,
  /^search(?: jobs)?$/i,
  /^filter/i,
  /^clear/i,
  /^sort/i,
  /^submit/i,
  /^discover/i,
  /^subscribe/i,
  /^follow/i,
  /^share/i,
  /^download/i,
  /^upload/i,
  /^support$/i,
  /^contact us$/i,
  /^about us$/i,
  /^our(?: team| company| culture| benefits| process| locations)$/i,
  /^life at/i,
  /^working at/i,
  /^diversity/i,
  /^inclusion/i,
  /^accessibility/i,
  /^locations/i,
  /^departments/i,
  /^teams/i,
  /^categories/i,
  /^dashboard/i,
  /^logout/i,
  /^register/i,
  /^create/i,
  /^[\s#]*$/,
];

// ─── Adapter Class ───────────────────────────────────────────────────────────


class PlaywrightAdapter extends IntelligenceAdapter {
  constructor(config = {}) {
    super('playwright', {
      ...config,
      timeout: config.timeout || 30000,
      maxRetries: config.maxRetries || 1,    // browser launches are expensive
      rateLimit: config.rateLimit || 1,       // one page at a time
    });

    this.headless = config.headless !== false;
    this.maxScrolls = config.maxScrolls || 15;
    this.scrollDelay = config.scrollDelay || 800;
  }

  /** This adapter never "detects" by URL — it is called explicitly as a fallback. */
  detect() { return false; }

  /**
   * Fetch jobs by scraping the given career-page URL.
   * @param {string} careerUrl - Full URL to the company's career / jobs page.
   * @param {Object} options   - { companyName }
   * @returns {Promise<Array>} Normalised job objects.
   */
  async fetchJobs(careerUrl, options = {}) {
    if (!careerUrl) return [];

    const browser = await getChromium().launch({ headless: this.headless });
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      viewport: { width: 1440, height: 900 },
    });

    const page = await context.newPage();

    try {
      // 1. Navigate
      await page.goto(careerUrl, { waitUntil: 'domcontentloaded', timeout: this.timeout });
      await page.waitForTimeout(2000);  // Allow JS frameworks to render

      // 2. Auto-scroll to trigger lazy-loading
      await this.autoScroll(page);

      // 3. Extract raw links from the DOM
      const rawLinks = await this.extractLinks(page, careerUrl);

      // 4. Score each link and keep only likely job postings (score >= 5)
      const scoredLinks = rawLinks
        .map(link => ({ ...link, score: this.scoreLink(link) }))
        .filter(link => link.score >= 5)
        .sort((a, b) => b.score - a.score);

      // 5. De-duplicate by URL
      const seen = new Set();
      const uniqueLinks = [];
      for (const link of scoredLinks) {
        const key = link.href.replace(/[#?].*/, '').replace(/\/+$/, '');
        if (!seen.has(key)) {
          seen.add(key);
          uniqueLinks.push(link);
        }
      }

      // 6. Normalise into standard job schema
      const companyName = options.companyName || this.guessCompany(careerUrl);
      return uniqueLinks.map(link => this.normalize(link, companyName, careerUrl));

    } finally {
      await context.close();
      await browser.close();
    }
  }

  // ─── DOM Extraction ──────────────────────────────────────────────────────────

  /**
   * Scroll the page several times to trigger infinite-scroll or lazy-load lists.
   */
  async autoScroll(page) {
    for (let i = 0; i < this.maxScrolls; i++) {
      const previousHeight = await page.evaluate(() => document.body.scrollHeight);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(this.scrollDelay);
      const newHeight = await page.evaluate(() => document.body.scrollHeight);
      if (newHeight === previousHeight) break;  // No more content loaded
    }
    // Scroll back to top (some sites render differently)
    await page.evaluate(() => window.scrollTo(0, 0));
  }

  /**
   * Extract every <a> link on the page together with its visible text and metadata.
   */
  async extractLinks(page, baseUrl) {
    return page.evaluate((base) => {
      const anchors = Array.from(document.querySelectorAll('a[href]'));
      return anchors.map(a => {
        const rect = a.getBoundingClientRect();
        return {
          href: a.href,
          text: (a.innerText || a.textContent || '').trim().slice(0, 300),
          ariaLabel: a.getAttribute('aria-label') || '',
          title: a.getAttribute('title') || '',
          visible: rect.width > 0 && rect.height > 0,
          parentTag: a.parentElement?.tagName || '',
          listItem: !!a.closest('li, tr, [role="listitem"], [class*="card"], [class*="job"], [class*="position"], [class*="opening"]'),
        };
      });
    }, baseUrl);
  }

  // ─── Scoring ─────────────────────────────────────────────────────────────────

  /**
   * Heuristically score a link.  Higher = more likely to be a job posting.
   * Links scoring >= 5 are kept.
   */
  scoreLink(link) {
    let score = 0;
    const href = link.href || '';
    const text = link.text || '';
    const label = (text + ' ' + link.ariaLabel + ' ' + link.title).toLowerCase();

    // Penalise invisible links
    if (!link.visible) return 0;

    // Skip very short or noise text
    if (text.length < 5) return 0;
    for (const noise of NOISE_PATTERNS) {
      if (noise.test(text)) return 0;
    }

    // URL structure signals (IDs and deep paths usually mean job details)
    let hasUrlSignal = false;
    for (const pat of JOB_URL_PATTERNS) {
      if (pat.test(href)) { score += 4; hasUrlSignal = true; break; }
    }
    
    // Penalize generic category URLs like /jobs or /careers without IDs
    if (!hasUrlSignal) {
       if (/\/(?:jobs|careers|openings|vacancies)\/?(?:#.*)?$/i.test(href)) {
         return 0; // Veto top-level generic pages
       }
    }

    // Title / text signals
    let hasKeyword = false;
    for (const kw of JOB_TITLE_KEYWORDS) {
      if (label.includes(kw)) { score += 2; hasKeyword = true; break; }
    }

    // Inside a list / card container (typical job board layout)
    if (link.listItem) score += 1;

    // Reasonable title length (10–120 chars) - jobs usually have descriptive titles
    if (text.length >= 10 && text.length <= 120) score += 1;

    // Extra signal: text starts with a capital letter & has >1 word
    if (/^[A-Z]/.test(text) && text.split(/\s+/).length >= 2) score += 1;

    return score;
  }

  // ─── Normalisation ──────────────────────────────────────────────────────────

  normalize(link, companyName, careerUrl) {
    const title = link.text || link.ariaLabel || link.title || 'Untitled Position';
    // Try to extract location from parenthetical at end: "Software Engineer (New York, NY)"
    const locMatch = title.match(/\(([^)]{3,50})\)\s*$/);
    const location = locMatch ? locMatch[1] : '';
    const cleanTitle = locMatch ? title.replace(locMatch[0], '').trim() : title;

    const job = {
      title: cleanTitle,
      company: companyName,
      location,
      remote: this.detectRemote(location, cleanTitle, ''),
      hybrid: this.detectHybrid(location, ''),
      salaryMin: null,
      salaryMax: null,
      currency: 'USD',
      department: '',
      employmentType: this.detectEmploymentType(cleanTitle, ''),
      experienceLevel: this.inferExperienceLevel(cleanTitle),
      skills: [],
      description: '',
      applicationUrl: link.href,
      source: `intelligence:playwright:${new URL(careerUrl).hostname}`,
      sourceType: 'web-scrape',
      sourceId: `playwright-${Buffer.from(link.href).toString('base64url').slice(0, 40)}`,
      postedAt: new Date().toISOString(),
      metadata: {
        scrapedFrom: careerUrl,
        linkScore: link.score,
        engine: 'playwright',
      },
    };

    job.contentHash = this.generateContentHash(job);
    return job;
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  guessCompany(url) {
    try {
      const hostname = new URL(url).hostname;
      const parts = hostname.replace(/^www\./, '').split('.');
      return parts[0].replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    } catch {
      return 'Unknown Company';
    }
  }
}

module.exports = PlaywrightAdapter;
