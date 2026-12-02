// POST /api/compare — run the SAME code and task through 2-3 models and compare them.
//
// For each model we measure:
//   speed   = how long the full answer took (milliseconds, measured on our server)
//   tokens  = prompt + completion tokens, as reported by OpenRouter
//   cost    = USD, as reported by OpenRouter (0 for free models)
//   quality = scores from a separate JUDGE model (see compare/judge.js)
// All models run IN PARALLEL (Promise.allSettled), so one slow or failing model does not
// block the others.
import express from 'express';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { compareSchema } from '../schemas.js';
import { complete } from '../services/openrouter.js';
import { guardAiRequest } from '../services/aiGuard.js';
import { buildSystemPrompt, buildUserMessage, ANALYSIS_TYPES } from '../../src/services/prompts.js';
import { buildJudgeMessages, parseJudgeOutput, shuffle, LETTERS } from '../compare/judge.js';

// Room for "thinking" models: hidden reasoning + a long answer.
const COMPARE_MAX_TOKENS = 8192;
const MODEL_TIMEOUT_MS = 25_000; // models run in parallel (25 s) + judge (25 s) stays under the 60 s hosting limit

export function compareRouter(deps) {
  const { config, verifyUser, fetchImpl, random = Math.random, now = () => performance.now() } = deps;
  const router = express.Router();

  router.post('/', requireUser(verifyUser), validateBody(compareSchema), async (req, res) => {
    const { type, level, code, language, models, judgeModel } = req.valid.body;
    const judge = judgeModel || models[0];

    // Every model call + the judge call counts toward the daily limit.
    const used = await guardAiRequest(deps, {
      token: req.token,
      userId: req.user.id,
      models: [...new Set([...models, judge])],
      cost: models.length + 1,
    });

    const messages = [
      { role: 'system', content: buildSystemPrompt(type, level) },
      { role: 'user', content: buildUserMessage(code, language) },
    ];

    // 1. Run all models in parallel, each with its own timeout and stopwatch.
    const settled = await Promise.allSettled(
      models.map(async (model) => {
        const started = now();
        const { text, usage, finishReason, reasoningLength } = await complete({
          fetchImpl,
          apiKey: config.openRouterKey,
          appUrl: config.appUrl,
          model,
          messages,
          maxTokens: COMPARE_MAX_TOKENS,
          signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
        });
        if (!text.trim()) {
          throw new Error(
            finishReason === 'length'
              ? 'Empty answer: the model used all its tokens on hidden reasoning'
              : `Empty answer (finish reason: ${finishReason ?? 'none'}, reasoning: ${reasoningLength} characters)`
          );
        }
        return {
          model,
          ok: true,
          latencyMs: Math.round(now() - started),
          promptTokens: usage?.prompt_tokens ?? null,
          completionTokens: usage?.completion_tokens ?? null,
          costUsd: usage?.cost ?? 0,
          answer: text,
        };
      })
    );
    const results = settled.map((s, i) =>
      s.status === 'fulfilled'
        ? s.value
        : { model: models[i], ok: false, error: s.reason?.name === 'TimeoutError' ? 'Timed out' : s.reason?.message || 'Failed' }
    );

    // 2. Ask the judge to rate the successful answers, anonymised and shuffled.
    const okResults = results.filter((r) => r.ok);
    let judgeResult = null;
    if (okResults.length >= 1) {
      const shuffled = shuffle(okResults, random).map((r, i) => ({ letter: LETTERS[i], model: r.model, text: r.answer }));
      try {
        const { text } = await complete({
          fetchImpl,
          apiKey: config.openRouterKey,
          appUrl: config.appUrl,
          model: judge,
          temperature: 0,
          messages: buildJudgeMessages({ taskLabel: ANALYSIS_TYPES[type].label, code, language, answers: shuffled }),
          signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
        });
        const byLetter = parseJudgeOutput(text, shuffled.map((a) => a.letter));
        if (!byLetter) throw new Error('The judge did not return valid scores.');
        // Map the letters back to the real model names.
        const scores = Object.fromEntries(shuffled.map((a) => [a.model, { ...byLetter[a.letter], letter: a.letter }]));
        judgeResult = { model: judge, scores };
      } catch (err) {
        judgeResult = { model: judge, error: err.message };
      }
    }

    res.set('X-Usage-Remaining', String(Math.max(0, config.dailyLimit - used - models.length - 1)));
    res.json({ type, results, judge: judgeResult });
  });

  return router;
}
