// Tests for the model comparison: parallel runs, measurements, and the anonymous judge.
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { parseJudgeOutput, shuffle } from '../server/compare/judge.js';

describe('judge helpers', () => {
  it('shuffle keeps all items', () => {
    expect(shuffle([1, 2, 3]).sort()).toEqual([1, 2, 3]);
  });

  it('parses scores, computes the overall average, and requires every answer', () => {
    const text = 'Result: {"scores": {"A": {"correctness": 9, "clarity": 8, "completeness": 7, "reason": "good"}, "B": {"correctness": "4", "clarity": 5, "completeness": 6}}}';
    const out = parseJudgeOutput(text, ['A', 'B']);
    expect(out.A.overall).toBe(8);
    expect(out.B.correctness).toBe(4); // "4" was turned into a number
    expect(parseJudgeOutput(text, ['A', 'B', 'C'])).toBeNull(); // C missing
    expect(parseJudgeOutput('{"scores": {"A": {"correctness": 99, "clarity": 1, "completeness": 1}}}', ['A'])).toBeNull(); // out of range
  });
});

function makeApp({ fail = [], judgeText, thinking = [] } = {}) {
  const fetchImpl = vi.fn(async (_url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.messages[0].content.includes('strict, fair reviewer')) {
      // The judge: find which letter has which answer, and give model "fast:free" the best score.
      const user = body.messages[1].content;
      const letters = [...user.matchAll(/### Answer ([ABC])\n(.*)/g)].map((m) => [m[1], m[2]]);
      const scores = Object.fromEntries(letters.map(([l, t]) => [l, t.includes('quick') ? { correctness: 9, clarity: 9, completeness: 9 } : { correctness: 5, clarity: 5, completeness: 5 }]));
      return Response.json({ choices: [{ message: { content: judgeText ?? JSON.stringify({ scores }) } }] });
    }
    if (fail.includes(body.model)) return Response.json({ error: { message: 'down' } }, { status: 500 });
    if (thinking.includes(body.model)) return Response.json({ choices: [{ message: { content: '' }, finish_reason: 'length' }] });
    const content = body.model === 'fast:free' ? 'quick answer' : 'long answer'; // answers do not contain the model name
    return Response.json({ choices: [{ message: { content } }], usage: { prompt_tokens: 50, completion_tokens: 20, cost: 0 } });
  });
  const app = createApp({
    config: { openRouterKey: 'k', dailyLimit: 30, rateLimitPerMinute: 100, generalRateLimitPerMinute: 1000 },
    verifyUser: async (t) => (t === 'good' ? { id: 'u1' } : null),
    countToday: async () => 0,
    logUsage: vi.fn(async () => {}),
    isFreeModel: async (m) => m.endsWith(':free'),
    fetchImpl,
    random: () => 0.99, // no shuffle in tests (predictable)
  });
  return { app, fetchImpl };
}
const body = { type: 'explain', code: 'x = 1', language: 'python', models: ['fast:free', 'slow:free'] };
const post = (app, b = body) => request(app).post('/api/compare').set('Authorization', 'Bearer good').send(b);

describe('POST /api/compare', () => {
  it('runs every model, measures it, and maps the anonymous judge scores back to the models', async () => {
    const { app, fetchImpl } = makeApp();
    const res = await post(app);
    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3); // 2 models + 1 judge
    const [fast, slow] = res.body.results;
    expect(fast).toMatchObject({ model: 'fast:free', ok: true, promptTokens: 50, completionTokens: 20, costUsd: 0, answer: 'quick answer' });
    expect(slow.answer).toBe('long answer');
    expect(typeof fast.latencyMs).toBe('number');
    expect(res.body.judge.scores['fast:free'].overall).toBe(9);
    expect(res.body.judge.scores['slow:free'].overall).toBe(5);
  });

  it('the judge never sees the model names', async () => {
    const { app, fetchImpl } = makeApp();
    await post(app);
    const judgeCall = fetchImpl.mock.calls.map((c) => JSON.parse(c[1].body)).find((b) => b.messages[0].content.includes('reviewer'));
    expect(judgeCall.messages[1].content).toContain('### Answer A');
    expect(judgeCall.messages[1].content).toContain('### Answer B');
    expect(judgeCall.messages[1].content).not.toContain('fast:free');
    expect(judgeCall.messages[1].content).not.toContain('slow:free');
  });

  it('one failing model does not break the comparison', async () => {
    const { app } = makeApp({ fail: ['slow:free'] });
    const res = await post(app);
    expect(res.status).toBe(200);
    expect(res.body.results[1]).toMatchObject({ model: 'slow:free', ok: false });
    expect(res.body.judge.scores['fast:free']).toBeTruthy();
  });

  it('explains an empty answer caused by the token limit, and gives models a bigger token budget', async () => {
    const { app, fetchImpl } = makeApp({ thinking: ['slow:free'] });
    const res = await post(app);
    expect(res.body.results[1]).toMatchObject({ ok: false, error: expect.stringMatching(/hidden reasoning/) });
    const modelCall = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(modelCall.max_tokens).toBe(8192);
  });

  it('still returns the results if the judge answer is invalid', async () => {
    const { app } = makeApp({ judgeText: 'I like answer A best.' });
    const res = await post(app);
    expect(res.body.results.every((r) => r.ok)).toBe(true);
    expect(res.body.judge.error).toMatch(/valid scores/);
  });

  it('validates the request: 2-3 different free models', async () => {
    const { app } = makeApp();
    expect((await post(app, { ...body, models: ['fast:free'] })).status).toBe(400);
    expect((await post(app, { ...body, models: ['fast:free', 'fast:free'] })).body.error.message).toBe('Choose different models.');
    expect((await post(app, { ...body, models: ['fast:free', 'gpt-4o'] })).status).toBe(403);
  });
});
