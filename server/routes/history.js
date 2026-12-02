// The History API. The browser no longer reads the database directly: it asks OUR backend.
//
//   GET    /api/history?limit=20&cursor=...&q=...   -> { items, nextCursor }   (one page)
//   DELETE /api/history/:id                          -> 204 No Content          (delete one)
//   DELETE /api/history                              -> { deleted: 12 }         (delete all of mine)
//
// Every route first checks the login. The database queries run AS the user, so Row Level
// Security guarantees that nobody can read or delete another user's history.
import express from 'express';
import { AppError } from '../errors.js';
import { requireUser } from '../middleware/auth.js';
import { validateParams, validateQuery } from '../middleware/validate.js';
import { historyIdSchema, historyQuerySchema } from '../schemas.js';
import { decodeCursor, toPage } from '../pagination.js';

export function historyRouter(deps) {
  const { verifyUser, listAnalyses, deleteAnalysis, clearAnalyses } = deps;
  const router = express.Router();
  router.use(requireUser(verifyUser)); // all history routes need a login

  router.get('/', validateQuery(historyQuerySchema), async (req, res) => {
    const { limit, cursor, q } = req.valid.query;
    const after = cursor ? decodeCursor(cursor) : null;
    const rows = await listAnalyses(req.token, { limit, after, q });
    res.json(toPage(rows, limit));
  });

  router.delete('/:id', validateParams(historyIdSchema), async (req, res) => {
    const deleted = await deleteAnalysis(req.token, req.valid.params.id);
    if (!deleted) throw new AppError(404, 'NOT_FOUND', 'This history entry was not found.');
    res.status(204).end();
  });

  router.delete('/', async (req, res) => {
    const deleted = await clearAnalyses(req.token, req.user.id);
    res.json({ deleted });
  });

  return router;
}
