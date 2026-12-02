// Runs a Zod schema on part of the request (body, query string or URL params).
// Valid   -> the checked, cleaned data is stored on req.valid.body / req.valid.query / req.valid.params
// Invalid -> 400 error with the first problem, e.g. "Please paste some code first."
import { badRequest } from '../errors.js';

function validate(part, schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) throw badRequest(result.error.issues[0]?.message || 'Invalid request.');
    req.valid = { ...req.valid, [part]: result.data };
    next();
  };
}

export const validateBody = (schema) => validate('body', schema);
export const validateQuery = (schema) => validate('query', schema);
export const validateParams = (schema) => validate('params', schema);
