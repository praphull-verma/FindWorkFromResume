/**
 * Cross-source job deduplication.
 * Deduplicates by URL, sourceId, and title+company fuzzy match.
 */

function deduplicateJobs(jobs) {
  const seen = new Map(); // key -> job (keep the richest record)

  for (const job of jobs) {
    const keys = getDeduplicationKeys(job);
    let isDuplicate = false;

    for (const key of keys) {
      if (seen.has(key)) {
        // Merge: keep the richer record
        const existing = seen.get(key);
        mergeJob(existing, job);
        isDuplicate = true;
        break;
      }
    }

    if (!isDuplicate) {
      // Store under all keys
      for (const key of keys) {
        seen.set(key, job);
      }
    }
  }

  // Extract unique jobs
  const uniqueJobs = new Map();
  for (const job of seen.values()) {
    if (!uniqueJobs.has(job.id)) {
      uniqueJobs.set(job.id, job);
    }
  }

  return [...uniqueJobs.values()];
}

function getDeduplicationKeys(job) {
  const keys = [];

  // By URL
  if (job.url) {
    keys.push(`url:${normalizeUrl(job.url)}`);
  }
  if (job.applicationUrl && job.applicationUrl !== job.url) {
    keys.push(`url:${normalizeUrl(job.applicationUrl)}`);
  }

  // By sourceId
  if (job.sourceId) {
    keys.push(`sid:${job.sourceId}`);
  }

  // By title+company fuzzy
  if (job.title && job.company) {
    keys.push(`tc:${fuzzyKey(job.title)}|${fuzzyKey(job.company)}`);
  }

  return keys;
}

function normalizeUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname}`.toLowerCase().replace(/\/+$/, '');
  } catch {
    return url.toLowerCase();
  }
}

function fuzzyKey(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 40);
}

function mergeJob(target, source) {
  // Keep the richer description
  if ((!target.description || target.description.length < 50) && source.description) {
    target.description = source.description;
  }

  // Merge skills
  if (source.requiredSkills && source.requiredSkills.length > 0) {
    const existing = new Set((target.requiredSkills || []).map(s => s.toLowerCase()));
    for (const skill of source.requiredSkills) {
      if (!existing.has(skill.toLowerCase())) {
        target.requiredSkills.push(skill);
      }
    }
  }

  // Keep salary if missing
  if (!target.salary && source.salary) {
    target.salary = source.salary;
  }

  // Keep applicationUrl if missing
  if (!target.applicationUrl && source.applicationUrl) {
    target.applicationUrl = source.applicationUrl;
  }

  // Track all sources
  if (!target.sources) target.sources = [target.source];
  if (!target.sources.includes(source.source)) {
    target.sources.push(source.source);
  }
}

module.exports = { deduplicateJobs };
