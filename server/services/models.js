// Knows which OpenRouter models are FREE (price 0).
// The list is downloaded from OpenRouter and kept in memory for 1 hour (a simple cache),
// so we don't download it on every request.
import { AppError } from '../errors.js';

const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const CACHE_MS = 60 * 60 * 1000;

export function createModelService({ fetchImpl = fetch } = {}) {
  let cache = { at: 0, free: new Set() };

  return {
    async isFreeModel(modelId) {
      if (Date.now() - cache.at > CACHE_MS) {
        const res = await fetchImpl(MODELS_URL);
        if (!res.ok) throw new AppError(502, 'MODELS_UNAVAILABLE', 'Could not load the model list from the AI provider.');
        const { data } = await res.json();
        cache = {
          at: Date.now(),
          free: new Set(data.filter((m) => m.pricing?.prompt === '0' && m.pricing?.completion === '0').map((m) => m.id)),
        };
      }
      return cache.free.has(modelId);
    },
  };
}
