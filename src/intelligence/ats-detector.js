/**
 * ATS Detection Engine.
 * Identifies which Applicant Tracking System a company uses
 * by analyzing URL patterns, HTML signatures, and API endpoints.
 */

const https = require('node:https');
const http = require('node:http');

// ─── ATS Signatures ──────────────────────────────────────────────────────────

const ATS_SIGNATURES = {
  greenhouse: {
    name: 'Greenhouse',
    urlPatterns: [
      /boards\.greenhouse\.io/i,
      /boards-api\.greenhouse\.io/i,
      /greenhouse\.io\/embed/i
    ],
    htmlSignatures: [
      'greenhouse',
      'grnhse_app',
      'data-greenhouse',
      'greenhouse-job-board'
    ],
    apiEndpoint: (boardId) => `https://boards-api.greenhouse.io/v1/boards/${boardId}/jobs`,
    boardIdExtractor: (url) => {
      const m = url.match(/boards(?:-api)?\.greenhouse\.io\/(?:v1\/boards\/)?([^/?#]+)/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: (domain) => domain.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]/gi, '')
  },

  lever: {
    name: 'Lever',
    urlPatterns: [
      /jobs\.lever\.co/i,
      /api\.lever\.co/i
    ],
    htmlSignatures: [
      'lever.co',
      'lever-jobs',
      'lever-postings'
    ],
    apiEndpoint: (boardId) => `https://api.lever.co/v0/postings/${boardId}?mode=json`,
    boardIdExtractor: (url) => {
      const m = url.match(/(?:jobs|api)\.lever\.co\/(?:v0\/postings\/)?([^/?#]+)/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: (domain) => domain.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]/gi, '')
  },

  ashby: {
    name: 'Ashby',
    urlPatterns: [
      /jobs\.ashbyhq\.com/i
    ],
    htmlSignatures: [
      'ashbyhq.com',
      'ashby-job-posting',
      'ashby_embed'
    ],
    apiEndpoint: () => 'https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobBoardWithTeams',
    boardIdExtractor: (url) => {
      const m = url.match(/jobs\.ashbyhq\.com\/([^/?#]+)/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: (domain) => domain.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]/gi, '')
  },

  workday: {
    name: 'Workday',
    urlPatterns: [
      /myworkdayjobs\.com/i,
      /\.wd\d+\.myworkdayjobs\.com/i,
      /workday\.com.*\/job/i
    ],
    htmlSignatures: [
      'workday',
      'myworkdayjobs',
      'wd-main-content'
    ],
    apiEndpoint: null, // Complex — requires company-specific URLs
    boardIdExtractor: (url) => {
      const m = url.match(/([^.]+)\.wd\d+\.myworkdayjobs\.com/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: null
  },

  smartrecruiters: {
    name: 'SmartRecruiters',
    urlPatterns: [
      /smartrecruiters\.com/i,
      /jobs\.smartrecruiters\.com/i,
      /api\.smartrecruiters\.com/i
    ],
    htmlSignatures: [
      'smartrecruiters',
      'smrtr-',
      'SmartJobBoard'
    ],
    apiEndpoint: (boardId) => `https://api.smartrecruiters.com/v1/companies/${boardId}/postings`,
    boardIdExtractor: (url) => {
      const m = url.match(/(?:jobs|api)\.smartrecruiters\.com\/(?:v1\/companies\/)?([^/?#]+)/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: (domain) => domain.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]/gi, '')
  },

  icims: {
    name: 'iCIMS',
    urlPatterns: [
      /icims\.com/i,
      /careers-.*\.icims\.com/i
    ],
    htmlSignatures: [
      'icims',
      'iCIMS',
      'pageObj.icims'
    ],
    apiEndpoint: null,
    boardIdExtractor: (url) => {
      const m = url.match(/careers-([^.]+)\.icims\.com/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: null
  },

  workable: {
    name: 'Workable',
    urlPatterns: [
      /apply\.workable\.com/i,
      /\.workable\.com/i
    ],
    htmlSignatures: [
      'workable',
      'wkb-',
      'Workable'
    ],
    apiEndpoint: (boardId) => `https://apply.workable.com/api/v3/accounts/${boardId}/jobs`,
    boardIdExtractor: (url) => {
      const m = url.match(/apply\.workable\.com\/([^/?#]+)/i) || url.match(/([^.]+)\.workable\.com/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: (domain) => domain.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]/gi, '')
  },

  teamtailor: {
    name: 'Teamtailor',
    urlPatterns: [
      /teamtailor\.com/i,
      /career\..*teamtailor/i
    ],
    htmlSignatures: [
      'teamtailor',
      'tt-careers',
      'Teamtailor'
    ],
    apiEndpoint: null,
    boardIdExtractor: (url) => {
      const m = url.match(/([^.]+)\.teamtailor\.com/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: null
  },

  jobvite: {
    name: 'Jobvite',
    urlPatterns: [
      /jobvite\.com/i,
      /jobs\.jobvite\.com/i
    ],
    htmlSignatures: [
      'jobvite',
      'jv-page',
      'Jobvite'
    ],
    apiEndpoint: null,
    boardIdExtractor: (url) => {
      const m = url.match(/jobs\.jobvite\.com\/([^/?#]+)/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: null
  },

  recruitee: {
    name: 'Recruitee',
    urlPatterns: [
      /recruitee\.com/i,
      /\.recruitee\.com/i
    ],
    htmlSignatures: [
      'recruitee',
      'Recruitee'
    ],
    apiEndpoint: (boardId) => `https://${boardId}.recruitee.com/api/offers`,
    boardIdExtractor: (url) => {
      const m = url.match(/([^.]+)\.recruitee\.com/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: (domain) => domain.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-]/gi, '')
  },

  successfactors: {
    name: 'SuccessFactors',
    urlPatterns: [/successfactors\.com/i, /successfactors\.eu/i],
    htmlSignatures: ['successfactors', 'SAP SuccessFactors'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  bamboohr: {
    name: 'BambooHR',
    urlPatterns: [/bamboohr\.com/i],
    htmlSignatures: ['bamboohr', 'BambooHR'],
    apiEndpoint: null,
    boardIdExtractor: (url) => {
      const m = url.match(/([^.]+)\.bamboohr\.com/i);
      return m ? m[1] : null;
    },
    boardIdFromDomain: null
  },

  jazzhr: {
    name: 'JazzHR',
    urlPatterns: [/jazzhr\.com/i, /applytojob\.com/i],
    htmlSignatures: ['jazzhr', 'JazzHR', 'applytojob'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  personio: {
    name: 'Personio',
    urlPatterns: [/jobs\.personio\.de/i, /personio\.de/i],
    htmlSignatures: ['personio', 'Personio'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  comeet: {
    name: 'Comeet',
    urlPatterns: [/comeet\.com/i, /comeet\.co/i],
    htmlSignatures: ['comeet', 'Comeet'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  pinpoint: {
    name: 'Pinpoint',
    urlPatterns: [/pinpointhq\.com/i],
    htmlSignatures: ['pinpoint', 'PinpointHQ'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  zohorecruit: {
    name: 'Zoho Recruit',
    urlPatterns: [/zoho\.com.*recruit/i, /recruit\.zoho/i],
    htmlSignatures: ['zohorecruit', 'Zoho Recruit'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  taleo: {
    name: 'Taleo',
    urlPatterns: [/taleo\.net/i, /taleo\.com/i],
    htmlSignatures: ['taleo', 'Taleo'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  dayforce: {
    name: 'Dayforce',
    urlPatterns: [/dayforcehcm\.com/i, /dayforce\.com/i, /ceridian\.com/i],
    htmlSignatures: ['dayforce', 'Dayforce', 'ceridian'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  },

  cornerstone: {
    name: 'Cornerstone',
    urlPatterns: [/csod\.com/i, /cornerstoneondemand\.com/i],
    htmlSignatures: ['cornerstone', 'csod'],
    apiEndpoint: null,
    boardIdExtractor: null,
    boardIdFromDomain: null
  }
};

// ─── Detection Engine ────────────────────────────────────────────────────────

/**
 * Detect ATS provider from a URL string.
 * @param {string} url - Career page URL
 * @returns {{ atsProvider: string|null, confidence: number, boardId: string|null, apiUrl: string|null, detectionMethod: string }}
 */
function detectFromUrl(url) {
  if (!url) return noMatch();

  for (const [key, sig] of Object.entries(ATS_SIGNATURES)) {
    for (const pattern of sig.urlPatterns) {
      if (pattern.test(url)) {
        const boardId = sig.boardIdExtractor ? sig.boardIdExtractor(url) : null;
        const apiUrl = sig.apiEndpoint ? sig.apiEndpoint(boardId) : null;
        return {
          atsProvider: key,
          atsName: sig.name,
          confidence: 95,
          boardId,
          apiUrl,
          detectionMethod: 'url-pattern'
        };
      }
    }
  }
  return noMatch();
}

/**
 * Detect ATS provider from HTML content.
 * @param {string} html - Page HTML content
 * @returns {{ atsProvider: string|null, confidence: number, boardId: string|null, detectionMethod: string }}
 */
function detectFromHtml(html) {
  if (!html) return noMatch();

  const htmlLower = html.toLowerCase();
  const scores = {};

  for (const [key, sig] of Object.entries(ATS_SIGNATURES)) {
    let matchCount = 0;

    // Check HTML signatures
    for (const signature of sig.htmlSignatures) {
      if (htmlLower.includes(signature.toLowerCase())) {
        matchCount++;
      }
    }

    // Check URL patterns in links/scripts
    for (const pattern of sig.urlPatterns) {
      if (pattern.test(html)) {
        matchCount += 2; // URL patterns in HTML are stronger signals
      }
    }

    if (matchCount > 0) {
      scores[key] = matchCount;
    }
  }

  // Return the highest scoring ATS
  const entries = Object.entries(scores);
  if (entries.length === 0) return noMatch();

  entries.sort(([, a], [, b]) => b - a);
  const [bestKey, bestScore] = entries[0];
  const sig = ATS_SIGNATURES[bestKey];

  // Extract board ID from HTML links
  let boardId = null;
  if (sig.boardIdExtractor) {
    const urlMatch = html.match(/href=["']([^"']*)/gi);
    if (urlMatch) {
      for (const match of urlMatch) {
        const href = match.replace(/href=["']/i, '');
        boardId = sig.boardIdExtractor(href);
        if (boardId) break;
      }
    }
  }

  return {
    atsProvider: bestKey,
    atsName: sig.name,
    confidence: Math.min(90, 50 + bestScore * 15),
    boardId,
    apiUrl: sig.apiEndpoint && boardId ? sig.apiEndpoint(boardId) : null,
    detectionMethod: 'html-signature'
  };
}

/**
 * Full ATS detection: fetches the page and analyzes URL + HTML.
 * @param {string} url - URL to analyze
 * @param {Object} options - { timeout, followRedirects }
 * @returns {Promise<Object>} Detection result
 */
async function detect(url, options = {}) {
  // First try URL-based detection (instant, no network)
  const urlResult = detectFromUrl(url);
  if (urlResult.atsProvider && urlResult.confidence >= 90) {
    return urlResult;
  }

  // Fetch the page and analyze HTML
  try {
    const html = await fetchPage(url, options);
    const htmlResult = detectFromHtml(html);

    // Combine results
    if (htmlResult.atsProvider) {
      // If URL and HTML agree, boost confidence
      if (urlResult.atsProvider === htmlResult.atsProvider) {
        return { ...htmlResult, confidence: 98, detectionMethod: 'url+html' };
      }
      return htmlResult;
    }

    if (urlResult.atsProvider) return urlResult;
  } catch (err) {
    // If fetch failed but URL detection worked, return that
    if (urlResult.atsProvider) return urlResult;
  }

  return noMatch();
}

/**
 * Quick detection from known data (URL + domain, no network).
 * Useful for bulk detection from a catalog.
 */
function detectQuick(url, domain) {
  // Try URL first
  const urlResult = detectFromUrl(url || '');
  if (urlResult.atsProvider) return urlResult;

  // No URL-based detection possible
  return noMatch();
}

function noMatch() {
  return {
    atsProvider: null,
    atsName: null,
    confidence: 0,
    boardId: null,
    apiUrl: null,
    detectionMethod: 'none'
  };
}

// ─── HTTP Helper ─────────────────────────────────────────────────────────────

function fetchPage(url, options = {}) {
  const timeout = options.timeout || 10000;
  const maxRedirects = options.maxRedirects || 3;

  return new Promise((resolve, reject) => {
    let redirectCount = 0;

    function doFetch(fetchUrl) {
      const client = fetchUrl.startsWith('https') ? https : http;
      const req = client.get(fetchUrl, {
        timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ResumePilot/2.0; +https://resumepilot.dev)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5'
        }
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          redirectCount++;
          if (redirectCount > maxRedirects) {
            return reject(new Error('Too many redirects'));
          }
          const redirectUrl = res.headers.location.startsWith('http')
            ? res.headers.location
            : new URL(res.headers.location, fetchUrl).toString();
          return doFetch(redirectUrl);
        }

        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }

        const chunks = [];
        let totalSize = 0;
        res.on('data', chunk => {
          totalSize += chunk.length;
          if (totalSize > 5 * 1024 * 1024) { // Max 5MB
            req.destroy();
            return reject(new Error('Response too large'));
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      });

      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
    }

    doFetch(url);
  });
}

// ─── Exports ─────────────────────────────────────────────────────────────────

module.exports = {
  detect,
  detectFromUrl,
  detectFromHtml,
  detectQuick,
  ATS_SIGNATURES,
  fetchPage
};
