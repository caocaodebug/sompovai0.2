import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';

/* ---------------- Icons: rounded, light line icons (original paths) ---------------- */
const PATHS = {
  home: <><path d="M4 11.5 12 4l8 7.5" /><path d="M6.5 10v8.5a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5V10" /><path d="M10 20v-5h4v5" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="4" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  book: <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H19v14.5H6.5A2.5 2.5 0 0 0 4 21z" /><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19" /></>,
  video: <><rect x="3.5" y="6" width="12.5" height="12" rx="3.5" /><path d="m16 10.5 4.5-2.5v8l-4.5-2.5" /></>,
  calculator: <><rect x="5" y="3.5" width="14" height="17" rx="4" /><path d="M8.5 8h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" /></>,
  exam: <><rect x="5" y="4" width="14" height="16" rx="4" /><path d="M9 4V3h6v1M8.5 10h7M8.5 13.5h5M8.5 17h3" /></>,
  chart: <><path d="M4 20V4" /><path d="M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-7" /></>,
  compass: <><circle cx="12" cy="12" r="8.5" /><path d="m15 9-2 5-4 2 2-5z" /></>,
  focus: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" /></>,
  bell: <><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  support: <><path d="M5 13v-1a7 7 0 0 1 14 0v1" /><rect x="3.5" y="12.5" width="4" height="6" rx="2" /><rect x="16.5" y="12.5" width="4" height="6" rx="2" /><path d="M18.5 18.5c0 1.5-2 2.5-5 2.5" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 2.4 3 14.6 0 17M12 3.5c-3 2.4-3 14.6 0 17" /></>,
  close: <><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></>,
  check: <path d="m5 12.8 4.2 4.2L19 7.4" />,
  chevronLeft: <path d="m14.5 5.5-6 6.5 6 6.5" />,
  chevronRight: <path d="m9.5 5.5 6 6.5-6 6.5" />,
  chevronDown: <path d="m5.5 9.5 6.5 6 6.5-6" />,
  search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.5 4.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="3.5" /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" /></>,
  trash: <><path d="M5 7h14M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7M7 7l.8 11.2A2 2 0 0 0 9.8 20h4.4a2 2 0 0 0 2-1.8L17 7M10.5 11v5M13.5 11v5" /></>,
  edit: <><path d="M4 20h4l10-10-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>,
  printer: <><path d="M7 8V4h10v4" /><rect x="4" y="8" width="16" height="9" rx="3" /><path d="M7 14h10v6H7z" /></>,
  send: <path d="M4.5 12 20 5l-5 15-3.5-6z" />,
  sparkles: <><path d="M12 4.5 13.6 9l4.4 1.6-4.4 1.6L12 16.5l-1.6-4.3L6 10.6 10.4 9z" /><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>,
  lock: <><rect x="5.5" y="10.5" width="13" height="9.5" rx="3" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  alert: <><path d="M12 4.5 21 19.5H3z" /><path d="M12 10v4.5M12 17.2h.01" /></>,
  refresh: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>,
  play: <path d="M8 5.5v13l10-6.5z" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  arrowUpRight: <><path d="M7 17 17 7M9 7h8v8" /></>,
  flame: <><path d="M12 3.5c3.5 4 6 6.5 6 10.5a6 6 0 0 1-12 0c0-2 1-3.5 2.5-5 .3 1.5 1.2 2.3 2.2 2.3-.4-2.8.3-5.4 1.3-7.8z" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  sliders: <><path d="M5 7h9M18 7h1M5 17h2M11 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  headphones: <><path d="M5 14v-2a7 7 0 0 1 14 0v2" /><rect x="3.5" y="13" width="4" height="6.5" rx="2" /><rect x="16.5" y="13" width="4" height="6.5" rx="2" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="2.5" /><rect x="13" y="4" width="7" height="7" rx="2.5" /><rect x="4" y="13" width="7" height="7" rx="2.5" /><rect x="13" y="13" width="7" height="7" rx="2.5" /></>,
  list: <><path d="M8 6.5h12M8 12h12M8 17.5h12" /><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" /></>,
  sigma: <path d="M17.5 6h-10l5 6-5 6h10" />,
  atom: <><circle cx="12" cy="12" r="1.6" /><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)" /><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-30 12 12)" /><path d="M12 3v2M12 19v2" /></>,
  flask: <><path d="M9 4h6M10 4v5l-5.5 9.5A1.8 1.8 0 0 0 6 21h12a1.8 1.8 0 0 0 1.5-2.5L14 9V4" /><path d="M7.5 15h9" /></>,
  dna: <><path d="M7 3.5c0 6 10 4 10 8.5s-10 2.5-10 8.5" /><path d="M17 3.5c0 6-10 4-10 8.5s10 2.5 10 8.5" /><path d="M8.5 7.5h7M8 12h8M8.5 16.5h7" /></>,
  quill: <><path d="M20 4.5c-8 0-12 4-13 11l-2.5 4" /><path d="M20 4.5c0 6-3.5 10.5-10 12" /><path d="M10 16.5h5" /></>,
  menu: <path d="M5 8h14M5 12h14M5 16h9" />,
  pauseCircle: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9.5v5M14 9.5v5" /></>,
  medal: <><circle cx="12" cy="14.5" r="5.5" /><path d="M8.5 10 6 3.5h4l2 5M15.5 10 18 3.5h-4l-2 5" /></>,
  folder: <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H10l2 2h5.5A2.5 2.5 0 0 1 20 9.5v7A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 7.8h.01" /></>,
  swap: <><path d="M7 8h11l-3-3M17 16H6l3 3" /></>,
  eye: <><path d="M3.5 12S6.5 6 12 6s8.5 6 8.5 6-3 6-8.5 6-8.5-6-8.5-6z" /><circle cx="12" cy="12" r="2.6" /></>,
  playCircle: <><circle cx="12" cy="12" r="8.5" /><path d="M10 8.8v6.4l5-3.2z" /></>,
  user: <><circle cx="12" cy="8.5" r="3.8" /><path d="M5 19.5c1-3.6 3.6-5.2 7-5.2s6 1.6 7 5.2" /></>,
  download: <><path d="M12 4.5v10M8 11l4 4 4-4M5 19.5h14" /></>,
  layers: <><path d="m12 4 8.5 4.5L12 13 3.5 8.5z" /><path d="m4 13 8 4.2 8-4.2M4 17l8 4 8-4" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" /></>,
  cloud: <><path d="M7.5 18.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17.6 9.6a4.5 4.5 0 0 1-.6 8.9z" /></>,
};

export function Icon({ name, className = '', size = '', strokeWidth }) {
  const p = PATHS[name] || PATHS.info;
  return (
    <svg className={`svg-icon ${size}`} viewBox="0 0 24 24" aria-hidden="true" strokeWidth={strokeWidth} focusable="false">
      {p}
    </svg>
  );
}

/* ---------------- Professional math typesetting ---------------- */
export function Tex({ tex, block = false, className = '' }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(String(tex ?? ''), { displayMode: block, throwOnError: false, strict: false, output: 'html' });
    } catch {
      return String(tex ?? '');
    }
  }, [tex, block]);
  const Tag = block ? 'div' : 'span';
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

const SUP_MAP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-', 'ⁿ': 'n' };
const SUB_MAP = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
const GREEK_MAP = {
  α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\varepsilon', ζ: '\\zeta', η: '\\eta',
  θ: '\\theta', λ: '\\lambda', μ: '\\mu', µ: '\\mu', π: '\\pi', ρ: '\\rho', σ: '\\sigma',
  τ: '\\tau', φ: '\\varphi', ω: '\\omega', Γ: '\\Gamma', Δ: '\\Delta', Θ: '\\Theta',
  Λ: '\\Lambda', Σ: '\\Sigma', Φ: '\\Phi', Ω: '\\Omega',
};

function unicodeToLatex(expr) {
  let s = String(expr || '').trim();
  // Normalize superscripts and subscripts
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+/g, (m) => `^{${[...m].map((c) => SUP_MAP[c] || c).join('')}}`);
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (m) => `_{${[...m].map((c) => SUB_MAP[c] || c).join('')}}`);
  // Chemical brackets like [H^+] or [OH^-]
  s = s.replace(/\b(pH|pOH|Ka|Kb|Kc|Kp|Kw)\b/g, (w) => {
    if (w === 'pH' || w === 'pOH') return `\\mathrm{${w}}`;
    return `${w[0]}_${w[1]}`;
  });
  s = s.replace(/\[([A-Za-z][A-Za-z0-9_{}]*(?:\^\{[+-]\})?)\]/g, '[\\mathrm{$1}]');
  s = s.replace(/√\(([^)]+)\)/g, '\\sqrt{$1}').replace(/√([A-Za-z0-9Δ]+)/g, '\\sqrt{$1}').replace(/√/g, '\\sqrt{}');
  s = s
    .replace(/×/g, ' \\times ')
    .replace(/·/g, ' \\cdot ')
    .replace(/÷/g, ' \\div ')
    .replace(/±/g, ' \\pm ')
    .replace(/∓/g, ' \\mp ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≠/g, ' \\neq ')
    .replace(/≈/g, ' \\approx ')
    .replace(/⇌/g, ' \\rightleftharpoons ')
    .replace(/→/g, ' \\to ')
    .replace(/⇒/g, ' \\Rightarrow ')
    .replace(/[−–]/g, '-')
    .replace(/∞/g, '\\infty ')
    .replace(/∫/g, '\\int ')
    .replace(/°C/g, '^{\\circ}\\text{C}')
    .replace(/°/g, '^{\\circ}')
    .replace(/%/g, '\\%');
  s = s.replace(/[\u0370-\u03FFµ]/g, (ch) => (GREEK_MAP[ch] ? `${GREEK_MAP[ch]} ` : ch));
  // Format chemical formulas like CH_{3}COOH safely
  s = s.replace(/\b(CH_\{3\}COOH|H_\{2\}SO_\{4\}|NaOH|HCl|KOH|NH_\{3\})\b/g, '\\mathrm{$1}');
  // Unit suffixes preceded by space or digit
  s = s.replace(/(\d|\})\s+(Hz|kHz|MHz|nm|mH|m\/s|km\/h|mol\/L|mol|atm|Pa|kg|pts|min|M|H|F|V|A|J|W|K)\b/g, '$1\\,\\text{$2}');
  return s.replace(/\s{2,}/g, ' ').trim();
}

const DELIM_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+?\$|\\\([\s\S]+?\\\))/g;
const KHMER_SPLIT_RE = /([\u1780-\u17FF\u200B]+)/g;
const URL_PROTECT_RE = /(https?:\/\/[^\s)]+|[^\s@]+@[^\s@]+\.[^\s@]+)/g;
// Matches equations, formulas, scientific values, Greek/operator tokens, and numbers (skipping English hyphenated prose).
const MATH_CHUNK_RE = /((?:[\[\]()]?[A-Za-z0-9\u0370-\u03FFµ∫√∞⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉'°.,]+(?:\^\{[^}]+\}|\^[A-Za-z0-9(+-]+|_[A-Za-z0-9]+)?[\[\]()]?)(?:\s*(?:=|≈|≠|≤|≥|<|>|±|∓|→|⇒|⇌|×|·|÷|−|\+|-|\/|\*|∧)\s*(?:[\[\]()]?[A-Za-z0-9\u0370-\u03FFµ∫√∞⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉'°.,]+(?:\^\{[^}]+\}|\^[A-Za-z0-9(+-]+|_[A-Za-z0-9]+)?[\[\]()]?))+|[+-]?\d+(?:[.,]\d+)?(?:\s*[×*]\s*10(?:[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+|\^-?\d+))?(?:\s*(?:Ω|µF|μF|mH|nF|kHz|MHz|Hz|nm|mol\/L|m\/s|km\/h|atm|Pa|kg|°C|°|%|M|H|F|V|A|J|W|K|pts|min))?|[A-Za-z\u0370-\u03FFµ][A-Za-z0-9]*(?:[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉]+|\^[A-Za-z0-9-]+|_[A-Za-z0-9]+)|[αβγδεζηθλμπρστφωΔΘΛΣΦΩ]|√\([^)]+\)|√[A-Za-z0-9Δ]+)/g;

function shouldFormatAsMath(tok) {
  if (!tok || !tok.trim()) return false;
  const s = tok.trim();
  // Skip pure alphabetic English words connected by ASCII hyphens (e.g. "step-by-step", "real-life")
  if (/^[A-Za-z]+(?:-[A-Za-z]+)+$/.test(s)) return false;
  // Skip slash-separated plain English pairs (e.g. "and/or", "on/off", "True/False")
  if (/^[A-Za-z]+(?:\/[A-Za-z]+)+$/.test(s) && s.length > 5 && !/[=^_()]/.test(s)) return false;
  // Require at least one digit, math symbol, operator (=, <, >, ≤, ≥, ±, ×, −, ^, _), Greek letter, or unit
  return /[\d=≈≠≤≥<>±∓→⇒⇌×·÷−^_√∫∞°%\u0370-\u03FFµ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉]/.test(s);
}

function renderNonKhmer(text, keyPrefix) {
  return text.split(URL_PROTECT_RE).map((seg, ui) => {
    if (!seg) return null;
    if (URL_PROTECT_RE.test(seg)) {
      URL_PROTECT_RE.lastIndex = 0;
      return <React.Fragment key={`${keyPrefix}-u${ui}`}>{seg}</React.Fragment>;
    }
    const out = [];
    let last = 0;
    MATH_CHUNK_RE.lastIndex = 0;
    let m;
    while ((m = MATH_CHUNK_RE.exec(seg)) !== null) {
      const idx = m.index;
      const val = m[0];
      if (!shouldFormatAsMath(val)) continue;
      if (idx > last) out.push(seg.slice(last, idx));
      out.push(<Tex key={`${keyPrefix}-u${ui}-m${idx}`} tex={unicodeToLatex(val)} />);
      last = idx + val.length;
    }
    if (last < seg.length) out.push(seg.slice(last));
    return <React.Fragment key={`${keyPrefix}-u${ui}`}>{out}</React.Fragment>;
  });
}

export function MathText({ text, className = '', as: Tag = 'span' }) {
  const raw = String(text ?? '');
  if (!raw) return null;
  const parts = raw.split(DELIM_RE);
  const nodes = parts.map((part, i) => {
    if (!part) return null;
    if ((part.startsWith('$$') && part.endsWith('$$')) || (part.startsWith('\\[') && part.endsWith('\\]'))) {
      return <Tex key={`b-${i}`} tex={part.slice(2, -2).trim()} block />;
    }
    if (part.startsWith('$') && part.endsWith('$')) {
      return <Tex key={`i-${i}`} tex={part.slice(1, -1).trim()} />;
    }
    if (part.startsWith('\\(') && part.endsWith('\\)')) {
      return <Tex key={`i-${i}`} tex={part.slice(2, -2).trim()} />;
    }
    return part.split(KHMER_SPLIT_RE).map((sub, j) => {
      if (!sub) return null;
      if (/^[\u1780-\u17FF\u200B]+$/.test(sub)) {
        return <React.Fragment key={`k-${i}-${j}`}>{sub}</React.Fragment>;
      }
      return <React.Fragment key={`n-${i}-${j}`}>{renderNonKhmer(sub, `${i}-${j}`)}</React.Fragment>;
    });
  });
  return Tag === React.Fragment ? <>{nodes}</> : <Tag className={className}>{nodes}</Tag>;
}

/* ---------------- Scroll reveal (IntersectionObserver) ---------------- */
export function Reveal({ children, delay = 0, className = '', as: Tag = 'div', style, ...rest }) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setInView(true); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { setInView(true); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${inView ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms`, ...style }} {...rest}>
      {children}
    </Tag>
  );
}

/* ---------------- Count-up (runs when it enters the viewport) ---------------- */
export function CountUp({ value, decimals = 0, suffix = '', prefix = '', duration = 1400, className = '', style }) {
  const ref = useRef(null);
  const [display, setDisplay] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
    const run = () => {
      if (started.current) return;
      started.current = true;
      if (reduced) { setDisplay(value); return; }
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplay(value * eased);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && run()), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [value, duration]);
  const shown = Number(display).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return <span ref={ref} className={className} style={style}>{prefix}{shown}{suffix}</span>;
}

/* ---------------- Word-by-word blurred reveal ---------------- */
export function BlurText({ text, className = '', delay = 60, as: Tag = 'span' }) {
  const words = String(text).split(' ');
  const reduced = typeof window !== 'undefined' && (document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return (
    <Tag className={className}>
      {words.map((w, i) => (
        <span key={i} style={{
          display: 'inline-block', whiteSpace: 'pre',
          animation: reduced ? 'none' : `blurWord 760ms cubic-bezier(0.22,1,0.36,1) ${i * delay}ms both`,
        }}>
          {w}{i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
      <style>{`@keyframes blurWord{from{opacity:0;transform:translateY(14px);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}`}</style>
    </Tag>
  );
}

/* ---------------- Progress bar + ring ---------------- */
export function Bar({ value = 0, tint = '', thin = false }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  return (
    <div className={`progress ${tint} ${thin ? 'thin' : ''}`} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(pct)}>
      <span style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

export function Ring({ value = 0, size = 64, stroke = 3.2, label }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, value)));
  return (
    <svg className="ring-svg" viewBox="0 0 100 100" style={{ width: size, height: size }} role="img" aria-label={label}>
      <circle className="ring-track" cx="50" cy="50" r={r} strokeWidth={stroke} />
      <circle className="ring-fill" cx="50" cy="50" r={r} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={off} />
    </svg>
  );
}

/* ---------------- Tilt (3D, pointer-aware) ---------------- */
export function useTilt(max = 7) {
  const onMove = useCallback((e) => {
    const el = e.currentTarget;
    if (document.documentElement.dataset.motion === 'reduced') return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--tilt-x', `${(-py * max).toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${(px * max).toFixed(2)}deg`);
  }, [max]);
  const onLeave = useCallback((e) => {
    const el = e.currentTarget;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
  }, []);
  return { onPointerMove: onMove, onPointerLeave: onLeave };
}

/* ---------------- Magnetic button ---------------- */
export function Magnetic({ children, strength = 6, className = '' }) {
  const ref = useRef(null);
  const onMove = (e) => {
    const el = ref.current;
    if (!el || document.documentElement.dataset.motion === 'reduced') return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
    const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
    el.style.transform = `translate(${dx * strength}px, ${dy * strength}px)`;
  };
  const reset = () => { if (ref.current) ref.current.style.transform = ''; };
  return (
    <span ref={ref} className={className} style={{ display: 'inline-block', transition: 'transform 320ms cubic-bezier(0.32,0.72,0,1)' }} onPointerMove={onMove} onPointerLeave={reset}>
      {children}
    </span>
  );
}

/* ---------------- Segmented control ---------------- */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Toasts ---------------- */
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState('');
  const timer = useRef(null);
  const push = useCallback((text) => {
    setMsg(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 2200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {msg ? <div className="toast" role="status" aria-live="polite">{msg}</div> : null}
    </ToastCtx.Provider>
  );
}
export function useToast() { return useContext(ToastCtx); }

/* ---------------- Modal + Drawer ---------------- */
export function Modal({ open, onClose, children, className = '', labelledBy, top = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); }
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    const prev = document.activeElement;
    setTimeout(() => {
      if (ref.current && !ref.current.contains(document.activeElement)) {
        const first = ref.current.querySelector('button, input, textarea, select, [href]');
        first?.focus();
      }
    }, 30);
    return () => { document.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={`overlay ${top ? 'overlay-top' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy} ref={ref}>
        {children}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, labelledBy, actions }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose?.(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="drawer-veil" onMouseDown={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <div className="drawer-head">
          <h2 id={labelledBy} className="card-title">{title}</h2>
          <div className="row">
            {actions}
            <button className="btn-icon" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
          </div>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  );
}

/* ---------------- Illustrated avatars (original SVG artwork) ---------------- */
const AVATARS = [
  { bg: ['#F2704A', '#F5C451'], skin: '#F6D3B8', hair: '#2C1B12' },
  { bg: ['#F3A0BE', '#B9A8FF'], skin: '#EFC8A8', hair: '#1F1B2E' },
  { bg: ['#8FE0C4', '#9CC4FF'], skin: '#F2D0B4', hair: '#3A2518' },
  { bg: ['#9CC4FF', '#F3A0BE'], skin: '#E9BE9C', hair: '#24130B' },
  { bg: ['#F5C451', '#F2704A'], skin: '#F7D8C0', hair: '#33201A' },
];
export function Avatar({ index = 0, className = '' }) {
  const a = AVATARS[index % AVATARS.length];
  const gid = `av${index % AVATARS.length}`;
  return (
    <svg className={className} viewBox="0 0 80 80" role="img" aria-label="Illustrated avatar">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a.bg[0]} /><stop offset="1" stopColor={a.bg[1]} />
        </linearGradient>
      </defs>
      <rect width="80" height="80" fill={`url(#${gid})`} />
      <circle cx="40" cy="34" r="17" fill={a.skin} />
      <path d="M22 33c0-11 8-18 18-18s18 7 18 18c-4-6-10-8-18-8s-14 2-18 8z" fill={a.hair} />
      <circle cx="34" cy="35" r="2.2" fill="#2b1b16" /><circle cx="46" cy="35" r="2.2" fill="#2b1b16" />
      <path d="M35 42c3 2.6 7 2.6 10 0" stroke="#8a4a36" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M14 80c2-16 12-24 26-24s24 8 26 24z" fill="rgba(255,255,255,0.85)" />
      <path d="M32 56c3 5 13 5 16 0l-8 10z" fill={a.bg[0]} />
    </svg>
  );
}

/* ---------------- Collapsible tier tile ---------------- */
export function Collapsible({ title, badge, children, open: initOpen = false }) {
  return (
    <details className="tier" open={initOpen}>
      <summary>
        {badge != null ? <span className="tier-badge">{badge}</span> : null}
        <span>{title}</span>
        <span className="chev"><Icon name="chevronRight" size="sm" /></span>
      </summary>
      <div className="tier-body">{children}</div>
    </details>
  );
}

export function Skeleton({ height = 80, width = '100%', radius = 18, style }) {
  return <div className="skeleton" style={{ height, width, borderRadius: radius, ...style }} />;
}
