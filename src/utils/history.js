// The analysis history lives in the PostgreSQL database (Supabase).
// The browser does NOT read the database directly any more: it calls OUR backend
// (/api/history), which checks the login and then reads the database as that user.
import { apiFetch } from '../services/api';

// Turn a database row into the shape the pages use.
const toEntry = (row) => ({ ...row, timestamp: new Date(row.created_at).getTime() });

// One page of history (newest first). Returns { items, nextCursor }.
// nextCursor is null when there are no more pages.
export async function loadHistoryPage({ limit = 20, cursor, q } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set('cursor', cursor);
  if (q?.trim()) params.set('q', q.trim());
  const { items, nextCursor } = await apiFetch(`/api/history?${params}`);
  return { items: items.map(toEntry), nextCursor };
}

// For the Dashboard: keep loading pages until there are no more (up to `max` entries).
export async function loadAllHistory(max = 500) {
  const all = [];
  let cursor;
  do {
    const page = await loadHistoryPage({ limit: 100, cursor });
    all.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && all.length < max);
  return all.slice(0, max);
}

export const deleteHistoryEntry = (id) => apiFetch(`/api/history/${id}`, { method: 'DELETE' });
export const clearHistory = () => apiFetch('/api/history', { method: 'DELETE' });

// "just now", "5 min ago", "3 h ago", "2 days ago"
export function timeAgo(timestamp, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
