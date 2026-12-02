// The instructions for the bug-fixing AGENT, and the check of its answer.
//
// The agent must answer in a fixed JSON format, so our program (not a human) can use the
// answer: take the fixed code, take the tests, and run them. This is called
// "structured output". We never trust the AI's JSON blindly: Zod checks it.
import { z } from 'zod';

const LANGUAGE_RULES = {
  python: `Tests are Python snippets that use "assert". Each test runs after the solution code,
so it can call the solution's functions directly. Example test code: "assert add(2, 3) == 5"`,
  javascript: `Tests are JavaScript snippets. Use assert(condition, message) or
assert.equal(actual, expected). Each test runs after the solution code, so it can call the
solution's functions directly. Example test code: "assert.equal(add(2, 3), 5)"`,
};

export function buildAgentMessages({ language, code, previous }) {
  const system = `You are a careful debugging agent. Find the most important bug in the user's ${language} code,
fix it with the smallest possible change, and write small unit tests that prove the fix.
${LANGUAGE_RULES[language]}
Rules for tests:
- 3 to 6 tests. Include at least one test that FAILS on the original buggy code.
- Tests must be deterministic and fast: no input(), no files, no network, no random, no sleeping.
- Only call functions that exist in the code.
Reply with ONLY one JSON object (no Markdown, no text around it) in exactly this shape:
{"bug_summary": "one sentence", "explanation": "2-4 simple sentences", "fixed_code": "the full fixed code", "tests": [{"name": "short_snake_case_name", "code": "test code"}]}`;

  let user = `Language: ${language}\n\nCode:\n\`\`\`${language}\n${code}\n\`\`\``;
  if (previous) {
    // The agent loop: show the AI what happened when we ran its last attempt.
    const failed = previous.results.filter((r) => !r.passed);
    user += `\n\nYour previous fix did NOT pass the tests.\nPrevious fixed code:\n\`\`\`${language}\n${previous.fixed_code}\n\`\`\`\n`;
    if (previous.loadError) user += `The fixed code could not even run: ${previous.loadError}\n`;
    user += `Failed tests:\n${failed.map((r) => `- ${r.name}: ${r.error}`).join('\n') || '(none)'}\n`;
    user += 'Think about why it failed. Return a corrected fix and tests in the same JSON format.';
  }
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

// The shape we REQUIRE from the AI.
export const agentOutputSchema = z.object({
  bug_summary: z.string().min(1).max(500),
  explanation: z.string().min(1).max(3000),
  fixed_code: z.string().min(1).max(30_000),
  tests: z
    .array(z.object({ name: z.string().min(1).max(100), code: z.string().min(1).max(2000) }))
    .min(1)
    .max(8),
});

// Models sometimes wrap JSON in ```json fences or add a sentence around it.
// Take the text between the first "{" and the last "}", then parse and check it.
export function parseAgentOutput(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const result = agentOutputSchema.safeParse(JSON.parse(text.slice(start, end + 1)));
    if (!result.success) return null;
    // Make test names unique and safe to show.
    const seen = new Set();
    result.data.tests = result.data.tests.map((t, i) => {
      let name = t.name.replace(/[^\w-]/g, '_').slice(0, 60) || `test_${i + 1}`;
      if (seen.has(name)) name = `${name}_${i + 1}`;
      seen.add(name);
      return { name, code: t.code };
    });
    return result.data;
  } catch {
    return null;
  }
}
