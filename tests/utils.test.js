// Unit tests for small "pure" functions: same input -> same output, no internet needed.
// Run them with: npm test
import { describe, it, expect } from 'vitest';
import { createStreamCollector } from '../src/services/sse.js';
import { extractOptimizedCode, lineDiff } from '../src/utils/codeDiff.js';
import { detectLanguage } from '../src/utils/languages.js';
import { extractTimeComplexity, computeStats } from '../src/utils/stats.js';
import { buildSystemPrompt, buildUserMessage } from '../src/services/prompts.js';
import { timeAgo } from '../src/utils/history.js';

const sseLine = (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n`;

describe('createStreamCollector (reading streamed answers)', () => {
  it('joins the pieces into one answer', () => {
    const seen = [];
    const c = createStreamCollector((text) => seen.push(text));
    c.push(sseLine('Hel') + sseLine('lo'));
    c.push('data: [DONE]\n');
    expect(c.state.text).toBe('Hello');
    expect(seen).toEqual(['Hel', 'Hello']);
    expect(c.state.done).toBe(true);
  });

  it('handles a line that is split across two network chunks', () => {
    const c = createStreamCollector();
    const line = sseLine('split');
    c.push(line.slice(0, 15));
    c.push(line.slice(15));
    expect(c.state.text).toBe('split');
  });

  it('ignores comments and broken lines, and records errors', () => {
    const c = createStreamCollector();
    c.push(': OPENROUTER PROCESSING\n');
    c.push('data: {not json\n');
    c.push(`data: ${JSON.stringify({ error: { message: 'Overloaded' } })}\n`);
    expect(c.state.text).toBe('');
    expect(c.state.error).toBe('Overloaded');
  });
});

describe('code diff', () => {
  const answer = '## Optimized Code\n```python\nx = 2\n```\n## What Changed\n- y';

  it('takes the code block under "Optimized Code"', () => {
    expect(extractOptimizedCode(answer)).toBe('x = 2');
    expect(extractOptimizedCode('no code here')).toBeNull();
  });

  it('marks added and removed lines', () => {
    const rows = lineDiff('a\nb\nc', 'a\nB\nc');
    expect(rows.filter((r) => r.kind === 'removed').map((r) => r.text)).toEqual(['b']);
    expect(rows.filter((r) => r.kind === 'added').map((r) => r.text)).toEqual(['B']);
    expect(rows.filter((r) => r.kind === 'same')).toHaveLength(2);
  });
});

describe('detectLanguage', () => {
  it('uses the file extension, ignoring upper/lower case', () => {
    expect(detectLanguage('main.PY')).toBe('python');
    expect(detectLanguage('App.jsx')).toBe('javascript');
    expect(detectLanguage('notes.txt')).toBeNull();
  });
});

describe('stats', () => {
  it('reads the Big-O from the Time Complexity section only', () => {
    const text = '## Space Complexity\nO(1)\n## Time Complexity\nO(n log n)\n## Reasoning\nO(n)';
    expect(extractTimeComplexity(text)).toBe('O(n log n)');
  });

  it('counts analyses by language and type', () => {
    const now = new Date('2026-11-29T12:00:00');
    const history = [
      { type: 'explain', language: 'python', model: 'a', result: '', timestamp: now.getTime() },
      { type: 'bugs', language: 'python', model: 'b', result: '', timestamp: now.getTime() },
    ];
    const s = computeStats(history, now);
    expect(s.total).toBe(2);
    expect(s.topLanguage).toBe('Python');
    expect(s.modelsUsed).toBe(2);
    expect(s.trend.values.at(-1)).toBe(2); // both happened "today"
  });
});

describe('prompts', () => {
  it('adds the Beginner or Expert instruction', () => {
    expect(buildSystemPrompt('explain', 'beginner')).toMatch(/BEGINNER/);
    expect(buildSystemPrompt('explain', 'expert')).toMatch(/EXPERIENCED/);
    expect(() => buildSystemPrompt('nope')).toThrow();
  });

  it('wraps the code in a fenced block', () => {
    expect(buildUserMessage('x = 1', 'Python')).toBe('Language: Python\n\n```python\nx = 1\n```');
  });
});

describe('timeAgo', () => {
  it('prints short, friendly times', () => {
    const now = 1_000_000_000;
    expect(timeAgo(now - 10_000, now)).toBe('just now');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(timeAgo(now - 26 * 3_600_000, now)).toBe('1 day ago');
  });
});
