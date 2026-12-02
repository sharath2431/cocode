// One error type for the whole backend.
// Instead of writing res.status(...).json(...) everywhere, code just does:
//   throw new AppError(400, 'BAD_REQUEST', 'Please paste some code first.')
// and the central error handler (middleware/errorHandler.js) turns it into a JSON response.
//
// status  = the HTTP status code (400, 401, 429, 500 ...)
// code    = a short, stable name the frontend can check (e.g. 'DAILY_LIMIT')
// message = a human-friendly sentence shown to the user

export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

// Shortcuts for the most common errors
export const badRequest = (message) => new AppError(400, 'BAD_REQUEST', message);
export const unauthorized = (message = 'Please log in again.') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (code, message) => new AppError(403, code, message);
export const tooManyRequests = (code, message) => new AppError(429, code, message);
