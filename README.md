# Cocode – AI Code Analyzer

[![CI](https://github.com/sharath2431/cocode/actions/workflows/ci.yml/badge.svg)](https://github.com/sharath2431/cocode/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

Cocode is a full-stack web app that uses large language models (LLMs) to work with source code:

| Page | What it does |
|---|---|
| **Analyzer** | Explains code, analyses its complexity, finds bugs and suggests optimizations (Beginner or Expert level). Answers stream in live. |
| **Docs Q&A** (RAG) | Upload your files, ask questions, and get answers **only from your files**, with sources (file + line numbers). |
| **Agent** | An AI agent finds a bug, writes a fix **and unit tests**, runs the tests safely in your browser, and tries again if they fail. |
| **Compare** | Runs the same task on 2–3 AI models and compares **speed, tokens, cost and quality** in charts. |
| **History / Dashboard** | Your saved analyses (database), search, "Load more", and statistics. |

**Live demo:** https://cocode-delta.vercel.app (free account needed) · **Stack:** React 18 · Vite · Tailwind CSS · Node.js + Express 5 · Supabase (Auth + PostgreSQL + pgvector) · OpenRouter API · Pyodide · Vitest · Docker · GitHub Actions · Vercel

> **Honest note:** Cocode started as my project during my **Artificial Intelligence internship at Eduexpose (Jul–Sep 2025)**. I lost the original files, so I **rebuilt and extended the project with the help of an AI coding assistant (Claude)**. I chose the features, tested everything on my own machine, and can explain every part of the code. See [What I built and what I learned](#8-what-i-built-and-what-i-learned).

---

## Contents
1. [Screenshots](#1-screenshots)
2. [Architecture](#2-architecture)
3. [How the advanced features work](#3-how-the-advanced-features-work)
4. [Run it on your computer](#4-run-it-on-your-computer)
5. [Run it with Docker](#5-run-it-with-docker)
6. [Deploy online (Vercel)](#6-deploy-online-vercel)
7. [Tests and CI](#7-tests-and-ci)
8. [What I built and what I learned](#8-what-i-built-and-what-i-learned)
9. [Project structure](#9-project-structure)
10. [Design decisions](#10-design-decisions)
11. [Limits and next steps](#11-limits-and-next-steps)

---

## 1. Screenshots

Screenshots are in [`docs/screenshots/`](docs/screenshots/).

All screenshots are from the live site with real free models.

| Analyzer – Find Bugs | Docs Q&A – answer with sources |
|---|---|
| ![Analyzer](docs/screenshots/analyzer.png) | ![Docs Q&A](docs/screenshots/docs-qa.png) |

**Agent** – bug confirmed by failing tests, fix verified by passing tests (Python running in the browser):

![Agent](docs/screenshots/agent.png)

---

## 2. Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (React + Vite)"]
        UI["Pages: Analyzer · Docs Q&A · Agent · Compare · History"]
        W["Web Worker<br/>Pyodide (Python) / JS sandbox<br/>runs the agent's tests"]
    end

    subgraph Server["Backend (Node.js + Express)"]
        MW["Middleware: request ID → JSON → rate limit<br/>→ login check (JWT) → Zod validation"]
        R["Routes: /api/analyze · /api/rag · /api/agent<br/>/api/compare · /api/history"]
        G["AI guard: free models only + daily limit"]
        EH["Central error handler"]
    end

    subgraph Supabase["Supabase"]
        AUTH["Auth (email + password)"]
        DB[("PostgreSQL + pgvector<br/>analyses · usage_events<br/>documents · document_chunks<br/>Row Level Security")]
    end

    OR["OpenRouter API<br/>chat models + embeddings"]

    UI -- "log in" --> AUTH
    UI -- "HTTPS + login token" --> MW --> R --> G
    G -- "secret API key (server only)" --> OR
    R -- "as the user (RLS applies)" --> DB
    R -- "streamed answer (SSE)" --> UI
    UI <--> W
    R -. errors .-> EH
```

**The key idea:** the browser never sees the OpenRouter key. It only sends the user's login token. The server checks the token, the input, the model and the daily limit, then calls the AI. Code from users is **never run on the server**; the agent's tests run in an isolated Web Worker in the browser.

The same Express app runs in three places: locally (`npm run dev`), in a **Docker** container (it also serves the website), and on **Vercel** as a serverless function (`api/index.js`).

---

## 3. How the advanced features work

### Docs Q&A – Retrieval-Augmented Generation (RAG)
```
Upload:  file → split into chunks (40 lines, 5 lines overlap) → embedding for each chunk → saved in PostgreSQL (pgvector)
Ask:     question → embedding → vector search (cosine similarity, top 6) → prompt with ONLY these chunks → streamed answer with [S1], [S2] …
```
- **Why chunks?** A model can only read a limited amount of text, and small pieces give more precise search results. The overlap keeps context that sits on a border.
- **Why embeddings?** They turn text into a list of numbers that represents its *meaning*, so "where is the login checked?" also finds code that says `verifyToken`.
- **Grounding:** the system prompt says "use only these sources, cite them". If the search finds nothing, the app answers *"I could not find this in your documents."* without calling the AI.
- **Security:** the SQL function `match_document_chunks` is `security invoker`, so Row Level Security still applies: you only ever search your own documents.

### Bug-Fix Agent
```
1. AI proposes: bug summary + fixed code + 3–6 unit tests   (strict JSON, checked with Zod)
2. Run the tests on the ORIGINAL code  → should fail  (proves the bug)
3. Run the tests on the FIXED code     → should pass  (proves the fix)
4. Tests fail? → send the error messages back to the AI → new attempt (max 3)
```
- This is the classic **agent loop**: act → observe the result → improve.
- **Safe execution:** Python runs with **Pyodide** (Python compiled to WebAssembly) and JavaScript runs inside a **Web Worker**. A timeout terminates the worker, so even an endless loop cannot freeze the page, and the server never runs user code.

### Model comparison
- All selected models run **in parallel** (`Promise.allSettled`, so one failing model does not stop the others).
- **Measured:** speed (stopwatch on the server), tokens and cost (reported by OpenRouter).
- **Quality:** a separate **judge model** scores each answer 1–10 for correctness, clarity and completeness ("LLM-as-a-judge"). Answers are **anonymised (A/B/C) and shuffled** to reduce bias. The page says clearly that this score is an AI opinion, not a guarantee.

---

## 4. Run it on your computer

You need **Node.js 20+**, a free **Supabase** project and a free **OpenRouter** account.

1. **Supabase:** create a project. In **SQL Editor**, run each file in [`supabase/migrations/`](supabase/migrations/) in number order (0001, 0002, 0003). Copy the **Project URL** and the **publishable (anon) key**.
2. **OpenRouter:** create an API key at openrouter.ai.
3. Copy `.env.example` to **`.env`** and fill in the values. `.env` is in `.gitignore`, so it is **never** uploaded.
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_...
   OPENROUTER_API_KEY=sk-or-v1-...
   DAILY_LIMIT=30
   ```
4. Start it:
   ```bash
   npm install
   npm run dev      # website on http://localhost:5173, API on port 3001
   npm test         # 71 automated tests
   ```

---

## 5. Run it with Docker

```bash
docker compose up --build
# open http://localhost:3001
```
- **Multi-stage Dockerfile:** stage 1 builds the website; stage 2 is a small `node:20-alpine` image with only production packages. It runs as the non-root `node` user and has a health check (`/api/health`).
- In production the Express server also serves the built website, so **one container runs the whole app**.
- Secrets come from your local `.env` at run time. They are **not** copied into the image (`.dockerignore`).

---

## 6. Deploy online (Vercel)

1. Import the GitHub repository at **vercel.com/new** (framework: Vite).
2. Add the environment variables: `OPENROUTER_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `DAILY_LIMIT`, and `APP_URL` (your Vercel address).
3. Deploy. `vercel.json` sends `/api/...` to the Express app (`api/index.js`, a serverless function with a 60-second limit) and everything else to the React app.
4. In Supabase → **Authentication → URL Configuration**, set the **Site URL** to the Vercel address.

---

## 7. Tests and CI

**71 automated tests** (Vitest + Supertest) run in about 2 seconds with **no internet, no database and no keys**, because the app gets its services by **dependency injection** and the tests pass fake ones.

| File | Tests | What is tested |
|---|---|---|
| `tests/server.test.js` | 15 | login check, validation, free models, daily limit, streaming, error format |
| `tests/history.test.js` | 13 | cursor pagination, search, only-your-own-rows, delete |
| `tests/rag.test.js` | 14 | chunking, upload limits, vector search, sources, "not found" without an AI call |
| `tests/agent.test.js` | 10 | JSON parsing and validation, agent loop (fixed / retries / stop) |
| `tests/compare.test.js` | 8 | parallel runs, one model failing, empty answers from "thinking" models, anonymised judge, scores mapped back |
| `tests/utils.test.js` | 11 | stream reader, diff, language detection, stats, prompts |

**GitHub Actions** ([`ci.yml`](.github/workflows/ci.yml)) runs on every push: install → tests → build the website → **build the Docker image**.

---

## 8. What I built and what I learned

**What I built**
- During the internship: the first version of Cocode, a React + Tailwind app that sent code to an AI model through the OpenRouter API and showed four kinds of analysis.
- In the rebuild (with an AI coding assistant): a secure backend, login and database, streaming, RAG, an agent, a model comparison, automated tests, Docker and CI. I decided what to build, ran and tested each stage on my own Mac, connected the real services (Supabase, OpenRouter, GitHub), and kept a [CHANGELOG](CHANGELOG.md).

**What I learned**
- **Security:** API keys belong on the server; never trust input from the browser; Row Level Security protects data even when a key is public.
- **Backend design:** middleware chains, validation with Zod, rate limiting, one central error format, dependency injection for testing.
- **Working with LLMs:** prompt design, streaming (Server-Sent Events), handling empty or busy responses, asking for structured JSON and validating it.
- **RAG:** chunking, embeddings, vector search with pgvector, and grounding answers with sources.
- **Agents:** the act → observe → improve loop, and why generated code must run in a sandbox.
- **Evaluation:** measuring speed and cost, and the limits of using an AI as a judge.
- **Engineering practice:** automated tests, Git and GitHub, CI with GitHub Actions, Docker, database migrations.

---

## 9. Project structure

```
cocode/
├── server/                  Express backend
│   ├── app.js               middleware + routes (in order)
│   ├── routes/              analyze · history · rag · agent · compare
│   ├── middleware/          requestId · auth (JWT) · validate (Zod) · rateLimit · errorHandler
│   ├── services/            openrouter · embeddings · supabase · models · aiGuard · streaming
│   ├── rag/                 chunker · prompt
│   ├── agent/               agentPrompt (JSON format + validation)
│   └── compare/             judge (shuffle, prompt, score parsing)
├── src/                     React frontend
│   ├── pages/               Analyzer · DocsQA · Agent · Compare · History · Dashboard · Login
│   ├── agent/               agentLoop · runTests · runner.worker (Pyodide / JS sandbox)
│   ├── services/            api (fetch + stream + retries) · rag · sse · prompts
│   └── components/ utils/ context/ hooks/
├── supabase/migrations/     numbered SQL: tables, RLS, indexes, pgvector, search function
├── tests/                   71 Vitest tests
├── api/index.js             Vercel entry point
├── Dockerfile · docker-compose.yml
└── .github/workflows/ci.yml
```

---

## 10. Design decisions

- **Backend proxy for the AI key** – the key is secret, so only the server has it. The browser sends the user's Supabase login token (JWT), which the server checks on every request.
- **Never trust the browser** – Zod schemas check every request; the server also checks that a model is free.
- **Two limits** – a rate limit per IP per minute (stops bursts) and a daily limit per user (stops overuse). Usage rows cannot be deleted by users, so deleting history does not reset the limit.
- **One error format** – `{ error: { code, message, requestId } }`. The frontend reacts to the `code` (for example, it retries only on `AI_BUSY`).
- **Cursor pagination** – "20 rows older than the last one" instead of `OFFSET`; fast on big tables, with an index on `(user_id, created_at desc, id desc)`.
- **Streaming** – the server forwards each piece of the answer immediately and also collects the full text to save it. When the user clicks Stop, the server aborts the request to OpenRouter too.
- **Safe rendering** – `react-markdown` never runs HTML or scripts from AI answers.
- **Migrations in Git** – every database change is a numbered SQL file, so it is documented and repeatable.

---

## 11. Limits and next steps

- Only **free** OpenRouter models are allowed. They are sometimes busy (HTTP 429) or return an empty answer, so the app retries and shows a clear message. In Compare, a failed model is shown as failed and the others are still compared.
- On Vercel the rate limit is stored **in memory**, so each serverless copy counts separately. A shared store (e.g. Redis) would fix this.
- Quality scores in Compare are an **AI opinion**, not a ground truth.
- Next: TypeScript, password reset and Google login, end-to-end tests in CI, a reranker for RAG.

---

MIT License · © 2026 Boddula Sharath Chandra · [CHANGELOG](CHANGELOG.md)
