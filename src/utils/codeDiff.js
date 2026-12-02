// Helpers for the "Diff" view: original code vs. optimized code.
import { diffLines } from 'diff';

// Take the code block that is under "## Optimized Code" in the AI answer.
// Falls back to the first code block anywhere in the answer.
export function extractOptimizedCode(markdown) {
  if (!markdown) return null;
  const section = markdown.split(/##\s*Optimized Code/i)[1] ?? markdown;
  const match = section.match(/```[\w+#-]*\n([\s\S]*?)```/);
  return match ? match[1].replace(/\n$/, '') : null;
}

// Compare two texts line by line.
// Returns rows like { kind: 'added' | 'removed' | 'same', text, oldNo, newNo }.
export function lineDiff(original, optimized) {
  const rows = [];
  let oldNo = 1;
  let newNo = 1;
  for (const part of diffLines(original.replace(/\n?$/, '\n'), optimized.replace(/\n?$/, '\n'))) {
    const lines = part.value.replace(/\n$/, '').split('\n');
    for (const text of lines) {
      if (part.added) rows.push({ kind: 'added', text, newNo: newNo++ });
      else if (part.removed) rows.push({ kind: 'removed', text, oldNo: oldNo++ });
      else rows.push({ kind: 'same', text, oldNo: oldNo++, newNo: newNo++ });
    }
  }
  return rows;
}
