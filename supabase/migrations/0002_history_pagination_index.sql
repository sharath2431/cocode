-- Migration 0002: a faster index for History pagination.
-- The History API sorts by (created_at DESC, id DESC) for each user. An index with exactly
-- that order lets PostgreSQL jump straight to the right rows instead of sorting the whole table.
-- (Only ADDS an index. No data is changed.)
create index if not exists analyses_user_created_id_idx
  on public.analyses (user_id, created_at desc, id desc);
