// Checks that run BEFORE every AI call (Analyzer, Docs Q&A, Agent, Compare).
// Keeping them in one place means every feature follows the same rules.
import { AppError, forbidden, tooManyRequests } from '../errors.js';

// 1. Is the server configured?  2. Is the model free?  3. Is the user under the daily limit?
// Each AI call counts once toward the daily limit (`cost` lets one action count more than once).
// Returns how many analyses the user had already used today.
export async function guardAiRequest(deps, { token, userId, models, cost = 1 }) {
  const { config, isFreeModel, countToday, logUsage } = deps;

  if (!config.openRouterKey) {
    throw new AppError(500, 'CONFIG_MISSING', 'Server is not configured: OPENROUTER_API_KEY is missing.');
  }
  for (const model of models) {
    if (!(await isFreeModel(model))) throw forbidden('MODEL_NOT_ALLOWED', `Only free models are allowed (${model}).`);
  }

  const used = await countToday(token, userId);
  if (used + cost > config.dailyLimit) {
    throw tooManyRequests('DAILY_LIMIT', `Daily limit reached (${config.dailyLimit} AI calls per day). Try again tomorrow.`);
  }
  for (let i = 0; i < cost; i++) await logUsage(token, userId);
  return used;
}
