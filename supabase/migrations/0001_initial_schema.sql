-- Migration 0001: the initial database schema for Cocode.
-- A "migration" is one numbered step that changes the database. Run them in number order,
-- once each: Supabase -> SQL Editor -> New query -> paste -> Run.
-- This file is safe to run again ("if not exists" / "drop ... if exists").

-- 1. Finished analyses (History page and Dashboard)
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  type text not null check (type in ('explain', 'complexity', 'bugs', 'optimize')),
  level text not null default 'beginner' check (level in ('beginner', 'expert')),
  language text not null,
  model text not null,
  code text not null check (char_length(code) <= 20000),
  result text not null
);

-- 2. One row per analysis attempt, used for the daily limit.
--    Users can NOT delete these rows, so deleting history does not reset the limit.
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists usage_events_user_created_idx on public.usage_events (user_id, created_at);

-- 3. Row Level Security (RLS): every user can only see and change their OWN rows.
alter table public.analyses enable row level security;
alter table public.usage_events enable row level security;

drop policy if exists "Users read own analyses" on public.analyses;
create policy "Users read own analyses" on public.analyses
  for select using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own analyses" on public.analyses;
create policy "Users insert own analyses" on public.analyses
  for insert with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own analyses" on public.analyses;
create policy "Users delete own analyses" on public.analyses
  for delete using ((select auth.uid()) = user_id);

drop policy if exists "Users read own usage" on public.usage_events;
create policy "Users read own usage" on public.usage_events
  for select using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own usage" on public.usage_events;
create policy "Users insert own usage" on public.usage_events
  for insert with check ((select auth.uid()) = user_id);

-- 4. Table permissions. Newer Supabase projects do NOT give these by default.
grant select, insert, delete on public.analyses to authenticated;
grant select, insert on public.usage_events to authenticated;
grant usage on all sequences in schema public to authenticated;
