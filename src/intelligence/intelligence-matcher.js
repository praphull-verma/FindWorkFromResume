/**
 * Intelligence Matcher.
 * Enhanced matching engine that scores intelligence-discovered jobs
 * against user profiles with weighted multi-factor scoring.
 */

const db = require('./db');

// Default scoring weights (total: 100)
const DEFAULT_WEIGHTS = {
  skillMatch: 30,
  titleMatch: 20,
  locationMatch: 15,
  seniorityMatch: 10,
  salaryMatch: 10,
  recency: 10,
  companyPreference: 5
};

/**
 * Score a single job against a user profile.
 * @param {Object} job - Intelligence job object
 * @param {Object} profile - User profile
 * @param {Object} weights - Custom scoring weights
 * @returns {Object} Scored job with breakdown
 */
function scoreIntelligenceJob(job, profile, weights = DEFAULT_WEIGHTS) {
  const breakdown = {};

  breakdown.skillMatch = scoreSkillMatch(job, profile, weights.skillMatch);
  breakdown.titleMatch = scoreTitleMatch(job, profile, weights.titleMatch);
  breakdown.locationMatch = scoreLocationMatch(job, profile, weights.locationMatch);
  breakdown.seniorityMatch = scoreSeniorityMatch(job, profile, weights.seniorityMatch);
  breakdown.salaryMatch = scoreSalaryMatch(job, profile, weights.salaryMatch);
  breakdown.recency = scoreRecency(job, weights.recency);
  breakdown.companyPreference = scoreCompanyPreference(job, profile, weights.companyPreference);

  const total = Math.round(
    breakdown.skillMatch.score +
    breakdown.titleMatch.score +
    breakdown.locationMatch.score +
    breakdown.seniorityMatch.score +
    breakdown.salaryMatch.score +
    breakdown.recency.score +
    breakdown.companyPreference.score
  );

  const score = Math.max(0, Math.min(100, total));

  // Generate explanations
  const whyMatch = [];
  const whyNotMatch = [];
  const improvementSuggestions = [];

  if (breakdown.skillMatch.ratio >= 0.7) whyMatch.push(`Strong skill match: ${breakdown.skillMatch.matched.length} skills overlap`);
  else if (breakdown.skillMatch.ratio > 0) whyNotMatch.push(`Limited skill overlap: ${breakdown.skillMatch.matched.length} of ${breakdown.skillMatch.total} required skills`);

  if (breakdown.titleMatch.match === 'exact') whyMatch.push('Title matches your target role exactly');
  else if (breakdown.titleMatch.match === 'none') whyNotMatch.push('Title doesn\'t match your target roles');

  if (breakdown.locationMatch.match === 'remote-exact') whyMatch.push('Remote position — matches your preference');
  else if (breakdown.locationMatch.match === 'mismatch') whyNotMatch.push('Location doesn\'t match your preferences');

  if (breakdown.seniorityMatch.match === 'exact') whyMatch.push(`Seniority level (${job.experienceLevel || 'mid'}) matches`);
  else if (breakdown.seniorityMatch.match === 'mismatch') whyNotMatch.push(`Seniority mismatch: role is ${job.experienceLevel || 'unknown'} level`);

  if (breakdown.salaryMatch.match === 'in-range') whyMatch.push('Salary is within your expected range');
  else if (breakdown.salaryMatch.match === 'below') whyNotMatch.push('Salary may be below your expectation');

  if (breakdown.companyPreference.inWatchlist) whyMatch.push('Company is in your watchlist');

  // Improvement suggestions
  if (breakdown.skillMatch.missing.length > 0) {
    improvementSuggestions.push(`Learn: ${breakdown.skillMatch.missing.slice(0, 3).join(', ')}`);
  }
  if (breakdown.seniorityMatch.match === 'stretch') {
    improvementSuggestions.push('This role may require more experience — highlight leadership in your resume');
  }

  return {
    ...job,
    score,
    confidence: computeConfidence(breakdown),
    matchedSkills: breakdown.skillMatch.matched,
    missingSkills: breakdown.skillMatch.missing,
    whyMatch,
    whyNotMatch,
    improvementSuggestions,
    breakdown
  };
}

/**
 * Score and rank multiple jobs against a profile.
 */
function scoreIntelligenceJobs(jobs, profile, weights = DEFAULT_WEIGHTS) {
  return jobs
    .map(job => scoreIntelligenceJob(job, profile, weights))
    .sort((a, b) => b.score - a.score);
}

/**
 * Get matched jobs from the intelligence database.
 */
function getMatchedJobs(profile, options = {}) {
  const { limit = 100, minScore = 0 } = options;
  const jobs = db.jobs.list({ active: true, limit: 500 });
  const scored = scoreIntelligenceJobs(jobs, profile);
  return scored.filter(j => j.score >= minScore).slice(0, limit);
}

// ─── Scoring Functions ───────────────────────────────────────────────────────

function scoreSkillMatch(job, profile, maxScore) {
  const candidateSkills = new Set(
    [...(profile.skills || []), ...(profile.technologies || [])]
      .map(s => s.toLowerCase())
  );

  const jobSkills = (job.skills || []).map(s => s.toLowerCase());
  if (jobSkills.length === 0) return { score: maxScore * 0.4, matched: [], missing: [], ratio: 0, total: 0 };

  const matched = jobSkills.filter(s => candidateSkills.has(s));
  const missing = jobSkills.filter(s => !candidateSkills.has(s));
  const ratio = matched.length / jobSkills.length;

  return {
    score: Math.round(ratio * maxScore),
    matched: matched.map(formatSkill),
    missing: missing.map(formatSkill),
    ratio: Math.round(ratio * 100) / 100,
    total: jobSkills.length
  };
}

function scoreTitleMatch(job, profile, maxScore) {
  const targetRoles = (profile.targetRoles || []).map(r => r.toLowerCase());
  const jobTitle = (job.title || '').toLowerCase();

  if (targetRoles.length === 0) return { score: maxScore * 0.3, match: 'none' };

  for (const role of targetRoles) {
    if (jobTitle === role) return { score: maxScore, match: 'exact' };
    if (jobTitle.includes(role) || role.includes(jobTitle)) return { score: maxScore * 0.9, match: 'contains' };
  }

  const roleWords = targetRoles.flatMap(r => r.split(/\s+/).filter(w => w.length > 2));
  const titleWords = jobTitle.split(/\s+/).filter(w => w.length > 2);
  const overlap = roleWords.filter(w => titleWords.includes(w));

  if (overlap.length > 0) {
    const ratio = overlap.length / Math.max(roleWords.length, 1);
    return { score: Math.round(ratio * maxScore * 0.8), match: 'partial', overlap };
  }

  return { score: maxScore * 0.15, match: 'none' };
}

function scoreLocationMatch(job, profile, maxScore) {
  const targetLocations = (profile.targetLocations || []).map(l => l.toLowerCase());
  const workMode = (profile.workMode || 'any').toLowerCase();
  const jobLocation = (job.location || '').toLowerCase();

  if ((workMode === 'remote' || targetLocations.includes('remote')) && job.remote) {
    return { score: maxScore, match: 'remote-exact' };
  }

  if (workMode === 'any' && job.remote) {
    return { score: maxScore * 0.85, match: 'remote-any' };
  }

  for (const loc of targetLocations) {
    if (loc === 'remote') continue;
    if (jobLocation.includes(loc)) return { score: maxScore, match: 'location-exact' };
    const tokens = loc.split(/[\s,/|]+/).filter(Boolean);
    if (tokens.some(t => jobLocation.includes(t))) return { score: maxScore * 0.8, match: 'location-partial' };
  }

  if (workMode === 'hybrid' && job.hybrid) return { score: maxScore * 0.85, match: 'hybrid-exact' };

  if (targetLocations.length === 0 && workMode === 'any') {
    return { score: maxScore * 0.5, match: 'no-preference' };
  }

  return { score: maxScore * 0.2, match: 'mismatch' };
}

function scoreSeniorityMatch(job, profile, maxScore) {
  const candidateSeniority = profile.seniority || 'mid';
  const jobLevel = job.experienceLevel || 'mid';

  if (candidateSeniority === jobLevel) return { score: maxScore, match: 'exact' };

  const levels = ['intern', 'junior', 'mid', 'senior', 'staff', 'principal', 'director', 'vp', 'c-level'];
  const cIdx = levels.indexOf(candidateSeniority);
  const jIdx = levels.indexOf(jobLevel);
  const diff = Math.abs(cIdx - jIdx);

  if (diff <= 1) return { score: maxScore * 0.7, match: 'close' };
  if (diff <= 2) return { score: maxScore * 0.4, match: 'stretch' };
  return { score: maxScore * 0.15, match: 'mismatch' };
}

function scoreSalaryMatch(job, profile, maxScore) {
  if (!job.salaryMin && !job.salaryMax) return { score: maxScore * 0.3, match: 'no-data' };

  // Parse user salary range
  const userRange = parseSalaryRange(profile.salaryRange);
  if (!userRange) return { score: maxScore * 0.5, match: 'no-preference' };

  const jobMin = job.salaryMin || 0;
  const jobMax = job.salaryMax || jobMin;

  // Check overlap
  if (jobMax >= userRange.min && jobMin <= userRange.max) {
    return { score: maxScore, match: 'in-range' };
  }

  if (jobMax < userRange.min) {
    const gap = (userRange.min - jobMax) / userRange.min;
    if (gap < 0.1) return { score: maxScore * 0.7, match: 'close-below' };
    return { score: maxScore * 0.2, match: 'below' };
  }

  return { score: maxScore * 0.6, match: 'above' };
}

function scoreRecency(job, maxScore) {
  const postedAt = new Date(job.postedAt || job.fetchedAt || Date.now());
  const daysOld = (Date.now() - postedAt.getTime()) / (1000 * 60 * 60 * 24);

  if (daysOld <= 1) return { score: maxScore, days: Math.round(daysOld) };
  if (daysOld <= 3) return { score: maxScore * 0.9, days: Math.round(daysOld) };
  if (daysOld <= 7) return { score: maxScore * 0.7, days: Math.round(daysOld) };
  if (daysOld <= 14) return { score: maxScore * 0.5, days: Math.round(daysOld) };
  if (daysOld <= 30) return { score: maxScore * 0.3, days: Math.round(daysOld) };
  return { score: maxScore * 0.1, days: Math.round(daysOld) };
}

function scoreCompanyPreference(job, profile, maxScore) {
  // Check if company is in a watchlist
  const watchlistedCompanies = db.watchlists.getCompaniesInAnyWatchlist();
  const inWatchlist = job.companyId && watchlistedCompanies.includes(job.companyId);

  return {
    score: inWatchlist ? maxScore : 0,
    inWatchlist
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseSalaryRange(rangeStr) {
  if (!rangeStr) return null;
  const nums = rangeStr.match(/[\d,]+/g);
  if (!nums || nums.length < 1) return null;

  let values = nums.map(n => parseFloat(n.replace(/,/g, '')));
  // Handle 'k' notation
  if (values.some(v => v < 1000) && /k/i.test(rangeStr)) {
    values = values.map(v => v < 1000 ? v * 1000 : v);
  }

  return {
    min: Math.min(...values),
    max: values.length > 1 ? Math.max(...values) : Math.min(...values) * 1.2
  };
}

function computeConfidence(breakdown) {
  let conf = 40;
  if (breakdown.skillMatch.ratio > 0) conf += 15;
  if (breakdown.titleMatch.match !== 'none') conf += 15;
  if (breakdown.locationMatch.match !== 'mismatch') conf += 10;
  if (breakdown.salaryMatch.match !== 'no-data') conf += 10;
  if (breakdown.recency.days < 14) conf += 10;
  return Math.min(100, conf);
}

function formatSkill(skill) {
  return skill.replace(/\b\w/g, c => c.toUpperCase()).replace('.Js', '.js');
}

module.exports = {
  scoreIntelligenceJob,
  scoreIntelligenceJobs,
  getMatchedJobs,
  DEFAULT_WEIGHTS
};
