/**
 * Validation schemas for all ResumePilot data types.
 * Each schema defines required fields and their types.
 */

function validate(data, schema, label = 'object') {
  const errors = [];
  for (const [field, rule] of Object.entries(schema)) {
    const value = data[field];
    if (rule.required && (value === undefined || value === null || value === '')) {
      errors.push(`${label}.${field} is required`);
      continue;
    }
    if (value !== undefined && value !== null && rule.type) {
      const actual = Array.isArray(value) ? 'array' : typeof value;
      if (rule.type === 'array' && !Array.isArray(value)) {
        errors.push(`${label}.${field} must be an array`);
      } else if (rule.type !== 'array' && actual !== rule.type) {
        errors.push(`${label}.${field} must be ${rule.type}, got ${actual}`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

const profileSchema = {
  name: { type: 'string', required: false },
  email: { type: 'string', required: false },
  phone: { type: 'string', required: false },
  location: { type: 'string', required: false },
  targetRoles: { type: 'array', required: false },
  targetLocations: { type: 'array', required: false },
  workMode: { type: 'string', required: false },
  salaryRange: { type: 'string', required: false },
  noticePeriod: { type: 'string', required: false },
  visaPreference: { type: 'string', required: false },
  technologies: { type: 'array', required: false },
  industries: { type: 'array', required: false },
  experience: { type: 'number', required: false },
  skills: { type: 'array', required: false },
  education: { type: 'array', required: false },
  experienceEntries: { type: 'array', required: false },
  projects: { type: 'array', required: false },
  certificates: { type: 'array', required: false },
  links: { type: 'array', required: false },
  seniority: { type: 'string', required: false },
  summary: { type: 'string', required: false },
  resumeText: { type: 'string', required: false }
};

const jobSchema = {
  id: { type: 'string', required: true },
  source: { type: 'string', required: true },
  title: { type: 'string', required: true },
  company: { type: 'string', required: true },
  location: { type: 'string', required: false },
  remote: { type: 'boolean', required: false },
  hybrid: { type: 'boolean', required: false },
  salary: { type: 'string', required: false },
  url: { type: 'string', required: false },
  applicationUrl: { type: 'string', required: false },
  requiredSkills: { type: 'array', required: false },
  preferredSkills: { type: 'array', required: false },
  description: { type: 'string', required: false },
  postedAt: { type: 'string', required: false },
  applicationMethod: { type: 'string', required: false }
};

const applicationSchema = {
  id: { type: 'string', required: true },
  status: { type: 'string', required: true },
  jobId: { type: 'string', required: true }
};

const draftSchema = {
  id: { type: 'string', required: true },
  jobId: { type: 'string', required: true },
  applicationId: { type: 'string', required: false }
};

const auditLogEntrySchema = {
  timestamp: { type: 'string', required: true },
  action: { type: 'string', required: true },
  module: { type: 'string', required: true }
};

const portalConfigSchema = {
  id: { type: 'string', required: true },
  name: { type: 'string', required: true },
  type: { type: 'string', required: true }
};

module.exports = {
  validate,
  profileSchema,
  jobSchema,
  applicationSchema,
  draftSchema,
  auditLogEntrySchema,
  portalConfigSchema
};
