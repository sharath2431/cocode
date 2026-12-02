// Shows original code vs. optimized code, line by line.
// Red lines with "-" were removed, green lines with "+" were added.
import { useMemo } from 'react';
import { lineDiff } from '../utils/codeDiff';

const STYLES = {
  added: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  removed: 'bg-red-500/15 text-red-800 dark:text-red-300',
  same: 'text-slate-600 dark:text-slate-400',
};
const SIGN = { added: '+', removed: '-', same: ' ' };

export default function DiffView({ original, optimized }) {
  const rows = useMemo(() => lineDiff(original, optimized), [original, optimized]);
  const added = rows.filter((r) => r.kind === 'added').length;
  const removed = rows.filter((r) => r.kind === 'removed').length;

  return (
    <div>
      <p className="mb-3 text-xs text-slate-500">
        <span className="font-semibold text-emerald-600">+{added} added</span>
        {'  ·  '}
        <span className="font-semibold text-red-600">-{removed} removed</span>
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200 font-mono text-xs leading-6 dark:border-slate-800">
        {rows.map((r, i) => (
          <div key={i} className={`flex ${STYLES[r.kind]}`}>
            <span className="w-10 shrink-0 select-none pr-2 text-right opacity-50">{r.oldNo ?? ''}</span>
            <span className="w-10 shrink-0 select-none pr-2 text-right opacity-50">{r.newNo ?? ''}</span>
            <span className="w-5 shrink-0 select-none text-center">{SIGN[r.kind]}</span>
            <pre className="whitespace-pre pr-4">{r.text || ' '}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}
