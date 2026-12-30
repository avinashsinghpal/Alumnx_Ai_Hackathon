# Alumnx AI Assistant

Official AI assistant, resume-to-job matching companion, and admin analytics platform for **Alumnx AI Labs**.

## Overview

The application helps prospective learners, engineers, and leaders get accurate answers about Alumnx AI Labs programs, curriculum, fees, and the FDE Talent Hunt grounded strictly in the published knowledge base. Authenticated users can also upload a PDF or DOCX resume (with explicit consent) to receive ranked job recommendations from the Alumnx Jobs MCP portal, rate assistant replies, and manage or export their account data. Administrators have access to a dedicated analytics dashboard, conversation inspector, cost tracker, and versioned knowledge base editor.

## Features

- **Knowledge-Base Grounded Chat**: WhatsApp-style interface with conversation history, SSE streaming replies, automatic history summarization, per-query and per-conversation token/cost display, and honest fallback to `support@alumnx.com` when information is not in the knowledge base.
- **Resume & Job Matching**: In-memory PDF/DOCX parsing (4 MB limit, extension + magic-byte validation, legacy `.doc` and scanned PDF rejection), Gemini structured extraction, runtime MCP tool discovery (`search_jobs_by_resume` and `search_jobs_by_keyword` only; `post_job` blocked), deduplication, deterministic fit scoring, and match/gap explanations.
- **Feedback & Sentiment**: Human rating buttons (Happy, Neutral, Not happy) on every AI reply plus automatic AI sentiment inference on idle conversations without human ratings, stored and displayed separately.
- **Admin Dashboard**: Overview metrics (estimated cost, total queries, calendar range with Not happy indicators, Human vs AI daily feedback, question categories, sentiment bubbles, IST weekday-by-hour activity matrix, top conversations by tokens), conversation analytics, cost logs, and versioned KB management with draft/preview/publish and rollback.
- **Account & Privacy**: Terms and Privacy acceptance at registration, JSON data export, conversation deletion, and full account deletion.

## Architecture & Flows

### (a) System Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js App Router)"] -->|"/api/* same-origin"| Proxy["Next.js Rewrite Proxy"]
  Proxy -->|"HTTP + Cookies + X-CSRF-Token"| Express["Express API Server"]
  Express -->|"Mongoose"| MongoDB["MongoDB Atlas"]
  Express -->|"Generate / Stream"| Gemini["Google Gemini API"]
  Express -->|"MCP Tools (Read-Only)"| MCP["Alumnx Jobs MCP Server"]
```

The Next.js frontend proxies all `/api/*` requests to the Express backend via `next.config.mjs` rewrites. This keeps authentication and CSRF cookies same-origin across Vercel (`web/`) and Render (`server/`), avoids CORS cookie issues in browsers, and keeps `GEMINI_API_KEY` and `ALUMNX_MCP_URL` strictly on the server.

### (b) Chat Question Flow

```mermaid
flowchart TD
  User["User sends message"] --> Auth["Verify session, CSRF, rate limit, token caps"]
  Auth --> Route["Gemini Router: classify category"]
  Route --> CheckLen{"History >= 12 msgs?"}
  CheckLen -->|"Yes"| Summarize["Gemini Summary: condense older messages"]
  CheckLen -->|"No"| LoadKB["Load active published Knowledge Base"]
  Summarize --> LoadKB
  LoadKB --> Stream["Gemini Answer: stream SSE chunks"]
  Stream --> Save["Save message, usage, latency, ModelCallLog"]
```

Every incoming question is first classified into a fixed category by a lightweight routing call. When a conversation grows long, older messages are summarized to control token costs while preserving context. The full published knowledge base is included in the system instruction so answers stay grounded without needing a vector database, and every model stage (`routing`, `summary`, `answer`) is logged to `ModelCallLog`.

### (c) Resume to Job Recommendation Flow

```mermaid
flowchart TD
  Consent["Check user resumeConsentAt"] --> Upload["Multer memory upload (max 4 MB)"]
  Upload --> Validate["Check extension + magic bytes (PDF/DOCX)"]
  Validate --> Parse["Extract text in memory (pdf-parse / mammoth)"]
  Parse --> Extract["Gemini: extract skills, experience, seniority JSON"]
  Extract --> MCP["MCP listTools & allow-list search_jobs_*"]
  MCP --> Score["Deduplicate + deterministic fit score"]
  Score --> Explain["Gemini: explain match & main gap"]
  Explain --> Render["Return top 5 jobs with portal links"]
```

Resumes are processed strictly in memory and never saved to disk or written to logs. Magic-byte verification blocks renamed legacy `.doc` files, and low-text PDFs are rejected as scanned documents. Tool discovery happens at runtime with `post_job` blocked in code, and deterministic scoring runs before Gemini generates match explanations so rankings remain consistent.

### (d) Data Model

```mermaid
erDiagram
  User ||--o{ Conversation : owns
  User ||--o{ Message : sends
  User ||--o{ ModelCallLog : triggers
  Conversation ||--o{ Message : contains
  Conversation ||--o{ ModelCallLog : tracks
  User ||--o{ KnowledgeBaseVersion : authors
```

`User` stores credentials (`passwordHash`), role (`user` or `admin`), and consent timestamps. `Conversation` aggregates token/cost totals alongside separate `humanSentiment` and `aiSentiment` fields. `Message` stores individual turns, question categories, job matches, per-query usage, and human feedback. `ModelCallLog` records every Gemini stage call for auditing and cap enforcement. `KnowledgeBaseVersion` tracks draft, published, and archived knowledge base snapshots.

## Setup

### Prerequisites

- Node.js 20+
- MongoDB Atlas connection string
- Google Gemini API key
- Alumnx Jobs MCP server URL

### Environment Variables

Copy `.env.example` (or `server/.env.example` and `web/.env.example`) and fill in values:

| Variable | Location | Description |
|---|---|---|
| `PORT` | `server` | HTTP port (default `5000`) |
| `NODE_ENV` | `server` | `development` or `production` |
| `MONGODB_URI` | `server` | MongoDB Atlas connection URI |
| `SESSION_SECRET` | `server` | Secret used to sign session JWT cookies |
| `CSRF_SECRET` | `server` | Secret used for HMAC CSRF tokens |
| `CLIENT_ORIGIN` | `server` | Allowed CORS origin (e.g. `http://localhost:3000`) |
| `GEMINI_API_KEY` | `server` | Google Gemini API key |
| `GEMINI_MODEL` | `server` | Gemini model ID (e.g. `gemini-2.5-flash`) |
| `GEMINI_INPUT_PRICE_PER_1M` | `server` | Input token price per 1M tokens (USD) |
| `GEMINI_OUTPUT_PRICE_PER_1M` | `server` | Output token price per 1M tokens (USD) |
| `GEMINI_CACHED_PRICE_PER_1M` | `server` | Cached token price per 1M tokens (USD) |
| `GEMINI_THINKING_PRICE_PER_1M` | `server` | Thinking token price per 1M tokens (USD) |
| `DAILY_USER_TOKEN_CAP` | `server` | Per-user daily token cap (`0` disables) |
| `GLOBAL_DAILY_SPEND_CAP_USD` | `server` | Global daily USD spend cap (`0` disables) |
| `ALUMNX_MCP_URL` | `server` | Alumnx Jobs MCP server endpoint URL |
| `ADMIN_NAME` | `server` CLI | Initial admin display name |
| `ADMIN_EMAIL` | `server` CLI | Initial admin email |
| `ADMIN_PASSWORD` | `server` CLI | Initial admin password (min 8 chars) |
| `BACKEND_URL` | `web` | Backend URL for `/api/:path*` rewrites |

### Install & Create Initial Admin

```bash
npm --prefix server install
npm --prefix web install
npm --prefix server run create-admin
```

### Run Locally

```bash
# Terminal 1: API server
npm --prefix server run dev

# Terminal 2: Next.js web app
npm --prefix web run dev
```

### Lint, Test & Build

```bash
npm --prefix server run lint
npm --prefix server test
npm --prefix web run lint
npm --prefix web test
npm --prefix web run build
```

## Deployment

- **Server (Render)**: Deploy `server/` as a Node web service (`npm install`, `npm start`), setting all server environment variables and `NODE_ENV=production`.
- **Web (Vercel)**: Deploy `web/` with `BACKEND_URL` pointing to the Render service URL so `/api/:path*` rewrites keep session and CSRF cookies same-origin.

## Security Measures

- `bcryptjs` password hashing, short-lived `httpOnly`/`Secure`/`SameSite=Lax` JWT session cookies, and HMAC double-submit CSRF tokens.
- Server-side `requireAuth` and `requireAdmin` guards on all protected/admin routes, plus strict user ownership checks on conversations and messages.
- Zod input validation, Mongoose `sanitizeFilter: true`, recursive `$` / `.` key stripping, Helmet CSP headers, and rate limiting on auth, chat, and uploads.
- Prompt-injection delimiters (`<untrusted_user_message>`, `<untrusted_resume_text>`, `<untrusted_job_listings>`) and sanitized Markdown rendering (`rehype-sanitize`).
- PII and secret redaction in structured server logs.

## Known Limits

- Token and spend caps reset on UTC day boundaries.
- Idle sentiment evaluation runs when the admin overview is queried (for conversations idle at least 5 minutes without human feedback).
- Scanned/image-only PDFs without embedded text are rejected rather than OCR-processed.
