// The four kinds of analysis and the instructions (prompts) we give the AI for each.
// Every prompt has the same 3 parts:
//   1. a ROLE        ("You are a senior code reviewer")
//   2. a FIXED FORMAT (exact headings, so the answer always looks the same)
//   3. the CODE, wrapped in ``` so the AI knows where the code starts and ends

export const ANALYSIS_TYPES = {
  explain: {
    label: 'Explain',
    tabLabel: 'Explanation',
    system: `You are an expert programming teacher. Explain code so a beginner understands it.
Answer in Markdown with exactly these sections:
## Simple Explanation
(2-3 sentences: what the code does and why)
## Step-by-Step Breakdown
(walk through the important lines or blocks in order)
## Key Concepts
(bullet list of the programming ideas used)`,
  },
  complexity: {
    label: 'Complexity',
    tabLabel: 'Complexity',
    system: `You are an algorithms expert. Analyse the time and space complexity of the code.
Answer in Markdown with exactly these sections:
## Time Complexity
(Big-O, for example O(n log n))
## Space Complexity
(Big-O)
## Reasoning
(explain how you got these values)
## Best / Average / Worst Case
(one line each)`,
  },
  bugs: {
    label: 'Find Bugs',
    tabLabel: 'Bug Report',
    system: `You are a careful senior code reviewer. Find problems in the code.
Answer in Markdown with exactly these sections:
## Critical Bugs
## Logical Issues
## Edge Cases
## Security Concerns
## Code Quality
For each problem give the line or part of the code and a suggested fix.
If a section has nothing, write "None found."`,
  },
  optimize: {
    label: 'Optimize',
    tabLabel: 'Optimized Code',
    system: `You are a performance and clean-code expert. Improve the code without changing what it does.
Answer in Markdown with exactly these sections:
## Optimized Code
(the full improved code in one fenced code block)
## What Changed
(bullet list)
## Performance Impact
(before vs after, in Big-O if relevant)`,
  },
};

// NEW: Beginner / Expert mode. The same analysis, but a different audience.
// We add one extra instruction to the end of the system prompt.
export const LEVELS = {
  beginner: {
    label: 'Beginner',
    instruction:
      'The reader is a BEGINNER programmer. Use very simple English and short sentences. ' +
      'Explain every technical word the first time you use it. Use a small everyday example where it helps.',
  },
  expert: {
    label: 'Expert',
    instruction:
      'The reader is an EXPERIENCED developer. Be concise and precise. Skip basic explanations ' +
      'and use correct technical terms.',
  },
};

// The full system prompt = the analysis instructions + the level instruction.
export function buildSystemPrompt(type, level = 'beginner') {
  const config = ANALYSIS_TYPES[type];
  if (!config) throw new Error(`Unknown analysis type: ${type}`);
  const levelText = (LEVELS[level] ?? LEVELS.beginner).instruction;
  return `${config.system}\n\n${levelText}`;
}

// Builds the user message: the language name + the code inside a fenced block.
export function buildUserMessage(code, language) {
  return `Language: ${language}\n\n\`\`\`${language.toLowerCase()}\n${code}\n\`\`\``;
}
