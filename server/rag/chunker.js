// Step 1 of RAG: split a document into small pieces ("chunks").
//
// Why? An AI model can only read a limited amount of text, and a search works better on
// small, focused pieces. We split by LINES (good for code and Markdown) and keep the line
// numbers, so every answer can say exactly where its information came from ("app.js, lines 10-42").
//
// Chunks OVERLAP by a few lines, so a sentence or a function that falls on a border is
// still complete in at least one chunk.

export const CHUNK_DEFAULTS = { maxLines: 40, maxChars: 1500, overlapLines: 5 };

export function chunkText(text, options = {}) {
  const { maxLines, maxChars, overlapLines } = { ...CHUNK_DEFAULTS, ...options };
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const chunks = [];
  let start = 0;

  while (start < lines.length) {
    // Grow the chunk line by line until it is too long (in lines or characters).
    let end = start;
    let chars = 0;
    while (end < lines.length && end - start < maxLines && (chars + lines[end].length <= maxChars || end === start)) {
      chars += lines[end].length + 1;
      end++;
    }

    const content = lines.slice(start, end).join('\n');
    if (content.trim()) {
      chunks.push({ index: chunks.length, content, startLine: start + 1, endLine: end });
    }
    if (end >= lines.length) break;
    // Next chunk starts a few lines back (overlap), but always moves forward.
    start = Math.max(end - overlapLines, start + 1);
  }
  return chunks;
}
