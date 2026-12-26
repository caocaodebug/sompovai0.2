# Study Sanctuary

A bilingual (Khmer default, English toggle) Grade 12 BACII study app. It runs offline first in the browser and adds a small local server for solving exercises, building mock papers (optionally with Google Gemini), and scoring essays.

Built for the two source documents: `PROJECT_SUMMARY_v2.md` (features) and `design_prompt.txt` (visual rules).

## What is in the app

- **14 pages**: Home dashboard, Schedule, Study (subjects → lessons → reader), Video classroom, Exercise helper, Exam paper, Progress, Scholarship hub (5 tabs), plus the title menu, recovery screen and the 7 overlays (Focus room, Formula compass, Settings, Sign in, Waitlist, title menu views).
- **Content seed pack**: 34 lessons, 56 formula cards, 168 practice tiers (3 per formula), with a source note on each lesson and an errata list.
- **Mock exam builder**: written format, no multiple choice. Mathematics 8 multi-stage exercises (125 pts, 140 min), science 5 exercises (75 pts), English 6 questions (50 pts, 2 sections), Khmer essay (75 pts). A4 print layout with question paper and answer key.
- **AI exam generation**: when `GOOGLE_GEMINI_AISTUDIO` / `GOOGLE_GEMINI_AISTUDIO2` are set, each new paper is written by Gemini (3.8 → 3.7 → 3.6 → 3.5 Flash, Medium thinking) from the **full content of every selected lesson**. It rotates eight genuinely different styles (`standard`, `applied`, `proof`, `spiral`, `data`, `debug`, `reverse`, `olympiad` in `server/examStyles.js`) and restarts the cycle after the eighth; the rotation state is stored in `data/exam-cycle.json` per subject + lesson selection. Every AI paper must be in hard, formal, literary Khmer; a soft, word-by-word or English-leaking Khmer text rejects the whole AI paper and the local builder takes over.
- **Video classroom**: `/api/videos` searches YouTube Data API v3 when `YOUTUBE_ACCESS_TOKEN` (preferred, OAuth2) or `YOUTUBE_API_KEY` is set, then falls back to owner-curated `data/videos.json`, then shows an honest empty state with the reason.
- **Exercise helper**: pasted problems, step-by-step solution, and a 2D/3D graph viewer that draws from the solver's data.
- **Khmer essay rubric**: introduction 20, body 35, conclusion 20, with word/paragraph estimates for Khmer script.
- **Focus room**, WebAudio chimes and generated soundscapes (rain, cafe, fire, forest).
- **4 themes** (Aurora Dawn, Blossom Dusk, Midnight Nebula, Emerald Tide), **4 font sizes**, reduced-motion and glass-off fallbacks, keyboard focus styles, and a print stylesheet.
- **Offline data**: everything is stored in `localStorage` under `sanctuary.v2`. Unreadable data is backed up to `sanctuary.v2.backup.<timestamp>` and the recovery screen explains what happened.

## Quick start

```bash
npm install
npm run dev      # Vite dev server + /api middleware on http://localhost:3000
npm run build    # production bundle in dist/
npm start        # Node static server for dist/ + /api on port 3000
```

Node 18 or newer is required. There are no server dependencies beyond Node's standard library.

### Dev server and the preview host

Vite blocks unknown host names. Pass the preview host name in `PREVIEW_HOST` (or `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS`) when you start the dev server:

```bash
PREVIEW_HOST=my-preview.example.site npm run dev
```

`vite.config.js` adds that one host to `server.allowedHosts`. Without the variable, Vite's default localhost-only rule applies.

## Environment variables (server only)

Copy `.env.example` to your host's environment settings. Never put keys in client code.

| Name | Purpose |
| --- | --- |
| `PORT` | Port for `npm start` (default 3000). |
| `GOOGLE_GEMINI_AISTUDIO` | Optional. First Gemini key (server only). |
| `GOOGLE_GEMINI_AISTUDIO2` | Optional. Second Gemini key, used when the first one is cooling down or unavailable. |
| `YOUTUBE_ACCESS_TOKEN` | Optional. OAuth2 access token for YouTube Data API v3 search. Preferred because YouTube rejects plain API keys for this endpoint. |
| `YOUTUBE_API_KEY` | Optional. YouTube Data API v3 key; may be rejected with HTTP 401 by the search endpoint. |

**Gemini chain**: every plain-text Flash model from version 3 upward, newest first (`gemini-3.8-flash → 3.7 → 3.6 → 3.5`), key 1 then key 2 per model, always `thinkingLevel: "medium"`. Each model/key pair has a cooldown after 429/503/timeouts; the last model gets one retry. When every pair is unavailable, `/api/exam`, `/api/exercise` and `/api/formula` fall back to the built-in local engine, and `/api/health` still reports `engine: "gemini+local"` because keys exist. Without keys, `/api/health` reports `engine: "local"`. Keys never reach the browser.

## API

All routes live under `/api` and are attached to the Vite dev server and the production server.

| Route | Body | Notes |
| --- | --- | --- |
| `GET /api/health` | – | `{ ok, engine, provider, model, modelLabel, models, thinking, time }`. |
| `GET /api/ai/models` | – | Gemini status: model chain, all visible models, last success, last failures, cooldowns. `?refresh=1` reloads the model list. |
| `POST /api/exercise` | `{ problem, subject }` | Solves quadratic/complex-root equations, series RLC circuits and weak-acid pH locally; open-ended problems go to Gemini when available. Returns 422 `NO_SOLVER` when neither can solve it. |
| `POST /api/formula` | `{ input }` | Matches known formulas (Greek letters are kept and converted to LaTeX, e.g. `v = f λ` → `v = f\\lambda`) or returns an editable personal formula. Unmatched input can be parsed by Gemini. |
| `POST /api/essay` | `{ text, essayType, prompt }` | Rule-based rubric score out of 75. Minimum 40 characters. |
| `POST /api/exam` | `{ queue: [{ subject, lessons, essayType? }], seed }` | 1–6 subjects. Each paper moves to the next of 8 styles and is written by Gemini from the selected lessons' full content when available; otherwise the local builder creates it in the same rotating style. Returns `style`, `engine`, `engineLabel`, `model`. |
| `POST /api/videos` | `{ query, subject, keyword, part }` | YouTube Data API v3 (needs `YOUTUBE_ACCESS_TOKEN` or `YOUTUBE_API_KEY`) → `data/videos.json` (owner-curated) → `configured: false` with `reason` and `message`. |
| `POST /api/waitlist` | `{ email }` | Appends one JSON line to `data/waitlist.jsonl`. |

Responses use `{ ok: true, data }` or `{ ok: false, error }`. POST requests are limited to 30 per minute per IP (`429 RATE_LIMITED`). Unknown routes return 404, wrong methods return 405.

## Content status

The shipped curriculum is a **seed content pack**. Formulas are standard and numeric answers were hand-checked, but the lessons, practice tiers, exam date (`2027-08-17`) and scholarship dates are marked as tentative or unverified in the UI. Check them against official MoEYS and programme sources before relying on them.

## Docs

- [`HANDOFF.md`](HANDOFF.md) — setup, maintenance notes, and the test log.
- [`CAPABILITIES.md`](CAPABILITIES.md) — what is real, what is a seed, and what is optional/unconnected.
- [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md) — UI components, states and tokens.
- [`design-tokens.json`](design-tokens.json) — color, type, radius, spacing and motion tokens.
- [`screenshots/matrix/`](screenshots/matrix) — 24 views × 2 languages × 2 theme families × 2 viewports = 192 screens.
- [`screenshots/`](screenshots) — earlier captured screens of the main flows.

## Project layout

```
server/          api.mjs (routes), engine.mjs (solver/formula/essay), gemini.mjs (model chain), examAI.js (AI papers), examStyles.js (8 styles), index.mjs (prod server)
src/lib/         store, i18n, curriculum, examBuilder, api client, sound, config
src/components/  ui.jsx (kit), Background, BootScreen, TitleMenu
src/content/     Dashboard, Schedule, Study, Video, Exercise, Exam, Progress, Scholarship, Recovery
src/content/overlays/  FocusRoom, Compass, Settings, SignIn, Waitlist
src/styles/      base.css (tokens + shell), pages.css (page layout + responsive + print)
data/            optional runtime files: videos.json, waitlist.jsonl (git-ignored in spirit; created on demand)
```
