// Model comparison: the same code and task through 2-3 free models, side by side.
// Speed and tokens are MEASURED; quality is rated by a separate judge model (an AI opinion).
import { useEffect, useState } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Scale, Loader2, Play, Trophy, Info } from 'lucide-react';
import CodeEditor from '../components/CodeEditor';
import Markdown from '../components/Markdown';
import { apiFetch, fetchFreeModels } from '../services/api';
import { ANALYSIS_TYPES, LEVELS } from '../services/prompts';
import { SAMPLE_CODE } from '../utils/languages';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);
const COLORS = ['#6366f1', '#10b981', '#f59e0b'];
const short = (id) => id.split('/').pop().replace(/:free$/, '');

function MetricChart({ title, hint, labels, values, suffix, max }) {
  return (
    <div className="card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mb-3 text-xs text-slate-500">{hint}</p>
      <div className="h-48">
        <Bar
          data={{ labels, datasets: [{ data: values, backgroundColor: COLORS, borderRadius: 6, maxBarThickness: 56 }] }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.raw ?? '–'}${suffix}` } } },
            scales: { y: { beginAtZero: true, ...(max ? { max } : {}) } },
          }}
        />
      </div>
    </div>
  );
}

export default function Compare() {
  const [code, setCode] = useState(SAMPLE_CODE);
  const [language, setLanguage] = useState('python');
  const [type, setType] = useState('bugs');
  const [level, setLevel] = useState('beginner');
  const [models, setModels] = useState([]);
  const [picked, setPicked] = useState(['', '', '']); // model 1, 2, 3 (3 is optional)
  const [judge, setJudge] = useState('');
  const [running, setRunning] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchFreeModels()
      .then((list) => {
        setModels(list);
        setPicked([list[0]?.id ?? '', list[1]?.id ?? '', '']);
        setJudge(list[2]?.id ?? list[0]?.id ?? '');
      })
      .catch(() => setError('Could not load the model list.'));
  }, []);

  const chosen = picked.filter(Boolean);

  const run = async () => {
    if (new Set(chosen).size !== chosen.length || chosen.length < 2) return setError('Choose 2 or 3 different models.');
    setError('');
    setData(null);
    setRunning(true);
    try {
      setData(await apiFetch('/api/compare', { method: 'POST', body: { type, level, code, language, models: chosen, judgeModel: judge } }));
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  };

  const ok = data?.results.filter((r) => r.ok) ?? [];
  const scores = data?.judge?.scores ?? {};
  const best = ok.length && Object.keys(scores).length ? ok.reduce((a, b) => ((scores[b.model]?.overall ?? 0) > (scores[a.model]?.overall ?? 0) ? b : a)) : null;

  const modelSelect = (i, label, optional) => (
    <div key={i}>
      <label className="label" htmlFor={`m${i}`}>{label}</label>
      <select id={`m${i}`} className="input" value={picked[i]} onChange={(e) => setPicked((p) => p.map((x, j) => (j === i ? e.target.value : x)))}>
        {optional && <option value="">— none —</option>}
        {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white"><Scale /> Compare models</h1>
        <p className="text-sm text-slate-500">Run the same code and task through 2–3 free models and compare speed, tokens, cost and quality.</p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <CodeEditor code={code} onCodeChange={setCode} language={language} onLanguageChange={setLanguage} onError={setError} />
        <div className="card space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ctype">Task</label>
              <select id="ctype" className="input" value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(ANALYSIS_TYPES).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="clevel">Explain for</label>
              <select id="clevel" className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
                {Object.entries(LEVELS).map(([id, l]) => <option key={id} value={id}>{l.label}</option>)}
              </select>
            </div>
          </div>
          {modelSelect(0, 'Model 1')}
          {modelSelect(1, 'Model 2')}
          {modelSelect(2, 'Model 3 (optional)', true)}
          <div>
            <label className="label" htmlFor="judge">Judge model (rates the answers)</label>
            <select id="judge" className="input" value={judge} onChange={(e) => setJudge(e.target.value)}>
              {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <button onClick={run} disabled={running || !code.trim()} className="btn-primary w-full">
            {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
            {running ? `Running ${chosen.length} models + judge…` : `Compare (uses ${chosen.length + 1} AI calls)`}
          </button>
        </div>
      </div>

      {data && (
        <div className="space-y-6">
          {best && (
            <div className="card flex items-center gap-3 p-4">
              <Trophy className="text-amber-500" />
              <p className="text-sm">
                Best rated: <b>{short(best.model)}</b> ({scores[best.model].overall}/10). Fastest:{' '}
                <b>{short(ok.reduce((a, b) => (b.latencyMs < a.latencyMs ? b : a)).model)}</b>.
              </p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <MetricChart title="Speed" hint="Seconds until the full answer (lower is better)" suffix=" s"
              labels={data.results.map((r) => short(r.model))} values={data.results.map((r) => (r.ok ? r.latencyMs / 1000 : null))} />
            <MetricChart title="Answer length" hint="Completion tokens (how much the model wrote)" suffix=" tokens"
              labels={data.results.map((r) => short(r.model))} values={data.results.map((r) => (r.ok ? r.completionTokens : null))} />
            <MetricChart title="Quality" hint="Average judge score, 1–10 (higher is better)" suffix=" / 10" max={10}
              labels={data.results.map((r) => short(r.model))} values={data.results.map((r) => scores[r.model]?.overall ?? null)} />
          </div>

          <div className="card overflow-x-auto p-4">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-2">Model</th><th className="pb-2">Speed</th><th className="pb-2">Tokens (in / out)</th><th className="pb-2">Cost</th>
                  <th className="pb-2">Correct</th><th className="pb-2">Clear</th><th className="pb-2">Complete</th><th className="pb-2">Overall</th><th className="pb-2">Judge says</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((r, i) => {
                  const s = scores[r.model];
                  return (
                    <tr key={r.model} className="border-t border-slate-200 align-top dark:border-slate-800">
                      <td className="py-2 font-medium"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: COLORS[i] }} />{short(r.model)}</td>
                      {r.ok ? (
                        <>
                          <td className="py-2">{(r.latencyMs / 1000).toFixed(1)} s</td>
                          <td className="py-2">{r.promptTokens ?? '–'} / {r.completionTokens ?? '–'}</td>
                          <td className="py-2">${Number(r.costUsd || 0).toFixed(4)}</td>
                          <td className="py-2">{s?.correctness ?? '–'}</td><td className="py-2">{s?.clarity ?? '–'}</td><td className="py-2">{s?.completeness ?? '–'}</td>
                          <td className="py-2 font-semibold">{s?.overall ?? '–'}</td>
                          <td className="py-2 text-xs text-slate-500">{s?.reason}</td>
                        </>
                      ) : (
                        <td colSpan={8} className="py-2 text-red-600">Failed: {r.error}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-3 flex items-start gap-2 text-xs text-slate-400">
              <Info size={14} className="mt-0.5 shrink-0" />
              Speed and tokens are measured. Quality comes from the judge model ({data.judge ? short(data.judge.model) : '–'}), which saw the answers anonymised and in random order. It is an AI opinion, not a guarantee.
              {data.judge?.error && <span className="text-red-500"> Judge error: {data.judge.error}</span>}
            </p>
          </div>

          <div className={`grid gap-4 ${ok.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
            {ok.map((r) => (
              <div key={r.model} className="card max-h-[600px] overflow-y-auto p-4">
                <h3 className="mb-2 text-sm font-semibold">{short(r.model)}</h3>
                <Markdown>{r.answer}</Markdown>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
