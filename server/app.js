// Builds the Express app: middleware, routes and the error handler, in this order.
//
//   request -> requestId -> JSON body parser -> rate limiters -> route -> (error handler)
//
// createApp() receives everything it needs as parameters ("dependency injection").
// The real app passes real Supabase/OpenRouter helpers (see deps.js);
// the tests pass fake ones, so tests need no internet, no database and no keys.
import express from 'express';
import { requestId } from './middleware/requestId.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { analyzeRouter } from './routes/analyze.js';
import { historyRouter } from './routes/history.js';

export function createApp(deps) {
  const app = express();
  app.disable('x-powered-by'); // don't advertise which framework we use
  app.set('trust proxy', 1); // behind Vite's proxy / Vercel: use the real client IP for rate limiting

  app.use(requestId);
  app.use(express.json({ limit: '100kb' })); // read JSON bodies, refuse huge ones

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  // Two rate limits per IP address: a general one for all API calls,
  // and a stricter one for /api/analyze, because every analysis costs an AI call.
  app.use('/api', createRateLimiter({ limit: deps.config.generalRateLimitPerMinute ?? 120 }));
  app.use('/api/analyze', createRateLimiter({ limit: deps.config.rateLimitPerMinute }), analyzeRouter(deps));
  app.use('/api/history', historyRouter(deps));

  app.use('/api', notFound); // unknown /api/... routes -> 404 JSON
  app.use(errorHandler); // must be LAST
  return app;
}
