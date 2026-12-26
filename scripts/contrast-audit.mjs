// WCAG 2.1 AA contrast audit for the four Study Sanctuary themes.
// Reads the real CSS variables from src/styles/base.css, composites translucent
// glass/input layers over every gradient stop, and checks text pairs.
// Run: node scripts/contrast-audit.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'src/styles/base.css'), 'utf8');
const pages = fs.readFileSync(path.join(root, 'src/styles/pages.css'), 'utf8');

const THEMES = ['dawn', 'dusk', 'nebula', 'emerald'];

function parseColor(value) {
  if (!value) return null;
  const v = value.trim();
  if (v.startsWith('#')) {
    let h = v.slice(1);
    if (h.length === 3) h = [...h].map((c) => c + c).join('');
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  const m = v.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  }
  return null;
}

/** Composite fg over bg (both may be translucent). */
function over(fg, bg) {
  const a = fg.a ?? 1;
  const ba = bg.a ?? 1;
  const outA = a + ba * (1 - a);
  if (outA === 0) return { r: 255, g: 255, b: 255, a: 1 };
  return {
    r: (fg.r * a + bg.r * ba * (1 - a)) / outA,
    g: (fg.g * a + bg.g * ba * (1 - a)) / outA,
    b: (fg.b * a + bg.b * ba * (1 - a)) / outA,
    a: outA,
  };
}
function onWhitePaper(color) { return over(color, { r: 255, g: 253, b: 249, a: 1 }); }

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
function ratio(fg, bg) {
  const l1 = lum(fg), l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
const fmt = (n) => n.toFixed(2);

function themeVars(theme) {
  const re = new RegExp(`html\\[data-theme="${theme}"\\]\\s*\\{([\\s\\S]*?)\\n\\}`);
  const m = css.match(re);
  if (!m) throw new Error(`Theme ${theme} not found`);
  const vars = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^\s*(--[\w-]+):\s*([^;]+);/);
    if (kv) vars[kv[1]] = kv[2].trim();
  }
  return vars;
}

function gradientStops(vars, name) {
  const raw = vars[name] || '';
  return [...raw.matchAll(/#[0-9a-fA-F]{3,8}/g)].map((m) => parseColor(m[0]));
}

let failures = 0;
const report = {};

for (const theme of THEMES) {
  const vars = themeVars(theme);
  const dark = ['nebula', 'emerald'].includes(theme);
  const c = (k) => parseColor(vars[k]);
  const bgBase = c('--bg-base');
  const stops = gradientStops(vars, '--bg-grad');
  const glass = c('--glass');
  const strong = c('--glass-strong');
  const solid = c('--glass-solid');
  const input = c('--input-bg');
  const dock = c('--dock-bg');
  const ink = c('--ink');
  const soft = c('--ink-soft');
  const muted = c('--muted');
  const accent = c('--accent');
  const accentText = c('--accent-text');
  const panelInk = c('--panel-ink');
  const panelStops = gradientStops(vars, '--panel');

  // Effective backgrounds (worst case = each gradient stop composited).
  const glassBg = (base, octx = strong) => stops.map((s) => over(octx || glass, { ...s, a: 1 })).concat([over(octx || glass, bgBase)]);
  const inputBg = stops.map((s) => over(input, over(glass, { ...s, a: 1 }))).concat([over(input, over(glass, bgBase))]);
  const strongBg = stops.map((s) => over(strong, { ...s, a: 1 })).concat([over(strong, bgBase)]);
  const dockBg = stops.map((s) => over(dock, { ...s, a: 1 })).concat([over(dock, bgBase)]);
  const glassSolidBg = [solid];
  const plainBg = [bgBase, ...stops.map((s) => ({ ...s, a: 1 }))];

  const rows = [];
  function check(label, fg, bgs, min = 4.5) {
    let worst = { v: Infinity, bg: null };
    for (const bg of bgs) {
      const v = ratio(fg.a < 1 ? over(fg, bg) : fg, bg.a < 1 ? over(bg, { ...bgBase, a: 1 }) : bg);
      if (v < worst.v) worst = { v, bg };
    }
    const pass = worst.v >= min;
    if (!pass) failures++;
    rows.push({ label, ratio: worst.v, min, pass });
  }

  // Text on plain, glass and soft backgrounds.
  for (const [name, token, min] of [['ink', ink, 4.5], ['ink-soft', soft, 4.5], ['muted', muted, 4.5], ['accent-text', accentText, 4.5]]) {
    check(`${name} on page background`, token, plainBg, min);
    check(`${name} on glass card`, token, glassBg(), min);
    check(`${name} on strong glass (modal/sheet/drawer)`, token, strongBg, min);
    check(`${name} on input/chip fill`, token, inputBg, min);
    check(`${name} on dock/top bar`, token, dockBg, min);
    check(`${name} on solid fallback (low-fx)`, token, glassSolidBg, min);
  }

  // Filled accent buttons/chips/icons use dark panel ink on the coral accent.
  check('panel-ink on accent fill (buttons, badges, chips)', panelInk, [accent]);
  check('panel-ink on accent panel gradient', panelInk, panelStops.map((s) => ({ ...s, a: 1 })));
  check('accent-text on glass-strong (title gradient, target label)', accentText, strongBg);
  check('ink on glass-strong (title gradient)', ink, strongBg);

  // Primary / active surfaces.
  const primaryText = dark ? bgBase : { r: 255, g: 255, b: 255, a: 1 };
  check('primary button / active chip / active dock text', primaryText, [ink]);
  const toastText = dark ? bgBase : { r: 255, g: 255, b: 255, a: 1 };
  check('toast text', toastText, [ink]);
  check('focus ring on page background (non-text 3:1)', c('--focus'), plainBg, 3);
  check('focus ring on glass (non-text 3:1)', c('--focus'), glassBg(), 3);

  // Fixed light surfaces (subject cards, exam paper, video frame, boot).
  const scardBg = parseColor('#fffaf7');
  check('subject card text on #fffaf7', parseColor('#1c1412'), [scardBg]);
  check('subject card secondary text on #fffaf7', parseColor('#7c6a63'), [scardBg]);
  check('subject card tutor text on #fffaf7', parseColor('#6d5850'), [scardBg]);
  check('subject card chip text on tinted #fffaf7', parseColor('#6b2a15'), [over({ r: 242, g: 112, b: 74, a: 0.12 }, scardBg)]);
  check('subject card tutor avatar on pink', parseColor('#2A1626'), [parseColor('#f3a0be'), parseColor('#f2704a')]);
  const paperBg = parseColor('#FFFDF9');
  for (const [label, col] of [['ink', '#17171F'], ['note', '#666'], ['muted', '#555'], ['score label', '#444'], ['graph note', '#8a4a2a']]) {
    check(`exam paper ${label} on #FFFDF9`, parseColor(col), [paperBg]);
  }
  // Title menu title gradient stops run over glass-strong; already checked above.
  // Play frame / boot screen (fixed dark).
  check('video frame text on dark frame', { r: 255, g: 255, b: 255, a: 1 }, [parseColor('#141422'), parseColor('#281e3c')]);
  const boot1 = parseColor('#0D1024'), boot2 = parseColor('#3A2030');
  const bootBgList = [boot1, parseColor('#201638'), boot2];
  check('boot screen text on dark gradient', { r: 255, g: 255, b: 255, a: 1 }, bootBgList);
  {
    // .boot-title uses opacity 0.7: compare white-at-70% composited over each stop against that stop.
    let worst = Infinity;
    for (const bg of bootBgList) worst = Math.min(worst, ratio(over({ r: 255, g: 255, b: 255, a: 0.7 }, bg), bg));
    const pass = worst >= 4.5;
    if (!pass) failures++;
    rows.push({ label: 'boot screen 70% white title', ratio: worst, min: 4.5, pass });
  }

  // Simple border/UI contrast of accent fill against page (non-text 3:1 not required by WCAG for purely decorative).
  const worstText = rows.reduce((a, b) => (b.ratio < a.ratio ? b : a));
  const themeFailures = rows.filter((r) => !r.pass);
  report[theme] = { rows, failures: themeFailures, worstText };
}

// Console report.
console.log('Study Sanctuary — WCAG 2.1 AA contrast audit (normal text 4.5:1, large text / UI 3:1)\n');
for (const theme of THEMES) {
  const { rows, failures: fails } = report[theme];
  const dark = ['nebula', 'emerald'].includes(theme);
  console.log(`== ${theme} (${dark ? 'dark' : 'bright'}) — ${rows.length} checks, ${fails.length} failures`);
  // Compact summary of representative pairs.
  const show = rows.filter((r) => /on page background|on glass card|on strong glass|panel-ink on accent|accent-text on glass|primary button|focus ring on page|exam paper ink|subject card text/.test(r.label));
  for (const r of show) console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${fmt(r.ratio).padStart(6)}  (min ${r.min})  ${r.label}`);
  if (fails.length) {
    console.log('  Failures:');
    for (const r of fails) console.log(`  FAIL  ${fmt(r.ratio)}  (min ${r.min})  ${r.label}`);
  }
  console.log('');
}
console.log(failures ? `RESULT: ${failures} contrast failures` : 'RESULT: all checks pass WCAG AA');
process.exit(failures ? 1 : 0);
