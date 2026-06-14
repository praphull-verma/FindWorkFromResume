/**
 * Draft version history management.
 */

const store = require('../storage/store');

async function getVersionHistory(draftId) {
  const drafts = await store.get('drafts');
  const draft = drafts.find(d => d.id === draftId);
  if (!draft) return null;

  return {
    draftId: draft.id,
    currentVersion: draft.version || 1,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
    jobTitle: draft.jobTitle,
    jobCompany: draft.jobCompany
  };
}

async function listDrafts(filters = {}) {
  let drafts = await store.get('drafts');

  if (filters.jobId) {
    drafts = drafts.filter(d => d.jobId === filters.jobId);
  }
  if (filters.status) {
    drafts = drafts.filter(d => d.status === filters.status);
  }
  if (filters.limit) {
    drafts = drafts.slice(0, Number(filters.limit));
  }

  return drafts;
}

module.exports = { getVersionHistory, listDrafts };
