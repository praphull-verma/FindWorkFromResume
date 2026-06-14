/**
 * Multi-factor weighted job scoring.
 * Total: 100 points max.
 *   Skill match:    0-35
 *   Title match:    0-20
 *   Location match: 0-15
 *   Seniority:      0-10
 *   Recency:        0-10
 *   Preference:     0-10
 */

function scoreJob(job, profile) {
  const breakdown = {};

  breakdown.skillMatch = scoreSkillMatch(job, profile);
  breakdown.titleMatch = scoreTitleMatch(job, profile);
  breakdown.locationMatch = scoreLocationMatch(job, profile);
  breakdown.seniorityMatch = scoreSeniorityMatch(job, profile);
  breakdown.recency = scoreRecency(job);
  breakdown.preferenceMatch = scorePreferenceMatch(job, profile);

  const total = Math.round(
    breakdown.skillMatch.score +
    breakdown.titleMatch.score +
    breakdown.locationMatch.score +
    breakdown.seniorityMatch.score +
    breakdown.recency.score +
    breakdown.preferenceMatch.score
  );

  const matchedSkills = breakdown.skillMatch.matched;
  const missingSkills = breakdown.skillMatch.missing;

  return {
    ...job,
    score: clamp(total, 0, 100),
    matchedSkills,
    missingSkills,
    confidence: computeConfidence(breakdown),
    breakdown
  };
}

function scoreJobs(jobs, profile) {
  return jobs
    .map(job => scoreJob(job, profile))
    .sort((a, b) => b.score - a.score);
}

function scoreSkillMatch(job, profile) {
  const candidateSkills = new Set(
    (profile.skills || []).map(s => s.toLowerCase())
  );
  const technologies = new Set(
    (profile.technologies || []).map(s => s.toLowerCase())
  );

  const allCandidate = new Set([...candidateSkills, ...technologies]);
  const jobSkills = (job.requiredSkills || job.skills || []).map(s => s.toLowerCase());

  if (jobSkills.length === 0) {
    return { score: 15, matched: [], missing: [], ratio: 0 };
  }

  const matched = jobSkills.filter(s => allCandidate.has(s));
  const missing = jobSkills.filter(s => !allCandidate.has(s));
  const ratio = matched.length / jobSkills.length;

  return {
    score: Math.round(ratio * 35),
    matched: matched.map(formatSkillDisplay),
    missing: missing.map(formatSkillDisplay),
    ratio: Math.round(ratio * 100) / 100
  };
}

function scoreTitleMatch(job, profile) {
  const targetRoles = (profile.targetRoles || []).map(r => r.toLowerCase());
  const jobTitle = (job.title || '').toLowerCase();

  if (targetRoles.length === 0) {
    return { score: 8, match: 'none' };
  }

  for (const role of targetRoles) {
    if (jobTitle === role) return { score: 20, match: 'exact' };
    if (jobTitle.includes(role) || role.includes(jobTitle)) return { score: 18, match: 'contains' };
  }

  // Word overlap
  const roleWords = targetRoles.flatMap(r => r.split(/\s+/).filter(w => w.length > 2));
  const titleWords = jobTitle.split(/\s+/).filter(w => w.length > 2);
  const overlap = roleWords.filter(w => titleWords.includes(w));

  if (overlap.length > 0) {
    const ratio = overlap.length / Math.max(roleWords.length, 1);
    return { score: Math.round(ratio * 16), match: 'partial', overlap };
  }

  return { score: 3, match: 'none' };
}

function scoreLocationMatch(job, profile) {
  const targetLocations = (profile.targetLocations || []).map(l => l.toLowerCase());
  const workMode = (profile.workMode || 'any').toLowerCase();
  const jobLocation = (job.location || '').toLowerCase();
  const isRemote = job.remote;
  const isHybrid = job.hybrid;

  // If user wants remote and job is remote
  if ((workMode === 'remote' || targetLocations.includes('remote')) && isRemote) {
    return { score: 15, match: 'remote-exact' };
  }

  // If user specified any and job is remote
  if (workMode === 'any' && isRemote) {
    return { score: 13, match: 'remote-any' };
  }

  // Location string match
  for (const loc of targetLocations) {
    if (loc === 'remote') continue;
    if (jobLocation.includes(loc)) return { score: 15, match: 'location-exact' };
    const tokens = loc.split(/[\s,/|]+/).filter(Boolean);
    if (tokens.some(t => jobLocation.includes(t))) return { score: 12, match: 'location-partial' };
  }

  // Hybrid preference
  if (workMode === 'hybrid' && isHybrid) {
    return { score: 13, match: 'hybrid-exact' };
  }

  if (targetLocations.length === 0 && workMode === 'any') {
    return { score: 8, match: 'no-preference' };
  }

  return { score: 3, match: 'mismatch' };
}

function scoreSeniorityMatch(job, profile) {
  const candidateSeniority = profile.seniority || 'mid';
  const candidateYears = profile.experienceYears || profile.experience || 0;
  const title = (job.title || '').toLowerCase();

  const jobSeniority = inferJobSeniority(title);

  if (candidateSeniority === jobSeniority) {
    return { score: 10, match: 'exact', jobLevel: jobSeniority };
  }

  const levels = ['intern', 'junior', 'mid', 'senior', 'staff', 'principal', 'director', 'vp', 'c-level'];
  const candidateIdx = levels.indexOf(candidateSeniority);
  const jobIdx = levels.indexOf(jobSeniority);
  const diff = Math.abs(candidateIdx - jobIdx);

  if (diff <= 1) return { score: 7, match: 'close', jobLevel: jobSeniority };
  if (diff <= 2) return { score: 4, match: 'stretch', jobLevel: jobSeniority };
  return { score: 2, match: 'mismatch', jobLevel: jobSeniority };
}

function inferJobSeniority(title) {
  if (/\bintern\b/i.test(title)) return 'intern';
  if (/\bjunior\b|\bentry\b|\bassociate\b|\bjr\b/i.test(title)) return 'junior';
  if (/\bsenior\b|\bsr\b|\blead\b/i.test(title)) return 'senior';
  if (/\bstaff\b/i.test(title)) return 'staff';
  if (/\bprincipal\b/i.test(title)) return 'principal';
  if (/\bdirector\b/i.test(title)) return 'director';
  if (/\bvp\b|\bvice\b/i.test(title)) return 'vp';
  if (/\bchief\b|\bcto\b|\bceo\b/i.test(title)) return 'c-level';
  return 'mid';
}

function scoreRecency(job) {
  const postedAt = new Date(job.postedAt || job.fetchedAt || Date.now());
  const now = new Date();
  const daysOld = (now - postedAt) / (1000 * 60 * 60 * 24);

  if (daysOld <= 1) return { score: 10, days: Math.round(daysOld) };
  if (daysOld <= 3) return { score: 9, days: Math.round(daysOld) };
  if (daysOld <= 7) return { score: 7, days: Math.round(daysOld) };
  if (daysOld <= 14) return { score: 5, days: Math.round(daysOld) };
  if (daysOld <= 30) return { score: 3, days: Math.round(daysOld) };
  return { score: 1, days: Math.round(daysOld) };
}

function scorePreferenceMatch(job, profile) {
  let score = 0;

  // Salary match
  if (job.salary && profile.salaryRange) {
    score += 3; // Has salary info (bonus)
  }

  // Industry match
  if (profile.industries && profile.industries.length > 0) {
    const desc = (job.description || '').toLowerCase();
    const match = profile.industries.some(ind => desc.includes(ind.toLowerCase()));
    if (match) score += 4;
  }

  // Technology preference match
  if (profile.technologies && profile.technologies.length > 0) {
    const jobText = ((job.title || '') + ' ' + (job.description || '')).toLowerCase();
    const techMatches = profile.technologies.filter(t => jobText.includes(t.toLowerCase()));
    if (techMatches.length > 0) {
      score += Math.min(3, techMatches.length);
    }
  }

  return { score: Math.min(10, score) };
}

function computeConfidence(breakdown) {
  // Confidence based on how much data we had to work with
  let conf = 50;
  if (breakdown.skillMatch.ratio > 0) conf += 15;
  if (breakdown.titleMatch.match !== 'none') conf += 15;
  if (breakdown.locationMatch.match !== 'mismatch') conf += 10;
  if (breakdown.recency.days < 14) conf += 10;
  return Math.min(100, conf);
}

function formatSkillDisplay(skill) {
  return skill.replace(/\b\w/g, c => c.toUpperCase()).replace('.Js', '.js');
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

module.exports = { scoreJob, scoreJobs, inferJobSeniority };
