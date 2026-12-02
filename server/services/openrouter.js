// Talks to OpenRouter (the AI provider). Only the server uses this file.
// It sends chat requests with the secret key (streamed or complete) and turns
// OpenRouter's errors into our own clear AppErrors.
import { AppError } from '../errors.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Map the provider's errors to errors that make sense for OUR users.
async function toAppError(upstream) {
  const body = await upstream.json().catch(() => ({}));
  const detail = body?.error?.message;
  switch (upstream.status) {
    case 401:
    case 403:
      // The SERVER's key is wrong: not the user's fault -> 502 "bad gateway"
      return new AppError(502, 'AI_KEY_INVALID', 'The server could not log in to the AI provider. Check OPENROUTER_API_KEY.');
    case 402:
      return new AppError(502, 'AI_NO_CREDITS', 'The AI provider account has no credits for this model.');
    case 404:
      return new AppError(400, 'MODEL_NOT_FOUND', 'This model was not found. Choose another model.');
    case 429:
      return new AppError(429, 'AI_BUSY', `The AI model is busy. Try again in a moment.${detail ? ` (${detail})` : ''}`);
    default:
      return new AppError(502, 'AI_ERROR', `The AI provider returned an error.${detail ? ` (${detail})` : ''}`);
  }
}

function request({ fetchImpl = fetch, apiKey, appUrl, model, messages, signal, stream, maxTokens = 4096, temperature = 0.3 }) {
  return fetchImpl(OPENROUTER_URL, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': appUrl,
      'X-Title': 'Cocode',
    },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens, stream, ...(stream ? {} : { usage: { include: true } }) }),
  });
}

// STREAMED answer (Analyzer, Docs Q&A): returns the raw response to pipe to the browser.
export async function startCompletion(options) {
  const upstream = await request({ ...options, stream: true });
  if (upstream.ok) return upstream;
  throw await toAppError(upstream);
}

// COMPLETE answer in one piece (Agent, Compare). Returns { text, usage, model }.
// usage = { prompt_tokens, completion_tokens, cost } as reported by OpenRouter.
export async function complete(options) {
  const upstream = await request({ ...options, stream: false });
  if (!upstream.ok) throw await toAppError(upstream);
  const data = await upstream.json().catch(() => ({}));
  if (data.error) throw new AppError(502, 'AI_ERROR', `The AI provider returned an error. (${data.error.message})`);
  return {
    text: data?.choices?.[0]?.message?.content ?? '',
    // "length" means the model hit max_tokens. "Thinking" models can use up the whole
    // budget on hidden reasoning, so the visible answer is then empty.
    finishReason: data?.choices?.[0]?.finish_reason ?? null,
    // Some "thinking" models put text only in a separate "reasoning" field.
    reasoningLength: (data?.choices?.[0]?.message?.reasoning ?? '').length,
    usage: data?.usage ?? null,
    model: data?.model ?? options.model,
  };
}
