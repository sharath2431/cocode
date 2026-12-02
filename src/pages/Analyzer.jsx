// The main page: settings bar, code editor, action buttons, and the results.
// All the important state lives here and is passed down to the components as props.
//
// Several analyses can run at the same time ("Run all 4"); each one streams its answer
// into its own tab and can be stopped. Requests go to OUR backend, which holds the API key.
// The backend also saves every finished answer to the database (History page).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BookOpen, Timer, Bug, Zap, AlertCircle, X, Layers, Square } from 'lucide-react';
import CodeEditor from '../components/CodeEditor';
import AnalysisSettings from '../components/AnalysisSettings';
import ResultTabs from '../components/ResultTabs';
import { analyzeCode, fetchFreeModels, CancelledError } from '../services/api';
import { ANALYSIS_TYPES } from '../services/prompts';
import { readJSON, writeJSON, KEYS } from '../utils/storage';
import { SAMPLE_CODE } from '../utils/languages';

const TYPES = Object.keys(ANALYSIS_TYPES); // ['explain', 'complexity', 'bugs', 'optimize']
const ICONS = { explain: BookOpen, complexity: Timer, bugs: Bug, optimize: Zap };
const MAX_CODE_LENGTH = 20_000; // characters; protects against huge, expensive requests

export default function Analyzer() {
  const location = useLocation();
  const reopened = location.state?.entry; // set when the user clicks "Open" on the History page

  const [code, setCode] = useState(reopened?.code ?? SAMPLE_CODE);
  const [language, setLanguage] = useState(reopened?.language ?? 'python');
  const [model, setModel] = useState(() => readJSON(KEYS.model, ''));
  const [level, setLevel] = useState(() => readJSON(KEYS.level, 'beginner')); // Beginner / Expert
  const [models, setModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [remaining, setRemaining] = useState(null); // analyses left today (sent by the server)
  const [results, setResults] = useState(reopened ? { [reopened.type]: reopened.result } : {});
  const [activeTab, setActiveTab] = useState(reopened?.type ?? 'explain');
  const [loading, setLoading] = useState({}); // e.g. { bugs: true } = Find Bugs is running
  const [errors, setErrors] = useState({}); // e.g. { bugs: 'Too many requests...' }

  // One AbortController per running analysis, so each can be stopped separately.
  // A ref (not state) because changing it should not redraw the page.
  const controllers = useRef({});

  const anyLoading = TYPES.some((t) => loading[t]);

  // Load the live list of free models once, when the page opens.
  useEffect(() => {
    let cancelled = false; // avoids updating state if the user already left the page
    fetchFreeModels()
      .then((list) => {
        if (cancelled) return;
        setModels(list);
        // Keep the saved model if it is still free; otherwise pick the first free one.
        setModel((current) => (list.some((m) => m.id === current) ? current : list[0]?.id ?? ''));
      })
      .catch(() => setErrors({ general: 'Could not load the model list. Check your internet connection.' }))
      .finally(() => !cancelled && setModelsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => writeJSON(KEYS.model, model), [model]);
  useEffect(() => writeJSON(KEYS.level, level), [level]);

  // Stop all running requests when the user leaves the page.
  useEffect(() => () => Object.values(controllers.current).forEach((c) => c.abort()), []);

  // Checks the input once. Returns an error message, or '' if everything is fine.
  const validate = useCallback(() => {
    if (!code.trim()) return 'Please paste some code first.';
    if (code.length > MAX_CODE_LENGTH) return `Code is too long (max ${MAX_CODE_LENGTH} characters).`;
    if (!model) return 'Please choose a model.';
    return '';
  }, [code, model]);

  const setTypeError = (type, message) => setErrors((prev) => ({ ...prev, [type]: message }));

  // Run one analysis and stream its answer into its tab.
  const runOne = useCallback(
    async (type) => {
      if (controllers.current[type]) return; // this analysis is already running
      const controller = new AbortController();
      controllers.current[type] = controller;

      setTypeError(type, '');
      setResults((prev) => ({ ...prev, [type]: '' })); // clear the old answer
      setLoading((prev) => ({ ...prev, [type]: true }));
      try {
        const result = await analyzeCode({
          type,
          code,
          language,
          model,
          level,
          signal: controller.signal,
          onUsage: setRemaining,
          // Called many times while the answer is written: show the text so far.
          onToken: (textSoFar) => setResults((prev) => ({ ...prev, [type]: textSoFar })),
        });
        setResults((prev) => ({ ...prev, [type]: result })); // the server saves it to History
      } catch (err) {
        if (err instanceof CancelledError) {
          // The user clicked Stop: keep what was written so far, no error message.
        } else {
          setTypeError(type, err.message);
        }
      } finally {
        delete controllers.current[type];
        setLoading((prev) => ({ ...prev, [type]: false })); // always stop the spinner
      }
    },
    [code, language, model, level]
  );

  // Button handler for one analysis: validate, show its tab, run it.
  const runAnalysis = useCallback(
    (type) => {
      const problem = validate();
      if (problem) return setErrors({ general: problem });
      setErrors((prev) => ({ ...prev, general: '' }));
      setActiveTab(type);
      runOne(type);
    },
    [validate, runOne]
  );

  // "Run all 4": start every analysis at the same time. Each one streams into its own tab.
  const runAll = useCallback(() => {
    const problem = validate();
    if (problem) return setErrors({ general: problem });
    setErrors({});
    TYPES.forEach((t) => runOne(t));
  }, [validate, runOne]);

  const stop = (type) => controllers.current[type]?.abort();
  const stopAll = () => TYPES.forEach(stop);

  // Keyboard shortcuts. A ref always holds the newest functions, so the listener never uses old state.
  //   Ctrl/Cmd + Enter = run all 4      Alt/Option + 1..4 = run one
  // (e.code is used for numbers because Option + 1 types a special character on a Mac.)
  const shortcuts = useRef({});
  shortcuts.current = { runAll, runAnalysis };
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        shortcuts.current.runAll();
        return;
      }
      const digit = e.altKey && /^Digit([1-4])$/.exec(e.code);
      if (digit) {
        e.preventDefault();
        shortcuts.current.runAnalysis(TYPES[Number(digit[1]) - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey); // cleanup when leaving the page
  }, []);

  // Collect all error messages to show in the red box.
  const errorMessages = Object.entries(errors)
    .filter(([, msg]) => msg)
    .map(([type, msg]) => (type === 'general' ? msg : `${ANALYSIS_TYPES[type].tabLabel}: ${msg}`));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Code Analyzer</h1>
        <p className="text-sm text-slate-500">Paste or upload code, choose an action, and watch the AI answer appear.</p>
      </div>

      <AnalysisSettings
        model={model}
        onModelChange={setModel}
        models={models}
        modelsLoading={modelsLoading}
        level={level}
        onLevelChange={setLevel}
        remaining={remaining}
      />

      {errorMessages.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <ul className="flex-1 space-y-1">
            {errorMessages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <button onClick={() => setErrors({})} aria-label="Close error">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <CodeEditor
            code={code}
            onCodeChange={setCode}
            language={language}
            onLanguageChange={setLanguage}
            onError={(msg) => setErrors({ general: msg })}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TYPES.map((type) => {
              const Icon = ICONS[type];
              return (
                <button key={type} onClick={() => runAnalysis(type)} disabled={!!loading[type]} className="btn-ghost">
                  <Icon size={16} /> {ANALYSIS_TYPES[type].label}
                </button>
              );
            })}
          </div>
          {anyLoading ? (
            <button onClick={stopAll} className="btn-ghost w-full text-red-600">
              <Square size={16} /> Stop all
            </button>
          ) : (
            <button onClick={runAll} className="btn-primary w-full">
              <Layers size={16} /> Run all 4 analyses
            </button>
          )}
          <p className="text-xs text-slate-400">
            Shortcuts: Ctrl/Cmd + Enter = run all · Alt/Option + 1, 2, 3, 4 = Explain, Complexity, Find Bugs, Optimize
          </p>
        </div>

        <ResultTabs
          results={results}
          loading={loading}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onRun={runAnalysis}
          onStop={stop}
          originalCode={code}
        />
      </div>
    </div>
  );
}
