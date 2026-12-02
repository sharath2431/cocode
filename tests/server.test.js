// Tests for the backend. We pass FAKE dependencies (fake login, fake database, fake OpenRouter),
// so the tests run without internet, without a database and without a real API key.
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { loadConfig, missingSettings } from '../server/config.js';

// A fake OpenRouter that "streams" the given text in two pieces.
function fakeOpenRouter(text) {
  const half = Math.ceil(text.length / 2);
  const body =
    [text.slice(0, half), text.slice(half)]
      .map((c) => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`)
      .join('') + 'data: [DONE]\n\n';
  return vi.fn(async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
}

function makeApp(overrides = {}, configOverrides = {}) {
  const deps = {
    config: { openRouterKey: 'secret-key', dailyLimit: 3, rateLimitPerMinute: 100, appUrl: 'http://test', ...configOverrides },
    verifyUser: vi.fn(async (token) => (token === 'good-token' ? { id: 'user-1' } : null)),
    countToday: vi.fn(async () => 0),
    logUsage: vi.fn(async () => {}),
    saveAnalysis: vi.fn(async () => {}),
    isFreeModel: vi.fn(async (id) => id.endsWith(':free')),
    fetchImpl: fakeOpenRouter('## Simple Explanation\nIt adds.'),
    ...overrides,
  };
  return { app: createApp(deps), deps };
}

const validBody = { type: 'explain', code: 'x = 1 + 1', language: 'python', model: 'some/model:free', level: 'beginner' };
const post = (app, body = validBody, token = 'good-token') =>
  request(app).post('/api/analyze').set('Authorization', `Bearer ${token}`).send(body);

describe('authentication', () => {
  it('rejects a request without a token (401)', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/analyze').send(validBody);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an invalid token (401) and never calls the AI', async () => {
    const { app, deps } = makeApp();
    const res = await post(app, validBody, 'bad-token');
    expect(res.status).toBe(401);
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });
});

describe('input validation', () => {
  it('rejects bad input with a clear message (400)', async () => {
    const { app } = makeApp();
    const cases = [
      [{ ...validBody, type: 'hack' }, 'Unknown analysis type.'],
      [{ ...validBody, code: '   ' }, 'Please paste some code first.'],
      [{ ...validBody, code: 'x'.repeat(20_001) }, 'Code is too long (max 20000 characters).'],
      [{ ...validBody, level: 'genius' }, 'Unknown level.'],
    ];
    for (const [body, message] of cases) {
      const res = await post(app, body);
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe(message);
    }
  });

  it('rejects broken JSON (400)', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/analyze')
      .set('Authorization', 'Bearer good-token')
      .set('Content-Type', 'application/json')
      .send('{not json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('fills in the default level "beginner"', async () => {
    const { app, deps } = makeApp();
    const { level, ...withoutLevel } = validBody;
    await post(app, withoutLevel);
    expect(JSON.parse(deps.fetchImpl.mock.calls[0][1].body).messages[0].content).toMatch(/BEGINNER/);
  });
});

describe('limits', () => {
  it('allows only free models (403)', async () => {
    const { app } = makeApp();
    const res = await post(app, { ...validBody, model: 'openai/gpt-4o' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MODEL_NOT_ALLOWED');
  });

  it('enforces the daily limit per user (429)', async () => {
    const { app, deps } = makeApp({ countToday: vi.fn(async () => 3) });
    const res = await post(app);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('DAILY_LIMIT');
    expect(deps.fetchImpl).not.toHaveBeenCalled();
  });

  it('enforces the rate limit per IP address (429)', async () => {
    const { app } = makeApp({}, { rateLimitPerMinute: 2 });
    expect((await post(app)).status).toBe(200);
    expect((await post(app)).status).toBe(200);
    const third = await post(app);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('the happy path', () => {
  it('streams the answer, keeps the key secret, and saves the result', async () => {
    const { app, deps } = makeApp();
    const res = await post(app);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    expect(res.headers['x-usage-remaining']).toBe('2');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.text).toContain('[DONE]');
    expect(res.text).not.toContain('secret-key'); // the key is never sent to the browser

    const [, options] = deps.fetchImpl.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer secret-key');

    expect(deps.logUsage).toHaveBeenCalledWith('good-token', 'user-1');
    expect(deps.saveAnalysis).toHaveBeenCalledWith(
      'good-token',
      expect.objectContaining({ user_id: 'user-1', type: 'explain', result: '## Simple Explanation\nIt adds.' })
    );
  });

  it('still answers the user if saving to the database fails', async () => {
    const { app } = makeApp({ saveAnalysis: vi.fn(async () => Promise.reject(new Error('db down'))) });
    const res = await post(app);
    expect(res.status).toBe(200);
    expect(res.text).toContain('It adds.');
  });
});

describe('error handling', () => {
  const upstreamError = (status, message = 'x') =>
    vi.fn(async () => Response.json({ error: { message } }, { status }));

  it('turns AI provider errors into clear errors', async () => {
    const cases = [
      [429, 429, 'AI_BUSY'],
      [401, 502, 'AI_KEY_INVALID'],
      [404, 400, 'MODEL_NOT_FOUND'],
      [500, 502, 'AI_ERROR'],
    ];
    for (const [upstreamStatus, ourStatus, code] of cases) {
      const { app, deps } = makeApp({ fetchImpl: upstreamError(upstreamStatus) });
      const res = await post(app);
      expect(res.status).toBe(ourStatus);
      expect(res.body.error.code).toBe(code);
      expect(deps.saveAnalysis).not.toHaveBeenCalled();
    }
  });

  it('hides internal details of unexpected errors (500) but includes a request ID', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = makeApp({ countToday: vi.fn(async () => { throw new Error('secret internal detail'); }) });
    const res = await post(app);
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL');
    expect(res.body.error.message).not.toContain('secret internal detail');
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
    spy.mockRestore();
  });

  it('explains when the server key is missing (500)', async () => {
    const { app } = makeApp({}, { openRouterKey: '' });
    const res = await post(app);
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('CONFIG_MISSING');
  });

  it('answers unknown API routes with a JSON 404', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/nothing-here');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('config', () => {
  it('reads settings from the environment and lists missing ones', () => {
    const config = loadConfig({ OPENROUTER_API_KEY: 'k', DAILY_LIMIT: '5' });
    expect(config.dailyLimit).toBe(5);
    expect(config.rateLimitPerMinute).toBe(20);
    expect(missingSettings(config)).toEqual(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']);
  });
});
