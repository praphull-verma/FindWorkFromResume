/**
 * Multi-format resume parser.
 * Supports: plain text, PDF (via pdfjs-dist).
 * Extracts: name, email, phone, location, education, experience, projects,
 *           skills, certificates, links, seniority.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = process.cwd();

const SKILL_BANK = [
  // Languages & Frameworks
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'go', 'rust', 'ruby',
  'php', 'swift', 'kotlin', 'scala', 'r', 'matlab', 'perl', 'lua', 'dart', 'elixir',
  'haskell', 'clojure', 'objective-c', 'assembly',
  // Frontend
  'react', 'angular', 'vue', 'vue.js', 'svelte', 'next.js', 'nuxt', 'gatsby',
  'html', 'css', 'sass', 'less', 'tailwind', 'bootstrap', 'material ui', 'chakra ui',
  'styled-components', 'webpack', 'vite', 'babel', 'rollup', 'parcel',
  // Backend
  'node.js', 'express', 'fastify', 'nest.js', 'django', 'flask', 'fastapi',
  'spring', 'spring boot', '.net', 'asp.net', 'rails', 'ruby on rails', 'laravel',
  'gin', 'echo', 'fiber', 'actix', 'rocket',
  // Databases
  'sql', 'postgresql', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'cassandra',
  'dynamodb', 'firebase', 'supabase', 'sqlite', 'oracle', 'mariadb', 'neo4j',
  'couchdb', 'influxdb',
  // Cloud & DevOps
  'aws', 'azure', 'gcp', 'google cloud', 'docker', 'kubernetes', 'terraform',
  'ansible', 'jenkins', 'circleci', 'github actions', 'gitlab ci', 'travis ci',
  'nginx', 'apache', 'cloudflare', 'vercel', 'netlify', 'heroku', 'digitalocean',
  // Data & ML
  'machine learning', 'deep learning', 'tensorflow', 'pytorch', 'scikit-learn',
  'pandas', 'numpy', 'data analysis', 'data science', 'data engineering',
  'spark', 'hadoop', 'airflow', 'kafka', 'tableau', 'power bi', 'looker',
  'nlp', 'computer vision', 'reinforcement learning',
  // Tools & Practices
  'git', 'github', 'gitlab', 'bitbucket', 'jira', 'confluence', 'notion',
  'figma', 'sketch', 'adobe xd', 'photoshop', 'illustrator',
  'rest', 'graphql', 'grpc', 'websocket', 'oauth', 'jwt',
  'microservices', 'serverless', 'event-driven', 'message queues', 'rabbitmq',
  // Testing
  'testing', 'unit testing', 'integration testing', 'e2e testing',
  'jest', 'mocha', 'chai', 'cypress', 'playwright', 'selenium', 'pytest',
  'junit', 'testng', 'rspec',
  // Architecture
  'system design', 'distributed systems', 'api design', 'database design',
  'design patterns', 'clean architecture', 'domain-driven design', 'event sourcing',
  'cqrs', 'solid',
  // Soft skills
  'leadership', 'communication', 'teamwork', 'problem solving', 'agile',
  'scrum', 'kanban', 'project management', 'mentoring', 'presentation',
  // Mobile
  'react native', 'flutter', 'ios', 'android', 'mobile development',
  'xamarin', 'ionic',
  // Other
  'blockchain', 'web3', 'solidity', 'cybersecurity', 'networking',
  'linux', 'unix', 'windows server', 'shell scripting', 'bash',
  'ci/cd', 'devops', 'sre', 'monitoring', 'observability',
  'prometheus', 'grafana', 'datadog', 'splunk', 'new relic',
  'product', 'ux', 'ui', 'accessibility', 'seo', 'performance optimization',
  'redux', 'mobx', 'zustand', 'recoil', 'context api'
];

// Synonyms for skill matching
const SKILL_SYNONYMS = {
  'js': 'javascript',
  'ts': 'typescript',
  'py': 'python',
  'node': 'node.js',
  'react.js': 'react',
  'reactjs': 'react',
  'angular.js': 'angular',
  'angularjs': 'angular',
  'vuejs': 'vue.js',
  'nextjs': 'next.js',
  'nestjs': 'nest.js',
  'postgres': 'postgresql',
  'mongo': 'mongodb',
  'k8s': 'kubernetes',
  'tf': 'terraform',
  'gha': 'github actions',
  'amazon web services': 'aws',
  'google cloud platform': 'gcp',
  'microsoft azure': 'azure',
  'ml': 'machine learning',
  'dl': 'deep learning',
  'ddd': 'domain-driven design'
};

const SECTION_HEADERS = {
  education: /^(education|academic|qualification|degree|university|college)/i,
  experience: /^(experience|employment|work\s*history|professional\s*experience|career)/i,
  skills: /^(skills|technical\s*skills|competencies|technologies|tech\s*stack|proficiency)/i,
  projects: /^(projects|portfolio|personal\s*projects|side\s*projects)/i,
  certificates: /^(certifications?|certificates?|accreditations?|licenses?)/i,
  summary: /^(summary|objective|profile|about|professional\s*summary|overview)/i
};

const SENIORITY_PATTERNS = [
  { level: 'intern', pattern: /\bintern(?:ship)?\b/i },
  { level: 'junior', pattern: /\b(?:junior|entry[- ]level|associate|graduate)\b/i },
  { level: 'mid', pattern: /\b(?:mid[- ]?level|intermediate)\b/i },
  { level: 'senior', pattern: /\b(?:senior|sr\.?|lead)\b/i },
  { level: 'staff', pattern: /\bstaff\b/i },
  { level: 'principal', pattern: /\bprincipal\b/i },
  { level: 'director', pattern: /\bdirector\b/i },
  { level: 'vp', pattern: /\b(?:vp|vice\s*president)\b/i },
  { level: 'c-level', pattern: /\b(?:cto|ceo|cfo|coo|chief)\b/i }
];

function parseResume(text) {
  const raw = (text || '').trim();
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  const email = extractEmail(raw);
  const phone = extractPhone(raw);
  const name = guessName(lines, email);
  const location = guessLocation(raw, lines);
  const links = extractLinks(raw);
  const sections = detectSections(lines);
  const skills = findSkills(raw);
  const education = extractEducation(sections.education || [], lines);
  const experienceEntries = extractExperience(sections.experience || [], lines);
  const projects = extractProjects(sections.projects || []);
  const certificates = extractCertificates(sections.certificates || []);
  const experienceYears = extractYearsOfExperience(raw);
  const seniority = detectSeniority(raw, experienceYears);
  const summary = extractSummary(sections, lines);

  return {
    name,
    email,
    phone,
    location,
    summary,
    skills,
    education,
    experienceEntries,
    projects,
    certificates,
    links,
    seniority,
    experienceYears,
    rawLength: raw.length,
    sectionsDetected: Object.keys(sections).filter(k => sections[k].length > 0)
  };
}

function extractEmail(text) {
  const match = text.match(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i);
  return match ? match[0] : null;
}

function extractPhone(text) {
  // Indian phone numbers: +91 XXXXX XXXXX or +91-XXXXX-XXXXX
  const indian = text.match(/\+91[\s.-]?\d{4,5}[\s.-]?\d{4,5}/);
  if (indian) return indian[0];

  // International: +XX XXXX XXXXX or similar
  const intl = text.match(/\+\d{1,3}[\s.-]?\(?\d{2,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}/);
  if (intl) return intl[0];

  // US format: (xxx) xxx-xxxx or xxx-xxx-xxxx
  const us = text.match(/(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/);
  if (us) return us[0];

  return null;
}

function guessName(lines, email) {
  if (!lines.length) return 'Unknown candidate';

  // Check first 5 lines for a name
  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const line = lines[i];
    // Skip if line looks like email, phone, URL, header, address, or date
    if (/@/.test(line)) continue;
    if (/^\+?\d/.test(line) && /\d{4,}/.test(line)) continue; // phone-like
    if (/^http/i.test(line)) continue;
    if (/linkedin\.com|github\.com/i.test(line)) continue;
    if (/^(summary|objective|experience|education|skills|projects|certificates|certifications)/i.test(line)) continue;
    // Skip lines that look like addresses (contain PIN/ZIP codes)
    if (/\b\d{5,6}\b/.test(line) && /,/.test(line)) continue;

    // Clean the line of common prefixes/suffixes
    let cleaned = line
      .replace(/^(name|full\s*name|candidate)\s*[:\-]\s*/i, '')
      .replace(/\s*[|·•]\s*.*$/, '') // Remove everything after separator
      .trim();

    const words = cleaned.split(/\s+/).filter(Boolean);

    // Accept 1-4 word names
    if (words.length >= 1 && words.length <= 4) {
      // All words should look like name parts (letters only, possibly with period for initials)
      const looksLikeName = words.every(w =>
        /^[A-Za-z][A-Za-z.''-]*$/.test(w) &&
        !/^(summary|objective|experience|education|skills|projects|phone|email|address|resume|cv)$/i.test(w)
      );

      if (looksLikeName && words.length >= 2) {
        // Normalize casing: handle ALL CAPS and all lowercase
        return words.map(w => {
          if (w.length <= 3 && w === w.toUpperCase()) return w; // Keep short acronyms (III, Jr.)
          if (w === w.toUpperCase() || w === w.toLowerCase()) {
            return w[0].toUpperCase() + w.slice(1).toLowerCase();
          }
          return w;
        }).join(' ');
      }

      // Single word on first line might be a name if followed by more info
      if (words.length === 1 && i === 0 && /^[A-Za-z]{2,}$/.test(words[0])) {
        // Check if next line is also a single name word
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1].trim();
          const nextWords = nextLine.split(/\s+/).filter(Boolean);
          if (nextWords.length === 1 && /^[A-Za-z]{2,}$/.test(nextWords[0]) && !/@/.test(nextLine)) {
            const fullName = words[0] + ' ' + nextWords[0];
            return fullName.split(' ').map(w =>
              w[0].toUpperCase() + w.slice(1).toLowerCase()
            ).join(' ');
          }
        }
      }
    }
  }

  // Fallback: try to extract from email
  if (email) {
    const local = email.split('@')[0];
    const parts = local.split(/[._\-+]/).filter(p => p.length > 1 && !/^\d+$/.test(p));
    if (parts.length >= 2) {
      return parts.slice(0, 2).map(p => p[0].toUpperCase() + p.slice(1).toLowerCase()).join(' ');
    }
    if (parts.length === 1 && parts[0].length > 2) {
      // Try to split camelCase: "praphullverma" -> can't easily, just capitalize
      return parts[0][0].toUpperCase() + parts[0].slice(1).toLowerCase();
    }
  }

  return 'Unknown candidate';
}

function guessLocation(text, lines) {
  // Try explicit labels first
  const labelPatterns = [
    /(?:location|based\s+in|located\s+in|address|city)[:\s]+([A-Za-z][A-Za-z\s,.-]+)/i,
  ];
  for (const p of labelPatterns) {
    const match = text.match(p);
    if (match) {
      const loc = match[1].trim().replace(/\s+/g, ' ');
      if (loc.length > 2 && loc.length < 60) return loc;
    }
  }

  // Known city/country patterns in lines (look in first 10 lines for address-like content)
  if (lines) {
    for (let i = 0; i < Math.min(10, lines.length); i++) {
      const line = lines[i];
      // Skip obvious non-location lines
      if (/@/.test(line) || /^http/i.test(line) || /^(summary|experience|education|skills)/i.test(line)) continue;

      // City, State/Country pattern: "San Francisco, CA" or "Hyderabad, India"
      const cityState = line.match(/^([A-Z][a-zA-Z\s]+),\s*([A-Z][a-zA-Z\s]+)$/);
      if (cityState && cityState[1].length > 2 && cityState[2].length >= 2) {
        const candidate = cityState[0].trim();
        // Make sure it doesn't look like a name (names usually have 2-3 words max per part)
        if (candidate.split(',')[0].split(/\s+/).length <= 3) {
          return candidate;
        }
      }

      // "City, State PIN" or "City, State, Country"
      const cityStatePIN = line.match(/([A-Z][a-zA-Z\s]+),\s*([A-Z]{2,})\s*(?:\d{5,6})?/);
      if (cityStatePIN) {
        return `${cityStatePIN[1].trim()}, ${cityStatePIN[2]}`;
      }

      // Line that contains known location indicators
      if (/\b(India|USA|UK|Canada|Australia|Germany|Remote|Hyderabad|Bangalore|Bengaluru|Mumbai|Delhi|Chennai|Pune|Kolkata|Noida|Gurgaon|Gurugram)\b/i.test(line)) {
        // Clean it up - take just the location part
        const cleaned = line.replace(/[|·•]/g, ',').trim();
        if (cleaned.length < 50 && cleaned.length > 2) {
          return cleaned;
        }
      }
    }
  }

  // Pattern: "City, ST" embedded in text
  const citySTPattern = text.match(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?),\s*([A-Z]{2})\b/);
  if (citySTPattern) return `${citySTPattern[1]}, ${citySTPattern[2]}`;

  return null;
}

function extractLinks(text) {
  const links = [];
  const seen = new Set();

  // Full URLs
  const urlPattern = /https?:\/\/[^\s<>"')\]]+/gi;
  const urlMatches = text.match(urlPattern) || [];
  for (const url of urlMatches) {
    const clean = url.replace(/[.,;:]+$/, '');
    if (!seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      links.push({ url: clean, type: classifyLink(clean) });
    }
  }

  // Partial URLs (without https://) - common in resumes
  const partialPatterns = [
    { pattern: /\b(linkedin\.com\/in\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(github\.com\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(twitter\.com\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(x\.com\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(leetcode\.com\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(kaggle\.com\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(medium\.com\/@?[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(stackoverflow\.com\/users\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(behance\.net\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
    { pattern: /\b(dribbble\.com\/[^\s<>"')\],]+)/gi, prefix: 'https://' },
  ];

  for (const { pattern, prefix } of partialPatterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const url = prefix + match[1].replace(/[.,;:]+$/, '');
      if (!seen.has(url.toLowerCase())) {
        seen.add(url.toLowerCase());
        links.push({ url, type: classifyLink(url) });
      }
    }
  }

  return links;
}

function classifyLink(url) {
  if (/linkedin\.com/i.test(url)) return 'linkedin';
  if (/github\.com/i.test(url)) return 'github';
  if (/twitter\.com|x\.com/i.test(url)) return 'twitter';
  if (/leetcode\.com/i.test(url)) return 'leetcode';
  if (/kaggle\.com/i.test(url)) return 'kaggle';
  if (/medium\.com/i.test(url)) return 'blog';
  if (/behance\.net|dribbble\.com/i.test(url)) return 'portfolio';
  if (/portfolio|personal|blog/i.test(url)) return 'portfolio';
  return 'other';
}

function detectSections(lines) {
  const sections = {
    summary: [],
    education: [],
    experience: [],
    skills: [],
    projects: [],
    certificates: []
  };

  let currentSection = null;

  for (const line of lines) {
    // Strip leading bullets, dashes, numbers, whitespace, special chars
    const cleaned = line.replace(/^[\s\-•▪▸*#→►|:0-9.]+\s*/, '').trim();

    let matched = false;
    for (const [section, pattern] of Object.entries(SECTION_HEADERS)) {
      if (pattern.test(cleaned) && cleaned.length < 60) {
        currentSection = section;
        matched = true;
        break;
      }
    }
    if (!matched && currentSection) {
      sections[currentSection].push(line);
    }
  }

  return sections;
}

function findSkills(text) {
  const lower = text.toLowerCase();
  const found = new Set();

  // Direct matches
  for (const skill of SKILL_BANK) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) {
      found.add(skill);
    }
  }

  // Synonym matches
  for (const [synonym, canonical] of Object.entries(SKILL_SYNONYMS)) {
    const escaped = synonym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) {
      found.add(canonical);
    }
  }

  return [...found].map(formatSkill);
}

function formatSkill(skill) {
  const specialCases = {
    'javascript': 'JavaScript', 'typescript': 'TypeScript', 'node.js': 'Node.js',
    'react': 'React', 'vue.js': 'Vue.js', 'next.js': 'Next.js', 'nest.js': 'Nest.js',
    'graphql': 'GraphQL', 'postgresql': 'PostgreSQL', 'mongodb': 'MongoDB',
    'mysql': 'MySQL', 'aws': 'AWS', 'gcp': 'GCP', 'css': 'CSS', 'html': 'HTML',
    'sql': 'SQL', 'rest': 'REST', 'grpc': 'gRPC', 'ci/cd': 'CI/CD', 'sre': 'SRE',
    'nlp': 'NLP', 'jwt': 'JWT', 'oauth': 'OAuth', 'seo': 'SEO', 'ui': 'UI', 'ux': 'UX',
    'ios': 'iOS', 'docker': 'Docker', 'kubernetes': 'Kubernetes', 'redis': 'Redis',
    'git': 'Git', 'linux': 'Linux', 'bash': 'Bash', 'devops': 'DevOps',
    'fastapi': 'FastAPI', 'django': 'Django', 'flask': 'Flask',
    'spring boot': 'Spring Boot', 'spring': 'Spring',
    'tensorflow': 'TensorFlow', 'pytorch': 'PyTorch',
    'c++': 'C++', 'c#': 'C#', 'r': 'R',
    'machine learning': 'Machine Learning', 'deep learning': 'Deep Learning',
    'data analysis': 'Data Analysis', 'data science': 'Data Science',
    'system design': 'System Design', 'api design': 'API Design',
    'react native': 'React Native', 'flutter': 'Flutter',
    'tailwind': 'Tailwind', 'bootstrap': 'Bootstrap',
    'figma': 'Figma', 'jira': 'Jira'
  };

  if (specialCases[skill.toLowerCase()]) return specialCases[skill.toLowerCase()];
  return skill.replace(/\b\w/g, c => c.toUpperCase()).replace('.Js', '.js');
}

function extractEducation(sectionLines, allLines) {
  const entries = [];
  let current = null;

  // Use section lines if available, otherwise scan all lines for education content
  const lines = sectionLines.length > 0 ? sectionLines : [];

  for (const line of lines) {
    const degreeMatch = line.match(/\b(bachelor|master|ph\.?d|associate|diploma|b\.?s\.?|m\.?s\.?|b\.?a\.?|m\.?a\.?|b\.?tech|m\.?tech|mba|b\.?e\.?|m\.?e\.?|b\.?sc|m\.?sc|b\.?com|m\.?com|bca|mca|bachelor'?s?|master'?s?)\b/i);
    const institutionMatch = /\b(university|college|institute|school|academy|iit|nit|iiit|bits|vit|srm)\b/i.test(line);
    const yearMatch = line.match(/\b(19|20)\d{2}\b/);

    if (degreeMatch && institutionMatch) {
      // Degree and institution on the same line
      if (current) entries.push(current);
      current = {
        degree: line,
        institution: line,
        year: yearMatch ? yearMatch[0] : ''
      };
    } else if (degreeMatch) {
      if (current) entries.push(current);
      current = { degree: line, institution: '', year: '' };
      if (yearMatch) current.year = yearMatch[0];
    } else if (current) {
      if (institutionMatch) {
        current.institution = line;
      }
      if (yearMatch && !current.year) {
        current.year = yearMatch[0];
      }
      // Check for GPA/CGPA
      const gpaMatch = line.match(/\b(?:gpa|cgpa|grade)[:\s]*(\d+\.?\d*)/i);
      if (gpaMatch) {
        current.gpa = gpaMatch[1];
      }
    }
  }
  if (current) entries.push(current);

  // If no entries found from sections, try to find education info from all lines
  if (entries.length === 0 && allLines) {
    let inEduSection = false;
    current = null;
    for (const line of allLines) {
      const cleaned = line.replace(/^[\s\-•▪▸*#→►|:0-9.]+\s*/, '').trim();
      if (SECTION_HEADERS.education.test(cleaned) && cleaned.length < 60) {
        inEduSection = true;
        continue;
      }
      // Stop at next section
      if (inEduSection) {
        for (const [sec, pat] of Object.entries(SECTION_HEADERS)) {
          if (sec !== 'education' && pat.test(cleaned) && cleaned.length < 60) {
            inEduSection = false;
            break;
          }
        }
      }
      if (!inEduSection) continue;

      const degreeMatch = line.match(/\b(bachelor|master|ph\.?d|associate|diploma|b\.?s\.?|m\.?s\.?|b\.?a\.?|m\.?a\.?|b\.?tech|m\.?tech|mba|b\.?e\.?|m\.?e\.?|b\.?sc|m\.?sc|b\.?com|m\.?com|bca|mca|bachelor'?s?|master'?s?)\b/i);
      const institutionMatch = /\b(university|college|institute|school|academy|iit|nit|iiit|bits|vit|srm)\b/i.test(line);
      const yearMatch = line.match(/\b(19|20)\d{2}\b/);

      if (degreeMatch || institutionMatch) {
        if (degreeMatch) {
          if (current) entries.push(current);
          current = { degree: line, institution: institutionMatch ? line : '', year: yearMatch ? yearMatch[0] : '' };
        } else if (current && institutionMatch) {
          current.institution = line;
          if (yearMatch && !current.year) current.year = yearMatch[0];
        } else if (institutionMatch) {
          if (current) entries.push(current);
          current = { degree: '', institution: line, year: yearMatch ? yearMatch[0] : '' };
        }
      } else if (current && yearMatch && !current.year) {
        current.year = yearMatch[0];
      }
    }
    if (current) entries.push(current);
  }

  return entries;
}

function extractExperience(sectionLines, allLines) {
  const entries = [];
  let current = null;
  let bullets = [];

  // Use section lines if available, otherwise scan all lines
  const lines = sectionLines.length > 0 ? sectionLines : [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Pattern 1: "Title at Company" or "Title - Company" or "Title | Company"
    const titleMatch = line.match(/^(.+?)\s+(?:at|@|[-–—|])\s+(.+)$/i);
    // Pattern 2: Date range on a line (indicates new entry boundary)
    const dateMatch = line.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2}|Present|Current|Now|Ongoing)/i);

    if (titleMatch && !line.startsWith('-') && !line.startsWith('•')) {
      if (current) {
        current.bullets = [...bullets];
        entries.push(current);
        bullets = [];
      }
      current = {
        title: titleMatch[1].trim(),
        company: titleMatch[2].trim(),
        dates: '',
        bullets: []
      };
      // Check if date is in same line
      if (dateMatch) current.dates = dateMatch[0];
    } else if (!current && !(/^[-•▪▸*]\s/.test(line)) && line.length < 80 && line.length > 5) {
      // Pattern 3: Title on one line, company on next (no separator)
      // Check if this could be a job title (not a bullet, not too long)
      const looksLikeTitle = /\b(engineer|developer|manager|analyst|designer|architect|lead|director|intern|consultant|specialist|coordinator|associate|scientist|administrator)\b/i.test(line);
      const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
      const nextHasCompany = nextLine && !nextLine.startsWith('-') && !nextLine.startsWith('•') && nextLine.length < 80;

      if (looksLikeTitle) {
        if (current) {
          current.bullets = [...bullets];
          entries.push(current);
          bullets = [];
        }
        current = {
          title: line.trim(),
          company: '',
          dates: '',
          bullets: []
        };
        if (dateMatch) current.dates = dateMatch[0];
      } else if (dateMatch && current) {
        current.dates = dateMatch[0];
      }
    } else if (dateMatch && current && !current.dates) {
      current.dates = dateMatch[0];
    } else if (current && !current.company && !(/^[-•▪▸*]\s/.test(line)) && line.length < 80 && line.length > 2 && !dateMatch) {
      // This line might be the company name (follows a title, not a bullet)
      const looksLikeCompany = !/^[-•▪▸*]\s/.test(line) && !dateMatch;
      if (looksLikeCompany && !current.company) {
        current.company = line.trim();
      }
    } else if (/^[-•▪▸*]\s/.test(line) && current) {
      bullets.push(line.replace(/^[-•▪▸*]\s*/, ''));
    } else if (current && line.length > 20 && !dateMatch) {
      // Continuation text that looks like a description
      bullets.push(line);
    }
  }

  if (current) {
    current.bullets = [...bullets];
    entries.push(current);
  }

  // If no entries found from sections, try full-text scan
  if (entries.length === 0 && allLines) {
    let inExpSection = false;
    current = null;
    bullets = [];
    for (const line of allLines) {
      const cleaned = line.replace(/^[\s\-•▪▸*#→►|:0-9.]+\s*/, '').trim();
      if (SECTION_HEADERS.experience.test(cleaned) && cleaned.length < 60) {
        inExpSection = true;
        continue;
      }
      if (inExpSection) {
        for (const [sec, pat] of Object.entries(SECTION_HEADERS)) {
          if (sec !== 'experience' && pat.test(cleaned) && cleaned.length < 60) {
            inExpSection = false;
            break;
          }
        }
      }
      if (!inExpSection) continue;

      const titleMatch = line.match(/^(.+?)\s+(?:at|@|[-–—|])\s+(.+)$/i);
      const dateMatch = line.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2}|Present|Current|Now|Ongoing)/i);

      if (titleMatch && !line.startsWith('-') && !line.startsWith('•')) {
        if (current) {
          current.bullets = [...bullets];
          entries.push(current);
          bullets = [];
        }
        current = { title: titleMatch[1].trim(), company: titleMatch[2].trim(), dates: dateMatch ? dateMatch[0] : '', bullets: [] };
      } else if (dateMatch && current && !current.dates) {
        current.dates = dateMatch[0];
      } else if (/^[-•▪▸*]\s/.test(line) && current) {
        bullets.push(line.replace(/^[-•▪▸*]\s*/, ''));
      } else if (current && line.length > 20) {
        bullets.push(line);
      }
    }
    if (current) {
      current.bullets = [...bullets];
      entries.push(current);
    }
  }

  return entries;
}

function extractProjects(lines) {
  const projects = [];
  let current = null;

  for (const line of lines) {
    if (line.length < 60 && !/^[-•]/.test(line) && /[A-Z]/.test(line)) {
      if (current) projects.push(current);
      current = { name: line, description: '' };
    } else if (current) {
      current.description += (current.description ? ' ' : '') + line.replace(/^[-•▪▸*]\s*/, '');
    }
  }
  if (current) projects.push(current);
  return projects;
}

function extractCertificates(lines) {
  return lines
    .filter(l => l.length > 5)
    .map(l => l.replace(/^[-•▪▸*]\s*/, '').trim())
    .filter(Boolean);
}

function extractYearsOfExperience(text) {
  const match = text.match(/(\d+(?:\.\d+)?)\+?\s+years?/i);
  return match ? Number(match[1]) : null;
}

function detectSeniority(text, years) {
  for (const { level, pattern } of SENIORITY_PATTERNS) {
    if (pattern.test(text)) return level;
  }
  // Infer from years
  if (years !== null) {
    if (years <= 1) return 'junior';
    if (years <= 3) return 'mid';
    if (years <= 7) return 'senior';
    if (years <= 12) return 'staff';
    return 'principal';
  }
  return 'mid'; // default
}

function extractSummary(sections, lines) {
  if (sections.summary && sections.summary.length > 0) {
    return sections.summary.slice(0, 3).join(' ');
  }
  // Fallback: first few meaningful lines
  const meaningful = lines.filter(l =>
    l.length > 30 &&
    !/@/.test(l) &&
    !/^\+?\d/.test(l) &&
    !/^http/i.test(l) &&
    !/^(education|experience|skills|projects|certificates)/i.test(l)
  );
  return meaningful.slice(0, 2).join(' ') || 'Resume uploaded — review parsed data.';
}

async function extractPdfText(buffer) {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const standardFontDataUrl = pathToFileURL(
    path.join(ROOT, 'node_modules', 'pdfjs-dist', 'standard_fonts')
  ).href + '/';

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    standardFontDataUrl
  });
  const pdf = await loadingTask.promise;
  const pages = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();

    // Better PDF text extraction: group items by Y position into lines
    const items = content.items.filter(item => item.str.trim());
    if (items.length === 0) continue;

    // Sort by Y (descending = top to bottom) then X (ascending = left to right)
    items.sort((a, b) => {
      const yDiff = b.transform[5] - a.transform[5];
      if (Math.abs(yDiff) > 3) return yDiff; // different line
      return a.transform[4] - b.transform[4]; // same line, sort by X
    });

    // Group into lines by Y proximity
    const lineGroups = [];
    let currentLine = [items[0]];

    for (let j = 1; j < items.length; j++) {
      const prevY = currentLine[0].transform[5];
      const currY = items[j].transform[5];
      if (Math.abs(prevY - currY) < 3) {
        currentLine.push(items[j]);
      } else {
        lineGroups.push(currentLine);
        currentLine = [items[j]];
      }
    }
    lineGroups.push(currentLine);

    // Convert line groups to strings
    const pageLines = lineGroups.map(group => {
      group.sort((a, b) => a.transform[4] - b.transform[4]);
      return group.map(item => item.str).join(' ').trim();
    });

    pages.push(pageLines.join('\n'));
  }

  return pages.join('\n').trim();
}

async function resolveResumeText(body) {
  if (body && typeof body.resumeText === 'string' && body.resumeText.trim()) {
    return body.resumeText;
  }

  if (body && body.resumeFile && typeof body.resumeFile.base64 === 'string') {
    const buffer = Buffer.from(body.resumeFile.base64, 'base64');
    const name = (body.resumeFile.name || '').toLowerCase();
    const type = (body.resumeFile.type || '').toLowerCase();

    if (type === 'application/pdf' || name.endsWith('.pdf')) {
      return await extractPdfText(buffer);
    }

    return buffer.toString('utf8');
  }

  return '';
}

module.exports = {
  parseResume,
  extractPdfText,
  resolveResumeText,
  findSkills,
  formatSkill,
  SKILL_BANK,
  SKILL_SYNONYMS
};
