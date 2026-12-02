// Step 2 of RAG: turn text into EMBEDDINGS.
//
// An embedding is a list of numbers (a vector) that represents the MEANING of a text.
// Texts with similar meaning get vectors that point in a similar direction, even if they
// use different words ("log in" vs. "authentication"). That makes "semantic search" possible.
//
// We use OpenRouter's embeddings API with the same secret key. The default model is free.
import { AppError } from '../errors.js';

const EMBEDDINGS_URL = 'https://openrouter.ai/api/v1/embeddings';
const BATCH_SIZE = 32; // send many chunks in one request, but not too many

export function createEmbedder({ fetchImpl = fetch, apiKey, model, appUrl }) {
  async function embedBatch(texts) {
    const res = await fetchImpl(EMBEDDINGS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': appUrl,
        'X-Title': 'Cocode',
      },
      body: JSON.stringify({ model, input: texts }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(body.data)) {
      const status = res.status === 429 ? 429 : 502;
      const code = res.status === 429 ? 'AI_BUSY' : 'EMBEDDING_ERROR';
      throw new AppError(status, code, `Could not create embeddings (${body?.error?.message || `HTTP ${res.status}`}).`);
    }
    // The API may return items in any order: sort by index to match our input order.
    return body.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }

  return {
    model,
    async embed(texts) {
      const vectors = [];
      for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        vectors.push(...(await embedBatch(texts.slice(i, i + BATCH_SIZE))));
      }
      return vectors;
    },
  };
}
