// Tests for the History API (/api/history) and cursor pagination.
// A fake in-memory "database" replaces Supabase, so no internet or real database is needed.
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { encodeCursor, decodeCursor, toPage, cleanSearch } from '../server/pagination.js';

const USER = { id: 'user-1' };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// 5 rows of user-1 (newest first) and 1 row of another user
function makeRows() {
  const rows = [1, 2, 3, 4, 5].map((n) => ({
    id: uuid(n),
    user_id: 'user-1',
    created_at: new Date(Date.UTC(2026, 10, 29, 12, n)).toISOString(),
    type: n % 2 ? 'explain' : 'bugs',
    level: 'beginner',
    language: n === 5 ? 'java' : 'python',
    model: 'm:free',
    code: `print(${n})`,
    result: `answer ${n}`,
  }));
  rows.push({ ...rows[0], id: uuid(99), user_id: 'someone-else' });
  return rows;
}

function makeApp() {
  let db = makeRows();
  const mine = () =>
    db.filter((r) => r.user_id === USER.id).sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  const deps = {
    config: { openRouterKey: 'k', dailyLimit: 30, rateLimitPerMinute: 100, generalRateLimitPerMinute: 1000 },
    verifyUser: vi.fn(async (t) => (t === 'good-token' ? USER : null)),
    // Fake database that behaves like the real query: newest first, cursor, search, limit + 1
    listAnalyses: vi.fn(async (_token, { limit, after, q }) => {
      let rows = mine();
      if (after) rows = rows.filter((r) => r.created_at < after.createdAt || (r.created_at === after.createdAt && r.id < after.id));
      if (q) rows = rows.filter((r) => [r.type, r.language, r.code].join(' ').toLowerCase().includes(q.toLowerCase()));
      return rows.slice(0, limit + 1);
    }),
    deleteAnalysis: vi.fn(async (_token, id) => {
      const before = db.length;
      db = db.filter((r) => !(r.id === id && r.user_id === USER.id)); // like RLS: only your own rows
      return before - db.length;
    }),
    clearAnalyses: vi.fn(async (_token, userId) => {
      const before = db.length;
      db = db.filter((r) => r.user_id !== userId);
      return before - db.length;
    }),
  };
  return { app: createApp(deps), deps, rows: () => db };
}

const auth = (req) => req.set('Authorization', 'Bearer good-token');

describe('pagination helpers', () => {
  it('a cursor survives encode -> decode', () => {
    const row = { created_at: '2026-11-29T12:00:00.000Z', id: uuid(1) };
    expect(decodeCursor(encodeCursor(row))).toEqual({ createdAt: row.created_at, id: row.id });
  });

  it('rejects a broken cursor', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow('Invalid cursor.');
  });

  it('toPage cuts the extra row and makes a nextCursor', () => {
    const rows = [1, 2, 3].map((n) => ({ id: uuid(n), created_at: `2026-11-2${n}T00:00:00Z` }));
    expect(toPage(rows, 2).items).toHaveLength(2);
    expect(toPage(rows, 2).nextCursor).toBeTruthy();
    expect(toPage(rows, 3).nextCursor).toBeNull();
  });

  it('removes special characters from search text', () => {
    expect(cleanSearch('py,th(on)*')).toBe('py th on');
  });
});

describe('GET /api/history', () => {
  it('needs a login (401)', async () => {
    const { app } = makeApp();
    expect((await request(app).get('/api/history')).status).toBe(401);
  });

  it('returns pages of the user\'s own history, newest first, with "Load more"', async () => {
    const { app } = makeApp();
    const first = await auth(request(app).get('/api/history?limit=2'));
    expect(first.status).toBe(200);
    expect(first.body.items.map((r) => r.id)).toEqual([uuid(5), uuid(4)]);
    expect(first.body.nextCursor).toBeTruthy();

    const second = await auth(request(app).get(`/api/history?limit=2&cursor=${first.body.nextCursor}`));
    expect(second.body.items.map((r) => r.id)).toEqual([uuid(3), uuid(2)]);

    const third = await auth(request(app).get(`/api/history?limit=2&cursor=${second.body.nextCursor}`));
    expect(third.body.items.map((r) => r.id)).toEqual([uuid(1)]);
    expect(third.body.nextCursor).toBeNull(); // no more pages
  });

  it('never returns another user\'s rows', async () => {
    const { app } = makeApp();
    const res = await auth(request(app).get('/api/history?limit=100'));
    expect(res.body.items.every((r) => r.user_id === 'user-1')).toBe(true);
  });

  it('searches on the server', async () => {
    const { app, deps } = makeApp();
    const res = await auth(request(app).get('/api/history?q=java'));
    expect(res.body.items.map((r) => r.id)).toEqual([uuid(5)]);
    expect(deps.listAnalyses).toHaveBeenCalledWith('good-token', expect.objectContaining({ q: 'java' }));
  });

  it('validates the query (400)', async () => {
    const { app } = makeApp();
    expect((await auth(request(app).get('/api/history?limit=500'))).status).toBe(400);
    expect((await auth(request(app).get('/api/history?cursor=broken'))).body.error.message).toBe('Invalid cursor.');
  });
});

describe('DELETE /api/history', () => {
  it('deletes one of your entries (204)', async () => {
    const { app, rows } = makeApp();
    const res = await auth(request(app).delete(`/api/history/${uuid(3)}`));
    expect(res.status).toBe(204);
    expect(rows().some((r) => r.id === uuid(3))).toBe(false);
  });

  it('cannot delete another user\'s entry (404)', async () => {
    const { app, rows } = makeApp();
    const res = await auth(request(app).delete(`/api/history/${uuid(99)}`));
    expect(res.status).toBe(404);
    expect(rows().some((r) => r.id === uuid(99))).toBe(true);
  });

  it('rejects an id that is not a UUID (400)', async () => {
    const { app } = makeApp();
    const res = await auth(request(app).delete('/api/history/123'));
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Invalid history id.');
  });

  it('clears only your own history', async () => {
    const { app, rows } = makeApp();
    const res = await auth(request(app).delete('/api/history'));
    expect(res.body).toEqual({ deleted: 5 });
    expect(rows().map((r) => r.user_id)).toEqual(['someone-else']);
  });
});
