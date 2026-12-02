// Cursor pagination ("Load more").
//
// Simple pagination uses page numbers: "skip 40 rows, give me 20". That gets slow on big
// tables, and if a new row is added while you scroll, items can show up twice.
// Cursor pagination instead says: "give me 20 rows OLDER than the last row I saw".
// The "cursor" is just the last row's (created_at, id), packed into one safe string.
// We use created_at for the order, and id to break ties when two rows have the same time.
import { badRequest } from './errors.js';

export function encodeCursor(row) {
  return Buffer.from(JSON.stringify([row.created_at, row.id])).toString('base64url');
}

export function decodeCursor(cursor) {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof createdAt !== 'string' || typeof id !== 'string' || Number.isNaN(Date.parse(createdAt))) throw new Error();
    return { createdAt, id };
  } catch {
    throw badRequest('Invalid cursor.');
  }
}

// We ask the database for limit + 1 rows. If we get more than `limit`, there is a next page.
export function toPage(rows, limit) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? encodeCursor(items[items.length - 1]) : null };
}

// Search text goes into a database filter, so remove characters that have a special
// meaning in that filter syntax (commas, brackets, wildcards).
export function cleanSearch(q) {
  return (q || '').replace(/[,()%*\\:"']/g, ' ').trim();
}
