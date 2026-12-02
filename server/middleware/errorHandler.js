// The CENTRAL error handler. Every error in the backend ends up here.
// All errors are sent in the same JSON shape:
//   { "error": { "code": "DAILY_LIMIT", "message": "Daily limit reached...", "requestId": "..." } }
// Our own AppErrors show their message. Unknown errors (bugs) show a generic message,
// so internal details are never leaked to the browser, but they are logged on the server.
import { AppError } from '../errors.js';

export function notFound(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `No API route for ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars -- Express needs 4 parameters to know this is an error handler
export function errorHandler(err, req, res, _next) {
  let error = err;

  // Errors from express.json(): broken JSON or a body that is too big
  if (err?.type === 'entity.parse.failed') error = new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON.');
  if (err?.type === 'entity.too.large') error = new AppError(413, 'TOO_LARGE', 'The request is too large.');

  if (!(error instanceof AppError)) {
    console.error(`[${req.id}]`, err); // full details only in the server log
    error = new AppError(500, 'INTERNAL', 'Something went wrong on the server. Please try again.');
  }

  // If the answer was already streaming, we cannot send a JSON error any more: just stop.
  if (res.headersSent) return res.end();

  res.status(error.status).json({ error: { code: error.code, message: error.message, requestId: req.id } });
}
