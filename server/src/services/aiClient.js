/**
 * HTTP client for the Python AI service.
 *
 * Every call sends the shared secret X-Internal-Key so the AI service only
 * accepts requests from this backend. If the AI service is down we raise a 503
 * with a clear message instead of failing silently.
 */
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

async function request(path, { method = 'POST', json, formData, timeoutMs = config.aiTimeoutMs } = {}) {
  const headers = { 'X-Internal-Key': config.aiServiceKey };
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (formData) {
    body = formData;
  }

  let res;
  try {
    res = await fetch(`${config.aiServiceUrl}${path}`, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.warn(`[ai] ${path} unreachable:`, err.message);
    throw ApiError.unavailable('The AI matching service is not reachable right now. Please try again shortly.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : data?.detail?.[0]?.msg;
    if (res.status === 401 || res.status >= 500) {
      console.warn(`[ai] ${path} responded ${res.status}:`, detail);
      throw ApiError.unavailable('The AI service could not process this request.');
    }
    throw ApiError.badRequest(detail || 'The AI service rejected the request.');
  }
  return data;
}

async function health() {
  try {
    const data = await request('/health', { method: 'GET', timeoutMs: 3000 });
    return { ok: true, ...data };
  } catch {
    return { ok: false };
  }
}

/** Send a PDF to the AI service for text extraction + NLP. */
function parseResume(buffer, filename) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'application/pdf' }), filename || 'resume.pdf');
  return request('/resume/parse', { formData: form, timeoutMs: 45000 });
}

function extractJobRequirements({ title, description }) {
  return request('/jobs/extract', { json: { title, description } });
}

function matchJobs(payload) {
  return request('/match/jobs', { json: payload });
}

function matchCandidates(payload) {
  return request('/match/candidates', { json: payload });
}

module.exports = { health, parseResume, extractJobRequirements, matchJobs, matchCandidates };
