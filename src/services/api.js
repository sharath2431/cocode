// Talks to OUR backend (/api/analyze). The backend talks to OpenRouter with the secret key.
// The browser never sees the OpenRouter key; it only sends the user's LOGIN token.
import { supabase } from '../lib/supabase';
import { createStreamCollector } from './sse';

const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const TIMEOUT_MS = 120_000; // stop after 2 minutes in total
const MAX_RETRIES = 2; // retry when the AI model is busy, or returns an empty answer

// Download the list of FREE models (the server only allows free models). Needs no key.
export async function fetchFreeModels() {
  const res = await fetch(MODELS_URL);
  if (!res.ok) throw new Error(`Could not load models (HTTP ${res.status})`);
  const json = await res.json();
  return json.data
    .filter((m) => m.pricing?.prompt === '0' && m.pricing?.completion === '0')
    .map((m) => ({ id: m.id, name: m.name || m.id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Thrown when the user clicks "Stop". The page treats it differently from a real error.
export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The current login token (Supabase refreshes it automatically).
async function getToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please log in again.');
  return token;
}

// A small helper for normal (non-streaming) calls to our backend.
// It adds the login token and turns { error: { message } } answers into normal JS errors.
export async function apiFetch(path, { method = 'GET', body } = {}) {
  const token = await getToken();
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null; // "No Content" (e.g. after a delete)
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(friendlyError(res.status, data?.error?.message));
  return data;
}

function friendlyError(status, serverMessage) {
  const hints = {
    401: 'Please log in again.',
    403: 'This model is not allowed.',
    404: 'This model was not found. Choose another model.',
    429: 'Too many requests.',
  };
  const text = serverMessage || hints[status] || 'The server returned an error.';
  return `${text} (HTTP ${status})`;
}

// Sends a POST request to one of our STREAMING endpoints and reads the answer piece by piece.
// Used by the Analyzer, Docs Q&A and the Agent. It handles: login token, retries when the AI
// is busy or answers empty, a 2-minute timeout, and the Stop button (signal).
//   onToken(textSoFar)    : called while the answer is being written
//   onUsage(remaining)    : how many AI calls the user has left today
//   onEvent(name, payload): our own server events, e.g. ("sources", [...]) in Docs Q&A
// Returns { text, events }.
export async function streamPost(path, body, { signal, onToken, onUsage, onEvent } = {}) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const token = await getToken(); // fresh login token every time

    // One controller that stops the request on a timeout OR when the user clicks Stop.
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, TIMEOUT_MS);
    const onUserAbort = () => controller.abort();
    signal?.addEventListener('abort', onUserAbort);

    try {
      const res = await fetch(path, {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        // The server always answers errors as { error: { code, message, requestId } }
        const errBody = await res.json().catch(() => ({}));
        const { code, message } = errBody?.error ?? {};
        // Retry only when the AI model is busy (AI_BUSY), never for OUR limits
        // (RATE_LIMITED, DAILY_LIMIT): retrying those would just fail again.
        if (code === 'AI_BUSY' && attempt < MAX_RETRIES) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        throw new Error(friendlyError(res.status, message));
      }

      const remaining = res.headers.get('X-Usage-Remaining');
      if (remaining !== null) onUsage?.(Number(remaining));

      // Read the stream piece by piece.
      const collector = createStreamCollector(onToken, onEvent);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        collector.push(decoder.decode(value, { stream: true }));
      }
      collector.flush();

      const { text, error, finishReason, thought, events } = collector.state;
      if (error) throw new Error(error);
      if (text.trim()) return { text, events };

      // Empty answer: free models sometimes do this when they are busy. Try again.
      if (attempt < MAX_RETRIES) {
        await sleep(1000);
        continue;
      }
      if (finishReason === 'length' && thought) {
        throw new Error('The model used all its tokens "thinking" and wrote no answer. Try another model.');
      }
      throw new Error('The model returned an empty answer (it may be busy). Try again or choose another model.');
    } catch (err) {
      if (err.name === 'AbortError') {
        if (signal?.aborted) throw new CancelledError();
        if (timedOut) throw new Error('The request timed out. Try again or pick a faster model.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onUserAbort);
    }
  }
  throw new Error('The AI service is busy. Please try again later.');
}

// Runs one analysis and streams the answer. Returns the full text.
export async function analyzeCode({ type, code, language, model, level, signal, onToken, onUsage }) {
  const { text } = await streamPost('/api/analyze', { type, code, language, model, level }, { signal, onToken, onUsage });
  return text;
}
