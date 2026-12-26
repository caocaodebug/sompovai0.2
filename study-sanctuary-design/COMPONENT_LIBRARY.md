# Component library

Hand-written, token-driven UI kit. No Tailwind, no component framework. Tokens are seeded in `design-tokens.json` and applied as CSS custom properties in `src/styles/base.css`. React helpers live in `src/components/ui.jsx`.

## Tokens (short list)

| Token | Dawn | Dusk | Nebula | Emerald |
| --- | --- | --- | --- | --- |
| `--bg-base` | `#dfe9ff` | `#fbe9dc` | `#120d22` | `#0e2a25` |
| `--ink` | `#1d1d2b` | `#2d1f0f` | `#f4f1ff` | `#eafff7` |
| `--accent` | `#f4715c` | `#e2603d` | `#ff7a4d` | `#5fe0b0` |
| Accents | pink, yellow, mint, blue | same | same on dark | same on dark |
| Radii | 44 / 30 / 22 / 20 px | | | |
| Motion | `--spring: cubic-bezier(0.32, 0.72, 0, 1)` | | | |
| Type | Plus Jakarta Sans (UI), Kantumruy Pro (Khmer), JetBrains Mono (numbers) | | | |

Glass is built from a translucent surface, a hairline highlight border and an inner glow (`--inner-glow`). `html.low-fx` removes the blur and keeps an opaque surface. `prefers-reduced-motion` and the in-app "Reduced" motion setting disable travel animations.

## Primitives

| Component | Class / export | Variants and states |
| --- | --- | --- |
| Button | `.btn` | `.btn-primary` (ink), `.btn-accent` (coral gradient), `.btn-sm`, `.btn-ghost`, `.btn-icon`; trailing icon sits in `.btn-orb` (button-in-button). Hover lift, `:active` scale, `:focus-visible` ring, `:disabled` dim. |
| Card | `.card`, `.glass` | Outer shell + inner core (double bezel). `.scard` for subject cards, `.dash-stats` for the KPI column. |
| Chip / tag | `.chip` | `.active`, `.coral`; used for filters, tabs in toolbars, meta info. |
| Segmented control | `Segmented` | Rounded pill group with sliding active pill; used for language-neutral option sets (font size, stream, motion). |
| Tabs | `.tabstrip` | Scholarship hub and reader views; `role="tablist"` where applicable. |
| Field | `.field`, `.select` | 18 px radius, inner glow, accent border and soft ring on focus. |
| Modal / sheet | `Modal`, `.sheet`, `.overlay` | Backdrop veil, focus handling, close button; used by Settings, Sign in, Waitlist. |
| Drawer | `Drawer` | Right-side glass panel for Focus room and Formula compass. |
| Toast | `ToastProvider`, `useToast` | Bottom-centre pill, auto-dismiss, `aria-live` polite. |
| Dock | `.dock-wrap`, `.dock`, `.dock-item`, `.dock-ind` | 7 destinations; sliding ink indicator; hides on scroll down; on ≤768 px shows icons with the active label only. |
| Top bar | `.topbar`, `.topbar-inner` | Floating pill; brand mark, page title, streak pill, actions, language toggle, avatar. Secondary icons carry `.hide-sm`. |
| KPI tile | `.kpi` | Icon circle, value, label. |
| Progress bar | `Bar` | Tinted fills: pink, yellow, blue, mint, ink. |
| Ring gauge | `Ring` | SVG stroke ring with centred label. |
| Matrix menu | `.menu-btn`, `.menu-list` | Title menu rows with numbered cells and hover fill. |
| Error / empty state | `.empty-state`, `.dim-message`, `.recovery` | Used for empty video source, no solver, recovery screen. |

## Motion helpers (`ui.jsx`)

| Helper | Behaviour |
| --- | --- |
| `Reveal` | IntersectionObserver fade-up with blur and stagger delay; skips travel under reduced motion. |
| `BlurText` | Word-by-word blur-in headline. |
| `CountUp` | Animated number with easing. |
| `Tex` | KaTeX renderer (`inline` or `block`); falls back to plain text if the expression fails. |
| `useTilt` | Pointer tilt with spring return on cards. |
| `Magnetic` | Cursor-attracted wrapper for primary actions. |
| `Collapsible` | Height-animated detail panel. |
| `Skeleton` | Loading placeholder. |
| `Avatar` | Generated SVG portrait, 5 variants. |

## Content rules

- Khmer is the default language; every fixed label has a Khmer and an English entry in `src/lib/i18n.js`.
- Do not name frameworks or providers in user-facing text.
- Numbers and times use JetBrains Mono for a steady rhythm.
- Dates that are not officially confirmed carry a chip or note that says so.
- No new external service is called from the browser.

## Accessibility checklist used while building

- One `h1` per page; section headings step down in order.
- All icon-only controls have `aria-label` and `title`.
- Focus-visible ring on buttons, chips, inputs, dock items and menu rows.
- Modals close from the close button; the Waitlist and Sign in dialogs return focus to the trigger on close.
- Status messages use `role="status"` / `aria-live="polite"` toasts or alerts.
- Print output removes all app chrome and keeps the A4 paper.
