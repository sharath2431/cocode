// Lists past analyses from the database (through our backend), 20 at a time,
// with server-side search, "Load more", details, delete and re-open.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Trash2, ExternalLink, Inbox, Loader2, ChevronDown } from 'lucide-react';
import Markdown from '../components/Markdown';
import { loadHistoryPage, deleteHistoryEntry, clearHistory, timeAgo } from '../utils/history';
import { ANALYSIS_TYPES } from '../services/prompts';
import { languageLabel } from '../utils/languages';

const PAGE_SIZE = 20;

export default function History() {
  const navigate = useNavigate();
  const [entries, setEntries] = useState([]);
  const [nextCursor, setNextCursor] = useState(null); // null = no more pages
  const [query, setQuery] = useState(''); // what the user types
  const [search, setSearch] = useState(''); // the search we actually send (after a short pause)
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  // "Debounce": wait until the user stops typing for 300 ms before searching,
  // so we don't send a request for every single letter.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Load the first page again whenever the search changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    loadHistoryPage({ limit: PAGE_SIZE, q: search })
      .then((page) => {
        if (cancelled) return; // an older search finished after a newer one: ignore it
        setEntries(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [search]);

  // "Load more": ask for the page after the last entry we have.
  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const page = await loadHistoryPage({ limit: PAGE_SIZE, cursor: nextCursor, q: search });
      setEntries((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, search]);

  const selected = entries.find((e) => e.id === selectedId);

  const handleDelete = async (id) => {
    try {
      await deleteHistoryEntry(id);
      setEntries((prev) => prev.filter((e) => e.id !== id));
      if (id === selectedId) setSelectedId(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Delete all history? This cannot be undone.')) return;
    try {
      await clearHistory();
      setEntries([]);
      setNextCursor(null);
      setSelectedId(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const isEmpty = !loading && entries.length === 0 && !search;

  if (isEmpty && !error) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center text-slate-400">
        <Inbox size={40} />
        <p>No history yet. Your analyses will appear here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">History</h1>
        <button onClick={handleClearAll} className="btn-ghost text-red-600" disabled={entries.length === 0}>
          <Trash2 size={16} /> Clear all
        </button>
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by language, type, model, level or code..."
          className="input pl-9"
          aria-label="Search history"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-2 lg:col-span-2">
          {loading ? (
            <div className="grid place-items-center py-12 text-slate-400">
              <Loader2 className="animate-spin" />
            </div>
          ) : (
            <ul className="space-y-2">
              {entries.map((e) => (
                <li key={e.id}>
                  <button
                    onClick={() => setSelectedId(e.id)}
                    className={`card w-full p-3 text-left transition hover:border-brand ${selectedId === e.id ? 'border-brand ring-1 ring-brand' : ''}`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="rounded bg-brand/10 px-2 py-0.5 font-medium text-brand">
                        {ANALYSIS_TYPES[e.type]?.tabLabel ?? e.type}
                      </span>
                      <span className="text-slate-400">{timeAgo(e.timestamp)}</span>
                    </div>
                    <pre className="mt-2 truncate font-mono text-xs text-slate-600 dark:text-slate-400">{e.code.split('\n')[0]}</pre>
                    <p className="mt-1 truncate text-xs text-slate-400">
                      {languageLabel(e.language)} · {e.level === 'expert' ? 'Expert' : 'Beginner'} · {e.model}
                    </p>
                  </button>
                </li>
              ))}
              {entries.length === 0 && <p className="text-sm text-slate-400">No matches.</p>}
            </ul>
          )}

          {nextCursor && !loading && (
            <button onClick={loadMore} disabled={loadingMore} className="btn-ghost w-full">
              {loadingMore ? <Loader2 size={16} className="animate-spin" /> : <ChevronDown size={16} />} Load more
            </button>
          )}
        </div>

        <div className="lg:col-span-3">
          {selected ? (
            <div className="card p-5">
              <div className="mb-4 flex flex-wrap gap-2">
                <button onClick={() => navigate('/analyzer', { state: { entry: selected } })} className="btn-primary">
                  <ExternalLink size={16} /> Open in Analyzer
                </button>
                <button onClick={() => handleDelete(selected.id)} className="btn-ghost text-red-600">
                  <Trash2 size={16} /> Delete
                </button>
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-100">{selected.code}</pre>
              <div className="mt-4">
                <Markdown>{selected.result}</Markdown>
              </div>
            </div>
          ) : (
            <div className="card grid h-64 place-items-center text-sm text-slate-400">Select an entry to see the details.</div>
          )}
        </div>
      </div>
    </div>
  );
}
