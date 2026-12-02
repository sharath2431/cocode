// Step 4 of RAG: build the instructions for the AI.
// The AI gets ONLY the retrieved chunks, numbered [S1], [S2] ..., and strict rules:
// use only these sources, cite them, and say so when the answer is not there.
// This "grounding" reduces hallucinations (the AI making things up).

export const NOT_FOUND_ANSWER = 'I could not find this in your documents.';

export const RAG_SYSTEM_PROMPT = `You answer questions using ONLY the numbered sources provided by the user.
Rules:
1. Use only facts from the sources. Do not use outside knowledge.
2. After every statement, cite the source(s) you used, like [S1] or [S2][S3].
3. If the sources do not contain the answer, reply exactly: "${NOT_FOUND_ANSWER}"
4. Keep the answer short and clear. Use Markdown. Put code in fenced code blocks.`;

export function formatSources(sources) {
  return sources
    .map(
      (s, i) =>
        `[S${i + 1}] ${s.documentName} (lines ${s.startLine}-${s.endLine})\n\`\`\`\n${s.content}\n\`\`\``
    )
    .join('\n\n');
}

export function buildRagMessages(question, sources) {
  return [
    { role: 'system', content: RAG_SYSTEM_PROMPT },
    { role: 'user', content: `Sources:\n\n${formatSources(sources)}\n\nQuestion: ${question}` },
  ];
}
