// POST /api/analyze — run one analysis and stream the answer back.
//
// The request passes through a chain of "middleware" functions, like security checks at an airport:
//   requireUser   -> is the user logged in?
//   validateBody  -> is the input valid?
//   handler below -> free model? daily limit OK? then call the AI and stream the answer
// If any step throws an error, Express skips the rest and goes to the central error handler.
import express from 'express';
import { AppError, forbidden, tooManyRequests } from '../errors.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { analyzeSchema } from '../schemas.js';
import { startCompletion } from '../services/openrouter.js';
import { buildSystemPrompt, buildUserMessage } from '../../src/services/prompts.js';
import { createStreamCollector } from '../../src/services/sse.js';

export function analyzeRouter(deps) {
  const { config, verifyUser, countToday, logUsage, saveAnalysis, isFreeModel, fetchImpl } = deps;
  const router = express.Router();

  router.post('/', requireUser(verifyUser), validateBody(analyzeSchema), async (req, res) => {
    const { type, code, language, model, level } = req.valid.body;
    const { user, token } = req;

    if (!config.openRouterKey) {
      throw new AppError(500, 'CONFIG_MISSING', 'Server is not configured: OPENROUTER_API_KEY is missing.');
    }
    if (!(await isFreeModel(model))) {
      throw forbidden('MODEL_NOT_ALLOWED', 'Only free models are allowed in this app.');
    }

    // Daily limit per user
    const used = await countToday(token, user.id);
    if (used >= config.dailyLimit) {
      throw tooManyRequests('DAILY_LIMIT', `Daily limit reached (${config.dailyLimit} analyses per day). Try again tomorrow.`);
    }
    await logUsage(token, user.id);

    // If the browser disconnects (user clicked Stop), cancel the AI request too.
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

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
    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Usage-Remaining': String(Math.max(0, config.dailyLimit - used - 1)),
    });
    res.flushHeaders();

    const collector = createStreamCollector();
    const decoder = new TextDecoder();
    const reader = upstream.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
        collector.push(decoder.decode(value, { stream: true }));
      }
    } catch (err) {
      if (err.name === 'AbortError') return; // user stopped: nothing more to do
      throw err;
    }
    collector.flush();
    res.end();

    // Save only complete, error-free answers. A failed save must not break the user's answer.
    const { text, error } = collector.state;
    if (text.trim() && !error) {
      await saveAnalysis(token, { user_id: user.id, type, level, language, model, code, result: text }).catch((e) =>
        console.error(`[${req.id}] Could not save analysis:`, e.message)
      );
    }
  });

  return router;
}
