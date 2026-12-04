/**
 * Removes keys that start with "$" or contain "." from request bodies.
 *
 * Why: MongoDB treats keys like "$gt" as query operators. If an attacker sends
 * { "email": { "$gt": "" } } and that object reached a query, it could match
 * any user ("NoSQL injection"). Our zod validation already rejects such shapes,
 * this middleware is a second line of defence.
 */
function clean(value, depth = 0) {
  if (depth > 20 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => clean(v, depth + 1));
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.')) continue;
    out[key] = clean(val, depth + 1);
  }
  return out;
}

function sanitizeBody(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = clean(req.body);
  }
  next();
}

module.exports = { sanitizeBody, clean };
