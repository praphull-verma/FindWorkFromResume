/**
 * Tests for draft generator and tailoring engine.
 */

const { tailorForJob } = require('../src/resume/tailoring');

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`  ✓ ${message}`);
}

function runTests() {
  console.log('\n=== Draft Generator Tests ===\n');

  const profile = {
    name: 'Jane Doe',
    email: 'jane@example.com',
    phone: '+1 555-000-1234',
    skills: ['React', 'TypeScript', 'Node.js', 'SQL', 'AWS'],
    experienceYears: 6,
    seniority: 'senior',
    experienceEntries: [
      { title: 'Senior Engineer', company: 'TechCo', bullets: ['Built dashboards', 'Led migration'] }
    ],
    education: [{ degree: 'BS Computer Science', institution: 'MIT' }],
    links: [{ url: 'https://github.com/janedoe', type: 'github' }],
    salaryRange: '$130k-$160k',
    noticePeriod: '2 weeks',
    resumeTextLength: 1500
  };

  const job = {
    id: 'test-job',
    title: 'Senior Frontend Engineer',
    company: 'AcmeHealth',
    location: 'Remote',
    remote: true,
    requiredSkills: ['React', 'TypeScript', 'Testing', 'GraphQL'],
    description: 'Build patient-facing dashboards with accessibility and test coverage for our healthcare platform.',
    source: 'Greenhouse'
  };

  // Test 1: Tailoring produces all sections
  console.log('Test: Full tailoring output');
  const result = tailorForJob(profile, job);
  assert(result.tailoredSummary, 'Summary generated');
  assert(result.tailoredSummary.includes('Frontend') || result.tailoredSummary.includes('Engineer'), 'Summary mentions role');
  assert(result.bulletRewrites.length >= 3, `${result.bulletRewrites.length} bullet points generated`);
  assert(result.coverLetterDrafts, 'Cover letters generated');
  assert(result.coverLetterDrafts.formal, 'Formal cover letter exists');
  assert(result.coverLetterDrafts.conversational, 'Conversational cover letter exists');
  assert(result.coverLetterDrafts.technical, 'Technical cover letter exists');
  assert(result.shortAnswers, 'Short answers generated');
  assert(Object.keys(result.shortAnswers).length >= 3, 'Multiple Q&A answers');
  assert(result.applicationChecklist.length >= 4, 'Checklist items generated');

  // Test 2: Cover letter mentions company
  console.log('\nTest: Cover letter personalization');
  assert(result.coverLetterDrafts.formal.includes('AcmeHealth'), 'Formal letter mentions company');
  assert(result.coverLetterDrafts.conversational.includes('AcmeHealth'), 'Conversational mentions company');
  assert(result.coverLetterDrafts.formal.includes('Jane Doe'), 'Letter signed with name');

  // Test 3: Matched/missing skills
  console.log('\nTest: Skill analysis');
  assert(result.keywordSuggestions.length > 0, 'Keyword suggestions generated');
  const missingKeywords = result.keywordSuggestions.filter(k => k.reason.includes('Required'));
  assert(missingKeywords.length > 0, 'Missing skills flagged');

  // Test 4: Checklist completeness
  console.log('\nTest: Application checklist');
  const resumeCheck = result.applicationChecklist.find(c => c.item === 'Resume uploaded');
  assert(resumeCheck, 'Resume check exists');
  assert(resumeCheck.done === true, 'Resume check is done');

  const contactCheck = result.applicationChecklist.find(c => c.item === 'Contact info complete');
  assert(contactCheck, 'Contact check exists');
  assert(contactCheck.done === true, 'Contact info is complete');

  // Test 5: Short answers use profile data
  console.log('\nTest: Short answer personalization');
  const salaryAnswer = result.shortAnswers['Salary expectations'];
  assert(salaryAnswer.includes('$130k'), 'Salary answer uses profile data');

  const startAnswer = result.shortAnswers['When can you start?'];
  assert(startAnswer.includes('2 weeks'), 'Start date uses notice period');

  // Test 6: Empty/minimal profile
  console.log('\nTest: Minimal profile handling');
  const minimal = tailorForJob({ skills: [], experienceYears: null, name: '' }, job);
  assert(minimal.tailoredSummary, 'Summary still generated');
  assert(minimal.coverLetterDrafts.formal, 'Cover letter still generated');
  assert(minimal.bulletRewrites.length >= 2, 'Bullets still generated');

  // Test 7: Healthcare-specific inference
  console.log('\nTest: Job description inference');
  assert(result.tailoredSummary.includes('healthcare') || result.bulletRewrites.some(b => b.includes('dashboard')),
    'Content references job description context');

  console.log('\n✅ All draft generator tests passed!\n');
}

try {
  runTests();
} catch (err) {
  console.error('\n❌ Test failed:', err.message);
  process.exit(1);
}
