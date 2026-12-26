# Capabilities and status

This file separates what works today from what is seed content and what is intentionally not connected.

## Working now

| Area | Status | Notes |
| --- | --- | --- |
| Offline study app | Works | All progress, bookmarks, exams, schedule and prefs live in `localStorage` (`sanctuary.v2`). No network is needed after the page loads. |
| Bilingual UI | Works | Khmer is the default; the top-bar button toggles English. Curriculum titles and meanings are translated; some long practice prompts are English with bilingual step scaffolding. |
| Exercise helper | Works | Local solver covers quadratic equations (real and complex roots), series RLC circuits and weak-acid pH. Other problems return a clear `NO_SOLVER` message. |
| Graph viewer | Works | 2D canvas with drag to pan, wheel/pinch zoom, preset views and a 3D canvas view. Draws from the solver's graph data. |
| Formula composer | Works | Parses `PV = nRT`-style input, matches the seed pack by name, or saves a personal formula that can be edited and deleted. |
| Exam builder | Works | Written MoEYS-style papers. Each request advances to the next of 8 exam styles (`standard`, `applied`, `proof`, `spiral`, `data`, `debug`, `reverse`, `olympiad`) and restarts after the 8th. With Gemini keys set, Gemini writes each paper from the full selected lessons (all fields, all practice tiers); when Gemini is unavailable, the local builder creates a fresh seeded paper in the same style. Timer, zoom 60–130%, answer key, per-stage score boxes, self-grading, grade A–F, celebration. |
| AI exam language | Enforced | AI papers must use hard, formal, academic Khmer. A soft, word-by-word, English-leaking or stub Khmer field rejects the whole AI paper so the local builder takes over; there is no mixed-quality paper. |
| A4 print | Works in CSS | `.print-area` and `@media print` hide the app chrome and dock; only the paper prints. Verified with print media emulation, not with a physical printer. |
| Khmer essay rubric | Works (heuristic) | Scores introduction/body/conclusion out of 75 using paragraph structure, connectors and Khmer character-based word estimates. It is a study aid, not an official mark. |
| Focus room | Works | 25/50/90-minute modes, pause, DND toggle, curtain mode, WebAudio soundscapes. |
| Schedule | Works | Weekly blocks, edit times, overlap/too-short validation, weekend mock exam day, school exam override. |
| Progress | Works | Mastery sphere, trajectory, ledger, presence strip, archive, 90-day heat strip. |
| Scholarship hub | Works (preview) | 5 tabs, 8 programmes, 6 milestones, flip cards, drag-snap application board. Every date is marked indicative or pending. |
| Recovery screen | Works | Two modes: unreadable storage (backs up to `sanctuary.v2.backup.<timestamp>`, offers Continue with defaults, Reload, Backup and reset) and render crash (shows the error, offers Reload and Backup and reset). Both were verified in the screenshot matrix. |
| Video classroom | Works with credentials | `/api/videos` calls YouTube Data API v3 search when `YOUTUBE_ACCESS_TOKEN` (preferred; OAuth2) or `YOUTUBE_API_KEY` is set. Without credentials it falls back to `data/videos.json` and then to an honest empty state that names the required env vars. |
| Rate limiting | Works | 30 POST requests per minute per IP, in memory. |

## Seed content (present, but must be checked)

- 34 lessons, 56 formula cards, 168 practice tiers are a **seed pack**. Formulas are standard; numeric answers were hand-checked for the samples in the test log. Lesson text, extra examples and Khmer translations should be reviewed by a teacher before classroom use.
- Next exam date: `2027-08-17` in `src/lib/config.js`, labelled tentative in the UI.
- Scholarship portal launch: `2027-01-15`, labelled planned/unconfirmed.
- Scholarship programme deadlines are shown as months/indicative ranges only. Samdech Techo programme details are marked pending official announcement.

## Intentionally not connected (no external service added)

- **Account sync**: the Sign in dialog is a placeholder. It explains that accounts only work when the server has a sync provider connected. No auth service is installed and no key exists.
- **AI provider (live)**: the Gemini integration is complete on the server (`GOOGLE_GEMINI_AISTUDIO`, `GOOGLE_GEMINI_AISTUDIO2`), but during the final test run Google returned 503/429/timeouts for every Flash model on both keys, so live AI answers could not be confirmed end to end. The request shape, model cycle, cooldowns, paper validation, hard-Khmer rejection and fallback were verified offline with a mocked API; the local engine answered in the live app and rotated all 8 styles across 9 calls. No key ever reaches the browser.
- **YouTube**: the server search is implemented, but no `YOUTUBE_ACCESS_TOKEN` or `YOUTUBE_API_KEY` is set in this environment, so live YouTube results were not seen. A direct API-key probe returned 401 (“API keys are not supported by this API. Expected OAuth2 access token”). Add an OAuth2 token as a project secret to connect YouTube; otherwise the page uses curated entries or shows the explained empty state.
- **Analytics, push notifications, payments, email**: not included. The notification bell shows a local reminder toast only.

## Known limits

- The local solver is intentionally narrow (quadratics, series RLC, weak-acid pH). Open-ended problems need the optional provider.
- Khmer essay word counting estimates from character count because Khmer does not space every word.
- The formula matcher keeps Greek letters and converts them to LaTeX (for example `v = f λ` → `v = f\lambda`, `c = λν` → `c = \lambda \nu`). Unmatched formulas can be saved as editable personal formulas.
- Live AI exam generation depends on Gemini availability. When Google returns 503/429/timeouts for all four Flash models on both keys, the app falls back to the local builder (still rotating styles and using a fresh seed) and says so in the paper toolbar.
- `localStorage` data stays on one browser profile. Clearing site data removes it unless the user saved an export.
- Rate limit state is per server process and resets on restart.
