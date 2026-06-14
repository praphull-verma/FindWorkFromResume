/**
 * Tests for resume parser module.
 */

const { parseResume, findSkills, formatSkill, SKILL_BANK } = require('../src/resume/parser');

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`  ✓ ${message}`);
}

function runTests() {
  console.log('\n=== Resume Parser Tests ===\n');

  // Test 1: Parse basic resume
  console.log('Test: Basic resume parsing');
  const basic = parseResume(`John Doe
john@example.com
+1 555-123-4567

Frontend engineer with 5 years of experience in React and TypeScript.

Skills
React, TypeScript, JavaScript, Node.js, SQL

Experience
Senior Engineer at TechCo
- Built dashboards used by 100k users
- Led migration to TypeScript

Education
Bachelor of Science in Computer Science`);

  assert(basic.name === 'John Doe', 'Name extracted correctly');
  assert(basic.email === 'john@example.com', 'Email extracted correctly');
  assert(basic.phone === '555-123-4567' || basic.phone?.includes('555'), 'Phone extracted');
  assert(basic.skills.length > 0, 'Skills found');
  assert(basic.skills.some(s => s.toLowerCase() === 'react'), 'React skill found');
  assert(basic.skills.some(s => s.toLowerCase() === 'typescript'), 'TypeScript skill found');
  assert(basic.experienceYears === 5, 'Experience years extracted');
  assert(basic.education.length > 0, 'Education found');
  assert(basic.seniority === 'senior' || basic.seniority === 'mid', 'Seniority detected');

  // Test 2: Empty resume
  console.log('\nTest: Empty resume');
  const empty = parseResume('');
  assert(empty.name === 'Unknown candidate', 'Default name for empty');
  assert(empty.skills.length === 0, 'No skills for empty');
  assert(empty.email === null, 'No email for empty');

  // Test 3: Skill extraction
  console.log('\nTest: Skill extraction');
  const skillText = 'Experience with React, Vue.js, Docker, Kubernetes, AWS, Python, Django, PostgreSQL, Redis, GraphQL';
  const skills = findSkills(skillText);
  assert(skills.length >= 8, `Found ${skills.length} skills (expected ≥ 8)`);
  assert(skills.some(s => s === 'React'), 'React found');
  assert(skills.some(s => s === 'Docker'), 'Docker found');
  assert(skills.some(s => s === 'AWS'), 'AWS found');

  // Test 4: Skill formatting
  console.log('\nTest: Skill formatting');
  assert(formatSkill('javascript') === 'JavaScript', 'JavaScript formatted');
  assert(formatSkill('node.js') === 'Node.js', 'Node.js formatted');
  assert(formatSkill('aws') === 'AWS', 'AWS formatted');
  assert(formatSkill('graphql') === 'GraphQL', 'GraphQL formatted');

  // Test 5: Section detection
  console.log('\nTest: Section detection');
  const sectioned = parseResume(`Jane Smith
jane@test.com

Summary
Experienced full-stack developer with strong communication skills.

Experience
Lead Developer at StartupXYZ
Jan 2020 - Present
- Architected microservices platform

Education
Masters in Computer Science, MIT

Certifications
AWS Solutions Architect
Google Cloud Professional`);

  assert(sectioned.sectionsDetected.includes('experience'), 'Experience section detected');
  assert(sectioned.sectionsDetected.includes('education'), 'Education section detected');
  assert(sectioned.certificates.length > 0, 'Certificates found');

  // Test 6: Links extraction
  console.log('\nTest: Links extraction');
  const withLinks = parseResume(`Dev Name
https://github.com/devname
https://linkedin.com/in/devname
https://devname.com`);
  assert(withLinks.links.length === 3, `Found ${withLinks.links.length} links`);
  assert(withLinks.links.some(l => l.type === 'github'), 'GitHub link detected');
  assert(withLinks.links.some(l => l.type === 'linkedin'), 'LinkedIn link detected');

  // Test 7: Seniority detection
  console.log('\nTest: Seniority detection');
  assert(parseResume('Principal Engineer with 15 years').seniority === 'principal', 'Principal detected');
  assert(parseResume('Junior Developer, 1 year experience').seniority === 'junior', 'Junior detected');

  // Test 8: Skill bank coverage
  console.log('\nTest: Skill bank coverage');
  assert(SKILL_BANK.length >= 100, `Skill bank has ${SKILL_BANK.length} entries (expected ≥ 100)`);

  console.log('\n✅ All resume parser tests passed!\n');
}

try {
  runTests();
} catch (err) {
  console.error('\n❌ Test failed:', err.message);
  process.exit(1);
}
