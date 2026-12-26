# Study Sanctuary — Design System & Visual Architecture

An artisan, token-driven visual design system crafted for high-focus academic web applications. Built with pure modern CSS, glassmorphism, dual-bezel hierarchy, and fluid responsive physics without relying on CSS frameworks.

---

## 1. Visual Philosophy & Foundations

1. **Light & Air (Glassmorphism & Double-Bezel Hierarchy)**
   - Surfaces use translucent white/dark layers (`--glass`, `--glass-strong`, `--glass-soft`) with a subtle hairline highlight border (`--hairline`) and an internal diffuse glow (`--inner-glow`).
   - Cards employ an outer shell and an inner core with rounded radii (44px outer, 30px container, 22px cards, 16px controls) creating a tactile physical feel.

2. **Palette & Atmosphere (4 Themes)**
   - **Dawn (Default)**: Celestial light blue canvas (`#dfe9ff`), crisp deep ink (`#1d1d2b`), vibrant coral accent (`#f4715c`).
   - **Dusk**: Warm amber terracotta (`#fbe9dc`), espresso ink (`#2d1f0f`), rich burnt orange accent (`#e2603d`).
   - **Nebula**: Deep space violet obsidian (`#120d22`), starlight text (`#f4f1ff`), vivid neon coral (`#ff7a4d`).
   - **Emerald**: Forest jade night (`#0e2a25`), mint starlight (`#eafff7`), bright seafoam neon (`#5fe0b0`).

3. **Curriculum Subject Tints**
   - **Mathematics**: Coral / Terracotta (`rgba(242, 112, 74, 0.22)`)
   - **Physics**: Atmospheric Blue (`rgba(156, 196, 255, 0.30)`)
   - **Chemistry**: Mint Sage (`rgba(143, 224, 196, 0.30)`)
   - **Biology**: Verdant Botanical (`rgba(126, 214, 140, 0.28)`)
   - **Khmer Literature**: Lotus Blossom Pink (`rgba(243, 160, 190, 0.30)`)
   - **English**: Golden Ochre (`rgba(245, 196, 81, 0.32)`)

---

## 2. Typography Scale

- **UI & Primary Body**: Plus Jakarta Sans (weights 200..800)
- **Khmer Glyphs**: Kantumruy Pro (weights 200..700)
- **Numbers, Time, Code, Math**: JetBrains Mono (weights 300..700)
- **Mathematical Typesetting**: KaTeX (`$...$` inline, `$$...$$` block)

---

## 3. Motion & Micro-Interactions

- **Signature Spring**: `--spring: cubic-bezier(0.32, 0.72, 0, 1)` (fluid iOS-grade spring easing).
- **Pointer Tilt**: Interactive cards gently tilt along 3D axes following mouse proximity (`--tilt-x`, `--tilt-y`).
- **Button-in-Button**: Trailing actions nest an orb button (`.btn-orb`) with dynamic hover lift.
- **Dock Navigation**: Floating bottom pill with smooth sliding pill highlight indicator.

---

## 4. Directory Structure of this Package

```
study-sanctuary-design/
├── design-tokens.json         # Raw token definitions (JSON format)
├── COMPONENT_LIBRARY.md       # Original component library specification
├── DESIGN_SYSTEM.md           # This design guide
├── preview.html               # Interactive browser preview of the design system
├── styles/
│   ├── base.css               # Core CSS variables, typography, glass, buttons, layout
│   └── pages.css              # Page grids, paper view, overlays, dashboard, cards
├── components/
│   ├── ui.jsx                 # Complete React UI kit (Icons, MathText, Buttons, Rings, etc.)
│   ├── Background.jsx         # Canvas particle & mesh gradient ambient backdrop
│   └── TitleMenu.jsx          # Retro-modern glass matrix title menu & theme switcher
├── content/
│   ├── Dashboard.jsx          # Sanctuary dashboard visual layout
│   ├── Study.jsx              # Subject & lesson formula study view
│   ├── Exam.jsx               # Examination paper and timer layout
│   ├── Exercise.jsx           # Canvas graph viewer & solver step layout
│   ├── Video.jsx              # Video classroom layout
│   ├── Progress.jsx           # Mastery sphere & trajectory layout
│   ├── Schedule.jsx           # Weekly timetable & study block layout
│   ├── Scholarship.jsx        # Scholarship hub & badge layout
│   ├── Recovery.jsx           # Clean glass error recovery card
│   └── overlays/
│       ├── Compass.jsx        # Quick formula finder drawer
│       ├── FocusRoom.jsx      # Minimalist focus timer layout
│       ├── Settings.jsx       # Theme and typography preferences panel
│       ├── SignIn.jsx         # Cloud sync sign-in glass modal
│       └── Waitlist.jsx       # Invitation glass modal
├── audio/
│   └── sound.js               # Web Audio API synthesized chimes & UI sounds
└── screenshots/               # Full visual screenshot gallery & responsive matrix
```
