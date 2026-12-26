# Handoff

## Setup

```bash
npm install
npm run dev        # http://localhost:3000 (Vite + /api middleware)
npm run build      # dist/
npm start          # node server/index.mjs serves dist/ and /api on $PORT (default 3000)
```

- Node 18+ is enough. Dependencies: `react`, `react-dom`, `katex` at runtime; `vite`, `@vitejs/plugin-react` for the build. The server uses only Node built-ins.
- In the cloud preview, start the dev server with the preview host name so Vite allows it:
  `PREVIEW_HOST=<preview-hostname> npm run dev`
- Fonts load from Google Fonts and KaTeX CSS from jsDelivr; if they are blocked, the app falls back to system fonts and still runs.

## Environment (server only)

See `.env.example`. `GOOGLE_GEMINI_AISTUDIO` and `GOOGLE_GEMINI_AISTUDIO2` are optional Gemini keys for AI papers and open-ended exercises; `YOUTUBE_ACCESS_TOKEN` (preferred, OAuth2) or `YOUTUBE_API_KEY` enable YouTube search on the video page. All stay on the server. With no Gemini keys, `/api/health` returns `engine: "local"`.

## Where things live (AI and video)

| Need to change | File |
| --- | --- |
| Gemini chain, cooldowns, thinking level | `server/gemini.mjs` |
| AI exam prompt, full lesson digest, hard-Khmer guard | `server/examAI.js` |
| The 8 rotating exam styles | `server/examStyles.js` |
| Style rotation state | `data/exam-cycle.json` (created on first exam; delete to restart every cycle at style 1) |
| YouTube search | `youtubeSearch` in `server/api.mjs`; keys in server environment |

## Where things live

| Need to change | File |
| --- | --- |
| Colors, radii, spacing, themes | `design-tokens.json` and the CSS variables in `src/styles/base.css` |
| Copy (Khmer/English) | `src/lib/i18n.js` |
| Lessons, formulas, practice tiers | `src/lib/curriculum.js` |
| Paper structure, stage prompts, points | `src/lib/examBuilder.js` |
| Solver, formula parser, essay rubric | `server/engine.mjs` |
| API routes and rate limit | `server/api.mjs` |
| Exam date, launch date | `src/lib/config.js` |
| Videos list (owner-curated) | `data/videos.json` (copy from `data/videos.example.json`) |

## Data notes

- Local storage key: `sanctuary.v2`. Unreadable values are copied to `sanctuary.v2.backup.<timestamp>` before defaults load.
- `data/waitlist.jsonl` is appended by `/api/waitlist`. It is created on demand and contains plain emails; protect it on a real host.
- Delete `data/waitlist.jsonl` and `data/videos.json` to reset those features.

## Test log (2026-12-26)

Environment: Node v24.22.1, Vite 5.4.21, headless Chromium at 1440×1000 and 390×844, Khmer and English, themes dawn and nebula.

### Passed

- **Build**: `npm run build` passes (only the standard >500 kB chunk-size warning).
- **Engine (direct Node run)**: content counts 34 lessons / 56 formulas / 168 practice tiers. Complex roots `z = 3 ± 2i`; RLC `Z = 40.01 Ω`, `f₀ = 0.05 kHz (50.33 Hz)`; weak-acid pH `2.87` (`Ka = 1.8e-5`, `C = 0.10 M`). Essay scoring: Khmer sample 50/75 (3 paragraphs, 69 estimated words), English sample 52/75 (3 paragraphs, 93 words). Paper totals for seeds 1/42/99: math 125 pts / 25 stages, chemistry 75 pts / 19 stages, Khmer essay 75 pts, English 50 pts / 12 stages.
- **Boot and menus**: boot screen completes, title menu opens in Khmer, menu button enters the dashboard.
- **Lessons → reader**: 6 subject cards → 9 Mathematics lessons → reader with 3 formula cards, 9 tier tiles, 9 KaTeX nodes. Composer parsed `PV = nRT` as "Ideal gas law" and saved a personal formula (4 cards total).
- **Exercise helper**: sample solved through `/api/exercise` with 4 steps, answer rendered in KaTeX, graph opened and closed, archive saved 1 item.
- **Exam**: selected Mathematics (125 pts, 25 score boxes), generated paper on the server, timer started at 139:58, answer key toggle showed `(a) Compute (1 + i)⁸. (5 pts)` and `(b) Show each step clearly…`, zoom options 60–130%, print and finish buttons present.
- **Progress**: 4 KPI tiles, mastery sphere, trajectory, ledger, presence strip, archive rendered.
- **Scholarship**: 5 tabs rendered; overview, programmes and application board captured; 8 programme cards, filter chips, waitlist button.
- **Overlays**: Focus room (25:00 timer, presets, sound mixes), Formula compass, Settings (4 themes, font sizes, sliders, profile), Sign in, Waitlist; all open and close by button.
- **Theme and language**: switched to Midnight Nebula in Settings and to English in the top bar; dashboard re-rendered in dark English.
- **Mobile (390×844)**: no horizontal overflow on dashboard, reader, exam setup; top bar fits (focus/compass/medal/theme/bell hidden below 768px); dock shows icons with the active label only; settings sheet is usable.
- **Print rules**: under print media emulation the top bar, dock and footer compute to `display: none`.
- **Console**: no runtime errors after fixes; no duplicate view-transition warnings after the fix.
- **API**: `GET /api/health` 200; `/api/exercise`, `/api/formula`, `/api/essay`, `/api/exam`, `/api/videos`, `/api/waitlist` return the expected payloads; invalid email and empty problem return 422; unknown method returns 405; 31st+ POST in a minute returns 429; test waitlist line removed after checking.

### Bugs found and fixed during testing

1. UI component named `Math` shadowed global `Math` in pages → renamed to `Tex`.
2. Boot screen restarted its timer on every parent re-render → `onDone` kept in a ref; streak tick batched to 5-second steps.
3. Duplicate `view-transition-name: subject-hero` warning → name kept only on the reader heading.
4. Exam stages repeated "Exercise 1" on every part → stages now labelled `(a)`, `(b)`, `(c)` with clean prompts.
5. Settings inputs blended into their panel → field background set to the page base color.
6. Mobile top bar overflow and truncated dock labels → hidden secondary icons on small screens, labels shown for the active dock item only, `overflow-x: clip` on `html`.
7. Missing favicon caused a 404 → inline SVG favicon added.
8. Essay paragraph count ignored newlines → normaliser keeps `\n`; Khmer paragraphs counted by estimated words.
9. Vite `allowedHosts: true` replaced by a single host from `PREVIEW_HOST`.

### Not verified

- Real phones and touch gestures (pinch zoom on the graph canvas, swipe).
- Screen-reader output and a full WCAG contrast audit.
- Firefox and Safari.
- Physical printing / PDF export (print CSS was checked with media emulation only).
- A complete screenshot matrix of every page in both languages, both bright/dark theme families and both viewports; captured screens are in `screenshots/`.
- The recovery screen with a real crash after the fixes (it was only seen during the initial `Math` bug).
- The AI provider fallback path (no endpoint or key was set).
- Account sync and video playback (no provider configured, by design).

## Update — AI exams, YouTube, Greek formulas, recovery, contrast, screenshot matrix (same day, later run)

### What changed
- **Gemini provider** (`server/gemini.mjs`): server-only keys, model list cache, chain `gemini-3.8-flash → 3.7 → 3.6 → 3.5` (plain Flash models from version 3 up), key 1 then key 2 per model, always `thinkingLevel: "medium"`, JSON mode for structured tasks. Cooldowns: 429/503 10 min, timeout/network 3 min, 404 12 h, 400/401/403 1 h; last model gets one retry. Returns null when nothing answers so callers fall back to the local engine.
- **AI exam** (`server/examAI.js`, `server/examStyles.js`, `/api/exam`): eight distinct styles — `standard`, `applied`, `proof`, `spiral`, `data`, `debug`, `reverse`, `olympiad`. Each request for the same subject + sorted lesson list (plus essay type for Khmer) advances one style in `data/exam-cycle.json`, wraps after the 8th, and uses a fresh seed, nonce and temperature 1.0 so every paper is new. The prompt sends the whole selected lessons (chapter, summary, tips, strategy, sources, errata, every formula with LaTeX, plain form, meaning, how-to, variables, all practice tiers, source and errata) and demands every selected lesson be covered. Multiple queue subjects generate in parallel.
- **Hard Khmer**: the prompt forbids word-by-word Khmer, gives a bad and a good example, and `isHardKhmer` rejects text that is not Khmer, copies the English, contains English function words, has four or more Latin words in a row, has more Latin letters than Khmer letters, or is a stub shorter than a real translation. One bad `km` field rejects the whole AI paper → local builder.
- **API**: `GET /api/ai/models`; `/api/health` adds `provider`, `model`, `modelLabel`, `models`, `thinking` and `engine: "gemini+local" | "local"`; `/api/videos` searches YouTube → curated `data/videos.json` → `configured: false` with `reason` and `message`.
- **Formula composer**: Greek letters are kept in normalisation and converted to LaTeX. `v = f λ` matches “Wave speed relation” with LaTeX `v = f\lambda`; `c = λν` gives `c = \lambda \nu`; `μF` in the RLC sample still solves.
- **Clients**: Exam/Exercise/Study timeouts are 95 s / 95 s / 85 s; Exam toolbar shows style (index/cycle) and engine chips; Exercise solution shows engine; Settings shows the AI chain; Video shows the YouTube chip or the reason message.
- **Recovery screen**: two modes (unreadable saved data with backup + Continue with defaults; render crash caught by the error boundary), both bilingual.
- **Contrast**: new `--accent-text` and `--panel-ink` tokens; removed low-opacity text; fixed accent-filled chips/buttons, placeholders and gradients. All 4 themes pass `scripts/contrast-audit.mjs`.
- **Docs**: README, CAPABILITIES, `.env.example`, `design-tokens.json` updated.

### Verified
- `node scripts/test-gemini-chain.mjs` → exit 0: chain order 3.8 → 3.7 → 3.6 → 3.5, key 2 fallback, cooldown skip on next call, key 1 preferred, Medium thinking + JSON on every request.
- `node scripts/test-exam-ai.mjs` → exit 0 (all checks pass): full-lesson digest (LaTeX, tiers, tips, strategy, sources, errata); all 8 styles send distinct briefs and fresh request ids; prompt carries lesson ids, coverage demand, hard-Khmer rules/examples; request uses Medium + JSON + temperature 1.0; AI paper accepted and normalised to 125 points; English paper normalised to 50; soft/English-leaking/stub Khmer and a single bad stage all reject the whole paper.
- `node scripts/contrast-audit.mjs` → exit 0: all 45 pairs per theme pass WCAG AA across dawn, dusk, nebula, emerald.
- `npm run build` → exit 0 (only the standard chunk-size warning).
- **Live local API rotation** (before the final prompt edits): 9 sequential `/api/exam` calls for the same math lesson set returned styles `standard, applied, proof, spiral, data, debug, reverse, olympiad, standard (cycle 2, index 0/8, wrapped)` and 125 points each; engine was the local builder because Gemini was unavailable.
- **Gemini live probe** (direct HTTP, both keys, 12 s cap): 3.8 key 1 timeout / key 2 503; 3.7 key 1 429 / key 2 timeout; 3.6 key 1 503 / key 2 timeout; 3.5 key 1 503 / key 2 503. No live model completed a request in this run, so live AI output was not seen end to end.
- **Screenshot matrix**: `screenshots/matrix/` holds 192 PNGs = 8 combinations (km/en × dawn/nebula × 1440×1000 desktop / 390×844 phone) × 24 views. Names: `<view>__<lang>-<theme>-<viewport>.png`. Views: titlemenu, dashboard, schedule, study-subjects, study-lessons, study-reader, video, exercise, exam-setup, exam-lessons, exam-paper, progress, scholarship-overview/programs/roadmap/prep/tracker, overlay-focus, overlay-compass, overlay-settings, overlay-signin, overlay-waitlist, recovery, recovery-crash. No console or page errors in any combination. Exam generation in the matrix was served from the saved local paper fixture `scripts/exam-fixture.json` to avoid repeated 503 waits. Helper: `scripts/matrix-lib.mjs`.
- **Recovery in the matrix**: storage mode showed the unreadable-data screen, created a `sanctuary.v2.backup.<ts>` key, and Continue returned to the app; crash mode (intercepted `Dashboard.jsx` throwing “Verification crash: simulated render failure”) showed the error-boundary recovery screen with the error message.
- **Video page**: every combination showed the explained empty state naming `YOUTUBE_API_KEY` / `YOUTUBE_ACCESS_TOKEN`.
- **Visual spot-check**: dashboard (km-dawn-desktop), exam paper (en-nebula-desktop), study reader (km-nebula-phone), recovery crash (en-dawn-desktop) were opened and looked correct.

### Blocked / not verified in this run
- **Live Gemini answer**: Google returned 503/429/timeouts for all four Flash models on both keys. The AI path is verified only with a mocked API; the live app falls back to the local builder and labels it “Local builder”.
- **Live YouTube search**: no `YOUTUBE_ACCESS_TOKEN` or `YOUTUBE_API_KEY` in this environment. An API-key probe returned 401 “API keys are not supported by this API. Expected OAuth2 access token”; YouTube search needs an OAuth2 token.
- Real phones/touch gestures, screen readers, Firefox/Safari, physical printing.
