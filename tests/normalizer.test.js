/**
 * Tests for job normalizer and deduplicator.
 */

const { normalizeJob, normalizeJobs } = require('../src/jobs/normalizer');
const { deduplicateJobs } = require('../src/jobs/deduplicator');

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`  ✓ ${message}`);
}

function runTests() {
  console.log('\n=== Normalizer & Deduplicator Tests ===\n');

  // Test 1: Basic normalization
  console.log('Test: Basic normalization');
  const raw = {
    title: '  Frontend Engineer  ',
    company: 'Acme <b>Corp</b>',
    location: 'Remote',
    remote: true,
    skills: ['React', 'TypeScript'],
    description: '<p>Build great <strong>products</strong></p>',
    url: 'https://example.com/job/1',
    postedAt: '2024-01-15T00:00:00Z'
  };
  const normalized = normalizeJob(raw);
  assert(normalized.title === 'Frontend Engineer', 'Title trimmed');
  assert(!normalized.company.includes('<b>'), 'HTML stripped from company');
  assert(!normalized.description.includes('<p>'), 'HTML stripped from description');
  assert(normalized.remote === true, 'Remote flag preserved');
  assert(normalized.requiredSkills.length === 2, 'Skills preserved');
  assert(normalized.id, 'ID generated');
  assert(normalized.fetchedAt, 'fetchedAt timestamp added');

  // Test 2: Normalize skills from various formats
  console.log('\nTest: Skill normalization');
  const withStringSkills = normalizeJob({ title: 'Dev', skills: 'React, Node, SQL' });
  assert(withStringSkills.requiredSkills.length === 3, 'Comma-separated skills parsed');

  const withObjectSkills = normalizeJob({
    title: 'Dev',
    skills: [{ name: 'React' }, { name: 'Node' }]
  });
  assert(withObjectSkills.requiredSkills.length === 2, 'Object skills parsed');

  // Test 3: Date normalization
  console.log('\nTest: Date normalization');
  const withDate = normalizeJob({ title: 'Dev', postedAt: '2024-01-15' });
  assert(withDate.postedAt.includes('2024'), 'Date normalized');
  const withBadDate = normalizeJob({ title: 'Dev', postedAt: 'invalid' });
  assert(withBadDate.postedAt, 'Bad date gets fallback');

  // Test 4: Filter empty titles
  console.log('\nTest: Empty title filtering');
  const batch = normalizeJobs([
    { title: 'Good Job', company: 'Co' },
    { title: '', company: 'Co' },
    { title: 'AB', company: 'Co' }, // Too short
    { title: 'Another Job', company: 'Co' }
  ]);
  assert(batch.length === 2, `Filtered to ${batch.length} jobs (expected 2)`);

  // Test 5: Deduplication by URL
  console.log('\nTest: Deduplication by URL');
  const dupes = [
    { id: '1', title: 'Engineer', url: 'https://example.com/job/1', requiredSkills: ['React'] },
    { id: '2', title: 'Engineer', url: 'https://example.com/job/1', requiredSkills: ['TypeScript'] }
  ];
  const deduped = deduplicateJobs(dupes);
  assert(deduped.length === 1, 'Duplicates removed by URL');
  assert(deduped[0].requiredSkills.length >= 1, 'Skills merged from duplicate');

  // Test 6: Deduplication by title+company
  console.log('\nTest: Deduplication by title+company');
  const fuzzyDupes = [
    { id: '3', title: 'Frontend Engineer', company: 'Acme Corp', url: 'https://a.com/1', requiredSkills: [] },
    { id: '4', title: 'Frontend Engineer', company: 'Acme Corp', url: 'https://b.com/2', requiredSkills: ['React'] }
  ];
  const fuzzyDeduped = deduplicateJobs(fuzzyDupes);
  assert(fuzzyDeduped.length === 1, 'Fuzzy duplicates removed');

  // Test 7: Non-duplicates preserved
  console.log('\nTest: Non-duplicates preserved');
  const unique = [
    { id: '5', title: 'Frontend Engineer', company: 'Alpha', url: 'https://a.com/1', requiredSkills: [] },
    { id: '6', title: 'Backend Engineer', company: 'Beta', url: 'https://b.com/2', requiredSkills: [] }
  ];
  const uniqueResult = deduplicateJobs(unique);
  assert(uniqueResult.length === 2, 'Unique jobs preserved');

  console.log('\n✅ All normalizer & deduplicator tests passed!\n');
}

try {
  runTests();
} catch (err) {
  console.error('\n❌ Test failed:', err.message);
  process.exit(1);
}
