/**
 * Pre-seeded company catalog for quick bootstrapping.
 * Contains well-known tech companies with their ATS information.
 */

const COMPANY_CATALOG = [
  // ─── AI / ML ────────────────────────────────────────
  { companyName: 'OpenAI', domain: 'openai.com', atsProvider: 'greenhouse', atsBoardId: 'openai', industry: 'AI' },
  { companyName: 'Anthropic', domain: 'anthropic.com', atsProvider: 'ashby', atsBoardId: 'anthropic', industry: 'AI' },
  { companyName: 'Cohere', domain: 'cohere.com', atsProvider: 'lever', atsBoardId: 'cohere', industry: 'AI' },
  { companyName: 'Mistral AI', domain: 'mistral.ai', atsProvider: 'ashby', atsBoardId: 'mistralai', industry: 'AI' },
  { companyName: 'Perplexity', domain: 'perplexity.ai', atsProvider: 'ashby', atsBoardId: 'perplexity', industry: 'AI' },
  { companyName: 'DeepMind', domain: 'deepmind.google', atsProvider: 'custom', atsBoardId: null, industry: 'AI' },
  { companyName: 'Hugging Face', domain: 'huggingface.co', atsProvider: 'lever', atsBoardId: 'huggingface', industry: 'AI' },
  { companyName: 'Scale AI', domain: 'scale.com', atsProvider: 'lever', atsBoardId: 'scaleai', industry: 'AI' },
  { companyName: 'Stability AI', domain: 'stability.ai', atsProvider: 'greenhouse', atsBoardId: 'stabilityai', industry: 'AI' },
  { companyName: 'Runway', domain: 'runwayml.com', atsProvider: 'greenhouse', atsBoardId: 'runwayml', industry: 'AI' },
  { companyName: 'Adept AI', domain: 'adept.ai', atsProvider: 'ashby', atsBoardId: 'adept', industry: 'AI' },
  { companyName: 'Inflection AI', domain: 'inflection.ai', atsProvider: 'greenhouse', atsBoardId: 'inflectionai', industry: 'AI' },
  { companyName: 'Character AI', domain: 'character.ai', atsProvider: 'greenhouse', atsBoardId: 'character', industry: 'AI' },
  { companyName: 'Replicate', domain: 'replicate.com', atsProvider: 'ashby', atsBoardId: 'replicate', industry: 'AI' },
  { companyName: 'Anyscale', domain: 'anyscale.com', atsProvider: 'greenhouse', atsBoardId: 'anyscale', industry: 'AI' },

  // ─── FAANG+ / Big Tech ─────────────────────────────
  { companyName: 'Google', domain: 'google.com', atsProvider: 'custom', atsBoardId: null, industry: 'Big Tech', careerUrl: 'https://careers.google.com/jobs/results/' },
  { companyName: 'Apple', domain: 'apple.com', atsProvider: 'custom', atsBoardId: null, industry: 'Big Tech', careerUrl: 'https://jobs.apple.com/en-us/search' },
  { companyName: 'Microsoft', domain: 'microsoft.com', atsProvider: 'custom', atsBoardId: null, industry: 'Big Tech', careerUrl: 'https://jobs.careers.microsoft.com/global/en/search' },
  { companyName: 'Amazon', domain: 'amazon.com', atsProvider: 'custom', atsBoardId: null, industry: 'Big Tech', careerUrl: 'https://www.amazon.jobs/en/search' },
  { companyName: 'Meta', domain: 'meta.com', atsProvider: 'custom', atsBoardId: null, industry: 'Big Tech', careerUrl: 'https://www.metacareers.com/jobs/' },
  { companyName: 'Netflix', domain: 'netflix.com', atsProvider: 'lever', atsBoardId: 'netflix', industry: 'Big Tech' },
  { companyName: 'NVIDIA', domain: 'nvidia.com', atsProvider: 'workday', atsBoardId: 'nvidia', industry: 'Big Tech' },
  { companyName: 'Adobe', domain: 'adobe.com', atsProvider: 'workday', atsBoardId: 'adobe', industry: 'Big Tech' },
  { companyName: 'Salesforce', domain: 'salesforce.com', atsProvider: 'workday', atsBoardId: 'salesforce', industry: 'Big Tech' },
  { companyName: 'Oracle', domain: 'oracle.com', atsProvider: 'custom', atsBoardId: null, industry: 'Big Tech' },
  { companyName: 'IBM', domain: 'ibm.com', atsProvider: 'workday', atsBoardId: 'ibm', industry: 'Big Tech' },
  { companyName: 'Intel', domain: 'intel.com', atsProvider: 'workday', atsBoardId: 'intel', industry: 'Big Tech' },
  { companyName: 'AMD', domain: 'amd.com', atsProvider: 'workday', atsBoardId: 'amd', industry: 'Big Tech' },
  { companyName: 'Qualcomm', domain: 'qualcomm.com', atsProvider: 'workday', atsBoardId: 'qualcomm', industry: 'Big Tech' },

  // ─── Fintech ────────────────────────────────────────
  { companyName: 'Stripe', domain: 'stripe.com', atsProvider: 'greenhouse', atsBoardId: 'stripe', industry: 'Fintech' },
  { companyName: 'Plaid', domain: 'plaid.com', atsProvider: 'greenhouse', atsBoardId: 'plaid', industry: 'Fintech' },
  { companyName: 'Coinbase', domain: 'coinbase.com', atsProvider: 'greenhouse', atsBoardId: 'coinbase', industry: 'Fintech' },
  { companyName: 'Robinhood', domain: 'robinhood.com', atsProvider: 'greenhouse', atsBoardId: 'robinhood', industry: 'Fintech' },
  { companyName: 'Affirm', domain: 'affirm.com', atsProvider: 'greenhouse', atsBoardId: 'affirm', industry: 'Fintech' },
  { companyName: 'Brex', domain: 'brex.com', atsProvider: 'greenhouse', atsBoardId: 'brex', industry: 'Fintech' },
  { companyName: 'Ramp', domain: 'ramp.com', atsProvider: 'greenhouse', atsBoardId: 'ramp', industry: 'Fintech' },
  { companyName: 'Wise', domain: 'wise.com', atsProvider: 'greenhouse', atsBoardId: 'transferwise', industry: 'Fintech' },
  { companyName: 'Revolut', domain: 'revolut.com', atsProvider: 'lever', atsBoardId: 'revolut', industry: 'Fintech' },
  { companyName: 'Klarna', domain: 'klarna.com', atsProvider: 'greenhouse', atsBoardId: 'klarna', industry: 'Fintech' },
  { companyName: 'Square', domain: 'squareup.com', atsProvider: 'greenhouse', atsBoardId: 'squareup', industry: 'Fintech' },

  // ─── Cloud / Infrastructure ─────────────────────────
  { companyName: 'Cloudflare', domain: 'cloudflare.com', atsProvider: 'greenhouse', atsBoardId: 'cloudflare', industry: 'Cloud' },
  { companyName: 'Databricks', domain: 'databricks.com', atsProvider: 'greenhouse', atsBoardId: 'databricks', industry: 'Cloud' },
  { companyName: 'Snowflake', domain: 'snowflake.com', atsProvider: 'greenhouse', atsBoardId: 'snowflakecomputing', industry: 'Cloud' },
  { companyName: 'HashiCorp', domain: 'hashicorp.com', atsProvider: 'greenhouse', atsBoardId: 'hashicorp', industry: 'Cloud' },
  { companyName: 'MongoDB', domain: 'mongodb.com', atsProvider: 'greenhouse', atsBoardId: 'mongodb', industry: 'Cloud' },
  { companyName: 'Elastic', domain: 'elastic.co', atsProvider: 'greenhouse', atsBoardId: 'elastic', industry: 'Cloud' },
  { companyName: 'Confluent', domain: 'confluent.io', atsProvider: 'greenhouse', atsBoardId: 'confluent', industry: 'Cloud' },
  { companyName: 'DigitalOcean', domain: 'digitalocean.com', atsProvider: 'greenhouse', atsBoardId: 'digitalocean', industry: 'Cloud' },
  { companyName: 'Akamai', domain: 'akamai.com', atsProvider: 'workday', atsBoardId: 'akamai', industry: 'Cloud' },
  { companyName: 'Fastly', domain: 'fastly.com', atsProvider: 'lever', atsBoardId: 'fastly', industry: 'Cloud' },
  { companyName: 'PlanetScale', domain: 'planetscale.com', atsProvider: 'lever', atsBoardId: 'planetscale', industry: 'Cloud' },

  // ─── DevTools / Developer Platforms ─────────────────
  { companyName: 'GitHub', domain: 'github.com', atsProvider: 'custom', atsBoardId: null, industry: 'DevTools', careerUrl: 'https://github.com/about/careers' },
  { companyName: 'GitLab', domain: 'gitlab.com', atsProvider: 'greenhouse', atsBoardId: 'gitlab', industry: 'DevTools' },
  { companyName: 'Vercel', domain: 'vercel.com', atsProvider: 'greenhouse', atsBoardId: 'vercel', industry: 'DevTools' },
  { companyName: 'Supabase', domain: 'supabase.com', atsProvider: 'ashby', atsBoardId: 'supabase', industry: 'DevTools' },
  { companyName: 'Netlify', domain: 'netlify.com', atsProvider: 'greenhouse', atsBoardId: 'netlify', industry: 'DevTools' },
  { companyName: 'Docker', domain: 'docker.com', atsProvider: 'greenhouse', atsBoardId: 'docker', industry: 'DevTools' },
  { companyName: 'JetBrains', domain: 'jetbrains.com', atsProvider: 'custom', atsBoardId: null, industry: 'DevTools', careerUrl: 'https://www.jetbrains.com/careers' },
  { companyName: 'Postman', domain: 'postman.com', atsProvider: 'greenhouse', atsBoardId: 'postman', industry: 'DevTools' },
  { companyName: 'Linear', domain: 'linear.app', atsProvider: 'ashby', atsBoardId: 'linear', industry: 'DevTools' },
  { companyName: 'Retool', domain: 'retool.com', atsProvider: 'greenhouse', atsBoardId: 'retool', industry: 'DevTools' },
  { companyName: 'Figma', domain: 'figma.com', atsProvider: 'greenhouse', atsBoardId: 'figma', industry: 'DevTools' },
  { companyName: 'Notion', domain: 'notion.so', atsProvider: 'greenhouse', atsBoardId: 'notion', industry: 'DevTools' },
  { companyName: 'Airtable', domain: 'airtable.com', atsProvider: 'greenhouse', atsBoardId: 'airtable', industry: 'DevTools' },
  { companyName: 'Webflow', domain: 'webflow.com', atsProvider: 'greenhouse', atsBoardId: 'webflow', industry: 'DevTools' },
  { companyName: 'Sentry', domain: 'sentry.io', atsProvider: 'lever', atsBoardId: 'sentry', industry: 'DevTools' },
  { companyName: 'LaunchDarkly', domain: 'launchdarkly.com', atsProvider: 'greenhouse', atsBoardId: 'launchdarkly', industry: 'DevTools' },

  // ─── Cybersecurity ──────────────────────────────────
  { companyName: 'CrowdStrike', domain: 'crowdstrike.com', atsProvider: 'workday', atsBoardId: 'crowdstrike', industry: 'Cybersecurity' },
  { companyName: 'Palo Alto Networks', domain: 'paloaltonetworks.com', atsProvider: 'workday', atsBoardId: 'paloaltonetworks', industry: 'Cybersecurity' },
  { companyName: 'Snyk', domain: 'snyk.io', atsProvider: 'greenhouse', atsBoardId: 'snyk', industry: 'Cybersecurity' },
  { companyName: 'Wiz', domain: 'wiz.io', atsProvider: 'greenhouse', atsBoardId: 'wizinc', industry: 'Cybersecurity' },
  { companyName: 'Okta', domain: 'okta.com', atsProvider: 'workday', atsBoardId: 'okta', industry: 'Cybersecurity' },
  { companyName: '1Password', domain: '1password.com', atsProvider: 'greenhouse', atsBoardId: '1password', industry: 'Cybersecurity' },
  { companyName: 'Datadog', domain: 'datadoghq.com', atsProvider: 'greenhouse', atsBoardId: 'datadog', industry: 'Cybersecurity' },

  // ─── E-Commerce / Marketplaces ──────────────────────
  { companyName: 'Shopify', domain: 'shopify.com', atsProvider: 'greenhouse', atsBoardId: 'shopify', industry: 'E-Commerce' },
  { companyName: 'DoorDash', domain: 'doordash.com', atsProvider: 'greenhouse', atsBoardId: 'doordash', industry: 'E-Commerce' },
  { companyName: 'Instacart', domain: 'instacart.com', atsProvider: 'greenhouse', atsBoardId: 'instacart', industry: 'E-Commerce' },
  { companyName: 'Airbnb', domain: 'airbnb.com', atsProvider: 'greenhouse', atsBoardId: 'airbnb', industry: 'E-Commerce' },
  { companyName: 'Uber', domain: 'uber.com', atsProvider: 'greenhouse', atsBoardId: 'uber', industry: 'E-Commerce' },
  { companyName: 'Lyft', domain: 'lyft.com', atsProvider: 'greenhouse', atsBoardId: 'lyft', industry: 'E-Commerce' },
  { companyName: 'Pinterest', domain: 'pinterest.com', atsProvider: 'greenhouse', atsBoardId: 'pinterest', industry: 'E-Commerce' },

  // ─── Social / Content ──────────────────────────────
  { companyName: 'Discord', domain: 'discord.com', atsProvider: 'greenhouse', atsBoardId: 'discord', industry: 'Social' },
  { companyName: 'Reddit', domain: 'reddit.com', atsProvider: 'greenhouse', atsBoardId: 'reddit', industry: 'Social' },
  { companyName: 'Snap', domain: 'snap.com', atsProvider: 'workday', atsBoardId: 'snap', industry: 'Social' },
  { companyName: 'Spotify', domain: 'spotify.com', atsProvider: 'greenhouse', atsBoardId: 'spotify', industry: 'Social' },
  { companyName: 'Twitch', domain: 'twitch.tv', atsProvider: 'greenhouse', atsBoardId: 'twitch', industry: 'Social' },

  // ─── SaaS / Enterprise ─────────────────────────────
  { companyName: 'Atlassian', domain: 'atlassian.com', atsProvider: 'workday', atsBoardId: 'atlassian', industry: 'SaaS' },
  { companyName: 'Slack', domain: 'slack.com', atsProvider: 'greenhouse', atsBoardId: 'slack', industry: 'SaaS' },
  { companyName: 'Zoom', domain: 'zoom.us', atsProvider: 'workday', atsBoardId: 'zoom', industry: 'SaaS' },
  { companyName: 'Twilio', domain: 'twilio.com', atsProvider: 'greenhouse', atsBoardId: 'twilio', industry: 'SaaS' },
  { companyName: 'HubSpot', domain: 'hubspot.com', atsProvider: 'greenhouse', atsBoardId: 'hubspot', industry: 'SaaS' },
  { companyName: 'Asana', domain: 'asana.com', atsProvider: 'greenhouse', atsBoardId: 'asana', industry: 'SaaS' },
  { companyName: 'Monday.com', domain: 'monday.com', atsProvider: 'greenhouse', atsBoardId: 'mondaydotcom', industry: 'SaaS' },
  { companyName: 'Canva', domain: 'canva.com', atsProvider: 'greenhouse', atsBoardId: 'canva', industry: 'SaaS' },
  { companyName: 'Squarespace', domain: 'squarespace.com', atsProvider: 'greenhouse', atsBoardId: 'squarespace', industry: 'SaaS' },
  { companyName: 'Duolingo', domain: 'duolingo.com', atsProvider: 'greenhouse', atsBoardId: 'duolingo', industry: 'SaaS' },
  { companyName: 'Gusto', domain: 'gusto.com', atsProvider: 'greenhouse', atsBoardId: 'gusto', industry: 'SaaS' },

  // ─── HealthTech ─────────────────────────────────────
  { companyName: 'Tempus', domain: 'tempus.com', atsProvider: 'greenhouse', atsBoardId: 'tempus', industry: 'HealthTech' },
  { companyName: 'Flatiron Health', domain: 'flatiron.com', atsProvider: 'greenhouse', atsBoardId: 'flatironhealth', industry: 'HealthTech' },
  { companyName: 'Oscar Health', domain: 'hioscar.com', atsProvider: 'greenhouse', atsBoardId: 'oscar', industry: 'HealthTech' },

  // ─── EdTech ─────────────────────────────────────────
  { companyName: 'Coursera', domain: 'coursera.org', atsProvider: 'lever', atsBoardId: 'coursera', industry: 'EdTech' },
  { companyName: 'Khan Academy', domain: 'khanacademy.org', atsProvider: 'lever', atsBoardId: 'khanacademy', industry: 'EdTech' },

  // ─── Gaming ─────────────────────────────────────────
  { companyName: 'Riot Games', domain: 'riotgames.com', atsProvider: 'workday', atsBoardId: 'riotgames', industry: 'Gaming' },
  { companyName: 'Epic Games', domain: 'epicgames.com', atsProvider: 'greenhouse', atsBoardId: 'epicgames', industry: 'Gaming' },
  { companyName: 'Unity', domain: 'unity.com', atsProvider: 'greenhouse', atsBoardId: 'unity3d', industry: 'Gaming' },
  { companyName: 'Roblox', domain: 'roblox.com', atsProvider: 'greenhouse', atsBoardId: 'roblox', industry: 'Gaming' },
  { companyName: 'Valve', domain: 'valvesoftware.com', atsProvider: 'custom', atsBoardId: null, industry: 'Gaming' },

  // ─── Crypto / Web3 ─────────────────────────────────
  { companyName: 'Chainalysis', domain: 'chainalysis.com', atsProvider: 'greenhouse', atsBoardId: 'chainalysis', industry: 'Crypto' },
  { companyName: 'Alchemy', domain: 'alchemy.com', atsProvider: 'ashby', atsBoardId: 'alchemy', industry: 'Crypto' },
  { companyName: 'Consensys', domain: 'consensys.io', atsProvider: 'greenhouse', atsBoardId: 'consensys', industry: 'Crypto' },

  // ─── Aerospace / Frontier ──────────────────────────
  { companyName: 'SpaceX', domain: 'spacex.com', atsProvider: 'greenhouse', atsBoardId: 'spacex', industry: 'Aerospace' },
  { companyName: 'Anduril', domain: 'anduril.com', atsProvider: 'greenhouse', atsBoardId: 'andurilindustries', industry: 'Defense' },
  { companyName: 'Palantir', domain: 'palantir.com', atsProvider: 'lever', atsBoardId: 'palantir', industry: 'Defense' },

  // ─── HR/Recruiting (Meta-industry) ─────────────────
  { companyName: 'Greenhouse', domain: 'greenhouse.io', atsProvider: 'greenhouse', atsBoardId: 'greenhouse', industry: 'HRTech' },
  { companyName: 'Lever', domain: 'lever.co', atsProvider: 'lever', atsBoardId: 'lever', industry: 'HRTech' },
  { companyName: 'Ashby', domain: 'ashbyhq.com', atsProvider: 'ashby', atsBoardId: 'ashby', industry: 'HRTech' },
  { companyName: 'Rippling', domain: 'rippling.com', atsProvider: 'greenhouse', atsBoardId: 'rippling', industry: 'HRTech' },
];

// Industry groupings for discovery
const INDUSTRY_CATEGORIES = {
  'AI': { icon: '🤖', description: 'Artificial Intelligence & Machine Learning' },
  'Big Tech': { icon: '🏢', description: 'Major Technology Corporations' },
  'Fintech': { icon: '💳', description: 'Financial Technology' },
  'Cloud': { icon: '☁️', description: 'Cloud Infrastructure & Data' },
  'DevTools': { icon: '🛠️', description: 'Developer Tools & Platforms' },
  'Cybersecurity': { icon: '🔒', description: 'Security & Privacy' },
  'E-Commerce': { icon: '🛒', description: 'E-Commerce & Marketplaces' },
  'Social': { icon: '💬', description: 'Social Media & Content' },
  'SaaS': { icon: '📦', description: 'Software as a Service' },
  'HealthTech': { icon: '🏥', description: 'Healthcare Technology' },
  'EdTech': { icon: '📚', description: 'Education Technology' },
  'Gaming': { icon: '🎮', description: 'Gaming & Entertainment' },
  'Crypto': { icon: '🔗', description: 'Cryptocurrency & Web3' },
  'Aerospace': { icon: '🚀', description: 'Aerospace & Space Technology' },
  'Defense': { icon: '🛡️', description: 'Defense & Intelligence' },
  'HRTech': { icon: '👥', description: 'Human Resources Technology' }
};

// Pre-built watchlist templates
const WATCHLIST_TEMPLATES = [
  {
    name: 'FAANG+',
    icon: '🏆',
    description: 'Top tech giants and their subsidiaries',
    companies: ['Google', 'Apple', 'Meta', 'Amazon', 'Netflix', 'Microsoft', 'NVIDIA']
  },
  {
    name: 'AI Leaders',
    icon: '🤖',
    description: 'Leading AI research and product companies',
    companies: ['OpenAI', 'Anthropic', 'Google', 'DeepMind', 'Cohere', 'Mistral AI', 'Perplexity', 'Hugging Face', 'Scale AI']
  },
  {
    name: 'Fintech Elite',
    icon: '💳',
    description: 'Top financial technology companies',
    companies: ['Stripe', 'Plaid', 'Coinbase', 'Robinhood', 'Affirm', 'Brex', 'Ramp', 'Wise', 'Klarna']
  },
  {
    name: 'DevTools',
    icon: '🛠️',
    description: 'Developer-focused product companies',
    companies: ['GitHub', 'GitLab', 'Vercel', 'Supabase', 'Netlify', 'Docker', 'Linear', 'Retool', 'Sentry']
  },
  {
    name: 'Cloud Giants',
    icon: '☁️',
    description: 'Cloud infrastructure leaders',
    companies: ['Cloudflare', 'Databricks', 'Snowflake', 'MongoDB', 'Elastic', 'Confluent', 'HashiCorp']
  },
  {
    name: 'Unicorn Startups',
    icon: '🦄',
    description: 'High-growth venture-backed companies',
    companies: ['Figma', 'Notion', 'Canva', 'Discord', 'Wiz', 'Ramp', 'Anduril']
  }
];

function getIndustries() {
  return Object.entries(INDUSTRY_CATEGORIES).map(([name, info]) => ({
    name,
    ...info,
    companyCount: COMPANY_CATALOG.filter(c => c.industry === name).length
  }));
}

function getCompaniesByIndustry(industry) {
  return COMPANY_CATALOG.filter(c => c.industry === industry);
}

function findInCatalog(nameOrDomain) {
  const lower = (nameOrDomain || '').toLowerCase();
  return COMPANY_CATALOG.find(c =>
    c.companyName.toLowerCase() === lower ||
    c.domain.toLowerCase() === lower ||
    c.domain.toLowerCase().replace(/\.[^.]+$/, '') === lower
  );
}

module.exports = {
  COMPANY_CATALOG,
  INDUSTRY_CATEGORIES,
  WATCHLIST_TEMPLATES,
  getIndustries,
  getCompaniesByIndustry,
  findInCatalog
};
