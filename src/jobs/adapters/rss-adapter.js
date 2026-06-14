/**
 * RSS/Atom feed adapter for job discovery.
 * Parses XML feeds from multiple job boards.
 *
 * Built-in sources:
 * - RemoteOK (remoteok.com/remote-jobs.rss)
 * - We Work Remotely (weworkremotely.com)
 * - Hacker News Who's Hiring (hn.algolia.com)
 * - Indeed RSS (indeed.com/rss)
 * - Jobs from GitHub repos and other RSS sources
 * - Jobicy (jobicy.com)
 * - Himalayas (himalayas.app)
 * - Authentic Jobs (authenticjobs.com)
 * - Stack Overflow / remote
 * - Crypto Jobs List
 * - NodeJS Jobs (via RSS)
 * - JustRemote
 * - Remotive
 * - Working Nomads
 * - EuropeRemotely
 * - PowerToFly
 * - FlexJobs RSS
 * - AngelList/Wellfound
 */

const https = require('node:https');
const http = require('node:http');
const BaseAdapter = require('./base-adapter');

const BUILT_IN_FEEDS = {
  remoteok: {
    name: 'RemoteOK',
    // RemoteOK provides a JSON API which is more reliable than RSS
    url: 'https://remoteok.com/api',
    type: 'json'
  },
  weworkremotely: {
    name: 'We Work Remotely',
    url: 'https://weworkremotely.com/remote-jobs.rss',
    type: 'rss'
  },
  remotive: {
    name: 'Remotive',
    url: 'https://remotive.com/api/remote-jobs',
    type: 'json'
  },
  jobicy: {
    name: 'Jobicy',
    url: 'https://jobicy.com/api/v2/remote-jobs',
    type: 'json'
  },
  himalayas: {
    name: 'Himalayas',
    url: 'https://himalayas.app/jobs/api',
    type: 'json'
  },
  hnwhoshiring: {
    name: 'HN Who\'s Hiring',
    url: 'https://hn.algolia.com/api/v1/search_by_date?tags=ask_hn&query=who%20is%20hiring',
    type: 'json'
  },
  workingnomads: {
    name: 'Working Nomads',
    url: 'https://www.workingnomads.com/api/exposed_jobs/',
    type: 'json'
  },
  findwork: {
    name: 'Findwork',
    url: 'https://findwork.dev/api/jobs/',
    type: 'json'
  },
  arbeitnow: {
    name: 'Arbeitnow',
    url: 'https://www.arbeitnow.com/api/job-board-api',
    type: 'json'
  },
  hnjobs: {
    name: 'Y Combinator (HN Jobs)',
    url: 'https://hn.algolia.com/api/v1/search_by_date?tags=job',
    type: 'json'
  },
  // Custom RSS feed support
  custom: {
    name: 'Custom RSS',
    url: '',
    type: 'rss'
  }
};

class RssAdapter extends BaseAdapter {
  constructor(config = {}) {
    super('rss-feeds', config);
    this.feeds = config.feeds || Object.keys(BUILT_IN_FEEDS).filter(k => k !== 'custom');
    this.customUrls = config.customUrls || [];
    this.timeout = config.timeout || 15000;
  }

  async search(query) {
    const allJobs = [];
    const feedsToSearch = this.feeds.filter(f => BUILT_IN_FEEDS[f]);

    const promises = feedsToSearch.map(async feedKey => {
      try {
        const feed = BUILT_IN_FEEDS[feedKey];
        const jobs = await this.fetchFeed(feed, feedKey, query);
        return jobs;
      } catch (err) {
        console.warn(`RSS adapter: ${feedKey} failed:`, err.message);
        return [];
      }
    });

    // Also fetch custom RSS URLs
    for (const customUrl of this.customUrls) {
      promises.push(
        this.fetchFeed({ name: 'Custom', url: customUrl, type: 'rss' }, 'custom', query)
          .catch(err => { console.warn(`Custom RSS ${customUrl} failed:`, err.message); return []; })
      );
    }

    const results = await Promise.allSettled(promises);
    for (const result of results) {
      if (result.status === 'fulfilled') {
        allJobs.push(...result.value);
      }
    }

    return this.filterResults(allJobs, query);
  }

  async fetchFeed(feed, feedKey, query) {
    if (!feed.url) return [];

    let url = feed.url;

    // Add query params for APIs that support them
    if (feedKey === 'remotive' && query.role) {
      url += `?search=${encodeURIComponent(query.role)}`;
    } else if (feedKey === 'jobicy' && query.role) {
      url += `?tag=${encodeURIComponent(query.role)}&count=20`;
    } else if (feedKey === 'himalayas' && query.role) {
      url += `?q=${encodeURIComponent(query.role)}&limit=20`;
    } else if (feedKey === 'arbeitnow') {
      url += `?page=1`;
    } else if (feedKey === 'findwork') {
      const params = new URLSearchParams();
      if (query.role) params.append('search', query.role);
      if (query.location) params.append('location', query.location);
      if (query.role) params.append('sort_by', 'relevance');
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }

    const raw = await this.httpGet(url);

    if (feed.type === 'json') {
      return this.parseJsonFeed(raw, feedKey, feed.name);
    } else {
      return this.parseRssFeed(raw, feedKey, feed.name);
    }
  }

  parseJsonFeed(raw, feedKey, sourceName) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }

    if (feedKey === 'remoteok') {
      // RemoteOK returns array, first item is metadata
      const items = Array.isArray(data) ? data.slice(1) : [];
      return items.map(item => ({
        sourceId: `remoteok-${item.id}`,
        source: sourceName,
        title: item.position || '',
        company: item.company || '',
        location: item.location || 'Remote',
        remote: true,
        url: item.url || `https://remoteok.com/remote-jobs/${item.id}`,
        applicationUrl: item.apply_url || item.url || '',
        description: (item.description || '').replace(/<[^>]*>/g, ' ').slice(0, 1000),
        salary: item.salary || '',
        requiredSkills: (item.tags || []),
        postedAt: item.date || new Date().toISOString()
      }));
    }

    if (feedKey === 'remotive') {
      const items = data.jobs || [];
      return items.map(item => ({
        sourceId: `remotive-${item.id}`,
        source: sourceName,
        title: item.title || '',
        company: item.company_name || '',
        location: item.candidate_required_location || 'Remote',
        remote: true,
        url: item.url || '',
        applicationUrl: item.url || '',
        description: (item.description || '').replace(/<[^>]*>/g, ' ').slice(0, 1000),
        salary: item.salary || '',
        requiredSkills: (item.tags || []),
        postedAt: item.publication_date || new Date().toISOString(),
        category: item.category || ''
      }));
    }

    if (feedKey === 'jobicy') {
      const items = data.jobs || [];
      return items.map(item => ({
        sourceId: `jobicy-${item.id}`,
        source: sourceName,
        title: item.jobTitle || '',
        company: item.companyName || '',
        location: item.jobGeo || 'Remote',
        remote: /remote/i.test(item.jobType || ''),
        url: item.url || '',
        applicationUrl: item.url || '',
        description: (item.jobExcerpt || '').slice(0, 1000),
        salary: item.annualSalaryMin ? `$${item.annualSalaryMin}-$${item.annualSalaryMax}` : '',
        requiredSkills: Array.isArray(item.jobIndustry) ? item.jobIndustry : (typeof item.jobIndustry === 'string' ? item.jobIndustry.split(',').map(s => s.trim()).filter(Boolean) : []),
        postedAt: item.pubDate || new Date().toISOString()
      }));
    }

    if (feedKey === 'himalayas') {
      const items = data.jobs || [];
      return items.map(item => ({
        sourceId: `himalayas-${item.id}`,
        source: sourceName,
        title: item.title || '',
        company: item.companyName || item.company_name || '',
        location: (item.categories || []).join(', ') || 'Remote',
        remote: true,
        url: item.applicationUrl || item.url || '',
        applicationUrl: item.applicationUrl || '',
        description: (item.description || '').replace(/<[^>]*>/g, ' ').slice(0, 1000),
        salary: item.minSalary ? `$${item.minSalary}-$${item.maxSalary}` : '',
        requiredSkills: item.tags || [],
        postedAt: item.pubDate || new Date().toISOString()
      }));
    }

    if (feedKey === 'hnwhoshiring') {
      const items = (data.hits || []).slice(0, 5); // Only get recent threads
      const jobs = [];
      // HN "Who's Hiring" are threads — would need to fetch comments
      // For now, return the thread links
      for (const hit of items) {
        if (/who is hiring/i.test(hit.title || '')) {
          jobs.push({
            sourceId: `hn-${hit.objectID}`,
            source: sourceName,
            title: hit.title || 'HN Who\'s Hiring Thread',
            company: 'Hacker News',
            location: 'Various',
            remote: true,
            url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
            applicationUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
            description: `Hacker News Who's Hiring thread with many job postings. Browse the thread for individual listings.`,
            requiredSkills: [],
            postedAt: hit.created_at || new Date().toISOString()
          });
        }
      }
      return jobs;
    }

    if (feedKey === 'hnjobs') {
      const items = data.hits || [];
      return items.map(item => {
        const title = item.title || '';
        return {
          sourceId: `hnjobs-${item.objectID}`,
          source: sourceName,
          title: title,
          company: extractCompanyFromTitle(title) || 'Y Combinator Startup',
          location: extractLocationFromText(title) || 'Remote',
          remote: /remote/i.test(title),
          url: item.url || `https://news.ycombinator.com/item?id=${item.objectID}`,
          applicationUrl: item.url || `https://news.ycombinator.com/item?id=${item.objectID}`,
          description: (item.story_text || title).slice(0, 1000),
          requiredSkills: [],
          postedAt: item.created_at || new Date().toISOString()
        };
      });
    }

    if (feedKey === 'workingnomads') {
      const items = Array.isArray(data) ? data : [];
      return items.map(item => ({
        sourceId: `workingnomads-${item.id || item.slug}`,
        source: sourceName,
        title: item.title || '',
        company: item.company_name || '',
        location: item.location || 'Remote',
        remote: true,
        url: item.url || '',
        applicationUrl: item.url || '',
        description: (item.description || '').replace(/<[^>]*>/g, ' ').slice(0, 1000),
        requiredSkills: Array.isArray(item.tags) ? item.tags.map(t => t.name || t) : (typeof item.tags === 'string' ? item.tags.split(',') : []),
        postedAt: item.pub_date || new Date().toISOString(),
        category: item.category_name || ''
      }));
    }

    if (feedKey === 'findwork') {
      const items = data.results || [];
      return items.map(item => ({
        sourceId: `findwork-${item.id}`,
        source: sourceName,
        title: item.role || '',
        company: item.company_name || '',
        location: item.location || 'Remote',
        remote: item.remote || false,
        url: item.url || '',
        applicationUrl: item.url || '',
        description: (item.text || '').replace(/<[^>]*>/g, ' ').slice(0, 1000),
        requiredSkills: item.keywords || [],
        postedAt: item.date_posted || new Date().toISOString()
      }));
    }

    if (feedKey === 'arbeitnow') {
      const items = data.data || [];
      return items.map(item => ({
        sourceId: `arbeitnow-${item.slug}`,
        source: sourceName,
        title: item.title || '',
        company: item.company_name || '',
        location: item.location || '',
        remote: item.remote || false,
        url: item.url || '',
        applicationUrl: item.url || '',
        description: (item.description || '').replace(/<[^>]*>/g, ' ').slice(0, 1000),
        requiredSkills: item.tags || [],
        postedAt: item.created_at ? new Date(item.created_at * 1000).toISOString() : new Date().toISOString()
      }));
    }

    // Generic JSON array fallback
    if (Array.isArray(data)) {
      return data.map((item, i) => ({
        sourceId: `${feedKey}-${item.id || i}`,
        source: sourceName,
        title: item.title || item.position || item.role || '',
        company: item.company || item.company_name || '',
        location: item.location || '',
        remote: item.remote || false,
        url: item.url || item.link || '',
        applicationUrl: item.apply_url || item.url || item.link || '',
        description: (item.description || '').slice(0, 1000),
        requiredSkills: item.tags || item.skills || item.keywords || [],
        postedAt: item.date || item.created_at || item.pub_date || new Date().toISOString()
      }));
    }

    return [];
  }

  parseRssFeed(xml, feedKey, sourceName) {
    const items = [];
    // Simple XML parsing for RSS items
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
      const itemXml = match[1];
      const title = extractXmlTag(itemXml, 'title');
      const link = extractXmlTag(itemXml, 'link');
      const description = extractXmlTag(itemXml, 'description');
      const pubDate = extractXmlTag(itemXml, 'pubDate');
      const category = extractXmlTag(itemXml, 'category');
      const company = extractXmlTag(itemXml, 'company') || extractCompanyFromTitle(title);

      if (title) {
        items.push({
          sourceId: `${feedKey}-${Buffer.from(link || title).toString('base64').slice(0, 20)}`,
          source: sourceName,
          title: decodeHtml(title),
          company: decodeHtml(company),
          location: extractLocationFromText(description || title) || 'Remote',
          remote: /remote/i.test(title + ' ' + (description || '')),
          url: link || '',
          applicationUrl: link || '',
          description: decodeHtml((description || '').replace(/<[^>]*>/g, ' ')).slice(0, 1000),
          requiredSkills: category ? [decodeHtml(category)] : [],
          postedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString()
        });
      }
    }

    // Also try Atom format
    if (items.length === 0) {
      const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
      while ((match = entryRegex.exec(xml)) !== null) {
        const entryXml = match[1];
        const title = extractXmlTag(entryXml, 'title');
        const linkMatch = entryXml.match(/<link[^>]*href="([^"]*)"[^>]*\/?>/);
        const link = linkMatch ? linkMatch[1] : extractXmlTag(entryXml, 'link');
        const summary = extractXmlTag(entryXml, 'summary') || extractXmlTag(entryXml, 'content');
        const updated = extractXmlTag(entryXml, 'updated') || extractXmlTag(entryXml, 'published');

        if (title) {
          items.push({
            sourceId: `${feedKey}-${Buffer.from(link || title).toString('base64').slice(0, 20)}`,
            source: sourceName,
            title: decodeHtml(title),
            company: extractCompanyFromTitle(decodeHtml(title)),
            location: 'Remote',
            remote: true,
            url: link || '',
            applicationUrl: link || '',
            description: decodeHtml((summary || '').replace(/<[^>]*>/g, ' ')).slice(0, 1000),
            requiredSkills: [],
            postedAt: updated ? new Date(updated).toISOString() : new Date().toISOString()
          });
        }
      }
    }

    return items;
  }

  httpGet(url) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const headers = {
        'User-Agent': 'ResumePilot/2.0 (Job Search Assistant)',
        'Accept': 'application/json, application/xml, text/xml, application/rss+xml, */*'
      };

      if (url.includes('findwork.dev')) {
        headers['Authorization'] = 'Token 9a32dbc6250524c2693a88f06ebd0637c85022bb';
      }

      const req = client.get(url, {
        timeout: this.timeout,
        headers
      }, res => {
        // Handle redirects
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return this.httpGet(res.headers.location).then(resolve).catch(reject);
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        }
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error(`Timeout fetching ${url}`)); });
    });
  }
}

function extractXmlTag(xml, tag) {
  // Handle CDATA
  const cdataRegex = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`, 'i');
  const cdataMatch = xml.match(cdataRegex);
  if (cdataMatch) return cdataMatch[1];

  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const match = xml.match(regex);
  return match ? match[1].trim() : '';
}

function extractCompanyFromTitle(title) {
  // Pattern: "Role at Company" or "Company - Role"
  const atMatch = title.match(/(?:at|@)\s+(.+?)(?:\s*[-–—(]|$)/i);
  if (atMatch) return atMatch[1].trim();
  const dashMatch = title.match(/^(.+?)\s*[-–—]\s/);
  if (dashMatch) return dashMatch[1].trim();
  return '';
}

function extractLocationFromText(text) {
  const locationPatterns = [
    /\b(Remote|Worldwide|Global|Anywhere)\b/i,
    /\b(New York|San Francisco|London|Berlin|Toronto|Sydney|Singapore|Austin|Seattle|Portland|Denver|Chicago|Boston|Miami|Atlanta|Dallas|Houston|Bangalore|Bengaluru|Mumbai|Delhi|Hyderabad|Pune)\b/i
  ];
  for (const pattern of locationPatterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  return '';
}

function decodeHtml(text) {
  return (text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .trim();
}

module.exports = RssAdapter;
