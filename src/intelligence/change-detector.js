/**
 * Change Detection Engine.
 * Tracks job lifecycle events: new, removed, updated.
 * Generates diffs for field-level changes.
 */

const db = require('./db');

const EVENT_TYPES = {
  NEW_JOB: 'NEW_JOB',
  REMOVED_JOB: 'REMOVED_JOB',
  UPDATED_JOB: 'UPDATED_JOB',
  SALARY_CHANGED: 'SALARY_CHANGED',
  LOCATION_CHANGED: 'LOCATION_CHANGED',
  TITLE_CHANGED: 'TITLE_CHANGED'
};

/**
 * Process a batch of newly fetched jobs for a company and detect changes.
 * @param {string} companyId - Company ID
 * @param {Array} fetchedJobs - Newly fetched normalized jobs
 * @returns {Object} { newJobs, updatedJobs, removedJobs, events }
 */
function detectChanges(companyId, fetchedJobs) {
  const results = {
    newJobs: [],
    updatedJobs: [],
    removedJobs: [],
    events: []
  };

  const fetchedSourceIds = new Set();

  // Process each fetched job
  for (const job of fetchedJobs) {
    if (job.sourceId) fetchedSourceIds.add(job.sourceId);

    const upsertResult = db.jobs.upsert({
      ...job,
      companyId
    });

    if (upsertResult.isNew) {
      // New job discovered
      results.newJobs.push(job);
      const eventId = db.events.insert({
        jobId: upsertResult.id,
        companyId,
        eventType: EVENT_TYPES.NEW_JOB,
        snapshot: { title: job.title, company: job.company, location: job.location, salary: { min: job.salaryMin, max: job.salaryMax } }
      });
      results.events.push({ id: eventId, type: EVENT_TYPES.NEW_JOB, jobId: upsertResult.id });
    } else {
      // Existing job — check for updates
      const existingHash = upsertResult.previousHash;
      if (existingHash && job.contentHash && existingHash !== job.contentHash) {
        // Content changed — generate diff
        const existing = db.jobs.findById(upsertResult.id);
        const changes = generateDiff(existing, job);

        if (changes.length > 0) {
          results.updatedJobs.push({ id: upsertResult.id, changes });

          // Create specific events for important changes
          for (const change of changes) {
            const eventType = getEventTypeForField(change.field);
            if (eventType) {
              db.events.insert({
                jobId: upsertResult.id,
                companyId,
                eventType,
                diff: change
              });
              results.events.push({ type: eventType, jobId: upsertResult.id, change });
            }
          }

          // General update event
          db.events.insert({
            jobId: upsertResult.id,
            companyId,
            eventType: EVENT_TYPES.UPDATED_JOB,
            diff: { changes }
          });
        }
      }
    }
  }

  // Detect removed jobs (were active but not in fetched set)
  if (fetchedSourceIds.size > 0) {
    const removedCount = db.jobs.markInactive(companyId, [...fetchedSourceIds]);
    if (removedCount > 0) {
      results.removedJobs = removedCount;

      // We don't know which specific jobs were removed without querying, 
      // but we record the event at the company level
      db.events.insert({
        companyId,
        eventType: EVENT_TYPES.REMOVED_JOB,
        diff: { count: removedCount },
        snapshot: { activeSourceIds: [...fetchedSourceIds].slice(0, 10) }
      });
      results.events.push({ type: EVENT_TYPES.REMOVED_JOB, count: removedCount });
    }
  }

  return results;
}

/**
 * Generate field-level diff between existing and new job data.
 */
function generateDiff(existing, updated) {
  const changes = [];
  const fieldsToTrack = [
    { field: 'title', label: 'Title' },
    { field: 'location', label: 'Location' },
    { field: 'salaryMin', label: 'Minimum Salary' },
    { field: 'salaryMax', label: 'Maximum Salary' },
    { field: 'department', label: 'Department' },
    { field: 'employmentType', label: 'Employment Type' },
    { field: 'remote', label: 'Remote Status' }
  ];

  for (const { field, label } of fieldsToTrack) {
    const oldVal = existing?.[field];
    const newVal = updated?.[field];

    // Skip if both are falsy
    if (!oldVal && !newVal) continue;

    // Check for meaningful change
    if (String(oldVal) !== String(newVal)) {
      changes.push({
        field,
        label,
        oldValue: oldVal,
        newValue: newVal
      });
    }
  }

  return changes;
}

function getEventTypeForField(field) {
  const map = {
    'salaryMin': EVENT_TYPES.SALARY_CHANGED,
    'salaryMax': EVENT_TYPES.SALARY_CHANGED,
    'location': EVENT_TYPES.LOCATION_CHANGED,
    'title': EVENT_TYPES.TITLE_CHANGED
  };
  return map[field] || null;
}

/**
 * Get recent events for the discovery feed.
 */
function getRecentEvents(options = {}) {
  return db.events.list(options);
}

/**
 * Get event summary counts by type.
 */
function getEventSummary(sinceDays = 7) {
  const since = new Date();
  since.setDate(since.getDate() - sinceDays);
  return db.events.countByType(since.toISOString());
}

module.exports = {
  detectChanges,
  generateDiff,
  getRecentEvents,
  getEventSummary,
  EVENT_TYPES
};
