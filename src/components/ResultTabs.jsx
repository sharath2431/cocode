// Shows the AI answers in 4 tabs.
// NEW: answers appear while they are being written (streaming), a Stop button,
//      a "Run" button inside empty tabs, colored code, and a Diff view for optimized code.
import { useState } from 'react';
import { Copy, Check, Download, Loader2, Play, Square, FileText, GitCompare } from 'lucide-react';
import { ANALYSIS_TYPES } from '../services/prompts';
import { extractOptimizedCode } from '../utils/codeDiff';
import Markdown from './Markdown';
import DiffView from './DiffView';

export default function ResultTabs({ results, loading, activeTab, onTabChange, onRun, onStop, originalCode }) {
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState('answer'); // 'answer' | 'diff' (only for Optimized Code)
  const content = results[activeTab];
  const isLoading = !!loading[activeTab];
  const cfg = ANALYSIS_TYPES[activeTab];

  // The Diff view is possible only when the optimize answer contains a code block.
  const optimizedCode = activeTab === 'optimize' && !isLoading ? extractOptimizedCode(content) : null;
  const showDiff = view === 'diff' && optimizedCode;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  // Download the answer as a Markdown file, with the date and time in the file name.
  const handleDownload = () => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    a.href = url;
    a.download = `cocode-${activeTab}-${stamp}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card flex h-full min-h-[480px] flex-col overflow-hidden">
      <div role="tablist" className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {Object.entries(ANALYSIS_TYPES).map(([type, c]) => (
          <button
            key={type}
            role="tab"
            aria-selected={activeTab === type}
            onClick={() => onTabChange(type)}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition ${
              activeTab === type
                ? 'border-brand text-brand'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {c.tabLabel}
            {loading[type] && <Loader2 size={12} className="animate-spin" />}
            {results[type] && !loading[type] && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
          </button>
        ))}
      </div>

      {/* Toolbar: Answer/Diff switch (optimize only) and Stop while streaming */}
      {(optimizedCode || isLoading) && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2 dark:border-slate-800">
          {optimizedCode ? (
            <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700">
              {[
                ['answer', 'Answer', FileText],
                ['diff', 'Diff vs. original', GitCompare],
              ].map(([v, label, Icon]) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 ${view === v ? 'bg-brand text-white' : 'text-slate-500'}`}
                >
                  <Icon size={12} /> {label}
                </button>
              ))}
            </div>
          ) : (
            <span className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 size={12} className="animate-spin" /> Writing the answer...
            </span>
          )}
          {isLoading && (
            <button onClick={() => onStop(activeTab)} className="btn-ghost px-2 py-1 text-xs text-red-600">
              <Square size={12} /> Stop
            </button>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-5" role="tabpanel">
        {content ? (
          showDiff ? (
            <DiffView original={originalCode} optimized={optimizedCode} />
          ) : (
            <>
              <Markdown>{content}</Markdown>
              {isLoading && <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-brand align-middle" />}
            </>
          )
        ) : isLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="animate-spin" />
            Waiting for the AI to start...
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-slate-400">
            <p>No result yet.</p>
            <button onClick={() => onRun(activeTab)} className="btn-primary">
              <Play size={14} /> Run {cfg.label}
            </button>
          </div>
        )}
      </div>

      {content && !isLoading && (
        <div className="flex justify-end gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
          <button onClick={() => onRun(activeTab)} className="btn-ghost mr-auto px-3 py-1.5">
            <Play size={14} /> Run again
          </button>
          <button onClick={handleCopy} className="btn-ghost px-3 py-1.5">
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button onClick={handleDownload} className="btn-ghost px-3 py-1.5">
            <Download size={14} /> Download .md
          </button>
        </div>
      )}
    </div>
  );
}
