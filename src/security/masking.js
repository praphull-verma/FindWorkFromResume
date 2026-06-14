/**
 * Sensitive data masking for logs and API responses.
 */

const SENSITIVE_KEYS = new Set([
  'password', 'secret', 'token', 'apiKey', 'api_key',
  'authorization', 'credential', 'credentials'
]);

function maskValue(value) {
  if (typeof value !== 'string' || value.length === 0) return '***';
  if (value.length <= 2) return '**';
  return value[0] + '*'.repeat(Math.min(value.length - 2, 8)) + value[value.length - 1];
}

function maskEmail(email) {
  if (!email || typeof email !== 'string') return '***';
  const atIndex = email.indexOf('@');
  if (atIndex <= 0) return maskValue(email);
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex);
  return local[0] + '****' + domain;
}

function maskObject(obj, depth = 0) {
  if (depth > 10) return obj;
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map(item => maskObject(item, depth + 1));
  }

  const masked = {};
  for (const [key, value] of Object.entries(obj)) {
    const keyLower = key.toLowerCase();
    if (SENSITIVE_KEYS.has(keyLower) || SENSITIVE_KEYS.has(key)) {
      if (typeof value === 'object' && value !== null) {
        masked[key] = maskObject(value, depth + 1);
      } else {
        masked[key] = maskValue(String(value));
      }
    } else if (keyLower === 'email') {
      masked[key] = maskEmail(value);
    } else if (typeof value === 'object' && value !== null) {
      masked[key] = maskObject(value, depth + 1);
    } else {
      masked[key] = value;
    }
  }
  return masked;
}

function maskForLog(obj) {
  return maskObject(JSON.parse(JSON.stringify(obj)));
}

module.exports = { maskValue, maskEmail, maskObject, maskForLog };
