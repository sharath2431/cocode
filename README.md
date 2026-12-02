# Cocode – AI Code Analyzer

Cocode is a web app that uses AI to **explain code, analyse its complexity, find bugs and suggest optimizations**.
You log in, paste or upload code, choose a free AI model and Beginner or Expert mode, and the answers stream in live.

**Stack:** React 18 · Vite · Tailwind CSS · React Router · Chart.js · **Node.js + Express** backend · **Supabase** (login + PostgreSQL database) · OpenRouter API · Vitest · Vercel

> **About this version:** I lost the files from my Eduexpose internship (Jul–Sep 2025), so I rebuilt the project with AI assistance and extended it: backend proxy, login, database, streaming, tests and deployment.

---

## Features

- **4 analyses:** Explain, Complexity, Find Bugs, Optimize, plus **Run all 4** at the same time
- **Beginner / Expert mode:** the same analysis, written for a beginner or for an experienced developer
- **Streaming:** answers appear word by word, with a **Stop** button
- **Code highlighting** and a **Diff view** (original vs. optimized code)
- **Upload:** drag and drop a code file; the language is detected from the extension
- **Login** (email + password) and **history saved in a database**, available on every device
- **Dashboard** with charts, dark/light mode, keyboard shortcuts
- **Security:** the AI key stays on the server, only free models are allowed, and each user has a daily limit

---

## 1. Architecture

```
Browser (React)
   │  1. log in ───────────────────────────────►  Supabase Auth
   │  2. POST /api/analyze + login token
   ▼
Backend (Node.js + Express)
   │  checks: logged in? valid input? free model? daily limit?
   │  3. calls OpenRouter with the SECRET key (stream: true)
   ▼
OpenRouter ──► AI model
   │  4. answer streams back: OpenRouter → backend → browser
   ▼
Backend saves the finished answer ─────────────►  Supabase database (table "analyses")
Browser ── GET/DELETE /api/history ──► Backend ──► Supabase database (only your own rows)
```

**Why a backend?** In the first version the browser called OpenRouter directly, so the API key lived in the browser, where anyone could read it. Now the key is only on the server.

---

## 2. Setup (one time)

You need **Node.js 20 or newer** (`node -v`).

### a) Supabase (login + database)
1. Create a free project at **supabase.com** (region: Frankfurt).
2. Open **SQL Editor → New query**. Paste each file from `supabase/migrations/` **in number order** (0001, then 0002) and click **Run** for each.
3. Open **Project Settings → API**. You'll need the **Project URL** and the **anon public** key.

### b) OpenRouter
Go to **openrouter.ai → Keys → Create Key** (with a small credit limit). Copy the key.

### c) The `.env` file
Make a copy of `.env.example` called `.env` and fill in the values:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
OPENROUTER_API_KEY=sk-or-v1-...
DAILY_LIMIT=30
RATE_LIMIT_PER_MINUTE=20
```

`.env` is listed in `.gitignore`, so it is **never** uploaded to GitHub. **Never share it.**

### d) Run it
```bash
npm install     # first time, or after new libraries were added
npm run dev     # starts the website (port 5173) AND the backend (port 3001)
npm test        # runs the automated tests
```
Open http://localhost:5173, click **Log in → Sign up**, and confirm your email.

---

## 3. Put it online (Vercel)

1. Create a free account at **vercel.com**.
2. In the project folder, run `npx vercel` and answer the questions (all defaults are fine).
3. In Vercel, open **Project → Settings → Environment Variables** and add the same 4 values as in `.env`, plus `APP_URL` = your Vercel address.
4. Run `npx vercel --prod`. You'll get a public link.
5. In Supabase, open **Authentication → URL Configuration** and set the **Site URL** to your Vercel address (so confirmation emails link to the right place).

On Vercel, the website is served as static files, and `api/index.js` runs the same Express backend as a **serverless function** (see `vercel.json`).

---

## 4. Every file, in simple words

| File | What it does |
|---|---|
| **Backend** | |
| `server/app.js` | Builds the Express app: request ID → JSON parser → rate limiter → routes → error handler. |
| `server/routes/history.js` | `GET /api/history` (one page + search), `DELETE /api/history/:id`, `DELETE /api/history`. |
| `server/pagination.js` | Cursor pagination helpers ("Load more"). |
| `server/routes/analyze.js` | `POST /api/analyze`: login check → input check → free model? → daily limit → call AI → stream → save. |
| `server/middleware/auth.js` | Checks the login token (JWT) and puts the user on `req.user`. |
| `server/middleware/validate.js` + `server/schemas.js` | Input validation with **Zod**: refuses bad input with a clear 400 error. |
| `server/middleware/rateLimit.js` | **Rate limiting** per IP address (20 requests/minute by default). |
| `server/middleware/errorHandler.js` | **Central error handler**: one JSON error format, hides internal details, 404 for unknown routes. |
| `server/middleware/requestId.js` | Gives each request an ID, to find it in the logs. |
| `server/errors.js` | `AppError` (status + code + message), used everywhere. |
| `server/config.js` | Reads all settings from environment variables and warns if any are missing. |
| `server/services/openrouter.js` | Calls OpenRouter with the secret key and translates its errors. |
| `server/services/supabase.js` | Login check, usage counting and saving, done **as the user** (RLS applies). |
| `server/services/models.js` | Which models are free (cached for 1 hour). |
| `server/deps.js` | Plugs the real services into the app. `server/index.js` (local) and `api/index.js` (Vercel) start it. |
| `supabase/migrations/*.sql` | Numbered database changes: tables, **Row Level Security** rules, permissions, indexes. |
| **Frontend** | |
| `src/main.jsx` / `src/App.jsx` | Start React; the routes; pages that need a login are wrapped in `ProtectedRoute`. |
| `src/lib/supabase.js` | The Supabase connection for the browser. |
| `src/context/AuthContext.jsx` | Knows who is logged in and shares it with every page (React Context). |
| `src/components/ProtectedRoute.jsx` | Not logged in? Go to the login page. |
| `src/pages/Login.jsx` | Log in / sign up form. |
| **`src/services/api.js`** | **Calls our backend** with the login token, reads the stream, retries, handles timeout and Stop. |
| `src/services/sse.js` | Reads streamed answers (Server-Sent Events). Used by **both** the browser and the server. |
| **`src/services/prompts.js`** | The instructions for the AI (4 analysis types + Beginner/Expert). Used by the server. |
| `src/pages/Analyzer.jsx` | Main page: state, run one or all analyses, stop them. |
| `src/components/AnalysisSettings.jsx` | Model choice (free only) and Beginner/Expert switch, plus "x analyses left today". |
| `src/components/CodeEditor.jsx` | Code box: line numbers, upload / drag and drop, copy, clear. |
| `src/components/ResultTabs.jsx` | The 4 result tabs: live text, Stop, Run, Answer/Diff, copy, download. |
| `src/components/Markdown.jsx` | Shows the AI answer safely, with colored code. |
| `src/components/DiffView.jsx` | Original vs. optimized code, line by line. |
| `src/pages/History.jsx` / `Dashboard.jsx` | Load your analyses through `/api/history`; search, "Load more", delete, charts. |
| `src/utils/*.js` | Small helpers: history (database), stats, diff, languages, browser settings. |
| `tests/utils.test.js` | Tests for the helpers (stream reading, diff, language detection, stats, prompts). |
| `tests/history.test.js` | 13 tests for the History API and pagination (pages, search, only-your-own-rows, delete). |
| `tests/server.test.js` | 15 backend tests (login, validation, limits, streaming, errors), using fake login, fake database and fake OpenRouter. |
| `vercel.json` | Tells Vercel: `/api/...` → backend, everything else → the React app. |

---

## 5. Important design decisions (good interview answers)

- **Backend proxy:** the OpenRouter key is a **secret**, so it lives only on the server (in an environment variable). The browser sends only the user's **login token** (a JWT from Supabase), and the server checks it on every request.
- **Never trust the browser:** a **Zod schema** checks every request (type, code length up to 20,000 characters, level, language, model) before any work is done, and the server checks that the model is **free**.
- **Middleware chain:** each request passes through small steps in order (request ID → JSON parser → rate limiter → login check → validation → handler). If one step throws an error, Express jumps straight to the **central error handler**.
- **Two kinds of limits:** the **rate limit** (per IP address, per minute) stops bursts and scripts; the **daily limit** (per user, per day) stops one user from using too much AI.
- **One error format:** `{ error: { code, message, requestId } }`. The frontend checks the `code` (for example, it retries only on `AI_BUSY`). Unexpected errors show a generic message, so internal details never leak.
- **Daily limit:** each request is recorded in `usage_events`. Users can't delete those rows, so deleting history doesn't reset the limit. The server returns `X-Usage-Remaining`.
- **History through our own API:** the browser uses Supabase **only for login**. Reading and deleting history goes through `/api/history`, so the backend controls validation, limits and the response format, and the database could be changed later without touching the frontend.
- **Cursor pagination:** instead of "page 3" (`OFFSET`), we ask for "20 rows older than the last one I saw". It stays fast on big tables, and items don't appear twice when new rows are added. A database index on `(user_id, created_at desc, id desc)` matches this order exactly.
- **Migrations:** every database change is a numbered SQL file in Git, so it's documented and can be repeated on a new database.
- **Row Level Security (RLS):** a database rule `auth.uid() = user_id`. Even with the public anon key, a user can only read or delete **their own** rows. The server also uses the **user's** token, not an admin key.
- **Streaming through the backend:** the server forwards each piece from OpenRouter to the browser immediately (`res.write`) and collects the full text at the same time. When the answer is finished, it saves it.
- **Stop:** the browser aborts its request. The server notices (`res.on('close')`) and aborts its request to OpenRouter too, so nothing keeps running.
- **Dependency injection:** `createApp()` receives its database, login check and `fetch` as parameters. Tests pass fake versions, so they run in about 1 second with no internet and no keys.
- **Beginner / Expert:** one extra instruction is added to the system prompt. It's simple prompt engineering, with a big change in the output.
- **Parallel "Run all 4":** each analysis has its own `AbortController`, loading flag and error, so they don't block each other.
- **Safe rendering:** `react-markdown` never runs HTML or scripts from the AI answer (XSS protection).
- **Retries:** if the provider is busy (429) or the answer comes back empty, the app tries again with a short wait. It does **not** retry when our own daily limit is reached.

## 6. Possible next steps
- A shared rate-limit store (Redis), so the limit also works across many serverless copies
- Password reset and login with Google
- TypeScript
- End-to-end browser tests (Playwright)

**Tip:** the sample code (binary search) has a small bug on purpose: `right = len(arr)` should be `len(arr) - 1`. Try **Find Bugs** on it.
