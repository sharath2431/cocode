-- Migration 0003: Docs Q&A (RAG) with vector search.
-- pgvector is a PostgreSQL extension that stores vectors (embeddings) and finds the
-- most similar ones with the "<=>" (cosine distance) operator.
create extension if not exists vector with schema extensions;

-- One row per uploaded file
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 200),
  char_count int not null,
  chunk_count int not null default 0,
  embedding_model text not null,
  created_at timestamptz not null default now()
);
create index if not exists documents_user_created_idx on public.documents (user_id, created_at desc);

-- One row per chunk, with its embedding vector.
-- The vector has no fixed size here, so the embedding model can be changed later;
-- searches only compare chunks made with the same model.
create table if not exists public.document_chunks (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chunk_index int not null,
  start_line int not null,
  end_line int not null,
  content text not null,
  embedding extensions.vector not null,
  embedding_model text not null
);
create index if not exists document_chunks_doc_idx on public.document_chunks (document_id);
create index if not exists document_chunks_user_model_idx on public.document_chunks (user_id, embedding_model);

-- Row Level Security: users only see and change their own documents and chunks.
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;

drop policy if exists "Users read own documents" on public.documents;
create policy "Users read own documents" on public.documents for select using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own documents" on public.documents;
create policy "Users insert own documents" on public.documents for insert with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own documents" on public.documents;
create policy "Users delete own documents" on public.documents for delete using ((select auth.uid()) = user_id);

drop policy if exists "Users read own chunks" on public.document_chunks;
create policy "Users read own chunks" on public.document_chunks for select using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own chunks" on public.document_chunks;
create policy "Users insert own chunks" on public.document_chunks for insert with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own chunks" on public.document_chunks;
create policy "Users delete own chunks" on public.document_chunks for delete using ((select auth.uid()) = user_id);

grant select, insert, delete on public.documents to authenticated;
grant select, insert, delete on public.document_chunks to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Vector search. "security invoker" means it runs AS the calling user, so Row Level
-- Security still applies: you can only ever find your own chunks.
-- similarity = 1 - cosine distance (1.0 = same meaning, 0 = unrelated)
create or replace function public.match_document_chunks(
  query_embedding extensions.vector,
  match_count int,
  embedding_model_name text,
  document_ids uuid[] default null
)
returns table (
  id bigint,
  document_id uuid,
  document_name text,
  chunk_index int,
  start_line int,
  end_line int,
  content text,
  similarity float
)
language sql stable security invoker
set search_path = public, extensions
as $$
  select c.id, c.document_id, d.name, c.chunk_index, c.start_line, c.end_line, c.content,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.document_chunks c
  join public.documents d on d.id = c.document_id
  where c.embedding_model = embedding_model_name
    and (document_ids is null or c.document_id = any(document_ids))
  order by c.embedding <=> query_embedding
  limit least(match_count, 20);
$$;

grant execute on function public.match_document_chunks(extensions.vector, int, text, uuid[]) to authenticated;
