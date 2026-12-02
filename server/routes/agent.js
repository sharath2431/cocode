// POST /api/agent/step — ONE step of the bug-fixing agent.
//
// The agent loop itself runs in the browser:
//   1. ask this endpoint for a fix + tests          (the AI "acts")
//   2. run the tests on the original and fixed code  (in the browser sandbox: "observe")
//   3. if tests fail, call this endpoint again with the results ("improve"), max 3 attempts
// The server never runs user code. It only talks to the AI and checks the AI's JSON.
import express from 'express';
import { AppError } from '../errors.js';
import { requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { agentStepSchema } from '../schemas.js';
import { complete } from '../services/openrouter.js';
import { guardAiRequest } from '../services/aiGuard.js';
import { buildAgentMessages, parseAgentOutput } from '../agent/agentPrompt.js';

export function agentRouter(deps) {
  const { config, verifyUser, fetchImpl } = deps;
  const router = express.Router();

  router.post('/step', requireUser(verifyUser), validateBody(agentStepSchema), async (req, res) => {
    const { language, code, model, previous } = req.valid.body;
    const used = await guardAiRequest(deps, { token: req.token, userId: req.user.id, models: [model] });

    const { text } = await complete({
      fetchImpl,
      apiKey: config.openRouterKey,
      appUrl: config.appUrl,
      model,
      temperature: 0.2,
      messages: buildAgentMessages({ language, code, previous }),
    });

    const output = parseAgentOutput(text);
    if (!output) {
      throw new AppError(502, 'AGENT_BAD_OUTPUT', 'The model did not return valid JSON for the agent. Try again or choose another model.');
    }
    res.set('X-Usage-Remaining', String(Math.max(0, config.dailyLimit - used - 1)));
    res.json(output);
  });

  return router;
}
