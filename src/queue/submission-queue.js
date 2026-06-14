/**
 * Submission queue with retries, backoff, failure handling, and idempotency.
 */

const store = require('../storage/store');
const { submitApplication } = require('../automation/engine');
const audit = require('../logging/audit-log');

const STATES = {
  QUEUED: 'queued',
  SUBMITTING: 'submitting',
  SUBMITTED: 'submitted',
  FAILED: 'failed',
  PAUSED: 'paused',
  CANCELLED: 'cancelled'
};

let processing = false;

/**
 * Add an application to the submission queue.
 */
async function enqueue(applicationId, payload) {
  // Idempotency check
  const history = await store.get('submissionHistory');
  const alreadySubmitted = history.find(h =>
    h.applicationId === applicationId && h.status === STATES.SUBMITTED
  );
  if (alreadySubmitted) {
    return { queued: false, reason: 'Already submitted', existingSubmission: alreadySubmitted };
  }

  const queueItem = {
    id: store.generateId('sub'),
    applicationId,
    status: STATES.QUEUED,
    payload,
    attempts: 0,
    maxRetries: 3,
    createdAt: new Date().toISOString(),
    lastAttempt: null,
    result: null,
    error: null,
    screenshot: null
  };

  await store.append('submissionHistory', queueItem);
  await audit.log(audit.ACTIONS.QUEUE_ADD, 'queue', { applicationId, queueId: queueItem.id });

  return { queued: true, queueItem };
}

/**
 * Process the next item in the queue.
 */
async function processNext() {
  if (processing) return { busy: true };
  processing = true;

  try {
    const history = await store.get('submissionHistory');
    const next = history.find(h => h.status === STATES.QUEUED);

    if (!next) {
      return { empty: true };
    }

    next.status = STATES.SUBMITTING;
    next.attempts += 1;
    next.lastAttempt = new Date().toISOString();
    await store.set('submissionHistory', history);

    await audit.log(audit.ACTIONS.QUEUE_PROCESS, 'queue', {
      queueId: next.id,
      attempt: next.attempts
    });

    try {
      const result = await submitApplication(next.payload);

      if (result.submitted) {
        next.status = STATES.SUBMITTED;
        next.result = result;
        next.screenshot = result.screenshot || null;

        // Update application status
        await store.update('applications', next.applicationId, {
          status: 'Submitted',
          submittedAt: new Date().toISOString(),
          portalResult: result
        });

        await audit.log(audit.ACTIONS.SUBMIT, 'queue', {
          queueId: next.id,
          applicationId: next.applicationId,
          finalUrl: result.finalUrl
        });
      } else if (result.paused) {
        next.status = STATES.PAUSED;
        next.result = result;
        next.screenshot = result.screenshot || null;
        next.error = result.pauseReason;

        await audit.log(audit.ACTIONS.MANUAL_STEP, 'queue', {
          queueId: next.id,
          reason: result.pauseReason,
          type: result.pauseType
        });
      } else {
        throw new Error(result.error || result.message || 'Submission did not complete');
      }

    } catch (err) {
      next.error = err.message;

      if (next.attempts < next.maxRetries) {
        // Schedule retry with exponential backoff
        const backoffMs = Math.pow(2, next.attempts) * 5000; // 10s, 20s, 40s
        next.status = STATES.QUEUED;
        next.nextRetry = new Date(Date.now() + backoffMs).toISOString();

        await audit.log(audit.ACTIONS.RETRY, 'queue', {
          queueId: next.id,
          attempt: next.attempts,
          nextRetry: next.nextRetry,
          error: err.message
        });
      } else {
        next.status = STATES.FAILED;

        await audit.log(audit.ACTIONS.FAIL, 'queue', {
          queueId: next.id,
          attempts: next.attempts,
          error: err.message
        });
      }
    }

    await store.set('submissionHistory', history);
    return { processed: next };

  } finally {
    processing = false;
  }
}

/**
 * Get queue status overview.
 */
async function getQueueStatus() {
  const history = await store.get('submissionHistory');
  return {
    total: history.length,
    queued: history.filter(h => h.status === STATES.QUEUED).length,
    submitting: history.filter(h => h.status === STATES.SUBMITTING).length,
    submitted: history.filter(h => h.status === STATES.SUBMITTED).length,
    failed: history.filter(h => h.status === STATES.FAILED).length,
    paused: history.filter(h => h.status === STATES.PAUSED).length,
    items: history.slice(0, 50) // Return last 50
  };
}

/**
 * Cancel a queued submission.
 */
async function cancelSubmission(queueId) {
  return store.update('submissionHistory', queueId, {
    status: STATES.CANCELLED,
    error: 'Cancelled by user'
  });
}

/**
 * Retry a failed or paused submission.
 */
async function retrySubmission(queueId) {
  const item = await store.findById('submissionHistory', queueId);
  if (!item) return null;

  return store.update('submissionHistory', queueId, {
    status: STATES.QUEUED,
    error: null,
    attempts: 0
  });
}

module.exports = { enqueue, processNext, getQueueStatus, cancelSubmission, retrySubmission, STATES };
