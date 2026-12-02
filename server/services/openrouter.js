// Talks to OpenRouter (the AI provider). Only the server uses this file.
// It starts a STREAMED chat request with the secret key and turns OpenRouter's errors
// into our own clear AppErrors.
import { AppError } from '../errors.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export async function startCompletion({ fetchImpl = fetch, apiKey, appUrl, model, messages, signal }) {
  const upstream = await fetchImpl(OPENROUTER_URL, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': appUrl,
      'X-Title': 'Cocode',
    },
    body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 4096, stream: true }),
  });

  if (upstream.ok) return upstream;

  // Map the provider's errors to errors that make sense for OUR users.
  const body = await upstream.json().catch(() => ({}));
  const detail = body?.error?.message;
  switch (upstream.status) {
    case 401:
    case 403:
      // The SERVER's key is wrong: not the user's fault -> 502 "bad gateway"
      throw new AppError(502, 'AI_KEY_INVALID', 'The server could not log in to the AI provider. Check OPENROUTER_API_KEY.');
    case 402:
      throw new AppError(502, 'AI_NO_CREDITS', 'The AI provider account has no credits for this model.');
    case 404:
      throw new AppError(400, 'MODEL_NOT_FOUND', 'This model was not found. Choose another model.');
    case 429:
      throw new AppError(429, 'AI_BUSY', `The AI model is busy. Try again in a moment.${detail ? ` (${detail})` : ''}`);
    default:
      throw new AppError(502, 'AI_ERROR', `The AI provider returned an error.${detail ? ` (${detail})` : ''}`);
  }
}
