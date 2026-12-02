// Docs Q&A (RAG): upload code files or documents, then ask questions about them.
// The AI answers ONLY from your files and shows its sources ([S1], [S2] ...) with line numbers.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Upload, Trash2, Loader2, Send, Square, BookOpenCheck, AlertCircle, X } from 'lucide-react';
import Markdown from '../components/Markdown';
import { fetchFreeModels, CancelledError } from '../services/api';
import { listDocuments, uploadDocument, deleteDocument, askDocuments, DOCUMENT_EXTENSIONS, MAX_DOCUMENT_BYTES } from '../services/rag';
import { ACCEPTED_EXTENSIONS } from '../utils/languages';
import { readJSON, writeJSON, KEYS } from '../utils/storage';
import { timeAgo } from '../utils/history';

const ACCEPT = [ACCEPTED_EXTENSIONS, ...DOCUMENT_EXTENSIONS].join(',');
const EXAMPLES = ['What does this project do?', 'Where is the login checked?', 'Which functions handle errors?'];

// Turn "[S1]" in the answer into a clickable link that jumps to that source card.
const linkCitations = (text) => text.replace(/\[S(\d+)\]/g, '[S$1](#source-S$1)');

export default function DocsQA() {
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [selected, setSelected] = useState([]); // ids to search in; empty = all documents
  const [uploads, setUploads] = useState([]); // [{ name, status: 'uploading' | 'done' | 'error', message }]
  const [dragging, setDragging] = useState(false);

  const [models, setModels] = useState([]);
  const [model, setModel] = useState(() => readJSON(KEYS.model, ''));
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState([]);
  const [asking, setAsking] = useState(false);
  const [remaining, setRemaining] = useState(null);
  const [error, setError] = useState('');
  const [highlight, setHighlight] = useState(null);
  const controllerRef = useRef(null);
  const fileInputRef = useRef(null);

  // Load documents and the free model list when the page opens.
  useEffect(() => {
    listDocuments()
      .then(setDocuments)
      .catch((e) => setError(e.message))
      .finally(() => setLoadingDocs(false));
    fetchFreeModels()
      .then((list) => {
        setModels(list);
        setModel((cur) => (list.some((m) => m.id === cur) ? cur : list[0]?.id ?? ''));
      })
      .catch(() => setError('Could not load the model list.'));
    return () => controllerRef.current?.abort(); // stop a running answer when leaving the page
  }, []);

  useEffect(() => writeJSON(KEYS.model, model), [model]);

  // Upload files one after another: read the text in the browser, send it to the server.
  const handleFiles = useCallback(async (fileList) => {
    for (const file of Array.from(fileList)) {
      const id = crypto.randomUUID(); // each upload row gets an id, so we can update it later
      setUploads((u) => [{ id, name: file.name, status: 'uploading' }, ...u]);
      const update = (patch) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      try {
        if (file.size > MAX_DOCUMENT_BYTES) throw new Error('File is too large (max 200 KB).');
        const text = await file.text();
        const doc = await uploadDocument(file.name, text);
        setDocuments((d) => [doc, ...d]);
        update({ status: 'done', message: `${doc.chunk_count} chunks` });
      } catch (e) {
        update({ status: 'error', message: e.message });
      }
    }
  }, []);

  const handleDelete = async (id) => {
    try {
      await deleteDocument(id);
      setDocuments((d) => d.filter((x) => x.id !== id));
      setSelected((s) => s.filter((x) => x !== id));
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleSelected = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const ask = async (q = question) => {
    if (!q.trim() || asking) return;
    if (!documents.length) return setError('Upload at least one document first.');
    setError('');
    setAnswer('');
    setSources([]);
    setAsking(true);
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      await askDocuments({
        question: q,
        model,
        documentIds: selected,
        signal: controller.signal,
        onToken: setAnswer,
        onSources: setSources,
        onUsage: setRemaining,
      });
    } catch (e) {
      if (!(e instanceof CancelledError)) setError(e.message);
    } finally {
      setAsking(false);
    }
  };

  // Clicking a citation like [S2] scrolls to that source card and highlights it.
  const onAnswerClick = (e) => {
    const href = e.target.closest('a')?.getAttribute('href') || '';
    if (!href.startsWith('#source-')) return;
    e.preventDefault();
    const label = href.slice('#source-'.length);
    document.getElementById(`source-${label}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlight(label);
    setTimeout(() => setHighlight(null), 1500);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Docs Q&amp;A</h1>
        <p className="text-sm text-slate-500">
          Upload code files or documents, then ask questions. The AI answers only from your files and shows its sources.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} aria-label="Close error"><X size={16} /></button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: documents */}
        <div className="space-y-4 lg:col-span-5">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
            className={`card flex flex-col items-center gap-2 border-dashed p-6 text-center ${dragging ? 'border-brand bg-brand/5' : ''}`}
          >
            <Upload className="text-brand" />
            <p className="text-sm font-medium">Drag and drop files here</p>
            <p className="text-xs text-slate-500">Code files, .md, .txt, .csv, .json … (max 200 KB each)</p>
            <input ref={fileInputRef} type="file" multiple accept={ACCEPT} className="hidden"
              onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
            <button onClick={() => fileInputRef.current.click()} className="btn-primary mt-2">
              <Upload size={16} /> Choose files
            </button>
          </div>

          {uploads.length > 0 && (
            <ul className="space-y-1 text-xs">
              {uploads.slice(0, 5).map((u) => (
                <li key={u.id} className="flex items-center gap-2">
                  {u.status === 'uploading' && <Loader2 size={12} className="animate-spin text-brand" />}
                  {u.status === 'done' && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
                  {u.status === 'error' && <span className="h-2 w-2 rounded-full bg-red-500" />}
                  <span className="truncate font-medium">{u.name}</span>
                  <span className="text-slate-400">{u.status === 'uploading' ? 'creating embeddings…' : u.message}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Your documents ({documents.length})</h2>
              <span className="text-xs text-slate-400">{selected.length ? `${selected.length} selected` : 'searching all'}</span>
            </div>
            {loadingDocs ? (
              <Loader2 className="mx-auto animate-spin text-slate-400" />
            ) : documents.length === 0 ? (
              <p className="text-sm text-slate-400">No documents yet.</p>
            ) : (
              <ul className="space-y-2">
                {documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                    <input type="checkbox" checked={selected.includes(d.id)} onChange={() => toggleSelected(d.id)}
                      aria-label={`Search only in ${d.name}`} />
                    <FileText size={16} className="shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.name}</p>
                      <p className="text-xs text-slate-400">
                        {d.chunk_count} chunks · {Math.round(d.char_count / 1000)}k chars · {timeAgo(new Date(d.created_at).getTime())}
                      </p>
                    </div>
                    <button onClick={() => handleDelete(d.id)} className="p-1 text-slate-400 hover:text-red-600" aria-label={`Delete ${d.name}`}>
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* RIGHT: question, answer, sources */}
        <div className="space-y-4 lg:col-span-7">
          <div className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="rag-model" className="label mb-0">AI model (free)</label>
              <select id="rag-model" value={model} onChange={(e) => setModel(e.target.value)} className="input w-auto flex-1 py-1">
                {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask(); }}
              rows={3}
              placeholder="Ask a question about your documents…"
              className="input resize-none"
              aria-label="Question"
            />
            <div className="flex flex-wrap items-center gap-2">
              {asking ? (
                <button onClick={() => controllerRef.current?.abort()} className="btn-ghost text-red-600"><Square size={16} /> Stop</button>
              ) : (
                <button onClick={() => ask()} className="btn-primary" disabled={!question.trim()}><Send size={16} /> Ask</button>
              )}
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => { setQuestion(ex); ask(ex); }} className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 hover:border-brand hover:text-brand dark:border-slate-700 dark:text-slate-300" disabled={asking}>
                  {ex}
                </button>
              ))}
              {remaining != null && <span className="ml-auto text-xs text-slate-400">{remaining} AI calls left today</span>}
            </div>
          </div>

          <div className="card min-h-[160px] p-5" onClick={onAnswerClick}>
            {answer ? (
              <>
                <Markdown>{linkCitations(answer)}</Markdown>
                {asking && <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-brand align-middle" />}
              </>
            ) : asking ? (
              <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Searching your documents…</p>
            ) : (
              <div className="flex flex-col items-center gap-2 py-6 text-center text-slate-400">
                <BookOpenCheck />
                <p className="text-sm">The answer will appear here, with sources.</p>
              </div>
            )}
          </div>

          {sources.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold">Sources used ({sources.length})</h2>
              {sources.map((s) => (
                <details key={s.label} id={`source-${s.label}`}
                  className={`card p-3 transition ${highlight === s.label ? 'ring-2 ring-brand' : ''}`}>
                  <summary className="flex cursor-pointer items-center gap-3 text-sm">
                    <span className="rounded bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">{s.label}</span>
                    <span className="truncate font-medium">{s.documentName}</span>
                    <span className="text-xs text-slate-400">lines {s.startLine}–{s.endLine}</span>
                    <span className="ml-auto flex items-center gap-2 text-xs text-slate-500" title="How similar this chunk is to your question (cosine similarity)">
                      <span className="h-1.5 w-16 overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
                        <span className="block h-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(1, s.similarity)) * 100}%` }} />
                      </span>
                      {Math.round(s.similarity * 100)}%
                    </span>
                  </summary>
                  <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-100">{s.content}</pre>
                </details>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
