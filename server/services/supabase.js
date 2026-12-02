// Everything the server does with Supabase: check logins, count usage, save analyses.
// We always talk to the database AS the logged-in user (with their token), so the
// database's Row Level Security rules apply: a user can only reach their own rows.
import { createClient } from '@supabase/supabase-js';
import { AppError } from '../errors.js';
import { cleanSearch } from '../pagination.js';

const HISTORY_COLUMNS = 'id, created_at, type, level, language, model, code, result';

export function createSupabaseService({ supabaseUrl, supabaseAnonKey }) {
  const clientFor = (token) =>
    createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

  // Supabase errors can have an empty message (e.g. for "count" queries), so build a useful one.
  const dbError = (error, what) =>
    new AppError(500, 'DATABASE_ERROR', `Database error while ${what}: ${error.message || error.code || 'no details'}`);

  return {
    async verifyUser(token) {
      if (!supabaseUrl || !supabaseAnonKey) {
        throw new AppError(500, 'CONFIG_MISSING', 'Server is not configured: Supabase URL or key is missing.');
      }
      const { data, error } = await clientFor(token).auth.getUser(token);
      return error ? null : data.user;
    },

    // Analysis attempts since midnight UTC
    async countToday(token, userId) {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const { count, error } = await clientFor(token)
        .from('usage_events')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('created_at', startOfDay.toISOString());
      if (error) throw dbError(error, 'counting usage');
      return count ?? 0;
    },

    async logUsage(token, userId) {
      const { error } = await clientFor(token).from('usage_events').insert({ user_id: userId });
      if (error) throw dbError(error, 'logging usage');
    },

    async saveAnalysis(token, row) {
      const { error } = await clientFor(token).from('analyses').insert(row);
      if (error) throw dbError(error, 'saving the analysis');
    },

    // One page of history, newest first. Returns limit + 1 rows (see pagination.js).
    async listAnalyses(token, { limit, after, q }) {
      let query = clientFor(token)
        .from('analyses')
        .select(HISTORY_COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(limit + 1);

      // Cursor: only rows OLDER than the last row of the previous page
      if (after) {
        // Values are in "double quotes" because timestamps contain characters like ':' and '+'
        const ts = `"${after.createdAt}"`;
        query = query.or(`created_at.lt.${ts},and(created_at.eq.${ts},id.lt."${after.id}")`);
      }
      // Search in the database (ilike = case-insensitive "contains")
      const term = cleanSearch(q);
      if (term) {
        query = query.or(['type', 'level', 'language', 'model', 'code'].map((c) => `${c}.ilike."*${term}*"`).join(','));
      }

      const { data, error } = await query;
      if (error) throw dbError(error, 'loading history');
      return data;
    },

    // Delete one row. Returns how many rows were deleted (0 = not found, or not yours).
    async deleteAnalysis(token, id) {
      const { data, error } = await clientFor(token).from('analyses').delete().eq('id', id).select('id');
      if (error) throw dbError(error, 'deleting history');
      return data.length;
    },

    async clearAnalyses(token, userId) {
      const { data, error } = await clientFor(token).from('analyses').delete().eq('user_id', userId).select('id');
      if (error) throw dbError(error, 'clearing history');
      return data.length;
    },
  };
}
