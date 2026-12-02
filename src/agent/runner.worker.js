// A WEB WORKER: runs code in a separate background thread of the browser.
// Why? 1) Safety: the code runs in the user's own browser, isolated from the page (no access
//         to the page, cookies or login), and NEVER on our server.
//      2) If the code loops forever, the main page stays responsive and we can kill the worker.
//
// Python runs with Pyodide (the real Python interpreter compiled to WebAssembly).
// JavaScript runs with `new Function(...)`, inside this isolated worker.
import { PYTHON_TEST_RUNNER } from './pythonRunner.js';

export const PYODIDE_VERSION = '314.0.8';
const PYODIDE_URL = `https://cdn.jsdelivr.net/npm/pyodide@${PYODIDE_VERSION}/`;

let pyodidePromise = null; // load Pyodide once (about 10 MB), then reuse it

async function getPython() {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      const { loadPyodide } = await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`);
      const py = await loadPyodide({ indexURL: PYODIDE_URL });
      py.runPython(PYTHON_TEST_RUNNER);
      return py;
    })();
  }
  return pyodidePromise;
}

async function runPython(code, tests) {
  const py = await getPython();
  const run = py.globals.get('_cocode_run');
  try {
    return JSON.parse(run(code, JSON.stringify(tests)));
  } finally {
    run.destroy(); // free the Python object
  }
}

function runJavaScript(code, tests) {
  const logs = [];
  const fakeConsole = { log: (...a) => logs.push(a.map(String).join(' ')), error: (...a) => logs.push(a.map(String).join(' ')) };
  const assert = (condition, message) => {
    if (!condition) throw new Error(message || 'Assertion failed');
  };
  assert.equal = (actual, expected, message) =>
    assert(JSON.stringify(actual) === JSON.stringify(expected), message || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

  // First check that the solution itself loads (syntax errors etc.).
  try {
    new Function('console', 'assert', code)(fakeConsole, assert);
  } catch (e) {
    return { loadError: `${e.name}: ${e.message}`, results: [], output: logs.join('\n') };
  }
  // Each test runs with a fresh copy of the solution, so tests cannot affect each other.
  const results = tests.map((t) => {
    try {
      new Function('console', 'assert', `${code}\n;\n${t.code}`)(fakeConsole, assert);
      return { name: t.name, passed: true };
    } catch (e) {
      return { name: t.name, passed: false, error: `${e.name}: ${e.message}` };
    }
  });
  return { results, output: logs.join('\n').slice(-2000) };
}

self.onmessage = async ({ data }) => {
  const { id, language, code, tests } = data;
  try {
    const result = language === 'python' ? await runPython(code, tests) : runJavaScript(code, tests);
    self.postMessage({ id, ok: true, result });
  } catch (e) {
    self.postMessage({ id, ok: false, error: e.message || String(e) });
  }
};
