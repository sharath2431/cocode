// POST /api/analyze — run one analysis and stream the answer back.
//
// The request passes through a chain of "middleware" functions, like security checks at an airport:
//   requireUser   -> is the user logged in?
//   validateBody  -> is the input valid?
//   handler below -> free model? daily limit OK? then call the AI and stream the answer
// If any step throws an error, Express skips the rest and goes to the central error handler.
import express from 'express';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { analyzeSchema } from '../schemas.js';
import { startCompletion } from '../services/openrouter.js';
import { guardAiRequest } from '../services/aiGuard.js';
import { abortOnClose, pipeStream, startStream } from '../services/streaming.js';
import { buildSystemPrompt, buildUserMessage } from '../../src/services/prompts.js';

export function analyzeRouter(deps) {
  const { config, verifyUser, saveAnalysis, fetchImpl } = deps;
  const router = express.Router();

  router.post('/', requireUser(verifyUser), validateBody(analyzeSchema), async (req, res) => {
    const { type, code, language, model, level } = req.valid.body;
    const { user, token } = req;

    // Server configured? Free model? Daily limit? (see services/aiGuard.js)
    const used = await guardAiRequest(deps, { token, userId: user.id, models: [model] });

    // If the browser disconnects (user clicked Stop), cancel the AI request too.
    const controller = abortOnClose(res);
    const upstream = await startCompletion({
      fetchImpl,
      apiKey: config.openRouterKey,
      appUrl: config.appUrl,
      model,
      signal: controller.signal,
      messages: [
        { role: 'system', content: buildSystemPrompt(type, level) },
        { role: 'user', content: buildUserMessage(code, language) },
      ],
    });

    // Stream: forward every piece to the browser at once, and also collect the full text.
    startStream(res, { 'X-Usage-Remaining': String(Math.max(0, config.dailyLimit - used - 1)) });
    const state = await pipeStream(res, upstream);
    if (!state) return; // user stopped

    // Save only complete, error-free answers. A failed save must not break the user's answer.
    if (state.text.trim() && !state.error) {
      await saveAnalysis(token, { user_id: user.id, type, level, language, model, code, result: state.text }).catch((e) =>
        console.error(`[${req.id}] Could not save analysis:`, e.message)
      );
    }
  });

  return router;
}
