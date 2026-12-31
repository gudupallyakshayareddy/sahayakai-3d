# SahayakAI 3D

[![CI](https://github.com/gudupallyakshayareddy/sahayakai-3d/actions/workflows/ci.yml/badge.svg)](https://github.com/gudupallyakshayareddy/sahayakai-3d/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live%20demo-sahayakai--3d.onrender.com-36E0C2?style=flat-square)](https://sahayakai-3d.onrender.com)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/gudupallyakshayareddy/sahayakai-3d)

**Every scheme. Every language. One voice.**

A voice-first, multilingual (English · हिंदी · తెలుగు) government-scheme assistant with an interactive 3D "Sahayak Core" and a fully clickable 2D fallback when WebGL isn't available.

Built as a GALE capstone starter pack: **9 schemes** across **6 categories** (Education, Health, Farmers, Workers, Women, Housing), with cited answers, saved chats, voice input/replies, local-AI hooks and demo-safe fallbacks.

---

## Highlights

| Area | What's inside |
| --- | --- |
| **Onboarding** | 3·2·1 countdown intro (skip / replay), email + password auth, **Continue with Google** (real Google Identity Services when `GOOGLE_CLIENT_ID` is set, demo Google sign-in otherwise), guest mode, light/dark themes. |
| **Home workspace** | Assistant chat, voice capture + spoken replies, live 3D Core, scheme browser with search & category filters, saved chats, settings & account tabs. |
| **Interactive 2D fallbacks** | No WebGL? The landing 3D chakra becomes a **clickable category wheel** and the Core becomes a **clickable scheme-chip cloud** where matched schemes glow. Both remain keyboard-accessible buttons. |
| **Lazy 3D bundle** | `HeroScene` and `CoreScene` are `React.lazy` + `Suspense` loaded with skeleton placeholders. Vite `manualChunks` splits `three-core`, `r3f`, `drei` and `react-vendor`, so the initial page load ships **no** three.js code or preloads. |
| **Streaming answers** | `POST /api/chat/stream` sends Server-Sent Events: `delta` events update the bubble live with a caret, then a validated `done` payload replaces it with sources, suggestions, nodes and match explanations. |
| **Localized scheme content** | Not just UI chrome — scheme taglines, summaries, benefits, eligibility, documents and application steps are translated into Hindi and Telugu and served via `GET /api/schemes?lang=en\|hi\|te`. |
| **"Why this matched"** | Retrieval returns the exact keywords and fields that matched each scheme (in the user's language). They appear under the answer, beside the focused schemes, and are saved with the chat. |
| **Security** | Helmet headers, JSON body limits, Zod validation on every route, JWT auth, prompt-injection guardrail, and per-route rate limits on `/api`, auth, chat and voice transcription. |

---

## Tech stack

- **Frontend:** React 18, TypeScript, Vite 5, React Router, React Three Fiber + Drei + three.js, lucide-react
- **Backend:** Node.js 24, Express 4, built-in `node:sqlite`, `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `express-rate-limit`, `multer`
- **Local AI (optional):** Ollama (`qwen2.5:7b`) for grounded answers with a RAG fallback, `faster-whisper` for speech-to-text with a demo fallback

---

## Quick start

Requirements: **Node.js 24+** (uses the built-in `node:sqlite` module; the experimental warning on startup is expected) and npm.

```bash
npm install
npm run build     # type-checks the client and builds dist/
npm start         # Express serves the API + built frontend on http://127.0.0.1:8787
```

Open **http://127.0.0.1:8787** and try the 3·2·1 intro → **Continue as guest** (or create an account) → ask a question.

### Development

```bash
npm run dev
```

- API with `node --watch` on `http://127.0.0.1:8787`
- Vite dev server on `http://127.0.0.1:5173` (proxies `/api` to the API)

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | API + Vite dev server together |
| `npm run dev:server` | API only (`node --watch server/index.js`) |
| `npm run dev:client` | Vite dev server only |
| `npm run build` | `tsc --noEmit` + production Vite build into `dist/` |
| `npm start` | Production server (API + static `dist/`) |
| `npm run preview` | Preview the production build with Vite |

---

## Deploy

The app is a **single Node web service**: Express serves both `/api/*` and the built frontend from `dist/`, so one host is enough.

> **Live demo:** **https://sahayakai-3d.onrender.com** — anyone with the link can open it, no GitHub account needed. It runs on Render's free tier, so the first visit after a period of inactivity can take 30–60 seconds while the service wakes up; just wait on the loading screen and it will open. Collaborators on GitHub get the **source code**; the running site is this Render URL (not GitHub Pages or `localhost`).

| Target | What it does |
| --- | --- |
| **GitHub** | Source, issues and pull requests live at [gudupallyakshayareddy/sahayakai-3d](https://github.com/gudupallyakshayareddy/sahayakai-3d). Every push to `main` runs the [CI workflow](.github/workflows/ci.yml) — `npm ci`, type-check + production build, then a live API smoke test (config, Hindi schemes, guest auth, SSE chat, static frontend). |
| **Render (one-click)** | The repo ships [`render.yaml`](render.yaml), a Render Blueprint that creates a free Node 24 web service with `npm ci && npm run build`, `npm start`, health check `/api/config`, generated `JWT_SECRET`, `TRUST_PROXY=1` and `DEMO_MODE=true`. Click **Deploy to Render** above, or use *New + → Blueprint* in the Render dashboard and pick this repo. |
| **Other hosts (Railway, Fly.io, VPS)** | Build `npm ci && npm run build`, start `npm start` (`PORT` is respected), Node **24+** required (`node:sqlite`). Set `JWT_SECRET` and `TRUST_PROXY=1` when behind a proxy. |

**Free-instance notes**

- Ollama and faster-whisper are not installed on the host, so answers and voice use the built-in **demo fallbacks** — keep `DEMO_MODE=true` (as in `render.yaml`) for the hosted demo to work without local AI.
- The hosted filesystem is ephemeral: SQLite accounts and saved chats reset on restart/redeploy.
- To enable real **Continue with Google**, add `GOOGLE_CLIENT_ID` in the host's environment settings and register the deployed origin (e.g. `https://<service>.onrender.com`) as an Authorized JavaScript origin in Google Cloud Console.

> **Why not GitHub Pages?** GitHub Pages hosts static files only — it cannot run the Express API, SQLite database, or SSE chat stream. Use Render (or any Node host) for a live demo, and GitHub for the source, CI and blueprint.

---

## Configuration

Copy `.env.example` to `.env` and adjust as needed. Everything works out of the box in demo mode.

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `8787` | API / production server port |
| `JWT_SECRET` | dev fallback | **Set a long random value in production.** |
| `DEMO_MODE` | `true` | When `false`, guest login, demo Google sign-in and silent Whisper/Ollama fallbacks are disabled. The explicit "Try sample voice" button still returns a demo transcript. |
| `TRUST_PROXY` | unset | Set to `1` (or hop count) when running behind a reverse proxy so rate limits see real client IPs. |
| `GOOGLE_CLIENT_ID` | empty | Enables real "Continue with Google" via Google Identity Services. Add `http://localhost:5173` and `http://127.0.0.1:5173` (plus your production origin) as authorized JavaScript origins. |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Local Ollama endpoint |
| `OLLAMA_MODEL` | `qwen2.5:7b` | Model used for free-form answers |
| `OLLAMA_TIMEOUT_MS` | `45000` | Request timeout before falling back to the curated pack |
| `WHISPER_PROVIDER` | `auto` | `auto` = try `faster-whisper`, fall back to a demo transcript in demo mode · `demo` = always demo transcript |
| `WHISPER_MODEL` | `small` | `faster-whisper` model size |
| `PYTHON_BIN` | `python` | Python executable used for the local Whisper helper |
| `WHISPER_TIMEOUT_MS` | `120000` | Transcription timeout |

### Optional local AI

**Ollama (answers).** Install Ollama, then:

```bash
ollama pull qwen2.5:7b
```

The server streams tokens from Ollama when it is reachable, validates the final payload with Zod, and grounds the prompt in retrieved schemes. If Ollama is not running in demo mode, the curated starter-pack reply is used instead (marked *Demo reply* / *डेमो जवाब* in the UI).

**faster-whisper (voice input).** The browser records audio and uploads it to `POST /api/transcribe`, which runs `server/whisper_transcribe.py` locally:

```bash
pip install -r server/requirements-whisper.txt
```

When Python or `faster-whisper` is unavailable in demo mode, a demo transcript is returned (and the UI also offers **Try sample voice**).

---

## Feature notes

### Streaming (`/api/chat/stream`)

```
event: delta
data: {"text":"Here is what I found…"}

event: delta
data: {"text":" …"}

event: done
data: {"reply":"…","sources":[…],"suggestions":[…],"newNodes":[…],"matches":[…],"needsHuman":false,"demo":true}
```

- The client (`streamChat()` in `client/src/lib/api.ts`) parses SSE incrementally, renders tokens live and swaps in the final validated payload on `done`.
- `POST /api/chat` remains available for non-streaming clients; both share the same assistant logic and response schema.
- In-flight streams are aborted when starting a new chat, opening a saved chat, deleting the current chat, logging out, or unmounting. Placeholder bubbles are never auto-saved.
- Rate limiting on the chat routes returns `429` with `{ "error": "…" }`; the client surfaces the message in a toast.

### "Why this matched"

Retrieval (`server/retrieval.js`) scores a multilingual field index (name, category, tagline, summary, benefits, eligibility, documents, steps, tags — each in English, Hindi and Telugu) with stop-word filtering and field weighting. Matched responses include:

```json
{
  "schemeId": "pmjay",
  "shortName": "Ayushman Bharat",
  "category": "Health",
  "color": "#ff8a5b",
  "score": 7.0,
  "matchedTerms": ["ayushman", "bharat"],
  "matchedFields": ["name", "summary", "tags"]
}
```

The chat bubble shows these keywords per scheme under **Why this matched**, the right-hand *In focus* card lists the top keywords, and the array is persisted with saved chats.

### Code-splitting

`vite.config.ts` groups `three`, `@react-three/fiber` + `react-reconciler`, `@react-three/drei` + `three-stdlib`, React core and Vite's preload helper into separate chunks. Only `index`, `react-vendor` and the tiny `vite-preload` chunk load on first paint; `HeroScene`/`CoreScene` (with their 3D engine) are fetched on demand behind `Suspense` skeletons.

### Security & rate limits

- **Helmet** with `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (so Google Sign-In popups work), etc. CSP is intentionally left to the deployment proxy because the app uses inline styles and Google Identity Services.
- **Rate limits** (draft-7 `RateLimit` headers, JSON 429 body):

  | Scope | Window | Limit |
  | --- | --- | --- |
  | All `/api` routes | 15 min | 1200 |
  | Auth routes (`/api/auth/*`) | 15 min | 40 |
  | Chat (`/api/chat`, `/api/chat/stream`) | 1 min | 40 |
  | Transcription (`/api/transcribe`) | 1 min | 15 |

- Zod schemas validate auth, chat, session and message payloads; scheme `tags` (internal retrieval metadata) are never exposed by the API.
- Prompt-injection patterns are blocked before retrieval/LLM calls and return a localized refusal.

---

## API overview

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/config` | – | Feature flags (Google enabled, demo mode, model/Whisper config) |
| `GET` | `/api/schemes?lang=en\|hi\|te` | – | Localized scheme pack (tags hidden) |
| `POST` | `/api/auth/register` · `/login` | – | Email/password auth → JWT |
| `POST` | `/api/auth/google` · `/google/demo` · `/guest` | – | Google credential sign-in, demo Google, guest |
| `GET` | `/api/auth/me` | Bearer | Current user |
| `POST` | `/api/chat` | Bearer | Non-streaming validated answer |
| `POST` | `/api/chat/stream` | Bearer | SSE stream (`delta` … `done`) |
| `POST` | `/api/transcribe` | Bearer | Audio upload → transcript (multipart `audio`) |
| `GET/POST/DELETE` | `/api/sessions` · `/api/sessions/:id` | Bearer | Saved chats (messages include `matches`) |

---

## Project structure

```
sahayakai-3d/
├─ client/
│  ├─ index.html
│  └─ src/
│     ├─ pages/          Landing, Auth, Home
│     ├─ components/     HeroScene, CoreScene, SceneFallbacks, SceneBoundary, CountdownOverlay, SchemeModal
│     ├─ context/        Auth, Toast
│     ├─ lib/            api, i18n (EN/HI/TE), voice, constants, theme
│     └─ styles*.css     tokens + landing + app styles
├─ server/
│  ├─ index.js           Express app, Helmet, rate limits, SSE, routes
│  ├─ assistant.js       Guarded RAG + Ollama streaming + curated fallback
│  ├─ retrieval.js       Multilingual field-weighted retrieval + match explanations
│  ├─ schemes.js         Scheme pack + localization merge
│  ├─ schemes-i18n.js    Hindi & Telugu scheme content
│  ├─ auth.js / db.js    JWT, bcrypt, node:sqlite storage
│  ├─ guard.js           Prompt-injection guardrail
│  └─ whisper.js / whisper_transcribe.py
├─ vite.config.ts        Lazy 3D chunking
└─ .env.example
```

Data is stored in `server/data/` (SQLite) and uploaded voice clips in `server/uploads/`; both are runtime artifacts.

---

## Limitations & next steps

- The scheme pack is a curated **starter pack of 9 schemes** — always verify current rules on the official portals linked in each answer.
- Demo replies (when Ollama is offline) are template-based and marked as such.
- In production set `JWT_SECRET`, `DEMO_MODE=false`, HTTPS + CSP at the proxy, and swap the starter pack for a maintained scheme database and vector store.
