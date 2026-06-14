/**
 * Tests for job scoring module.
 */

const { scoreJob, scoreJobs } = require('../src/scoring/scorer');
const { explainScore } = require('../src/scoring/explainer');

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`  ✓ ${message}`);
}

function runTests() {
  console.log('\n=== Scorer Tests ===\n');

  const profile = {
    skills: ['React', 'TypeScript', 'Node.js', 'SQL', 'AWS'],
    targetRoles: ['Frontend Engineer'],
    targetLocations: ['Remote'],
    workMode: 'remote',
    seniority: 'senior',
    experienceYears: 6,
    technologies: ['React', 'TypeScript'],
    industries: []
  };

  // Test 1: Perfect match
  console.log('Test: Perfect match scoring');
  const perfect = scoreJob({
    id: 'j1',
    title: 'Frontend Engineer',
    company: 'TestCo',
    location: 'Remote',
    remote: true,
    requiredSkills: ['React', 'TypeScript', 'Node.js'],
    postedAt: new Date().toISOString()
  }, profile);

  assert(perfect.score >= 70, `Perfect match score ${perfect.score} >= 70`);
  assert(perfect.matchedSkills.length >= 3, 'All skills matched');
  assert(perfect.missingSkills.length === 0, 'No missing skills');

  // Test 2: Poor match
  console.log('\nTest: Poor match scoring');
  const poor = scoreJob({
    id: 'j2',
    title: 'Data Scientist',
    company: 'DataCo',
    location: 'New York',
    remote: false,
    requiredSkills: ['Python', 'TensorFlow', 'Pandas', 'R'],
    postedAt: new Date(Date.now() - 60 * 86400000).toISOString()
  }, profile);

  assert(poor.score < 40, `Poor match score ${poor.score} < 40`);
  assert(poor.missingSkills.length > 0, 'Has missing skills');

  // Test 3: Score is between 0-100
  console.log('\nTest: Score bounds');
  assert(perfect.score >= 0 && perfect.score <= 100, 'Score in range 0-100');
  assert(poor.score >= 0 && poor.score <= 100, 'Poor score in range 0-100');

  // Test 4: Sorting
  console.log('\nTest: Jobs sorted by score');
  const jobs = [
    { id: 'a', title: 'Backend Developer', requiredSkills: ['Java', 'Spring'], location: 'Onsite', remote: false, postedAt: new Date().toISOString() },
    { id: 'b', title: 'Frontend Engineer', requiredSkills: ['React', 'TypeScript'], location: 'Remote', remote: true, postedAt: new Date().toISOString() },
    { id: 'c', title: 'DevOps Engineer', requiredSkills: ['AWS', 'Docker'], location: 'Remote', remote: true, postedAt: new Date().toISOString() }
  ];
  const scored = scoreJobs(jobs, profile);
  assert(scored[0].score >= scored[1].score, 'First job has highest score');
  assert(scored[1].score >= scored[2].score, 'Jobs sorted descending');

  // Test 5: Breakdown present
  console.log('\nTest: Score breakdown');
  assert(perfect.breakdown !== undefined, 'Breakdown exists');
  assert(perfect.breakdown.skillMatch !== undefined, 'Skill match in breakdown');
  assert(perfect.breakdown.titleMatch !== undefined, 'Title match in breakdown');
  assert(perfect.breakdown.locationMatch !== undefined, 'Location match in breakdown');
  assert(perfect.breakdown.recency !== undefined, 'Recency in breakdown');
  assert(perfect.confidence !== undefined, 'Confidence score exists');

  // Test 6: Explainer
  console.log('\nTest: Score explanation');
  const explanation = explainScore(perfect);
  assert(explanation.assessment !== undefined, 'Has assessment');
  assert(Array.isArray(explanation.reasons), 'Has reasons array');
  assert(explanation.reasons.length > 0, 'Has at least one reason');

  // Test 7: No skills job
  console.log('\nTest: Job with no required skills');
  const noSkills = scoreJob({
    id: 'j3', title: 'Engineer', requiredSkills: [], location: 'Remote', remote: true, postedAt: new Date().toISOString()
  }, profile);
  assert(noSkills.score >= 0, 'Score valid for no-skills job');

  // Test 8: Empty profile
  console.log('\nTest: Empty profile');
  const emptyProfile = { skills: [], targetRoles: [], targetLocations: [], workMode: 'any' };
  const withEmpty = scoreJob({
    id: 'j4', title: 'Dev', requiredSkills: ['React'], location: 'Remote', remote: true, postedAt: new Date().toISOString()
  }, emptyProfile);
  assert(withEmpty.score >= 0 && withEmpty.score <= 100, 'Valid score with empty profile');

  console.log('\n✅ All scorer tests passed!\n');
}

try {
  runTests();
} catch (err) {
  console.error('\n❌ Test failed:', err.message);
  process.exit(1);
}
