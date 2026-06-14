/**
 * Builds a normalized candidate profile from parsed resume + user preferences.
 */

function buildProfile(parsedResume, preferences = {}) {
  return {
    // From resume
    name: parsedResume.name || preferences.name || 'Unknown',
    email: parsedResume.email || preferences.email || '',
    phone: parsedResume.phone || preferences.phone || '',
    location: parsedResume.location || preferences.location || '',
    summary: parsedResume.summary || '',
    skills: parsedResume.skills || [],
    education: parsedResume.education || [],
    experienceEntries: parsedResume.experienceEntries || [],
    projects: parsedResume.projects || [],
    certificates: parsedResume.certificates || [],
    links: parsedResume.links || [],
    seniority: parsedResume.seniority || 'mid',
    experienceYears: parsedResume.experienceYears || preferences.experience || 0,

    // From preferences
    targetRoles: normalizeList(preferences.targetRole || preferences.targetRoles),
    targetLocations: normalizeList(preferences.targetLocations || preferences.location),
    workMode: preferences.workMode || 'any', // remote, hybrid, onsite, any
    salaryRange: preferences.salaryRange || '',
    noticePeriod: preferences.noticePeriod || '',
    visaPreference: preferences.visaPreference || '',
    technologies: normalizeList(preferences.technologies || preferences.desiredSkills),
    industries: normalizeList(preferences.industries),

    // Metadata
    lastUpdated: new Date().toISOString(),
    resumeTextLength: parsedResume.rawLength || 0,
    sectionsDetected: parsedResume.sectionsDetected || []
  };
}

function normalizeList(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input.filter(Boolean).map(s => s.trim());
  return String(input).split(',').map(s => s.trim()).filter(Boolean);
}

function getProfileStrength(profile) {
  let score = 0;
  const missing = [];

  if (profile.name && profile.name !== 'Unknown' && profile.name !== 'Unknown candidate') score += 10;
  else missing.push('name');

  if (profile.email) score += 10;
  else missing.push('email');

  if (profile.phone) score += 5;
  else missing.push('phone');

  if (profile.skills.length >= 5) score += 15;
  else if (profile.skills.length > 0) score += 8;
  else missing.push('skills');

  if (profile.experienceEntries.length > 0) score += 15;
  else missing.push('work experience');

  if (profile.education.length > 0) score += 10;
  else missing.push('education');

  if (profile.summary && profile.summary.length > 30) score += 10;
  else missing.push('summary');

  if (profile.targetRoles.length > 0) score += 10;
  else missing.push('target roles');

  if (profile.targetLocations.length > 0 || profile.workMode !== 'any') score += 5;

  if (profile.links.length > 0) score += 5;
  else missing.push('links (LinkedIn, GitHub)');

  if (profile.projects.length > 0) score += 5;
  else missing.push('projects');

  return {
    score: Math.min(100, score),
    missing,
    level: score >= 80 ? 'strong' : score >= 50 ? 'moderate' : 'needs work'
  };
}

module.exports = { buildProfile, getProfileStrength, normalizeList };
