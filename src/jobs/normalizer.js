/**
 * Normalize raw job data from various sources into a consistent schema.
 */

const store = require('../storage/store');

function normalizeJob(rawJob) {
  return {
    id: rawJob.id || store.generateId('job'),
    source: rawJob.source || 'unknown',
    sourceId: rawJob.sourceId || '',
    title: cleanText(rawJob.title || ''),
    company: cleanText(rawJob.company || 'Unknown Company'),
    location: cleanText(rawJob.location || ''),
    remote: Boolean(rawJob.remote || /remote/i.test(rawJob.location || '')),
    hybrid: Boolean(rawJob.hybrid || /hybrid/i.test(rawJob.location || '')),
    salary: rawJob.salary || '',
    url: rawJob.url || '',
    applicationUrl: rawJob.applicationUrl || rawJob.url || '',
    requiredSkills: normalizeSkills(rawJob.requiredSkills || rawJob.skills || rawJob.tags || []),
    preferredSkills: normalizeSkills(rawJob.preferredSkills || []),
    description: cleanText(rawJob.description || ''),
    postedAt: normalizeDate(rawJob.postedAt || rawJob.pubDate || rawJob.created_at),
    applicationMethod: rawJob.applicationMethod || (rawJob.applicationUrl ? 'url' : 'manual'),
    departments: rawJob.departments || [],
    category: rawJob.category || '',
    commitment: rawJob.commitment || '',
    atsType: rawJob.atsType || '',
    fetchedAt: new Date().toISOString()
  };
}

function normalizeJobs(rawJobs) {
  return rawJobs
    .map(normalizeJob)
    .filter(j => j.title && j.title.length > 2); // Filter out empty titles
}

function cleanText(text) {
  if (!text) return '';
  return text
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, '&')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSkills(skills) {
  if (!Array.isArray(skills)) {
    if (typeof skills === 'string') {
      return skills.split(',').map(s => s.trim()).filter(Boolean);
    }
    return [];
  }
  return skills
    .map(s => (typeof s === 'string' ? s : (s.name || '')).trim())
    .filter(Boolean);
}

function normalizeDate(date) {
  if (!date) return new Date().toISOString();
  try {
    const d = new Date(date);
    if (isNaN(d.getTime())) return new Date().toISOString();
    return d.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

module.exports = { normalizeJob, normalizeJobs, cleanText, normalizeSkills };
