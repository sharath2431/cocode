// Rate limiting = "how many requests may one IP address send per minute?"
// It protects the server from spam and from scripts that call the API in a loop.
//
// This is DIFFERENT from the daily limit:
//   rate limit  -> per IP address, short window (1 minute), stops bursts
//   daily limit -> per logged-in user, per day, stops one user using too much AI
//
// Note: the counter is kept in memory. With several server copies (e.g. serverless),
// each copy counts separately. A shared store such as Redis would fix that.
import rateLimit from 'express-rate-limit';
import { tooManyRequests } from '../errors.js';

export function createRateLimiter({ limit = 20, windowMs = 60_000 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7', // sends a "RateLimit" header so clients can see their budget
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(tooManyRequests('RATE_LIMITED', 'Too many requests from your network. Please wait a minute.')),
  });
}
