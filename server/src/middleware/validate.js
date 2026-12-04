/**
 * Request validation with zod.
 *
 * Usage: router.post('/', validate({ body: schema, query: schema, params: schema }), handler)
 * - Invalid input -> 400 with a list of { field, message } so the UI can show them.
 * - Valid input -> parsed (and type-coerced) values are stored on req.validated
 *   and req.body is replaced by the parsed body (unknown fields are stripped).
 */
const ApiError = require('../utils/ApiError');

function formatIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    message: issue.message,
  }));
}

function validate(schemas) {
  return (req, _res, next) => {
    req.validated = req.validated || {};
    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        const details = formatIssues(result.error.issues);
        const first = details[0];
        const message = first ? `${first.field}: ${first.message}` : 'Invalid input';
        return next(ApiError.badRequest(`Validation failed – ${message}`, details));
      }
      req.validated[part] = result.data;
      if (part === 'body') req.body = result.data;
    }
    return next();
  };
}

module.exports = { validate };
