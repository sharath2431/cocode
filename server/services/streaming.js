// Shared helpers for STREAMED answers (Server-Sent Events) from our server to the browser.
import { createStreamCollector } from '../../src/services/sse.js';

// Start an SSE response with the right headers.
export function startStream(res, extraHeaders = {}) {
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    ...extraHeaders,
  });
  res.flushHeaders();
}

// Send one of OUR OWN events (not from the AI), e.g. the list of sources for Docs Q&A.
// The browser's stream reader recognises it by the "cocode_" key.
export function sendEvent(res, name, payload) {
  res.write(`data: ${JSON.stringify({ [`cocode_${name}`]: payload })}\n\n`);
}

// Forward the AI's stream to the browser piece by piece, and collect the full text.
// Returns the collector's state ({ text, error, ... }), or null if the browser disconnected.
export async function pipeStream(res, upstream) {
  const collector = createStreamCollector();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
      collector.push(decoder.decode(value, { stream: true }));
    }
  } catch (err) {
    if (err.name === 'AbortError') return null;
    throw err;
  }
  collector.flush();
  res.end();
  return collector.state;
}

// An AbortController that fires when the browser disconnects (e.g. the user clicks Stop),
// so we also stop the request to the AI provider.
export function abortOnClose(res) {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller;
}
