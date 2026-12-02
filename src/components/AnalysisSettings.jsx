// The settings bar: AI model (free models only) + Beginner / Expert mode.
import { Loader2, GraduationCap, Rocket } from 'lucide-react';
import { LEVELS } from '../services/prompts';

const LEVEL_ICONS = { beginner: GraduationCap, expert: Rocket };

export default function AnalysisSettings({ model, onModelChange, models, modelsLoading, level, onLevelChange, remaining }) {
  const modelInList = models.some((m) => m.id === model);

  return (
    <div className="card grid gap-4 p-4 md:grid-cols-2">
      <div>
        <label htmlFor="model" className="label flex items-center gap-2">
          AI model (free) {modelsLoading && <Loader2 size={12} className="animate-spin" />}
        </label>
        <select id="model" value={model} onChange={(e) => onModelChange(e.target.value)} className="input">
          {!modelInList && <option value={model}>{model || 'Choose a model'}</option>}
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs text-slate-500">
          Loaded live from OpenRouter. {remaining != null && <b>{remaining} analyses left today.</b>}
        </p>
      </div>

      <div>
        <span className="label">Explain for</span>
        <div role="radiogroup" aria-label="Explanation level" className="grid grid-cols-2 gap-2">
          {Object.entries(LEVELS).map(([id, l]) => {
            const Icon = LEVEL_ICONS[id];
            const active = level === id;
            return (
              <button
                key={id}
                role="radio"
                aria-checked={active}
                onClick={() => onLevelChange(id)}
                className={`btn border ${active ? 'border-brand bg-brand/10 text-brand' : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
              >
                <Icon size={16} /> {l.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {level === 'beginner' ? 'Simple words, every term explained.' : 'Short and technical.'}
        </p>
      </div>
    </div>
  );
}
