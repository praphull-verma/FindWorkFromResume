/**
 * Draft generation module.
 * Creates application drafts by combining profile, job, and tailoring data.
 */

const { tailorForJob } = require('../resume/tailoring');
const store = require('../storage/store');

async function generateDraft(job, profile, options = {}) {
  const tailored = tailorForJob(profile, job);

  const draft = {
    id: store.generateId('draft'),
    jobId: job.id,
    applicationId: options.applicationId || null,
    version: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),

    // Generated content
    summary: tailored.tailoredSummary,
    bulletPoints: tailored.bulletRewrites,
    coverLetter: tailored.coverLetterDrafts,
    keywordSuggestions: tailored.keywordSuggestions,
    shortAnswers: tailored.shortAnswers,
    checklist: tailored.applicationChecklist,

    // Job context
    jobTitle: job.title,
    jobCompany: job.company,
    jobSource: job.source,

    // Quick access fields
    selectedCoverLetterStyle: 'conversational',

    // Status
    status: 'generated'
  };

  // Store draft
  await store.append('drafts', draft);

  return draft;
}

async function regenerateDraft(draftId, job, profile) {
  const existing = await store.findById('drafts', draftId);
  if (!existing) return null;

  const tailored = tailorForJob(profile, job);

  const updated = {
    ...existing,
    version: (existing.version || 1) + 1,
    updatedAt: new Date().toISOString(),
    summary: tailored.tailoredSummary,
    bulletPoints: tailored.bulletRewrites,
    coverLetter: tailored.coverLetterDrafts,
    keywordSuggestions: tailored.keywordSuggestions,
    shortAnswers: tailored.shortAnswers,
    checklist: tailored.applicationChecklist,
    status: 'regenerated'
  };

  await store.update('drafts', draftId, updated);
  return updated;
}

async function getDraft(draftId) {
  return store.findById('drafts', draftId);
}

async function getDraftsForJob(jobId) {
  const drafts = await store.get('drafts');
  return drafts.filter(d => d.jobId === jobId);
}

module.exports = { generateDraft, regenerateDraft, getDraft, getDraftsForJob };
