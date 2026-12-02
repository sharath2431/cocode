// "LLM-as-a-judge": a separate AI model rates the answers of the compared models.
//
// To make the judging fairer:
//  - the answers are ANONYMISED (the judge sees "Answer A", "Answer B", not the model names)
//  - the order is SHUFFLED, because judges tend to prefer the first answer ("position bias")
//  - the judge must use a fixed scale (1-10) for fixed criteria, and return JSON we check with Zod
// It is still an AI opinion, not ground truth — the page says so.
import { z } from 'zod';

const LETTERS = ['A', 'B', 'C'];

// Fisher-Yates shuffle. `random` is injectable so tests are predictable.
export function shuffle(items, random = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildJudgeMessages({ taskLabel, code, language, answers }) {
  const system = `You are a strict, fair reviewer of AI answers about code.
Rate each answer from 1 (very bad) to 10 (excellent) on:
- correctness: is it technically right for this code?
- clarity: is it easy to understand?
- completeness: does it cover what the task asks?
Reply with ONLY one JSON object, no Markdown, in exactly this shape:
{"scores": {"A": {"correctness": 8, "clarity": 7, "completeness": 9, "reason": "one short sentence"}, "B": {...}}}
Include every answer letter you were given.`;
  const user =
    `Task: ${taskLabel}\nLanguage: ${language}\n\nCode:\n\`\`\`\n${code}\n\`\`\`\n\n` +
    answers.map((a) => `### Answer ${a.letter}\n${a.text}`).join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const score = z.coerce.number().min(1).max(10);
const judgeSchema = z.object({
  scores: z.record(z.string(), z.object({ correctness: score, clarity: score, completeness: score, reason: z.string().max(500).optional() })),
});

// Returns { [letter]: { correctness, clarity, completeness, overall, reason } } or null.
export function parseJudgeOutput(text, letters) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = judgeSchema.safeParse(JSON.parse(text.slice(start, end + 1)));
    if (!parsed.success) return null;
    const out = {};
    for (const letter of letters) {
      const s = parsed.data.scores[letter];
      if (!s) return null; // every answer must be rated
      const overall = Math.round(((s.correctness + s.clarity + s.completeness) / 3) * 10) / 10;
      out[letter] = { correctness: s.correctness, clarity: s.clarity, completeness: s.completeness, overall, reason: s.reason ?? '' };
    }
    return out;
  } catch {
    return null;
  }
}

export { LETTERS };
