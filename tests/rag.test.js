// Tests for Docs Q&A (RAG): chunking, the grounded prompt, and the /api/rag routes.
// Embeddings, the vector database and the AI are FAKES, so no internet or keys are needed.
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { chunkText } from '../server/rag/chunker.js';
import { buildRagMessages, NOT_FOUND_ANSWER } from '../server/rag/prompt.js';
import { createStreamCollector } from '../src/services/sse.js';

const DOC_ID = '11111111-1111-4111-8111-111111111111';
const lines = (n) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n');

describe('chunkText', () => {
  it('keeps a short text as one chunk with line numbers', () => {
    expect(chunkText('a\nb\nc')).toEqual([{ index: 0, content: 'a\nb\nc', startLine: 1, endLine: 3 }]);
  });

  it('splits long texts into overlapping chunks', () => {
    const chunks = chunkText(lines(100), { maxLines: 40, overlapLines: 5 });
    expect(chunks.map((c) => [c.startLine, c.endLine])).toEqual([[1, 40], [36, 75], [71, 100]]);
  });

  it('also limits chunks by number of characters', () => {
    const text = Array.from({ length: 10 }, () => 'x'.repeat(500)).join('\n');
    const chunks = chunkText(text, { maxChars: 1500, overlapLines: 0 });
    expect(chunks.every((c) => c.content.length <= 1510)).toBe(true);
    expect(chunks.length).toBeGreaterThan(3);
  });

  it('skips empty parts', () => {
    expect(chunkText('\n\n\n')).toEqual([]);
  });
});

describe('RAG prompt', () => {
  it('numbers the sources and tells the AI to use only them', () => {
    const [system, user] = buildRagMessages('How do I log in?', [
      { documentName: 'auth.js', startLine: 1, endLine: 9, content: 'function login() {}' },
    ]);
    expect(system.content).toMatch(/ONLY/);
    expect(system.content).toContain(NOT_FOUND_ANSWER);
    expect(user.content).toContain('[S1] auth.js (lines 1-9)');
    expect(user.content).toContain('Question: How do I log in?');
  });
});

describe('stream reader: our own events', () => {
  it('reads a cocode_sources event before the answer', () => {
    const events = [];
    const c = createStreamCollector(undefined, (name, payload) => events.push([name, payload]));
    c.push(`data: ${JSON.stringify({ cocode_sources: [{ label: 'S1' }] })}\n`);
    c.push(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Hi [S1]' } }] })}\n`);
    expect(events).toEqual([['sources', [{ label: 'S1' }]]]);
    expect(c.state.text).toBe('Hi [S1]');
  });
});

// ---- Routes ----
function sse(text) {
  return `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`;
}

function makeApp({ matches = [], docCount = 0, ...overrides } = {}) {
  const deps = {
    config: { openRouterKey: 'k', dailyLimit: 30, rateLimitPerMinute: 100, generalRateLimitPerMinute: 1000, maxDocumentsPerUser: 2 },
    verifyUser: vi.fn(async (t) => (t === 'good' ? { id: 'u1' } : null)),
    countToday: vi.fn(async () => 0),
    logUsage: vi.fn(async () => {}),
    isFreeModel: vi.fn(async (m) => m.endsWith(':free')),
    embedder: { model: 'emb:free', embed: vi.fn(async (texts) => texts.map(() => [0.1, 0.2, 0.3])) },
    rag: {
      listDocuments: vi.fn(async () => [{ id: DOC_ID, name: 'a.md' }]),
      countDocuments: vi.fn(async () => docCount),
      insertDocument: vi.fn(async (_t, row) => ({ id: DOC_ID, ...row })),
      insertChunks: vi.fn(async () => {}),
      deleteDocument: vi.fn(async (_t, id) => (id === DOC_ID ? 1 : 0)),
      matchChunks: vi.fn(async () => matches),
    },
    fetchImpl: vi.fn(async () => new Response(sse('Login is in auth.js [S1].'), { status: 200 })),
    ...overrides,
  };
  return { app: createApp(deps), deps };
}
const auth = (r) => r.set('Authorization', 'Bearer good');

describe('POST /api/rag/documents (upload)', () => {
  it('chunks the file, creates embeddings and stores chunks with line numbers', async () => {
    const { app, deps } = makeApp();
    const res = await auth(request(app).post('/api/rag/documents')).send({ name: 'notes.md', content: lines(60) });
    expect(res.status).toBe(201);
    expect(res.body.document.chunk_count).toBe(2);
    expect(deps.embedder.embed).toHaveBeenCalledTimes(1);
    const rows = deps.rag.insertChunks.mock.calls[0][1];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ document_id: DOC_ID, user_id: 'u1', start_line: 1, end_line: 40, embedding: [0.1, 0.2, 0.3], embedding_model: 'emb:free' });
  });

  it('refuses empty files (400) and too many documents (409)', async () => {
    expect((await auth(request(makeApp().app).post('/api/rag/documents')).send({ name: 'x.md', content: '   ' })).status).toBe(400);
    const full = await auth(request(makeApp({ docCount: 2 }).app).post('/api/rag/documents')).send({ name: 'x.md', content: 'hi' });
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe('TOO_MANY_DOCUMENTS');
  });

  it('removes the half-saved document if saving chunks fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app, deps } = makeApp();
    deps.rag.insertChunks.mockRejectedValueOnce(new Error('db down'));
    const res = await auth(request(app).post('/api/rag/documents')).send({ name: 'a.md', content: 'hello' });
    expect(res.status).toBe(500);
    expect(deps.rag.deleteDocument).toHaveBeenCalledWith('good', DOC_ID);
    spy.mockRestore();
  });

  it('needs a login (401)', async () => {
    expect((await request(makeApp().app).get('/api/rag/documents')).status).toBe(401);
  });
});

describe('POST /api/rag/ask', () => {
  const match = { id: 7, document_id: DOC_ID, document_name: 'auth.js', start_line: 3, end_line: 20, content: 'function login() {}', similarity: 0.8123 };

  it('retrieves chunks, sends the sources first, then streams a grounded answer', async () => {
    const { app, deps } = makeApp({ matches: [match] });
    const res = await auth(request(app).post('/api/rag/ask')).send({ question: 'Where is login?', model: 'm:free', documentIds: [DOC_ID] });
    expect(res.status).toBe(200);

    // vector search was called with the question's embedding and the chosen documents
    expect(deps.rag.matchChunks).toHaveBeenCalledWith('good', expect.objectContaining({ embedding: [0.1, 0.2, 0.3], model: 'emb:free', documentIds: [DOC_ID] }));

    // the AI only got the retrieved chunk, labelled S1
    const sent = JSON.parse(deps.fetchImpl.mock.calls[0][1].body);
    expect(sent.messages[1].content).toContain('[S1] auth.js (lines 3-20)');

    // the stream: sources event, then the answer
    const c = createStreamCollector();
    c.push(res.text);
    expect(c.state.events.sources[0]).toMatchObject({ label: 'S1', documentName: 'auth.js', similarity: 0.812 });
    expect(c.state.text).toBe('Login is in auth.js [S1].');
    expect(res.text.indexOf('cocode_sources')).toBeLessThan(res.text.indexOf('Login is in'));
  });

  it('answers "not found" WITHOUT calling the AI when nothing matches', async () => {
    const { app, deps } = makeApp({ matches: [] });
    const res = await auth(request(app).post('/api/rag/ask')).send({ question: 'Anything?', model: 'm:free' });
    const c = createStreamCollector();
    c.push(res.text);
    expect(c.state.text).toBe(NOT_FOUND_ANSWER);
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it('applies the same rules as the Analyzer (free models, daily limit)', async () => {
    expect((await auth(request(makeApp().app).post('/api/rag/ask')).send({ question: 'Hello?', model: 'paid/model' })).status).toBe(403);
    const limited = makeApp({ countToday: vi.fn(async () => 30) });
    expect((await auth(request(limited.app).post('/api/rag/ask')).send({ question: 'Hello?', model: 'm:free' })).status).toBe(429);
  });
});

describe('DELETE /api/rag/documents/:id', () => {
  it('deletes your document (204) and returns 404 for others', async () => {
    const { app } = makeApp();
    expect((await auth(request(app).delete(`/api/rag/documents/${DOC_ID}`))).status).toBe(204);
    expect((await auth(request(app).delete('/api/rag/documents/22222222-2222-4222-8222-222222222222'))).status).toBe(404);
  });
});
