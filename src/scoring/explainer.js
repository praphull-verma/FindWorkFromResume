/**
 * Human-readable score explanations.
 * Generates reasons why a job was ranked highly or poorly.
 */

function explainScore(scoredJob) {
  const reasons = [];
  const warnings = [];
  const b = scoredJob.breakdown || {};

  // Skill match
  if (b.skillMatch) {
    if (b.skillMatch.ratio >= 0.8) {
      reasons.push(`Strong skill match: ${b.skillMatch.matched.length} of ${b.skillMatch.matched.length + b.skillMatch.missing.length} required skills found`);
    } else if (b.skillMatch.ratio >= 0.5) {
      reasons.push(`Moderate skill match: ${b.skillMatch.matched.length} of ${b.skillMatch.matched.length + b.skillMatch.missing.length} required skills`);
    } else if (b.skillMatch.ratio > 0) {
      warnings.push(`Low skill overlap: only ${b.skillMatch.matched.length} of ${b.skillMatch.matched.length + b.skillMatch.missing.length} required skills match`);
    }
    if (b.skillMatch.missing.length > 0) {
      warnings.push(`Missing: ${b.skillMatch.missing.slice(0, 4).join(', ')}`);
    }
  }

  // Title match
  if (b.titleMatch) {
    if (b.titleMatch.match === 'exact') {
      reasons.push('Title is an exact match for your target role');
    } else if (b.titleMatch.match === 'contains') {
      reasons.push('Title closely matches your target role');
    } else if (b.titleMatch.match === 'partial') {
      reasons.push('Title partially matches your target role');
    } else {
      warnings.push('Title does not match your target roles');
    }
  }

  // Location
  if (b.locationMatch) {
    if (b.locationMatch.match === 'remote-exact') {
      reasons.push('Remote position — matches your work mode preference');
    } else if (b.locationMatch.match === 'location-exact') {
      reasons.push('Location matches your preferred location');
    } else if (b.locationMatch.match === 'mismatch') {
      warnings.push('Location does not match your preferences');
    }
  }

  // Seniority
  if (b.seniorityMatch) {
    if (b.seniorityMatch.match === 'exact') {
      reasons.push(`Seniority level (${b.seniorityMatch.jobLevel}) matches your experience`);
    } else if (b.seniorityMatch.match === 'stretch') {
      warnings.push(`Role level (${b.seniorityMatch.jobLevel}) may be a stretch for your experience`);
    } else if (b.seniorityMatch.match === 'mismatch') {
      warnings.push(`Significant seniority mismatch — role is ${b.seniorityMatch.jobLevel} level`);
    }
  }

  // Recency
  if (b.recency) {
    if (b.recency.days <= 3) {
      reasons.push(`Posted ${b.recency.days <= 1 ? 'today' : b.recency.days + ' days ago'} — very recent`);
    } else if (b.recency.days <= 7) {
      reasons.push(`Posted ${b.recency.days} days ago`);
    } else if (b.recency.days > 30) {
      warnings.push(`Posted ${b.recency.days} days ago — may be stale`);
    }
  }

  // Overall assessment
  let assessment;
  if (scoredJob.score >= 80) assessment = 'Excellent match — strongly recommended';
  else if (scoredJob.score >= 60) assessment = 'Good match — worth applying';
  else if (scoredJob.score >= 40) assessment = 'Moderate match — review carefully';
  else assessment = 'Weak match — significant gaps';

  return {
    assessment,
    reasons,
    warnings,
    score: scoredJob.score,
    confidence: scoredJob.confidence
  };
}

function explainJobs(scoredJobs) {
  return scoredJobs.map(job => ({
    ...job,
    explanation: explainScore(job)
  }));
}

module.exports = { explainScore, explainJobs };
