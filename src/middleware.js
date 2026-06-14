/**
 * HTTP middleware: body parsing, validation, error handling.
 */

const { validate } = require('./storage/schemas');

async function parseJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
    if (Buffer.concat(chunks).length > 10 * 1024 * 1024) {
      throw createError(413, 'Request body too large (max 10MB)');
    }
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw createError(400, 'Invalid JSON in request body');
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function sendError(res, error) {
  const status = error.statusCode || 500;
  const message = error.expose ? error.message : (status >= 500 ? 'Internal server error' : error.message);
  sendJson(res, status, {
    error: message,
    ...(error.details ? { details: error.details } : {})
  });
}

function createError(statusCode, message, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.expose = true;
  if (details) err.details = details;
  return err;
}

function validateBody(body, schema, label) {
  const result = validate(body, schema, label);
  if (!result.valid) {
    throw createError(400, 'Validation failed', result.errors);
  }
}

function handleCors(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return true;
  }
  return false;
}

module.exports = {
  parseJsonBody,
  sendJson,
  sendError,
  createError,
  validateBody,
  handleCors
};
