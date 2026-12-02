// Reads a streamed AI answer. Used by BOTH the browser and the backend server.
//
// The AI server sends "Server-Sent Events" (SSE): plain text lines like
//   data: {"choices":[{"delta":{"content":"Hello"}}]}
//   : OPENROUTER PROCESSING        <- a comment to keep the connection alive (ignored)
//   data: [DONE]                   <- the end
//
// createStreamCollector() gives you push(textChunk). Call it with every piece of text that
// arrives from the network. It collects the answer in state.text.

// onToken(textSoFar): called whenever new answer text arrives.
// onEvent(name, payload): called for OUR OWN server events, e.g. ("sources", [...]) in Docs Q&A.
export function createStreamCollector(onToken, onEvent) {
  const state = {
    events: {}, // our own events, e.g. events.sources
    text: '', // the answer so far
    finishReason: null, // why the model stopped: 'stop' = normal, 'length' = hit the token limit
    thought: false, // true if a "thinking" model sent hidden reasoning tokens
    error: null, // an error message sent inside the stream
    done: false, // true after "data: [DONE]"
  };
  let buffer = ''; // a network chunk can end in the middle of a line, so we keep the rest

  function handleLine(rawLine) {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return; // skip empty lines and comments
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') {
      state.done = true;
      return;
    }
    let json;
    try {
      json = JSON.parse(payload);
    } catch {
      return; // ignore a broken line instead of crashing
    }
    // Our own server events look like { "cocode_sources": [...] }
    const ownKey = Object.keys(json).find((k) => k.startsWith('cocode_'));
    if (ownKey) {
      const name = ownKey.slice('cocode_'.length);
      state.events[name] = json[ownKey];
      onEvent?.(name, json[ownKey]);
      return;
    }
    if (json.error) {
      state.error = json.error.message || 'The model stopped with an error.';
      return;
    }
    const choice = json.choices?.[0];
    if (choice?.finish_reason) state.finishReason = choice.finish_reason;
    if (choice?.delta?.reasoning) state.thought = true;
    const piece = choice?.delta?.content;
    if (piece) {
      state.text += piece;
      onToken?.(state.text);
    }
  }

  function push(chunkText) {
    buffer += chunkText;
    const lines = buffer.split('\n');
    buffer = lines.pop(); // the last piece may be incomplete: keep it for the next push
    lines.forEach(handleLine);
  }

  // Call at the very end, in case the last line had no "\n".
  function flush() {
    if (buffer) handleLine(buffer);
    buffer = '';
  }

  return { push, flush, state };
}
