// Small helpers for saving simple settings in the browser (theme, model, level).
// localStorage can throw errors (private mode, full storage), so every call is wrapped in try/catch.
// The API key and the history are NOT stored here any more: the key is on the server,
// and the history is in the database.

export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback; // broken or missing data must never crash the app
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: ignore, the app still works */
  }
}

export const KEYS = {
  model: 'cocode_model',
  level: 'cocode_level',
  theme: 'cocode_theme',
};
