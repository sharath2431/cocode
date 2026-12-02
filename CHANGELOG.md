# Changelog

All important changes to Cocode, newest first.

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
