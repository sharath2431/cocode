// Main-page side of the test sandbox: sends code + tests to the Web Worker and waits.
// If the tests take too long (for example an endless loop), we TERMINATE the worker
// and start a fresh one next time. That is our timeout protection.

const TIMEOUT_MS = { python: 20_000, javascript: 5_000 }; // Python needs time to load the first time
let worker = null;
let nextId = 1;

function getWorker() {
  if (!worker) worker = new Worker(new URL('./runner.worker.js', import.meta.url), { type: 'module' });
  return worker;
}

export function runTests({ language, code, tests }) {
  return new Promise((resolve, reject) => {
    const w = getWorker();
    const id = nextId++;
    const timer = setTimeout(() => {
      w.terminate(); // kill the stuck code
      worker = null;
      resolve({
        timedOut: true,
        results: tests.map((t) => ({ name: t.name, passed: false, error: 'Timed out (endless loop?)' })),
      });
    }, TIMEOUT_MS[language] ?? 5_000);

    const onMessage = ({ data }) => {
      if (data.id !== id) return;
      clearTimeout(timer);
      w.removeEventListener('message', onMessage);
      if (data.ok) resolve(data.result);
      else reject(new Error(`Could not run the tests: ${data.error}`));
    };
    w.addEventListener('message', onMessage);
    w.postMessage({ id, language, code, tests });
  });
}

// Small helpers for the UI
export const passedCount = (run) => (run?.results || []).filter((r) => r.passed).length;
export const allPassed = (run) => !run?.loadError && run?.results?.length > 0 && run.results.every((r) => r.passed);
