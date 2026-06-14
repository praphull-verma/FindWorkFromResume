/**
 * Intelligent form field discovery.
 * Maps form fields to candidate data using labels, placeholders, aria-labels, names, and nearby text.
 */

const FIELD_MAPPINGS = {
  name: {
    selectors: [
      'input[name*="name" i]', 'input[id*="name" i]',
      'input[placeholder*="name" i]', 'input[aria-label*="name" i]',
      'input[autocomplete="name"]'
    ],
    excludePatterns: ['username', 'company', 'last_name', 'first_name'],
    splitNames: true
  },
  firstName: {
    selectors: [
      'input[name*="first" i]', 'input[id*="first" i]',
      'input[placeholder*="first" i]', 'input[aria-label*="first" i]',
      'input[autocomplete="given-name"]'
    ]
  },
  lastName: {
    selectors: [
      'input[name*="last" i]', 'input[id*="last" i]',
      'input[placeholder*="last" i]', 'input[aria-label*="last" i]',
      'input[autocomplete="family-name"]'
    ]
  },
  email: {
    selectors: [
      'input[type="email"]',
      'input[name*="email" i]', 'input[id*="email" i]',
      'input[placeholder*="email" i]', 'input[aria-label*="email" i]',
      'input[autocomplete="email"]'
    ]
  },
  phone: {
    selectors: [
      'input[type="tel"]',
      'input[name*="phone" i]', 'input[id*="phone" i]',
      'input[placeholder*="phone" i]', 'input[aria-label*="phone" i]',
      'input[autocomplete="tel"]'
    ]
  },
  coverLetter: {
    selectors: [
      'textarea[name*="cover" i]', 'textarea[id*="cover" i]',
      'textarea[placeholder*="cover" i]', 'textarea[aria-label*="cover" i]'
    ]
  },
  resume: {
    selectors: [
      'input[type="file"][name*="resume" i]',
      'input[type="file"][name*="cv" i]',
      'input[type="file"][id*="resume" i]',
      'input[type="file"][aria-label*="resume" i]',
      'input[type="file"]'
    ]
  },
  linkedin: {
    selectors: [
      'input[name*="linkedin" i]', 'input[id*="linkedin" i]',
      'input[placeholder*="linkedin" i]', 'input[aria-label*="linkedin" i]'
    ]
  },
  website: {
    selectors: [
      'input[name*="website" i]', 'input[name*="portfolio" i]',
      'input[name*="url" i]', 'input[id*="website" i]',
      'input[placeholder*="website" i]', 'input[type="url"]'
    ]
  },
  location: {
    selectors: [
      'input[name*="location" i]', 'input[name*="city" i]',
      'input[name*="address" i]', 'input[id*="location" i]',
      'input[placeholder*="location" i]', 'input[placeholder*="city" i]'
    ]
  },
  salary: {
    selectors: [
      'input[name*="salary" i]', 'input[id*="salary" i]',
      'input[placeholder*="salary" i]', 'input[aria-label*="salary" i]',
      'input[name*="compensation" i]'
    ]
  },
  startDate: {
    selectors: [
      'input[name*="start" i]', 'input[id*="start" i]',
      'input[name*="available" i]', 'input[placeholder*="start" i]'
    ]
  }
};

/**
 * Discover form fields on a page and map them to candidate data.
 * @param {Page} page - Playwright page
 * @param {Object} overrides - Manual selector overrides
 * @returns {Object} Map of field name -> { selector, element, confidence }
 */
async function discoverFields(page, overrides = {}) {
  const discovered = {};

  for (const [fieldName, mapping] of Object.entries(FIELD_MAPPINGS)) {
    // Check overrides first
    if (overrides[fieldName]) {
      const handle = await page.$(overrides[fieldName]);
      if (handle) {
        discovered[fieldName] = {
          selector: overrides[fieldName],
          confidence: 'manual',
          source: 'override'
        };
        continue;
      }
    }

    // Try each selector
    for (const selector of mapping.selectors) {
      try {
        const handle = await page.$(selector);
        if (handle) {
          const isVisible = await handle.isVisible().catch(() => true);
          if (isVisible) {
            discovered[fieldName] = {
              selector,
              confidence: 'high',
              source: 'selector'
            };
            break;
          }
        }
      } catch {
        // Selector may be invalid for this page
      }
    }
  }

  // Try label-based discovery for missing fields
  for (const [fieldName, mapping] of Object.entries(FIELD_MAPPINGS)) {
    if (discovered[fieldName]) continue;

    try {
      const labelSelector = await findByLabel(page, fieldName);
      if (labelSelector) {
        discovered[fieldName] = {
          selector: labelSelector,
          confidence: 'medium',
          source: 'label'
        };
      }
    } catch {
      // Label discovery failed
    }
  }

  return discovered;
}

/**
 * Try to find a field by its label text.
 */
async function findByLabel(page, fieldName) {
  const labelTexts = {
    name: ['full name', 'name', 'your name'],
    firstName: ['first name', 'given name'],
    lastName: ['last name', 'family name', 'surname'],
    email: ['email', 'email address', 'e-mail'],
    phone: ['phone', 'phone number', 'telephone', 'mobile'],
    coverLetter: ['cover letter', 'cover note', 'message'],
    linkedin: ['linkedin', 'linkedin url', 'linkedin profile'],
    website: ['website', 'portfolio', 'personal website'],
    location: ['location', 'city', 'address'],
    salary: ['salary', 'compensation', 'expected salary'],
    startDate: ['start date', 'availability', 'when can you start']
  };

  const texts = labelTexts[fieldName] || [fieldName];

  for (const text of texts) {
    try {
      const label = await page.$(`label:has-text("${text}")`);
      if (label) {
        const forAttr = await label.getAttribute('for');
        if (forAttr) {
          return `#${forAttr}`;
        }
        // Check for nested input
        const input = await label.$('input, textarea, select');
        if (input) {
          return `label:has-text("${text}") input, label:has-text("${text}") textarea, label:has-text("${text}") select`;
        }
      }
    } catch {
      // Label not found
    }
  }

  return null;
}

/**
 * Fill discovered fields with candidate data.
 */
async function fillDiscoveredFields(page, discoveredFields, candidateData) {
  const filled = [];
  const skipped = [];

  const dataMap = {
    name: candidateData.name || '',
    firstName: (candidateData.name || '').split(' ')[0] || '',
    lastName: (candidateData.name || '').split(' ').slice(1).join(' ') || '',
    email: candidateData.email || '',
    phone: candidateData.phone || '',
    coverLetter: candidateData.coverLetter || '',
    linkedin: candidateData.linkedin || (candidateData.links || []).find(l => l.type === 'linkedin')?.url || '',
    website: candidateData.website || (candidateData.links || []).find(l => l.type === 'portfolio')?.url || '',
    location: candidateData.location || '',
    salary: candidateData.salary || '',
    startDate: candidateData.startDate || ''
  };

  for (const [fieldName, fieldInfo] of Object.entries(discoveredFields)) {
    const value = dataMap[fieldName];
    if (!value || fieldName === 'resume') {
      skipped.push({ field: fieldName, reason: value ? 'file-field' : 'no-data' });
      continue;
    }

    try {
      const element = await page.$(fieldInfo.selector);
      if (element) {
        await element.fill(value);
        filled.push({ field: fieldName, selector: fieldInfo.selector });
      } else {
        skipped.push({ field: fieldName, reason: 'element-not-found' });
      }
    } catch (err) {
      skipped.push({ field: fieldName, reason: err.message });
    }
  }

  return { filled, skipped };
}

module.exports = { discoverFields, fillDiscoveredFields, findByLabel, FIELD_MAPPINGS };
