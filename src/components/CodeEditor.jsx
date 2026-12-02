// The code input box: language dropdown, line numbers, Upload / Copy / Clear buttons.
// It is a "controlled" textarea: the text lives in React state (in the Analyzer page).
// NEW: upload a code file with the button, or drag and drop it onto the editor.
import { useRef, useState } from 'react';
import { Copy, Check, Trash2, Upload } from 'lucide-react';
import { LANGUAGES, ACCEPTED_EXTENSIONS, detectLanguage } from '../utils/languages';

const MAX_FILE_BYTES = 200 * 1024; // 200 KB is plenty for one source file

export default function CodeEditor({ code, onCodeChange, language, onLanguageChange, onError }) {
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const textareaRef = useRef(null);
  const numbersRef = useRef(null);
  const fileInputRef = useRef(null);
  const lineCount = Math.max(1, code.split('\n').length);

  // Read a file the user chose or dropped, then put its text into the editor.
  const loadFile = async (file) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return onError?.('File is too large (max 200 KB).');
    const detected = detectLanguage(file.name);
    if (!detected) return onError?.(`Unsupported file type: ${file.name}`);
    const text = await file.text(); // the browser reads the file; nothing is uploaded to a server
    onCodeChange(text);
    onLanguageChange(detected); // language is detected from the file extension
    setFileName(file.name);
  };

  const handleDrop = (e) => {
    e.preventDefault(); // stop the browser from opening the file in a new tab
    setDragging(false);
    loadFile(e.dataTransfer.files?.[0]);
  };

  // Pressing Tab inserts 2 spaces instead of jumping to the next button.
  const handleKeyDown = (e) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.target;
    const { selectionStart: start, selectionEnd: end } = el;
    onCodeChange(code.slice(0, start) + '  ' + code.slice(end));
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 2;
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked by the browser: do nothing */
    }
  };

  // Keep the line numbers scrolled together with the code.
  const syncScroll = () => {
    if (numbersRef.current) numbersRef.current.scrollTop = textareaRef.current.scrollTop;
  };

  return (
    <div
      className={`card relative overflow-hidden ${dragging ? 'ring-2 ring-brand' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-2">
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value)}
            className="input w-auto py-1"
            aria-label="Programming language"
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          {fileName && <span className="truncate text-xs text-slate-500">{fileName}</span>}
        </div>
        <div className="flex items-center gap-1 text-xs text-slate-500">
          <span className="mr-2 hidden sm:inline">{lineCount} lines</span>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            className="hidden"
            onChange={(e) => {
              loadFile(e.target.files?.[0]);
              e.target.value = ''; // allow choosing the same file again
            }}
          />
          <button onClick={() => fileInputRef.current.click()} className="btn-ghost px-2 py-1" aria-label="Upload a code file">
            <Upload size={14} /> Upload
          </button>
          <button onClick={handleCopy} className="btn-ghost px-2 py-1" aria-label="Copy code" disabled={!code}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            onClick={() => {
              onCodeChange('');
              setFileName('');
            }}
            className="btn-ghost px-2 py-1"
            aria-label="Clear code"
            disabled={!code}
          >
            <Trash2 size={14} /> Clear
          </button>
        </div>
      </div>

      <div className="flex h-[420px] font-mono text-sm">
        <div
          ref={numbersRef}
          aria-hidden="true"
          className="select-none overflow-hidden bg-slate-50 px-3 py-3 text-right leading-6 text-slate-400 dark:bg-slate-950 dark:text-slate-600"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={syncScroll}
          spellCheck={false}
          placeholder="Paste your code here, or drag and drop a code file..."
          aria-label="Code input"
          className="flex-1 resize-none bg-transparent px-3 py-3 leading-6 outline-none placeholder:text-slate-400"
        />
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-brand/10 text-sm font-medium text-brand backdrop-blur-[1px]">
          Drop your code file here
        </div>
      )}
    </div>
  );
}
