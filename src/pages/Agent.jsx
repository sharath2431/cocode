// Bug-Fix Agent: the AI finds a bug, proposes a fix, writes tests, and the tests RUN in your
// browser (sandboxed). If the fix fails, the agent tries again with the errors (max 3 times).
import { useEffect, useRef, useState } from 'react';
import { Bot, Play, Square, CheckCircle2, XCircle, Loader2, AlertTriangle, Wand2, Copy, Check, ShieldCheck } from 'lucide-react';
import CodeEditor from '../components/CodeEditor';
import DiffView from '../components/DiffView';
import { apiFetch, fetchFreeModels } from '../services/api';
import { runAgent, MAX_ATTEMPTS } from '../agent/agentLoop';
import { runTests } from '../agent/runTests';
import { readJSON, writeJSON, KEYS } from '../utils/storage';

const SAMPLES = {
  python: `def average(numbers):
    total = 0
    for i in range(len(numbers) + 1):
        total += numbers[i]
    return total / len(numbers)`,
  javascript: `function countVowels(text) {
  let count = 0;
  for (const ch of text) {
    if ("aeiou".includes(ch)) count++;
  }
  return count; // bug: uppercase vowels are not counted
}`,
};
const SUPPORTED = ['python', 'javascript'];

const STATUS_ICON = {
  running: <Loader2 size={16} className="animate-spin text-brand" />,
  done: <CheckCircle2 size={16} className="text-emerald-500" />,
  warning: <AlertTriangle size={16} className="text-amber-500" />,
  error: <XCircle size={16} className="text-red-500" />,
};

export default function Agent() {
  const [language, setLanguage] = useState('python');
  const [code, setCode] = useState(SAMPLES.python);
  const [models, setModels] = useState([]);
  const [model, setModel] = useState(() => readJSON(KEYS.model, ''));
  const [steps, setSteps] = useState([]); // timeline
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => {
    fetchFreeModels()
      .then((list) => {
        setModels(list);
        setModel((cur) => (list.some((m) => m.id === cur) ? cur : list[0]?.id ?? ''));
      })
      .catch(() => setError('Could not load the model list.'));
    return () => controllerRef.current?.abort();
  }, []);
  useEffect(() => writeJSON(KEYS.model, model), [model]);

  // Add a new step to the timeline, or update one that already exists (same key).
  const onStep = (step) =>
    setSteps((prev) => {
      const i = prev.findIndex((s) => s.key === step.key);
      if (i === -1) return [...prev, step];
      const copy = [...prev];
      copy[i] = { ...copy[i], ...step };
      return copy;
    });

  const start = async () => {
    if (!SUPPORTED.includes(language)) return setError('The agent can run tests for Python and JavaScript only.');
    if (!code.trim()) return setError('Please paste some code first.');
    setError('');
    setSteps([]);
    setResult(null);
    setRunning(true);
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const r = await runAgent({
        language,
        code,
        model,
        signal: controller.signal,
        onStep,
        askStep: (body) => apiFetch('/api/agent/step', { method: 'POST', body }),
        runTests,
      });
      setResult(r);
      if (r.status === 'error') setError(r.error);
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  };

  const last = result?.attempts?.at(-1);
  const copyFix = async () => {
    try {
      await navigator.clipboard.writeText(last.proposal.fixed_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white"><Bot /> Bug-Fix Agent</h1>
        <p className="text-sm text-slate-500">
          The AI finds a bug, writes a fix and tests, and the tests run in your browser. If the fix fails, it tries again (up to {MAX_ATTEMPTS} times).
        </p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <CodeEditor
            code={code}
            onCodeChange={setCode}
            language={language}
            onLanguageChange={(l) => {
              setLanguage(l);
              if (SAMPLES[l] && Object.values(SAMPLES).includes(code)) setCode(SAMPLES[l]); // swap the sample, keep the user's own code
            }}
            onError={setError}
          />
          {!SUPPORTED.includes(language) && (
            <p className="text-xs text-amber-600">Tests can only run for Python and JavaScript. Choose one of them.</p>
          )}
          <div className="card flex flex-wrap items-center gap-3 p-3">
            <label htmlFor="agent-model" className="label mb-0">AI model (free)</label>
            <select id="agent-model" value={model} onChange={(e) => setModel(e.target.value)} className="input w-auto flex-1 py-1">
              {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {running ? (
              <button onClick={() => controllerRef.current?.abort()} className="btn-ghost text-red-600"><Square size={16} /> Stop</button>
            ) : (
              <button onClick={start} className="btn-primary"><Play size={16} /> Run agent</button>
            )}
          </div>
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-500" />
            Safe by design: code and tests run only in an isolated Web Worker in your browser (Python via Pyodide/WebAssembly), never on the server, with a timeout for endless loops.
          </p>
        </div>

        {/* Timeline */}
        <div className="card p-5">
          <h2 className="mb-4 text-sm font-semibold">Agent steps</h2>
          {steps.length === 0 ? (
            <p className="text-sm text-slate-400">Press “Run agent” to start. The first Python run downloads Pyodide (~10 MB), so it can take a few seconds.</p>
          ) : (
            <ol className="space-y-3">
              {steps.map((s) => (
                <li key={s.key} className="flex gap-3">
                  <span className="mt-0.5">{STATUS_ICON[s.status]}</span>
                  <div>
                    <p className="text-sm font-medium">{s.title}</p>
                    {s.detail && <p className="text-xs text-slate-500">{s.detail}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {result && result.status !== 'error' && (
            <div className={`mt-5 rounded-lg p-3 text-sm font-medium ${result.status === 'fixed' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'}`}>
              {result.status === 'fixed' && `✅ Fixed in ${result.attempts.length} attempt(s): all tests pass.`}
              {result.status === 'not_fixed' && `⚠️ No fix passed all tests after ${result.attempts.length} attempts. Check the results below.`}
              {result.status === 'stopped' && 'Stopped.'}
            </div>
          )}
        </div>
      </div>

      {last && (
        <div className="space-y-6">
          <div className="card space-y-2 p-5">
            <h2 className="flex items-center gap-2 font-semibold"><Wand2 size={18} className="text-brand" /> {last.proposal.bug_summary}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">{last.proposal.explanation}</p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">The fix (original → fixed)</h2>
                <div className="flex gap-2">
                  <button onClick={copyFix} className="btn-ghost px-2 py-1 text-xs">{copied ? <Check size={14} /> : <Copy size={14} />} Copy</button>
                  <button onClick={() => setCode(last.proposal.fixed_code)} className="btn-ghost px-2 py-1 text-xs">Use fixed code</button>
                </div>
              </div>
              <DiffView original={code} optimized={last.proposal.fixed_code} />
            </div>

            <div className="card p-5">
              <h2 className="mb-3 text-sm font-semibold">Test results</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-slate-500">
                    <th className="pb-2">Test</th>
                    <th className="pb-2 text-center">Original</th>
                    <th className="pb-2 text-center">Fixed</th>
                  </tr>
                </thead>
                <tbody>
                  {last.proposal.tests.map((t) => {
                    const o = last.originalRun.results.find((r) => r.name === t.name);
                    const f = last.fixedRun.results.find((r) => r.name === t.name);
                    const cell = (r, run) =>
                      run.loadError ? <span title={run.loadError}>💥</span> : r?.passed ? '✅' : <span title={r?.error}>❌</span>;
                    return (
                      <tr key={t.name} className="border-t border-slate-200 align-top dark:border-slate-800">
                        <td className="py-2">
                          <details>
                            <summary className="cursor-pointer font-mono text-xs">{t.name}</summary>
                            <pre className="mt-1 whitespace-pre-wrap rounded bg-slate-950 p-2 font-mono text-xs text-slate-100">{t.code}</pre>
                            {f && !f.passed && <p className="mt-1 text-xs text-red-600">{f.error}</p>}
                          </details>
                        </td>
                        <td className="py-2 text-center">{cell(o, last.originalRun)}</td>
                        <td className="py-2 text-center">{cell(f, last.fixedRun)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-slate-400">
                Note: the tests are written by the AI, so passing tests make the fix very likely, but not guaranteed. Always review the change.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
