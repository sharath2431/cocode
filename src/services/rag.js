// Frontend calls for Docs Q&A (RAG). All of them go to OUR backend with the login token.
import { apiFetch, streamPost } from './api';

export const listDocuments = async () => (await apiFetch('/api/rag/documents')).documents;
export const uploadDocument = async (name, content) =>
  (await apiFetch('/api/rag/documents', { method: 'POST', body: { name, content } })).document;
export const deleteDocument = (id) => apiFetch(`/api/rag/documents/${id}`, { method: 'DELETE' });

// Ask a question. Sources arrive first (onSources), then the answer streams in (onToken).
export function askDocuments({ question, model, documentIds, signal, onToken, onSources, onUsage }) {
  return streamPost(
    '/api/rag/ask',
    { question, model, documentIds },
    { signal, onToken, onUsage, onEvent: (name, payload) => name === 'sources' && onSources?.(payload) }
  );
}

// Which files can be uploaded: code files (same list as the Analyzer) plus text documents.
export const DOCUMENT_EXTENSIONS = ['.md', '.txt', '.csv', '.json', '.yml', '.yaml', '.xml', '.log', '.rst'];
export const MAX_DOCUMENT_BYTES = 200 * 1024;
