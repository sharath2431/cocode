# Changelog

All important changes to Cocode, newest first.

## 2026-12-02 — Advanced Stage 6: Docker, licence and deployment

- **Dockerfile** (multi-stage): stage 1 builds the website, stage 2 is a small `node:20-alpine` image with only production packages, running as the non-root `node` user, with a health check on `/api/health`.
- In production (`NODE_ENV=production`) the Express server also serves the built website from `dist/`, so one container runs the whole app.
- `docker-compose.yml`: `docker compose up --build` starts the app on http://localhost:3001; secrets come from the local `.env` (never copied into the image; `.dockerignore` excludes it).
- CI has a second job that builds the Docker image after the tests pass.
- Compare page: per-model timeout lowered to 25 s, so a comparison stays under the 60-second hosting limit.
- Added the **MIT License**.
- **Deployed online:** https://cocode-delta.vercel.app (Vercel, environment variables set in the Vercel dashboard, never in Git). Supabase Site URL and redirect URLs updated for the live address.
- Tested live with real free models: Analyzer, Docs Q&A (real embeddings + pgvector search), Agent (Python with Pyodide) and Compare all work.
- Found in the live test: some free models (e.g. Nemotron 3 Ultra, Free Models Router) return an empty answer in Compare, although the same models work in the Agent. Compare now allows 8,192 tokens (long answers reached 5,000+ tokens) and the error message shows the model's finish reason. Result: these models sent back no answer at all (no finish reason), so it is a problem on the free provider's side, not in Cocode. Free models also return "busy" (HTTP 429) after many requests in a short time. Cocode shows both clearly and still compares the models that answered. 1 new test (71 in total).
- README rewritten: architecture diagram (Mermaid), screenshots, "What I built and what I learned".

## 2026-12-02 — Advanced Stage 5: Model comparison

- New **Compare** page: the same code and task run through 2–3 free models **in parallel** (`Promise.allSettled`, one failure does not stop the others).
- Measured per model: **speed** (server stopwatch), **tokens** (prompt/completion, reported by OpenRouter), **cost** (USD, reported by OpenRouter; $0 for free models).
- **Quality** rated by a separate **judge model** ("LLM-as-a-judge"): answers are anonymised (A/B/C) and shuffled to reduce position bias; scores 1–10 for correctness, clarity, completeness, checked with Zod.
- Three bar charts (Chart.js), a detail table, and the answers side by side.
- Each model has a 25-second timeout so the whole comparison stays under the 60-second hosting limit.
- `POST /api/compare`, counts models + judge toward the daily limit. 7 new tests.

## 2026-12-02 — Advanced Stage 4: Bug-Fix Agent

- New **Agent** page with an **agent loop**: the AI proposes a fix + unit tests (structured JSON output, checked with Zod) → the tests run on the **original** code (should fail = bug confirmed) and on the **fixed** code (should pass) → if they fail, the errors are sent back to the AI for a new attempt (max 3).
- **Safe code execution in the browser only**: an isolated **Web Worker**; Python runs with **Pyodide** (CPython compiled to WebAssembly), JavaScript with `new Function` inside the worker. A timeout terminates endless loops. The server never runs user code.
- Shows a step timeline, a diff of the fix, and a test table (original ❌ / fixed ✅).
- Added a non-streaming `complete()` call to the OpenRouter service. `POST /api/agent/step`. 10 new tests.

## 2026-12-02 — Advanced Stage 3: Docs Q&A (RAG)

- New **Docs Q&A** page: upload code files or documents and ask questions; the AI answers **only from your files** and cites its sources (`[S1]`, `[S2]` …) with file names and line numbers.
- Pipeline: **chunking** (line-based, 40 lines, 5 lines overlap) → **embeddings** (OpenRouter embeddings API, free `nvidia/nemotron-3.5-embed-1b:free` by default, `EMBEDDING_MODEL`) → **vector search** in PostgreSQL with **pgvector** (cosine similarity, top 6) → grounded prompt → streamed answer.
- If no chunks are found, the answer is "I could not find this in your documents." without calling the AI.
- Migration `0003_rag_documents.sql`: tables `documents` and `document_chunks`, Row Level Security, and the `match_document_chunks` SQL function (`security invoker`, so RLS still applies).
- Sources are sent as a first event in the stream (`cocode_sources`), then the answer streams in. Clickable citation chips and similarity bars.
- Shared server helpers: `aiGuard.js` (config, free models, daily limit) and `streaming.js`. Frontend `streamPost()` used by all streaming features. 14 new tests.

## 2026-12-02 — GitHub and Continuous Integration (CI)

- Published the project on GitHub: https://github.com/sharath2431/cocode (public). `.env`, `node_modules` and `dist` are excluded by `.gitignore`.
- Added **CI with GitHub Actions** (`.github/workflows/ci.yml`): on every push and pull request, GitHub installs the project with `npm ci`, runs all tests with `npm test`, and checks the build with `npm run build`.

## 2026-11-29 — Advanced Stage 2: History API, pagination and migrations

- **Decision:** keep Supabase Auth (PostgreSQL + bcrypt password hashing + JWT) instead of building our own login, following the rule "don't build your own authentication".
- **History API on our backend:** `GET /api/history`, `DELETE /api/history/:id`, `DELETE /api/history`. The browser no longer reads the database directly; it only uses Supabase for login.
- **Cursor pagination** ("Load more", 20 items per page) with a `nextCursor`, ordered by `(created_at, id)`.
- **Server-side search** across type, level, language, model and code (case-insensitive).
- **Validation** of query and URL parameters (limit 1–100, valid cursor, UUID ids) with Zod.
- **Two rate limits:** a general one for all API calls (120/min) and a stricter one for analyses (20/min).
- **Database migrations:** `supabase/migrations/0001_initial_schema.sql` and `0002_history_pagination_index.sql` (a new index for fast "newest first" queries) replace `schema.sql`.
- History page: debounced search (waits 300 ms after typing), "Load more", and deleting through the API. The Dashboard loads all pages through the API.
- Tests: 39 automated tests (13 new for the History API and pagination).

## 2026-11-29 — Advanced Stage 1: Professional backend structure

- Split the backend into clear folders: `routes/`, `middleware/`, `services/`, plus `config.js`, `errors.js`, `schemas.js`.
- **Input validation with Zod:** every request body is checked against a schema (`server/schemas.js`) before any work is done.
- **Rate limiting per IP address** with `express-rate-limit` (default 20 requests per minute, `RATE_LIMIT_PER_MINUTE`), in addition to the daily limit per user.
- **Central error handler:** every error is answered in one JSON shape `{ error: { code, message, requestId } }`. Unexpected errors are logged on the server but hidden from users.
- **Request IDs:** every request gets an `X-Request-Id`, which appears in error messages and server logs.
- **Clearer AI provider errors:** OpenRouter errors are mapped to our own codes (`AI_BUSY`, `AI_KEY_INVALID`, `MODEL_NOT_FOUND`, `AI_ERROR`).
- **Config check at startup:** the server warns when required `.env` settings are missing.
- The frontend now retries only when the AI model is busy (`AI_BUSY`), not when our own limits are reached.
- Tests: 26 automated tests (15 backend, 11 helpers).

## 2026-11-29 — Backend, login and database

- Added a Node.js + Express backend (`/api/analyze`) so the OpenRouter API key stays on the server.
- Added Supabase login (email + password) and moved history to a PostgreSQL database with Row Level Security.
- Added a daily limit per user, a free-models-only rule, and Beginner/Expert mode.
- Added Vitest tests and Vercel configuration.
- Fixed: new Supabase projects don't grant table access by default; added `grant` statements to `supabase/schema.sql`.

## 2026-11-29 — Feature upgrades

- Streaming answers (word by word) with a Stop button.
- "Run all 4 analyses" in parallel, plus Run buttons inside empty tabs.
- Code highlighting, a diff view (original vs. optimized code), and code file upload with language detection.
- Automatic retry and clearer messages for empty answers from free models.

## 2026-11-29 — Rebuild

- Rebuilt Cocode from scratch with AI assistance (the original internship files from Eduexpose, Jul–Sep 2025, were lost).
- React + Vite + Tailwind CSS front end, OpenRouter API, history and dashboard.
