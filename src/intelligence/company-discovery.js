/**
 * Company Discovery Engine.
 * Discovers career page URLs from company names/domains.
 * Probes common career page URL patterns and detects ATS providers.
 */

const { detectFromUrl, detect, fetchPage } = require('./ats-detector');
const { findInCatalog } = require('./company-catalog');
const db = require('./db');

// Career page URL patterns to probe
const CAREER_URL_PATTERNS = [
  'https://{domain}/careers',
  'https://{domain}/jobs',
  'https://{domain}/careers/jobs',
  'https://jobs.{domain}',
  'https://careers.{domain}',
  'https://{domain}/join-us',
  'https://{domain}/work-with-us',
  'https://{domain}/open-positions',
  'https://{domain}/careers/openings',
  'https://{domain}/company/careers',
  'https://{domain}/about/careers',
  'https://{domain}/en/careers',
  'https://{domain}/career',
  'https://{domain}/join',
  'https://{domain}/team',
  'https://{domain}/hiring'
];

/**
 * Discover a company's career page and ATS from a name or domain.
 * @param {Object} input - { companyName, domain, industry }
 * @returns {Object} Discovered company data
 */
async function discoverCompany(input) {
  const { companyName, domain, industry } = input;

  // 1. Check if already in database
  if (domain) {
    const existing = db.companies.findByDomain(domain);
    if (existing) return { company: existing, isNew: false, source: 'database' };
  }
  if (companyName) {
    const existing = db.companies.findByName(companyName);
    if (existing) return { company: existing, isNew: false, source: 'database' };
  }

  // 2. Check the pre-seeded catalog
  const catalogEntry = findInCatalog(companyName || domain);
  if (catalogEntry) {
    const companyData = {
      companyName: catalogEntry.companyName,
      domain: catalogEntry.domain,
      careerUrl: catalogEntry.careerUrl || null,
      atsProvider: catalogEntry.atsProvider !== 'custom' ? catalogEntry.atsProvider : null,
      atsBoardId: catalogEntry.atsBoardId,
      industry: catalogEntry.industry || industry || null,
      status: 'discovered'
    };

    // Build API URL from ATS info
    if (companyData.atsProvider && companyData.atsBoardId) {
      const { getRegistry } = require('./adapters/adapter-registry');
      const registry = getRegistry();
      const adapter = registry.get(companyData.atsProvider);
      if (adapter?.getApiUrl) {
        companyData.jobsApiUrl = adapter.getApiUrl(companyData.atsBoardId);
      }
      if (!companyData.careerUrl && adapter?.getCareerUrl) {
        companyData.careerUrl = adapter.getCareerUrl(companyData.atsBoardId);
      }
    }

    const id = db.companies.insert(companyData);
    const company = db.companies.findById(id);
    return { company, isNew: true, source: 'catalog' };
  }

  // 3. Probe career page URLs
  const targetDomain = domain || await guessDomain(companyName);
  if (!targetDomain) {
    return { company: null, isNew: false, error: 'Could not determine company domain' };
  }

  const discoveryResult = await probeCareerPages(targetDomain);

  // 4. Try ATS detection on discovered career page
  let atsResult = { atsProvider: null, boardId: null, apiUrl: null };
  if (discoveryResult.careerUrl) {
    try {
      atsResult = await detect(discoveryResult.careerUrl, { timeout: 8000 });
    } catch {
      // ATS detection failed, continue with what we have
    }
  }

  const companyData = {
    companyName: companyName || formatDomainAsName(targetDomain),
    domain: targetDomain,
    careerUrl: discoveryResult.careerUrl,
    atsProvider: atsResult.atsProvider || null,
    atsBoardId: atsResult.boardId || null,
    jobsApiUrl: atsResult.apiUrl || null,
    industry: industry || null,
    status: discoveryResult.careerUrl ? 'discovered' : 'error',
    metadata: {
      discoveryMethod: discoveryResult.method,
      atsConfidence: atsResult.confidence || 0,
      atsDetectionMethod: atsResult.detectionMethod || 'none',
      probedUrls: discoveryResult.probedUrls
    }
  };

  const id = db.companies.insert(companyData);
  const company = db.companies.findById(id);
  return { company, isNew: true, source: 'discovery' };
}

/**
 * Discover multiple companies at once.
 * @param {Array} inputs - [{ companyName, domain, industry }, ...]
 * @returns {Array} Results for each company
 */
async function discoverCompanies(inputs) {
  const results = [];
  for (const input of inputs) {
    try {
      const result = await discoverCompany(input);
      results.push({ input, ...result });
    } catch (err) {
      results.push({ input, error: err.message });
    }
    // Small delay between discoveries to be respectful
    await new Promise(r => setTimeout(r, 200));
  }
  return results;
}

/**
 * Probe career page URL patterns for a domain.
 */
async function probeCareerPages(domain) {
  const probedUrls = [];
  const urls = CAREER_URL_PATTERNS.map(p => p.replace('{domain}', domain));

  // Check URLs in parallel (batches of 4)
  for (let i = 0; i < urls.length; i += 4) {
    const batch = urls.slice(i, i + 4);
    const results = await Promise.allSettled(
      batch.map(async url => {
        probedUrls.push(url);
        const status = await checkUrl(url);
        return { url, status };
      })
    );

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.status === 'ok') {
        return {
          careerUrl: result.value.url,
          method: 'url-probe',
          probedUrls
        };
      }
    }
  }

  return { careerUrl: null, method: 'probe-failed', probedUrls };
}

/**
 * Quick URL availability check via HEAD/GET request.
 */
function checkUrl(url) {
  return new Promise(resolve => {
    const client = url.startsWith('https') ? require('node:https') : require('node:http');
    const req = client.get(url, {
      timeout: 5000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ResumePilot/2.0)',
        'Accept': 'text/html'
      }
    }, (res) => {
      res.resume(); // Consume response
      if (res.statusCode >= 200 && res.statusCode < 400) {
        resolve('ok');
      } else {
        resolve(`http-${res.statusCode}`);
      }
    });
    req.on('error', () => resolve('error'));
    req.on('timeout', () => { req.destroy(); resolve('timeout'); });
  });
}

/**
 * Guess a domain from a company name.
 */
async function guessDomain(companyName) {
  if (!companyName) return null;
  // Simple heuristic: lowercase, remove spaces, add .com
  const cleaned = companyName.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '')
    .trim();
  return cleaned ? `${cleaned}.com` : null;
}

function formatDomainAsName(domain) {
  const name = domain.replace(/\.(com|io|co|ai|dev|app|org|net)$/i, '');
  return name.replace(/[-_.]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

module.exports = { discoverCompany, discoverCompanies, probeCareerPages };
