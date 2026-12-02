// Tests for the bug-fixing agent: the loop, the JSON check, and the /api/agent/step route.
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { runAgent } from '../src/agent/agentLoop.js';
import { parseAgentOutput, buildAgentMessages } from '../server/agent/agentPrompt.js';
import { createApp } from '../server/app.js';

const proposal = (fixed) => ({
  bug_summary: 'Off-by-one error',
  explanation: 'right should be len - 1',
  fixed_code: fixed,
  tests: [{ name: 't1', code: 'assert f() == 1' }],
});
const pass = { results: [{ name: 't1', passed: true }] };
const fail = { results: [{ name: 't1', passed: false, error: 'AssertionError' }] };

describe('agent loop', () => {
  it('stops after the first attempt when the fixed code passes', async () => {
    const askStep = vi.fn(async () => proposal('good'));
    const runTests = vi.fn(async ({ code }) => (code === 'good' ? pass : fail));
    const steps = [];
    const r = await runAgent({ language: 'python', code: 'bad', model: 'm', askStep, runTests, onStep: (s) => steps.push(s) });
    expect(r.status).toBe('fixed');
    expect(askStep).toHaveBeenCalledTimes(1);
    expect(runTests).toHaveBeenCalledTimes(2); // original + fixed
    expect(steps.find((s) => s.key === 'orig-1' && s.status === 'done').detail).toMatch(/bug is confirmed/);
  });

  it('tries again with the test errors as feedback', async () => {
    const askStep = vi.fn().mockResolvedValueOnce(proposal('still-bad')).mockResolvedValueOnce(proposal('good'));
    const runTests = vi.fn(async ({ code }) => (code === 'good' ? pass : fail));
    const r = await runAgent({ language: 'python', code: 'bad', model: 'm', askStep, runTests });
    expect(r.status).toBe('fixed');
    expect(r.attempts).toHaveLength(2);
    expect(askStep.mock.calls[1][0].previous).toEqual({ fixed_code: 'still-bad', results: fail.results, loadError: undefined });
  });

  it('gives up after 3 attempts', async () => {
    const askStep = vi.fn(async () => proposal('bad-again'));
    const runTests = vi.fn(async () => fail);
    const r = await runAgent({ language: 'python', code: 'bad', model: 'm', askStep, runTests });
    expect(r.status).toBe('not_fixed');
    expect(askStep).toHaveBeenCalledTimes(3);
  });

  it('retries once when the AI returns invalid JSON', async () => {
    const askStep = vi.fn().mockRejectedValueOnce(new Error('did not return valid JSON')).mockResolvedValueOnce(proposal('good'));
    const r = await runAgent({ language: 'python', code: 'bad', model: 'm', askStep, runTests: async ({ code }) => (code === 'good' ? pass : fail) });
    expect(r.status).toBe('fixed');
  });
});

describe('parseAgentOutput (structured output check)', () => {
  const valid = { bug_summary: 'b', explanation: 'e', fixed_code: 'x = 1', tests: [{ name: 'a b', code: 'assert x == 1' }, { name: 'a b', code: 'assert True' }] };

  it('accepts JSON wrapped in ```json fences and makes test names safe and unique', () => {
    const out = parseAgentOutput('Sure!\n```json\n' + JSON.stringify(valid) + '\n```');
    expect(out.fixed_code).toBe('x = 1');
    expect(out.tests.map((t) => t.name)).toEqual(['a_b', 'a_b_2']);
  });

  it('rejects text that is not the required JSON', () => {
    expect(parseAgentOutput('no json here')).toBeNull();
    expect(parseAgentOutput('{"bug_summary": "only this"}')).toBeNull();
  });

  it('gives the AI the previous failures in the next attempt', () => {
    const msgs = buildAgentMessages({ language: 'python', code: 'c', previous: { fixed_code: 'f', results: [{ name: 't1', passed: false, error: 'IndexError' }] } });
    expect(msgs[1].content).toContain('did NOT pass');
    expect(msgs[1].content).toContain('t1: IndexError');
  });
});

describe('POST /api/agent/step', () => {
  function makeApp(aiText) {
    return createApp({
      config: { openRouterKey: 'k', dailyLimit: 30, rateLimitPerMinute: 100, generalRateLimitPerMinute: 1000 },
      verifyUser: async (t) => (t === 'good' ? { id: 'u1' } : null),
      countToday: async () => 0,
      logUsage: async () => {},
      isFreeModel: async (m) => m.endsWith(':free'),
      fetchImpl: vi.fn(async () => Response.json({ choices: [{ message: { content: aiText } }], usage: { total_tokens: 10 } })),
    });
  }
  const body = { language: 'python', code: 'def f(): return 0', model: 'm:free' };
  const valid = JSON.stringify({ bug_summary: 'b', explanation: 'e', fixed_code: 'def f(): return 1', tests: [{ name: 't', code: 'assert f() == 1' }] });

  it('returns the checked JSON from the AI', async () => {
    const res = await request(makeApp(valid)).post('/api/agent/step').set('Authorization', 'Bearer good').send(body);
    expect(res.status).toBe(200);
    expect(res.body.fixed_code).toBe('def f(): return 1');
  });

  it('returns a clear error when the AI answer is not valid JSON (502)', async () => {
    const res = await request(makeApp('I think the bug is...')).post('/api/agent/step').set('Authorization', 'Bearer good').send(body);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AGENT_BAD_OUTPUT');
  });

  it('only supports Python and JavaScript (400)', async () => {
    const res = await request(makeApp(valid)).post('/api/agent/step').set('Authorization', 'Bearer good').send({ ...body, language: 'cobol' });
    expect(res.status).toBe(400);
  });
});
