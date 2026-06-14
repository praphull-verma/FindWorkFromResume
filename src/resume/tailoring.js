/**
 * Template-based resume tailoring engine.
 * Generates tailored summaries, bullet rewrites, cover letters,
 * keyword suggestions, and short-answer responses.
 */

function tailorForJob(profile, job) {
  const matchedSkills = getMatchedSkills(profile.skills, job.requiredSkills || job.skills || []);
  const missingSkills = getMissingSkills(profile.skills, job.requiredSkills || job.skills || []);
  const strengths = matchedSkills.slice(0, 5);
  const companyName = job.company || 'the company';
  const jobTitle = job.title || 'the role';

  return {
    tailoredSummary: generateSummary(profile, job, strengths),
    bulletRewrites: generateBullets(profile, job, strengths, missingSkills),
    keywordSuggestions: generateKeywords(profile, job, missingSkills),
    coverLetterDrafts: generateCoverLetters(profile, job, strengths),
    shortAnswers: generateShortAnswers(profile, job, strengths),
    applicationChecklist: generateChecklist(profile, job, matchedSkills, missingSkills)
  };
}

function getMatchedSkills(candidateSkills, jobSkills) {
  const candidateSet = new Set((candidateSkills || []).map(s => s.toLowerCase()));
  return (jobSkills || []).filter(s => candidateSet.has(s.toLowerCase()));
}

function getMissingSkills(candidateSkills, jobSkills) {
  const candidateSet = new Set((candidateSkills || []).map(s => s.toLowerCase()));
  return (jobSkills || []).filter(s => !candidateSet.has(s.toLowerCase()));
}

function generateSummary(profile, job, strengths) {
  const yearsText = profile.experienceYears ? `${profile.experienceYears}+ years` : 'extensive experience';
  const skillsText = strengths.length ? strengths.join(', ') : 'relevant technologies';
  const seniorityText = profile.seniority === 'senior' ? 'Senior ' :
    profile.seniority === 'lead' ? 'Lead ' :
    profile.seniority === 'principal' ? 'Principal ' :
    profile.seniority === 'staff' ? 'Staff ' : '';

  return `${seniorityText}${job.title || 'Engineer'} with ${yearsText} of experience ` +
    `building production systems with ${skillsText}. ` +
    `Proven track record of delivering high-quality solutions ` +
    `aligned with ${job.company || 'team'}'s mission of ${inferMission(job)}.`;
}

function inferMission(job) {
  const desc = (job.description || '').toLowerCase();
  if (/health|medical|patient/i.test(desc)) return 'improving healthcare outcomes';
  if (/fintech|finance|payment/i.test(desc)) return 'transforming financial services';
  if (/education|learning|student/i.test(desc)) return 'advancing education';
  if (/e-?commerce|retail|shopping/i.test(desc)) return 'enhancing the commerce experience';
  if (/security|cyber|privacy/i.test(desc)) return 'strengthening digital security';
  if (/data|analytics|insight/i.test(desc)) return 'unlocking data-driven insights';
  if (/cloud|infrastructure|platform/i.test(desc)) return 'building reliable cloud infrastructure';
  if (/mobile|app/i.test(desc)) return 'creating world-class mobile experiences';
  return 'building impactful technology products';
}

function generateBullets(profile, job, strengths, missing) {
  const bullets = [];
  const jobSkillsText = (job.requiredSkills || job.skills || []).slice(0, 3).join(', ');

  if (strengths.length > 0) {
    bullets.push(
      `Led development of ${inferProjectType(job)} using ${strengths.slice(0, 3).join(', ')}, ` +
      `achieving measurable improvements in ${inferMetric(job)}.`
    );
  }

  if (profile.experienceEntries && profile.experienceEntries.length > 0) {
    const entry = profile.experienceEntries[0];
    bullets.push(
      `At ${entry.company || 'previous company'}, ${entry.bullets?.[0] || 'drove key technical initiatives'} ` +
      `leveraging expertise in ${strengths[0] || 'core technologies'}.`
    );
  }

  if (jobSkillsText) {
    bullets.push(
      `Designed and shipped features spanning ${jobSkillsText}, ` +
      `with focus on ${inferFocus(job)}.`
    );
  }

  bullets.push(
    `Collaborated cross-functionally with ${inferTeams(job)} to deliver ` +
    `${inferDeliverable(job)} on schedule.`
  );

  if (missing.length > 0) {
    bullets.push(
      `Quick learner with adjacent experience that enables rapid ramp-up in ` +
      `${missing.slice(0, 2).join(' and ')}.`
    );
  }

  return bullets;
}

function inferProjectType(job) {
  const desc = (job.description || '').toLowerCase();
  if (/dashboard|ui|frontend|interface/i.test(desc)) return 'user-facing dashboards';
  if (/api|backend|service/i.test(desc)) return 'scalable backend services';
  if (/pipeline|data|etl/i.test(desc)) return 'data pipelines';
  if (/mobile|app/i.test(desc)) return 'mobile applications';
  if (/platform|infra/i.test(desc)) return 'platform infrastructure';
  return 'production-grade applications';
}

function inferMetric(job) {
  const desc = (job.description || '').toLowerCase();
  if (/performance|speed|latency/i.test(desc)) return 'performance and load times';
  if (/reliability|uptime|availability/i.test(desc)) return 'system reliability';
  if (/user|customer|engagement/i.test(desc)) return 'user engagement';
  if (/test|coverage|quality/i.test(desc)) return 'code quality and test coverage';
  return 'team velocity and product quality';
}

function inferFocus(job) {
  const desc = (job.description || '').toLowerCase();
  if (/accessibility|a11y/i.test(desc)) return 'accessibility and inclusive design';
  if (/scale|traffic|volume/i.test(desc)) return 'scalability and performance under load';
  if (/security|auth/i.test(desc)) return 'security best practices';
  return 'reliability, maintainability, and clean architecture';
}

function inferTeams(job) {
  const desc = (job.description || '').toLowerCase();
  if (/design|ux|product/i.test(desc)) return 'design and product teams';
  if (/data|analytics/i.test(desc)) return 'data and analytics teams';
  return 'engineering, product, and stakeholder teams';
}

function inferDeliverable(job) {
  const title = (job.title || '').toLowerCase();
  if (/frontend|ui/i.test(title)) return 'polished user interfaces';
  if (/backend|api/i.test(title)) return 'robust APIs and services';
  if (/full/i.test(title)) return 'end-to-end features';
  if (/data/i.test(title)) return 'data-driven insights';
  if (/devops|sre/i.test(title)) return 'reliable infrastructure';
  return 'high-impact features';
}

function generateKeywords(profile, job, missing) {
  const suggestions = [];

  for (const skill of missing) {
    suggestions.push({
      keyword: skill,
      reason: `Required in job listing but not found in resume`,
      suggestion: `Add to skills section or mention in experience bullets`
    });
  }

  const descWords = extractKeyTerms(job.description || '');
  for (const term of descWords.slice(0, 5)) {
    const inResume = (profile.skills || []).some(s => s.toLowerCase().includes(term.toLowerCase()));
    if (!inResume) {
      suggestions.push({
        keyword: term,
        reason: `Appears in job description`,
        suggestion: `Consider incorporating into summary or experience`
      });
    }
  }

  return suggestions;
}

function extractKeyTerms(text) {
  const stopWords = new Set(['the', 'and', 'for', 'with', 'you', 'will', 'our', 'are', 'that', 'this', 'from', 'have', 'about', 'your', 'what', 'been']);
  const words = text.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
  const freq = {};
  for (const w of words) {
    if (!stopWords.has(w)) freq[w] = (freq[w] || 0) + 1;
  }
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);
}

function generateCoverLetters(profile, job, strengths) {
  const name = profile.name || 'the candidate';
  const company = job.company || 'your company';
  const title = job.title || 'the role';
  const years = profile.experienceYears ? `${profile.experienceYears} years` : 'several years';
  const skillsStr = strengths.length ? strengths.join(', ') : 'relevant technologies';

  return {
    formal: `Dear Hiring Manager,\n\nI am writing to express my interest in the ${title} position at ${company}. ` +
      `With ${years} of experience in ${skillsStr}, I am confident in my ability to contribute meaningfully to your team.\n\n` +
      `Throughout my career, I have consistently delivered high-quality solutions that drive business outcomes. ` +
      `I am particularly drawn to ${company}'s work in ${inferMission(job)} and believe my background aligns well with the role requirements.\n\n` +
      `I would welcome the opportunity to discuss how my experience can benefit your team.\n\n` +
      `Best regards,\n${name}`,

    conversational: `Hi ${company} team,\n\nI'm excited to apply for the ${title} role! ` +
      `I've spent ${years} building with ${skillsStr}, and the problems you're tackling in ${inferMission(job)} ` +
      `are exactly the kind of work I'm passionate about.\n\n` +
      `What excites me most about this opportunity is the chance to ${inferExcitement(job)}. ` +
      `I'd love to chat about how I can contribute.\n\n` +
      `Cheers,\n${name}`,

    technical: `Dear ${company} Engineering Team,\n\nI'm applying for the ${title} position. ` +
      `My technical background spans ${skillsStr}, with deep experience in ${inferTechDepth(job, strengths)}.\n\n` +
      `Key technical highlights:\n` +
      strengths.slice(0, 3).map(s => `• Production experience with ${s}`).join('\n') +
      `\n\nI'm eager to bring this expertise to ${company} and tackle the challenges of ${inferMission(job)}.\n\n` +
      `Regards,\n${name}`
  };
}

function inferExcitement(job) {
  const desc = (job.description || '').toLowerCase();
  if (/greenfield|new/i.test(desc)) return 'build something from the ground up';
  if (/scale|growth/i.test(desc)) return 'tackle interesting scaling challenges';
  if (/impact|users/i.test(desc)) return 'ship features that directly impact users';
  return 'work on meaningful technical problems with a great team';
}

function inferTechDepth(job, strengths) {
  if (strengths.length >= 2) return `${strengths[0]} and ${strengths[1]} ecosystems`;
  if (strengths.length === 1) return `the ${strengths[0]} ecosystem`;
  return 'modern web technologies';
}

function generateShortAnswers(profile, job, strengths) {
  const years = profile.experienceYears || 'several';
  const company = job.company || 'your company';

  return {
    'Why are you interested in this role?':
      `I'm drawn to the ${job.title || 'role'} at ${company} because of the opportunity to work on ` +
      `${inferMission(job)}. My ${years} years of experience in ${strengths.slice(0, 2).join(' and ') || 'relevant technologies'} ` +
      `make me well-suited to contribute from day one.`,

    'What is your greatest strength?':
      `My ability to ${strengths.length > 0 ? `deliver production-quality solutions using ${strengths[0]}` : 'quickly learn and apply new technologies'}, ` +
      `combined with strong cross-functional communication skills.`,

    'Salary expectations':
      profile.salaryRange || 'Open to discussion based on the total compensation package and growth opportunities.',

    'When can you start?':
      profile.noticePeriod || 'Available to start within 2-4 weeks of offer acceptance.',

    'Are you authorized to work?':
      profile.visaPreference || 'Yes, I am authorized to work and do not require sponsorship.'
  };
}

function generateChecklist(profile, job, matched, missing) {
  return [
    { item: 'Resume uploaded', done: (profile.resumeTextLength || 0) > 0 },
    { item: 'Skills highlighted', done: matched.length > 0, detail: `${matched.length} matched` },
    { item: 'Cover letter drafted', done: true },
    { item: 'Missing skills addressed', done: missing.length === 0, detail: missing.length > 0 ? `${missing.length} to address` : 'All covered' },
    { item: 'Contact info complete', done: Boolean(profile.email && profile.phone) },
    { item: 'Summary tailored', done: true },
    { item: 'Experience bullets aligned', done: (profile.experienceEntries || []).length > 0 }
  ];
}

module.exports = { tailorForJob, getMatchedSkills, getMissingSkills };
