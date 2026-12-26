// Study Sanctuary server engine.
// All sensitive work stays here. With no provider configured, a deterministic
// local engine answers: exact math, physics and chemistry solvers, a formula
// parser, an exam paper builder and a rubric-based essay scorer.

import { generateGemini, modelLabel } from './gemini.mjs';

const SUPERSCRIPT = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

export function normalizeText(input) {
  let s = String(input ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ');
  // Superscripts -> caret form
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => {
    const chars = [...m];
    let neg = chars[0] === '⁻';
    const digits = chars.filter((c) => c !== '⁻').map((c) => SUPERSCRIPT[c] ?? '').join('');
    return (neg ? '^-' : '^') + digits;
  });
  s = s.replace(/[×·]/g, '*').replace(/[−–—]/g, '-').replace(/√/g, 'sqrt');
  // Language purity: keep Khmer, Latin, Greek (λ, Δ, π, Ω …), digits, common math and punctuation.
  s = s.replace(/[^\u1780-\u17FF\u0370-\u03FF\u0020-\u007E\u200B\u2013\u2014\u2026\u2018\u2019\u201C\u201D\n]/g, ' ');
  return s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

const round = (n, d = 2) => Number(n.toFixed(d));
const frac = (num, den) => {
  if (den === 0) return null;
  let g = Math.abs(gcd(num, den));
  let n = num / g, d = den / g;
  if (d < 0) { n = -n; d = -d; }
  return d === 1 ? `${n}` : `${n}/${d}`;
};
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
function formatNum(n) { const r = round(n, 4); return Number.isInteger(r) ? `${r}` : `${r}`; }

function numberFrom(token) {
  if (token == null) return null;
  const t = String(token).toLowerCase().replace(/\s+/g, '');
  const sci = t.match(/^(-?\d+(?:\.\d+)?)\*?10\^(-?\d+)$/);
  if (sci) return Number(sci[1]) * Math.pow(10, Number(sci[2]));
  const e = t.match(/^(-?\d+(?:\.\d+)?)e([+-]?\d+)$/);
  if (e) return Number(e[1]) * Math.pow(10, Number(e[2]));
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

// ---------- Mathematics: quadratic / complex roots ----------
function parseCoeff(pre, negDefault) {
  if (pre === '' || pre === '+') return 1;
  if (pre === '-') return -1;
  return Number(pre);
}

function solveQuadratic(raw, variable) {
  const m = raw.match(/(-?\d*)\s*([a-zA-Z])\s*\^\s*2(?:\s*([+-]\s*\d*)\s*\2)?\s*([+-]\s*\d+)?\s*=\s*0/);
  if (!m) return null;
  const v = m[2];
  const a = parseCoeff(m[1].replace(/\s/g, ''));
  const bMatch = (m[3] || '').replace(/\s/g, '');
  const bVal = bMatch === '' ? 0 : bMatch === '+' ? 1 : bMatch === '-' ? -1 : Number(bMatch);
  const c = m[4] ? Number(m[4].replace(/\s/g, '')) : 0;
  if (!Number.isFinite(a) || a === 0 || !Number.isFinite(bVal) || !Number.isFinite(c)) return null;
  const D = bVal * bVal - 4 * a * c;
  const steps = [];
  steps.push({
    title: { en: 'Identify the coefficients', km: 'កំណត់មេគុណ' },
    detail: { en: `Compare with $a${v}^2 + b${v} + c = 0$: $a = ${a}$, $b = ${bVal}$, $c = ${c}$.`, km: `ធៀបនឹងទម្រង់ $a${v}^2 + b${v} + c = 0$៖ $a = ${a}$, $b = ${bVal}$, $c = ${c}$។` },
  });
  steps.push({
    title: { en: 'Compute the discriminant', km: 'គណនាឌីស្ក្រីមីណង់' },
    detail: { en: `$\\Delta = b^2 - 4ac = (${bVal})^2 - 4(${a})(${c}) = ${D}$.`, km: `$\\Delta = b^2 - 4ac = (${bVal})^2 - 4(${a})(${c}) = ${D}$។` },
  });
  const discLatex = `\\Delta = b^2-4ac = ${D}`;
  if (D < 0) {
    const re = frac(-bVal, 2 * a);
    const imNum = -D, den = 2 * a;
    const sq = Math.sqrt(imNum);
    let imStr;
    if (Number.isInteger(sq)) imStr = frac(sq, den);
    else imStr = `${formatNum(sq / Math.abs(den))}`;
    const reNum = -bVal / (2 * a);
    const reLatex = Number.isInteger(2 * a) && Number.isInteger(-bVal) ? `\\frac{${-bVal}}{${2 * a}}` : formatNum(reNum);
    steps.push({
      title: { en: 'Use the complex-root form', km: 'ប្រើទម្រង់ឫសកុំផ្លិច' },
      detail: { en: `Because $\\Delta < 0$, the roots are conjugate: $${v} = \\frac{-b \\pm i\\sqrt{-\\Delta}}{2a}$.`, km: `ព្រោះ $\\Delta < 0$ ឫសមានទម្រង់កុំផ្លិចភ្ជាប់៖ $${v} = \\frac{-b \\pm i\\sqrt{-\\Delta}}{2a}$។` },
    });
    const imAbs = Math.abs(den);
    let imFrac = frac(sq, imAbs);
    const rootA = `${re} ${den < 0 ? '+' : '±'} ${imFrac === '1' ? '' : imFrac}i`.replace('± -', '∓ ');
    const reSigned = frac(-bVal, 2 * a);
    const sign = reSigned.startsWith('-') ? '∓' : '±';
    const answer = `${v} = ${reSigned} ${sign} ${imFrac === '1' ? '' : imFrac}i`;
    const ansTex = `${v} = ${reLatex} \\pm ${imFrac === '1' ? 'i' : `${imFrac.startsWith('-') ? imFrac.slice(1) : imFrac}\\,i`}`;
    steps.push({
      title: { en: 'State the exact answer', km: 'សរសេរចម្លើយជាក់លាក់' },
      detail: { en: `$${ansTex}$. Verified because $\\Delta = ${D}$.`, km: `$${ansTex}$។` },
    });
    return {
      topic: { en: 'Quadratic equation with complex roots', km: 'សមីការដឺក្រេទី២ មានឫសកុំផ្លិច' },
      steps,
      answer,
      answerLatex: ansTex,
      graph: { type: 'function', expr: `${a}*x^2 + (${bVal})*x + (${c})`, domain: [reNum - 5, reNum + 5], label: `y = ${a}x^2 ${bVal >= 0 ? '+' : '-'} ${Math.abs(bVal)}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)}` },
      latexSteps: [discLatex, ansTex],
      engine: 'local',
    };
  }
  const sq = Math.sqrt(D);
  const r1 = (-bVal + sq) / (2 * a), r2 = (-bVal - sq) / (2 * a);
  let answer;
  let ansTex;
  if (Number.isInteger(sq) && Number.isInteger(D)) {
    const f1 = frac(-bVal + sq, 2 * a), f2 = frac(-bVal - sq, 2 * a);
    answer = f1 === f2 ? `${v} = ${f1}` : `${v} = ${f1} or ${v} = ${f2}`;
    ansTex = f1 === f2 ? `${v} = ${f1}` : `${v}_1 = ${f1},\\quad ${v}_2 = ${f2}`;
  } else {
    answer = `${v} = ${formatNum(r1)} or ${v} = ${formatNum(r2)}`;
    ansTex = `${v} = \\frac{${-bVal} \\pm \\sqrt{${D}}}{${2 * a}}`;
  }
  steps.push({
    title: { en: 'Apply the quadratic formula', km: 'ប្រើរូបមន្តដឺក្រេទី២' },
    detail: { en: `$${v} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${-bVal} \\pm \\sqrt{${D}}}{${2 * a}}$.`, km: `$${v} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${-bVal} \\pm \\sqrt{${D}}}{${2 * a}}$។` },
  });
  steps.push({
    title: { en: 'Simplify both roots', km: 'សម្រួលឫសទាំងពីរ' },
    detail: { en: `$\\Delta = ${D} \\ge 0$, so the real roots are $${ansTex}$.`, km: `$\\Delta = ${D} \\ge 0$ ដូច្នេះឫសជាចំនួនពិត៖ $${ansTex}$។` },
  });
  const mid = -bVal / (2 * a);
  return {
    topic: { en: 'Quadratic equation', km: 'សមីការដឺក្រេទី២' },
    steps,
    answer,
    answerLatex: ansTex,
    graph: { type: 'function', expr: `${a}*x^2 + (${bVal})*x + (${c})`, domain: [mid - 6, mid + 6], label: `y = ${a}x^2 ${bVal >= 0 ? '+' : '-'} ${Math.abs(bVal)}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)}` },
    latexSteps: [discLatex, `${v}=\\frac{-b\\pm\\sqrt{\\Delta}}{2a}`],
    engine: 'local',
  };
}

function solveRLC(raw) {
  const R = raw.match(/R\s*=?\s*([\d.]+)/i);
  const L = raw.match(/L\s*=?\s*([\d.]+)\s*(mH|H)/i);
  const C = raw.match(/C\s*=?\s*([\d.]+)\s*(uF|µF|μF|nF|F)/i);
  const f = raw.match(/f\s*=?\s*([\d.]+)\s*(kHz|Hz)/i);
  if (!R || !L || !C) return null;
  const r = Number(R[1]);
  const l = Number(L[1]) * (/mH/i.test(L[2]) ? 1e-3 : 1);
  const cUnit = C[2].toLowerCase();
  const c = Number(C[1]) * (cUnit === 'nf' ? 1e-9 : cUnit === 'f' ? 1 : 1e-6);
  const freq = f ? Number(f[1]) * (/kHz/i.test(f[2]) ? 1e3 : 1) : 50;
  const XL = 2 * Math.PI * freq * l;
  const XC = 1 / (2 * Math.PI * freq * c);
  const X = XL - XC;
  const Z = Math.sqrt(r * r + X * X);
  const f0 = 1 / (2 * Math.PI * Math.sqrt(l * c));
  const phi = Math.atan2(X, r);
  const steps = [
    { title: { en: 'List the given values', km: 'កំណត់តម្លៃដែលប្រាប់' }, detail: { en: `$R = ${r}\\,\\Omega$, $L = ${l}\\ \\text{H}$, $C = ${c.toExponential(2)}\\ \\text{F}$, $f = ${freq}\\ \\text{Hz}$.`, km: `$R = ${r}\\,\\Omega$, $L = ${l}\\ \\text{H}$, $C = ${c.toExponential(2)}\\ \\text{F}$, $f = ${freq}\\ \\text{Hz}$។` } },
    { title: { en: 'Inductive and capacitive reactance', km: 'រេអាក់តង់អាំងឌុចទ័រ និងកុងដង់សាទ័រ' }, detail: { en: `$X_L = 2\\pi f L = ${round(XL)}\\,\\Omega$; $X_C = \\frac{1}{2\\pi f C} = ${round(XC)}\\,\\Omega$.`, km: `$X_L = 2\\pi f L = ${round(XL)}\\,\\Omega$ និង $X_C = \\frac{1}{2\\pi f C} = ${round(XC)}\\,\\Omega$។` } },
    { title: { en: 'Impedance of the series circuit', km: 'អាំប៉េដង់នៃសៀគ្វីស៊េរី' }, detail: { en: `$Z = \\sqrt{R^2 + (X_L - X_C)^2} = \\sqrt{${r}^2 + (${round(X)})^2} = ${round(Z)}\\,\\Omega$. Phase angle $\\varphi = ${round((phi * 180) / Math.PI)}^{\\circ}$.`, km: `$Z = \\sqrt{R^2 + (X_L - X_C)^2} = ${round(Z)}\\,\\Omega$។ មុំផាស $\\varphi = ${round((phi * 180) / Math.PI)}^{\\circ}$។` } },
    { title: { en: 'Resonant frequency', km: 'ប្រេកង់រេសូណង់' }, detail: { en: `$f_0 = \\frac{1}{2\\pi\\sqrt{LC}} = ${round(f0)}\\ \\text{Hz} \\approx ${round(f0 / 1000)}\\ \\text{kHz}$.`, km: `$f_0 = \\frac{1}{2\\pi\\sqrt{LC}} = ${round(f0)}\\ \\text{Hz} \\approx ${round(f0 / 1000)}\\ \\text{kHz}$។` } },
  ];
  const answer = `Z = ${round(Z)} Ω; f₀ = ${round(f0 / 1000)} kHz (${round(f0)} Hz)`;
  return {
    topic: { en: 'AC series RLC circuit: impedance and resonance', km: 'សៀគ្វី RLC ស៊េរី៖ អាំប៉េដង់ និងរេសូណង់' },
    steps,
    answer,
    answerLatex: `Z = ${round(Z)}\\,\\Omega,\\quad f_0 = ${round(f0)}\\ \\text{Hz} \\approx ${round(f0 / 1000)}\\ \\text{kHz}`,
    latexSteps: ['Z=\\sqrt{R^2+(X_L-X_C)^2}', 'f_0=\\frac{1}{2\\pi\\sqrt{LC}}'],
    graph: null,
    engine: 'local',
  };
}

function solveWeakAcid(raw) {
  const cM = raw.match(/([\d.]+)\s*M/);
  const kaM = raw.match(/Ka\s*=?\s*([\d.]+(?:\s*(?:\*\s*10\s*\^\s*-?\d+|e[+-]?\d+))?)/i);
  if (!cM || !kaM) return null;
  const c = Number(cM[1]);
  const ka = numberFrom(kaM[1].replace(/\s/g, ''));
  if (!Number.isFinite(c) || !Number.isFinite(ka) || ka <= 0) return null;
  const h = Math.sqrt(ka * c);
  const pH = -Math.log10(h);
  const pOH = 14 - pH;
  const alpha = h / c;
  const steps = [
    { title: { en: 'Identify a weak acid in water', km: 'កំណត់អាស៊ីតខ្សោយក្នុងទឹក' }, detail: { en: `Given $C = ${c}\\ \\text{M}$ and $K_a = ${ka.toExponential(2)}$. Weak acids ionize only partly.`, km: `ប្រាប់ $C = ${c}\\ \\text{M}$ និង $K_a = ${ka.toExponential(2)}$។ អាស៊ីតខ្សោយបំបែកជាអ៊ីយ៉ុងដោយផ្នែកប៉ុណ្ណោះ។` } },
    { title: { en: 'Write the equilibrium expression', km: 'សរសេរកន្សោមថេរលំនឹង' }, detail: { en: `$\\mathrm{HA} \\rightleftharpoons \\mathrm{H^+} + \\mathrm{A^-}$, $K_a = \\frac{[\\mathrm{H^+}][\\mathrm{A^-}]}{[\\mathrm{HA}]} \\approx \\frac{x^2}{C}$.`, km: `$\\mathrm{HA} \\rightleftharpoons \\mathrm{H^+} + \\mathrm{A^-}$, $K_a \\approx \\frac{x^2}{C}$។` } },
    { title: { en: 'Solve for hydrogen ion concentration', km: 'គណនាកំហាប់អ៊ីយ៉ុងអ៊ីដ្រូសែន' }, detail: { en: `$x = [\\mathrm{H^+}] = \\sqrt{K_a C} = ${h.toExponential(3)}\\ \\text{M}$, degree $\\alpha = ${round(alpha * 100)}\\%$.`, km: `$x = [\\mathrm{H^+}] = \\sqrt{K_a C} = ${h.toExponential(3)}\\ \\text{M}$ កម្រិតបំបែក $\\alpha = ${round(alpha * 100)}\\%$។` } },
    { title: { en: 'Convert to pH', km: 'គណនាតម្លៃ pH' }, detail: { en: `$\\mathrm{pH} = -\\log[\\mathrm{H^+}] = ${round(pH)}$ (acidic, $\\mathrm{pOH} = ${round(pOH)}$).`, km: `$\\mathrm{pH} = -\\log[\\mathrm{H^+}] = ${round(pH)}$ (សូលុយស្យុងអាស៊ីត $\\mathrm{pOH} = ${round(pOH)}$)។` } },
  ];
  return {
    topic: { en: 'Weak acid pH and equilibrium', km: 'pH នៃអាស៊ីតខ្សោយ និងលំនឹងគីមី' },
    steps,
    answer: `pH = ${round(pH)}`,
    answerLatex: `[\\mathrm{H^+}]=${h.toExponential(3)}\\ \\text{M},\\quad \\mathrm{pH}=${round(pH)}`,
    latexSteps: ['\\mathrm{HA}\\rightleftharpoons \\mathrm{H^+}+\\mathrm{A^-}', 'K_a=\\frac{[\\mathrm{H^+}][\\mathrm{A^-}]}{[\\mathrm{HA}]}', '\\mathrm{pH}=-\\log[\\mathrm{H^+}]'],
    graph: null,
    engine: 'local',
  };
}

function solveStrongAcidBase(raw) {
  const cM = raw.match(/([\d.]+(?:\*10\^-?\d+|e[+-]?\d+)?)\s*(?:M|mol\/L)/i);
  if (!cM) return null;
  const c = numberFrom(cM[1]);
  if (!Number.isFinite(c) || c <= 0) return null;
  const isBase = /(naoh|koh|oh-|base|បាស)/i.test(raw);
  const coeff = /(h2so4|ba\(oh\)2|ca\(oh\)2)/i.test(raw) ? 2 : 1;
  const conc = c * coeff;
  const pH = isBase ? 14 + Math.log10(conc) : -Math.log10(conc);
  const pOH = 14 - pH;
  const ion = isBase ? '\\mathrm{OH^-}' : '\\mathrm{H^+}';
  return {
    topic: { en: isBase ? 'Strong base pH calculation' : 'Strong acid pH calculation', km: isBase ? 'ការគណនា pH នៃបាសខ្លាំង' : 'ការគណនា pH នៃអាស៊ីតខ្លាំង' },
    steps: [
      { title: { en: 'Determine ion concentration', km: 'កំណត់កំហាប់អ៊ីយ៉ុង' }, detail: { en: `Complete dissociation gives $[${ion}] = ${conc.toExponential(3)}\\ \\text{M}$.`, km: `ការបំបែកទាំងស្រុងផ្តល់ $[${ion}] = ${conc.toExponential(3)}\\ \\text{M}$។` } },
      { title: { en: 'Compute pH value', km: 'គណនាតម្លៃ pH' }, detail: { en: isBase ? `$\\mathrm{pOH} = -\\log[${ion}] = ${round(pOH)}$, hence $\\mathrm{pH} = 14 - \\mathrm{pOH} = ${round(pH)}$.` : `$\\mathrm{pH} = -\\log[\\mathrm{H^+}] = ${round(pH)}$ and $\\mathrm{pOH} = ${round(pOH)}$.`, km: isBase ? `$\\mathrm{pOH} = ${round(pOH)}$ ដូច្នេះ $\\mathrm{pH} = 14 - \\mathrm{pOH} = ${round(pH)}$។` : `$\\mathrm{pH} = -\\log[\\mathrm{H^+}] = ${round(pH)}$ និង $\\mathrm{pOH} = ${round(pOH)}$។` } },
    ],
    answer: `pH = ${round(pH)}`,
    answerLatex: `[${ion}]=${conc.toExponential(3)}\\ \\text{M},\\quad \\mathrm{pH}=${round(pH)}`,
    latexSteps: ['\\mathrm{pH}+\\mathrm{pOH}=14', `\\mathrm{${isBase ? 'pOH' : 'pH'}}=-\\log[${ion}]`],
    graph: null,
    engine: 'local',
  };
}

function parsePolyTerms(exprRaw) {
  let clean = exprRaw.replace(/\s+/g, '').replace(/−/g, '-');
  if (!clean || !/^[0-9xX+\-^.*]+$/.test(clean)) return null;
  clean = clean.replace(/X/g, 'x').replace(/\*/g, '');
  const tokens = clean.match(/[+-]?[^+-]+/g);
  if (!tokens) return null;
  const terms = [];
  for (const tok of tokens) {
    const m = /^([+-]?(?:\d+(?:\.\d+)?)?)(x(?:\^(-?\d+))?)?$/.exec(tok);
    if (!m || (!m[1] && !m[2])) return null;
    const rawC = m[1];
    const coeff = rawC === '' || rawC === '+' ? 1 : rawC === '-' ? -1 : Number(rawC);
    const exp = m[2] ? (m[3] !== undefined ? Number(m[3]) : 1) : 0;
    if (!Number.isFinite(coeff) || !Number.isFinite(exp)) return null;
    terms.push({ coeff, exp });
  }
  return terms;
}

function formatPolyLatex(terms) {
  const valid = terms.filter((t) => Math.abs(t.coeff) > 1e-12);
  if (!valid.length) return '0';
  return valid.map((t, idx) => {
    const sign = t.coeff < 0 ? (idx === 0 ? '-' : '- ') : (idx === 0 ? '' : '+ ');
    const absC = Math.abs(t.coeff);
    const cStr = t.exp === 0 ? formatNum(absC) : Math.abs(absC - 1) < 1e-12 ? '' : formatNum(absC);
    const xStr = t.exp === 0 ? '' : t.exp === 1 ? 'x' : `x^{${t.exp}}`;
    return `${sign}${cStr}${xStr}`;
  }).join(' ');
}

function polyToJsExpr(terms) {
  const valid = terms.filter((t) => Math.abs(t.coeff) > 1e-12);
  if (!valid.length) return '0';
  return valid.map((t) => `${t.coeff}*x^(${t.exp})`).join(' + ');
}

function solvePolynomialCalculus(raw) {
  const isDeriv = /(deriv|diff|d\/dx|f'|ដេរីវេ|អនុវត្តន៍ដេរីវេ)/i.test(raw);
  const isInteg = /(integ|antideriv|អាំងតេក្រាល|\bint\b)/i.test(raw);
  if (!isDeriv && !isInteg) return null;

  let exprPart = raw
    .replace(/.*?f\s*\(\s*x\s*\)\s*=/i, '')
    .replace(/.*?(?:derivative|differentiate|d\/dx|integral|integrate|\bint\b)\s*(?:of)?/i, '')
    .replace(/ដេរីវេ(?:នៃអនុគមន៍)?/g, '')
    .replace(/អាំងតេក្រាល(?:នៃអនុគមន៍)?/g, '')
    .replace(/with respect to x/gi, '')
    .replace(/dx\b/gi, '')
    .trim();

  let bounds = null;
  const bMatch = raw.match(/(?:from|ពី)\s*(-?\d+(?:\.\d+)?)\s*(?:to|ដល់)\s*(-?\d+(?:\.\d+)?)/i)
    || raw.match(/\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]/);
  if (bMatch) {
    bounds = [Number(bMatch[1]), Number(bMatch[2])];
    exprPart = exprPart.replace(bMatch[0], '').trim();
  }
  exprPart = exprPart.replace(/[?.។,;:]+$/g, '').trim();
  while (exprPart.startsWith('(') && exprPart.endsWith(')')) {
    exprPart = exprPart.slice(1, -1).trim();
  }

  const terms = parsePolyTerms(exprPart);
  if (!terms) return null;

  const origTex = formatPolyLatex(terms);
  if (isDeriv) {
    const dTerms = terms.map((t) => (t.exp === 0 ? { coeff: 0, exp: 0 } : { coeff: t.coeff * t.exp, exp: t.exp - 1 }));
    const dTex = formatPolyLatex(dTerms);
    return {
      topic: { en: 'Polynomial derivative', km: 'ដេរីវេនៃអនុគមន៍ពហុធា' },
      steps: [
        { title: { en: 'Identify each term of $f(x)$', km: 'កំណត់តួនីមួយៗនៃ $f(x)$' }, detail: { en: `$f(x) = ${origTex}$.`, km: `$f(x) = ${origTex}$។` } },
        { title: { en: 'Apply power rule term by term', km: 'អនុវត្តរូបមន្តដេរីវេ $(x^n)\' = nx^{n-1}$' }, detail: { en: `Differentiate using $(ax^n)' = anx^{n-1}$ and $(c)' = 0$.`, km: `អនុវត្តរូបមន្ត $(ax^n)' = anx^{n-1}$ និងដេរីវេចំនួនថេរស្មើ $0$។` } },
        { title: { en: 'Write the simplified derivative', km: 'សរសេរលទ្ធផលដេរីវេ' }, detail: { en: `$f'(x) = ${dTex}$.`, km: `$f'(x) = ${dTex}$។` } },
      ],
      answer: `f'(x) = ${dTex}`,
      answerLatex: `f'(x) = ${dTex}`,
      latexSteps: [`f(x) = ${origTex}`, `f'(x) = ${dTex}`],
      graph: { type: 'function', expr: polyToJsExpr(dTerms), domain: [-6, 6], label: `f'(x) = ${dTex}` },
      engine: 'local',
    };
  }

  // Indefinite or definite integral
  if (terms.some((t) => t.exp === -1)) return null;
  const iTerms = terms.map((t) => ({ coeff: t.coeff / (t.exp + 1), exp: t.exp + 1 }));
  const iTex = formatPolyLatex(iTerms);
  if (bounds) {
    const evalF = (x) => iTerms.reduce((s, t) => s + t.coeff * Math.pow(x, t.exp), 0);
    const val = evalF(bounds[1]) - evalF(bounds[0]);
    const valStr = formatNum(val);
    return {
      topic: { en: 'Definite integral', km: 'អាំងតេក្រាលកំណត់' },
      steps: [
        { title: { en: 'Find an antiderivative $F(x)$', km: 'រកព្រីមីទីវ $F(x)$' }, detail: { en: `$F(x) = ${iTex}$.`, km: `$F(x) = ${iTex}$។` } },
        { title: { en: 'Evaluate between bounds', km: 'គណនាតម្លៃតាមដែនកំណត់' }, detail: { en: `$\\int_{${bounds[0]}}^{${bounds[1]}} (${origTex})\\,dx = F(${bounds[1]}) - F(${bounds[0]}) = ${valStr}$.`, km: `$\\int_{${bounds[0]}}^{${bounds[1]}} (${origTex})\\,dx = F(${bounds[1]}) - F(${bounds[0]}) = ${valStr}$។` } },
      ],
      answer: `${valStr}`,
      answerLatex: `\\int_{${bounds[0]}}^{${bounds[1]}} (${origTex})\\,dx = ${valStr}`,
      latexSteps: [`F(x) = ${iTex}`, `I = ${valStr}`],
      graph: { type: 'function', expr: polyToJsExpr(terms), domain: [Math.min(-4, bounds[0] - 2), Math.max(4, bounds[1] + 2)], label: `f(x) = ${origTex}` },
      engine: 'local',
    };
  }
  return {
    topic: { en: 'Indefinite integral', km: 'អាំងតេក្រាលមិនកំណត់' },
    steps: [
      { title: { en: 'Apply the power rule for antiderivatives', km: 'អនុវត្តរូបមន្តព្រីមីទីវ $\\int x^n\\,dx = \\frac{x^{n+1}}{n+1}$' }, detail: { en: `Integrate each term of $f(x) = ${origTex}$.`, km: `រកព្រីមីទីវនៃតួនីមួយៗក្នុង $f(x) = ${origTex}$។` } },
      { title: { en: 'Include integration constant $C$', km: 'បន្ថែមថេរអាំងតេក្រាល $C$' }, detail: { en: `$\\int (${origTex})\\,dx = ${iTex} + C$.`, km: `$\\int (${origTex})\\,dx = ${iTex} + C$។` } },
    ],
    answer: `${iTex} + C`,
    answerLatex: `\\int (${origTex})\\,dx = ${iTex} + C`,
    latexSteps: [`\\int x^n\\,dx = \\frac{x^{n+1}}{n+1}+C`, `F(x) = ${iTex} + C`],
    graph: { type: 'function', expr: polyToJsExpr(terms), domain: [-6, 6], label: `f(x) = ${origTex}` },
    engine: 'local',
  };
}

function solveLinear(raw) {
  const cleaned = raw
    .replace(/^(?:please\s+)?(?:solve(?:\s+for\s+[a-z])?|find(?:\s+the\s+value\s+of)?\s+[a-z]?|calculate|evaluate|ចូរ)?(?:ដោះស្រាយ(?:សមីការ)?|រក(?:\s*តម្លៃ)?\s*[a-z]?)\s*[:៖]?\s*/i, '')
    .replace(/^(?:solve(?:\s+for\s+[a-z])?|find\s+[a-z])\s*[:៖]?\s*/i, '')
    .replace(/[?.។]+$/g, '')
    .trim();
  const m = cleaned.match(/^([+-]?\d*(?:\.\d+)?)\s*([a-zA-Z])\s*([+-]\s*\d+(?:\.\d+)?)?\s*=\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const a = parseCoeff(m[1]);
  const v = m[2];
  const b = m[3] ? Number(m[3].replace(/\s/g, '')) : 0;
  const c = Number(m[4]);
  if (!Number.isFinite(a) || a === 0 || !Number.isFinite(b) || !Number.isFinite(c)) return null;
  const rhs = c - b;
  const x = rhs / a;
  const xTex = Number.isInteger(rhs) && Number.isInteger(a) ? (frac(rhs, a) || formatNum(x)) : formatNum(x);
  return {
    topic: { en: 'First-degree linear equation', km: 'សមីការដឺក្រេទី១' },
    steps: [
      { title: { en: 'Isolate the variable term', km: 'ផ្តាច់តួមានអញ្ញាត' }, detail: { en: `$${a}${v} = ${c} - (${b}) = ${formatNum(rhs)}$.`, km: `$${a}${v} = ${c} - (${b}) = ${formatNum(rhs)}$។` } },
      { title: { en: 'Divide by the coefficient', km: 'ចែកនឹងមេគុណអញ្ញាត' }, detail: { en: `$${v} = \\frac{${formatNum(rhs)}}{${a}} = ${xTex}$.`, km: `$${v} = \\frac{${formatNum(rhs)}}{${a}} = ${xTex}$។` } },
    ],
    answer: `${v} = ${xTex}`,
    answerLatex: `${v} = ${xTex}`,
    latexSteps: [`${a}${v} + (${b}) = ${c}`, `${v} = ${xTex}`],
    graph: { type: 'function', expr: `${a}*x + (${b - c})`, domain: [x - 5, x + 5], label: `y = ${a}x ${b - c >= 0 ? '+' : '-'} ${Math.abs(b - c)}` },
    engine: 'local',
  };
}

function solveComplex(raw) {
  const m = raw.match(/(-?\d+(?:\.\d+)?)\s*([+-])\s*(\d*(?:\.\d+)?)\s*i\b/i);
  if (!m) return null;
  const a = Number(m[1]);
  const bAbs = m[3] === '' ? 1 : Number(m[3]);
  const b = m[2] === '-' ? -bAbs : bAbs;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const rSq = a * a + b * b;
  const r = Math.sqrt(rSq);
  const thetaDeg = round((Math.atan2(b, a) * 180) / Math.PI);
  const rTex = Number.isInteger(r) ? `${r}` : `\\sqrt{${rSq}}`;
  const powMatch = raw.match(/\)\s*\^\s*(\d+)/);
  const pow = powMatch ? Number(powMatch[1]) : null;
  if (pow && pow >= 2 && pow <= 12) {
    const rn = Math.pow(r, pow);
    const ang = pow * Math.atan2(b, a);
    const re = round(rn * Math.cos(ang), 3);
    const im = round(rn * Math.sin(ang), 3);
    const imSign = im >= 0 ? '+' : '-';
    return {
      topic: { en: 'Complex power via De Moivre theorem', km: 'ស្វ័យគុណចំនួនកុំផ្លិចតាមទ្រឹស្តីបទ De Moivre' },
      steps: [
        { title: { en: 'Compute modulus and argument', km: 'គណនាម៉ូឌុល និងអាគុយម៉ង់' }, detail: { en: `$|z| = ${rTex}$, $\\theta = ${thetaDeg}^{\\circ}$.`, km: `$|z| = ${rTex}$ និង $\\theta = ${thetaDeg}^{\\circ}$។` } },
        { title: { en: 'Apply De Moivre formula', km: 'អនុវត្តរូបមន្ត De Moivre' }, detail: { en: `$z^{${pow}} = r^{${pow}}(\\cos ${pow}\\theta + i\\sin ${pow}\\theta) \\approx ${re} ${imSign} ${Math.abs(im)}i$.`, km: `$z^{${pow}} = r^{${pow}}(\\cos ${pow}\\theta + i\\sin ${pow}\\theta) \\approx ${re} ${imSign} ${Math.abs(im)}i$។` } },
      ],
      answer: `${re} ${imSign} ${Math.abs(im)}i`,
      answerLatex: `z^{${pow}} = ${re} ${imSign} ${Math.abs(im)}i`,
      latexSteps: [`|z|=${rTex}`, `z^n = r^n(\\cos n\\theta + i\\sin n\\theta)`],
      graph: null,
      engine: 'local',
    };
  }
  return {
    topic: { en: 'Complex number modulus and trigonometric form', km: 'ម៉ូឌុល និងទម្រង់ត្រីកោណមាត្រនៃចំនួនកុំផ្លិច' },
    steps: [
      { title: { en: 'Identify real and imaginary parts', km: 'កំណត់ផ្នែកពិត និងផ្នែកនិម្មិត' }, detail: { en: `$z = ${a} ${b >= 0 ? '+' : '-'} ${Math.abs(b)}i$ gives $\\mathrm{Re}(z) = ${a}$, $\\mathrm{Im}(z) = ${b}$.`, km: `$z = ${a} ${b >= 0 ? '+' : '-'} ${Math.abs(b)}i$ មានផ្នែកពិត $${a}$ និងផ្នែកនិម្មិត $${b}$។` } },
      { title: { en: 'Compute modulus and argument', km: 'គណនាម៉ូឌុល និងអាគុយម៉ង់' }, detail: { en: `$|z| = \\sqrt{${a}^2 + (${b})^2} = ${rTex}$, $\\arg(z) \\approx ${thetaDeg}^{\\circ}$.`, km: `$|z| = \\sqrt{${a}^2 + (${b})^2} = ${rTex}$ និងមុំ $\\theta \\approx ${thetaDeg}^{\\circ}$។` } },
    ],
    answer: `|z| = ${Number.isInteger(r) ? r : round(r, 3)}, θ ≈ ${thetaDeg}°`,
    answerLatex: `|z| = ${rTex},\\quad \\theta \\approx ${thetaDeg}^{\\circ}`,
    latexSteps: [`|z|=\\sqrt{a^2+b^2}=${rTex}`],
    graph: null,
    engine: 'local',
  };
}

function solveVector3D(raw) {
  const vecs = [...raw.matchAll(/\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g)];
  if (vecs.length < 2) return null;
  const u = [Number(vecs[0][1]), Number(vecs[0][2]), Number(vecs[0][3])];
  const v = [Number(vecs[1][1]), Number(vecs[1][2]), Number(vecs[1][3])];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cx = u[1] * v[2] - u[2] * v[1];
  const cy = u[2] * v[0] - u[0] * v[2];
  const cz = u[0] * v[1] - u[1] * v[0];
  const isCross = /(cross|\bx\b|∧|ខ្វែង)/i.test(raw);
  return {
    topic: { en: '3D vector dot and cross product', km: 'ផលគុណស្កាលែ និងផលគុណវ៉ិចទ័រក្នុងលំហ' },
    steps: [
      { title: { en: 'Compute the dot product $\\vec{u}\\cdot\\vec{v}$', km: 'គណនាផលគុណស្កាលែ $\\vec{u}\\cdot\\vec{v}$' }, detail: { en: `$\\vec{u}\\cdot\\vec{v} = (${u[0]})(${v[0]}) + (${u[1]})(${v[1]}) + (${u[2]})(${v[2]}) = ${formatNum(dot)}$.`, km: `$\\vec{u}\\cdot\\vec{v} = ${formatNum(dot)}$។` } },
      { title: { en: 'Compute the cross product $\\vec{u}\\times\\vec{v}$', km: 'គណនាផលគុណវ៉ិចទ័រ $\\vec{u}\\times\\vec{v}$' }, detail: { en: `$\\vec{u}\\times\\vec{v} = (${formatNum(cx)},\\ ${formatNum(cy)},\\ ${formatNum(cz)})$.`, km: `$\\vec{u}\\times\\vec{v} = (${formatNum(cx)},\\ ${formatNum(cy)},\\ ${formatNum(cz)})$។` } },
    ],
    answer: isCross ? `(${formatNum(cx)}, ${formatNum(cy)}, ${formatNum(cz)})` : `u·v = ${formatNum(dot)}; u×v = (${formatNum(cx)}, ${formatNum(cy)}, ${formatNum(cz)})`,
    answerLatex: `\\vec{u}\\cdot\\vec{v}=${formatNum(dot)},\\quad \\vec{u}\\times\\vec{v}=(${formatNum(cx)},${formatNum(cy)},${formatNum(cz)})`,
    latexSteps: [`\\vec{u}\\cdot\\vec{v}=${formatNum(dot)}`, `\\vec{u}\\times\\vec{v}=(${formatNum(cx)},${formatNum(cy)},${formatNum(cz)})`],
    graph: null,
    engine: 'local',
  };
}

function solveGenetics(raw) {
  const nM = raw.match(/\bN\s*=?\s*([\d.]+)/i);
  const lM = raw.match(/\bL\s*=?\s*([\d.]+)\s*(?:nm|A)?/i);
  const aM = raw.match(/\bA\s*=?\s*([\d.]+)/i);
  const gM = raw.match(/\bG\s*=?\s*([\d.]+)/i);
  if (!nM && !lM && !(aM && gM)) return null;
  let N = nM ? Number(nM[1]) : null;
  let L = lM ? Number(lM[1]) : null;
  if (N && !L) L = (N / 2) * 0.34;
  else if (L && !N) N = (2 * L) / 0.34;
  const A = aM ? Number(aM[1]) : null;
  const G = gM ? Number(gM[1]) : null;
  const H = A != null && G != null ? 2 * A + 3 * G : null;
  const steps = [];
  if (N && L) {
    steps.push({ title: { en: 'Apply DNA length formula', km: 'ប្រើរូបមន្តប្រវែងម៉ូលេគុល DNA' }, detail: { en: `$L = \\frac{N}{2} \\times 0.34\\ \\text{nm}$ gives $N = ${round(N, 0)}$, $L = ${round(L, 2)}\\ \\text{nm}$.`, km: `$L = \\frac{N}{2} \\times 0.34\\ \\text{nm}$ ផ្តល់ $N = ${round(N, 0)}$ នុយក្លេអូទីត និង $L = ${round(L, 2)}\\ \\text{nm}$។` } });
  }
  if (H != null) {
    steps.push({ title: { en: 'Calculate hydrogen bonds', km: 'គណនាចំណងអ៊ីដ្រូសែនសរុប' }, detail: { en: `$H = 2A + 3G = 2(${A}) + 3(${G}) = ${H}$.`, km: `$H = 2A + 3G = 2(${A}) + 3(${G}) = ${H}$។` } });
  }
  if (!steps.length) return null;
  return {
    topic: { en: 'Molecular genetics calculation', km: 'ការគណនាម៉ូលេគុលហ្សែន DNA' },
    steps,
    answer: H != null ? `H = ${H}${L ? `; L = ${round(L, 2)} nm` : ''}` : `L = ${round(L, 2)} nm (N = ${round(N, 0)})`,
    answerLatex: H != null ? `H = ${H}${L ? `,\\quad L = ${round(L, 2)}\\ \\text{nm}` : ''}` : `L = ${round(L, 2)}\\ \\text{nm},\\quad N = ${round(N, 0)}`,
    latexSteps: ['L=\\frac{N}{2}\\times 0.34\\ \\text{nm}', 'H=2A+3G'],
    graph: null,
    engine: 'local',
  };
}

export function solveExercise(rawInput, subject = 'auto') {
  const raw = normalizeText(rawInput);
  if (!raw) throw new Error('EMPTY_PROBLEM');
  const lower = raw.toLowerCase();
  let detected = subject && subject !== 'auto' ? subject : null;
  const out = (() => {
    if (/(rlc|resonan|impedance|x_l|x_c|henry|microfarad)/i.test(lower)) {
      const rlc = solveRLC(raw);
      if (rlc) return { ...rlc, detected: 'physics' };
    }
    if (/(ph\b|ka\b|acid|titrat|equilibrium|ch3cooh|buffer|អាស៊ីត)/i.test(lower)) {
      const wa = solveWeakAcid(raw);
      if (wa) return { ...wa, detected: 'chem' };
      const sa = solveStrongAcidBase(raw);
      if (sa) return { ...sa, detected: 'chem' };
    }
    if (/(dna|rna|nucleotid|hydrogen bond|chargaff|នុយក្លេអូទីត|អ៊ីដ្រូសែន)/i.test(lower)) {
      const gen = solveGenetics(raw);
      if (gen) return { ...gen, detected: 'bio' };
    }
    if (/(deriv|diff|d\/dx|integ|antideriv|\bint\b|ដេរីវេ|អាំងតេក្រាល)/i.test(lower)) {
      const calc = solvePolynomialCalculus(raw);
      if (calc) return { ...calc, detected: 'math' };
    }
    if (/(complex|modulus|de moivre|argument|កុំផ្លិច|ម៉ូឌុល)/i.test(lower) || /\di\b/.test(lower)) {
      const comp = solveComplex(raw);
      if (comp) return { ...comp, detected: 'math' };
    }
    if (/\(\s*-?\d+[^)]*,\s*-?\d+[^)]*,\s*-?\d+\s*\)/.test(raw)) {
      const vec = solveVector3D(raw);
      if (vec) return { ...vec, detected: 'math' };
    }
    if (/(complex root|quadratic|discriminant|z\^2|x\^2|roots? of|ដឺក្រេទី២)/i.test(lower) || /[a-zA-Z]\^2\s*[+-]/.test(raw)) {
      const q = solveQuadratic(raw, 'x');
      if (q) return { ...q, detected: 'math' };
      const qz = solveQuadratic(raw.replace(/z/g, 'x'), 'x');
      if (qz) return { ...qz, detected: 'math' };
    }
    const lin = solveLinear(raw);
    if (lin) return { ...lin, detected: 'math' };
    return null;
  })();

  if (!out || !out.steps) {
    const err = new Error('NO_LOCAL_SOLVER');
    err.code = 'NO_LOCAL_SOLVER';
    throw err;
  }
  const eff = detected || out.detected || 'math';
  const graph = eff === 'math' ? out.graph || null : null;
  return {
    subject: eff,
    topic: out.topic,
    steps: out.steps,
    answer: out.answer,
    answerLatex: out.answerLatex || null,
    latexSteps: out.latexSteps || [],
    graph,
    engine: 'local',
    note: { en: 'Solved step-by-step by the built-in exact symbolic solver. Verify every step.', km: 'ដោះស្រាយជាជំហានដោយម៉ាស៊ីនគណនាជាក់លាក់ក្នុងប្រព័ន្ធ។ សូមផ្ទៀងផ្ទាត់គ្រប់ជំហាន។' },
  };
}

// ---------- Formula composer ----------
const FORMULA_LIBRARY = [
  {
    test: /p\s*v\s*=\s*n\s*r\s*t/i,
    title: { en: 'Ideal gas law', km: 'ច្បាប់ឧស្ម័នឧត្តម' },
    plain: 'PV = nRT',
    latex: 'PV = nRT',
    meaning: { en: 'The product of pressure and volume equals the amount of gas times the gas constant times absolute temperature.', km: 'ផលគុណរវាងសម្ពាធ និងមាឌ ស្មើនឹងចំនួនម៉ូលឧស្ម័ន គុណនឹងថេរឧស្ម័នសកល និងសីតុណ្ហភាពដាច់ខាត។' },
    how: 'Use absolute temperature (K). At STP, 1 mol of gas occupies 22.4 L.',
    vars: [['P', 'Pressure', 'Pa or atm'], ['V', 'Volume', 'm³ or L'], ['n', 'Amount of gas', 'mol'], ['R', 'Gas constant', '8.31 J/(mol·K)'], ['T', 'Absolute temperature', 'K']],
    source: 'Chemistry and Physics curriculum: states of matter.',
  },
  {
    test: /ph\s*=?\s*-?\s*log\s*\[?\s*h/i,
    title: { en: 'pH of a solution', km: 'pH នៃសូលុយស្យុង' },
    plain: 'pH = -log[H+]',
    latex: '\\mathrm{pH} = -\\log[\\mathrm{H^+}]',
    meaning: { en: 'pH is the negative base-ten logarithm of the hydrogen ion concentration.', km: 'pH ជាលោការីតគោលដប់អវិជ្ជមាននៃកំហាប់អ៊ីដ្រូសែន។' },
    how: 'Enter the concentration in mol/L. A lower pH means a stronger acid.',
    vars: [['[H⁺]', 'Hydrogen ion concentration', 'mol/L']],
    source: 'Chemistry curriculum: acids and bases.',
  },
  {
    test: /x\s*=.*sqrt|b\^?2\s*-\s*4ac|quadratic/i,
    title: { en: 'Quadratic formula', km: 'រូបមន្តដឺក្រេទី២' },
    plain: 'x = (-b ± √(b² - 4ac)) / 2a',
    latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
    meaning: { en: 'The roots of ax² + bx + c = 0 when a ≠ 0.', km: 'ឫសនៃ ax² + bx + c = 0 នៅពេល a ≠ 0។' },
    how: 'If Δ = b² − 4ac < 0, the roots are complex conjugates.',
    vars: [['a, b, c', 'Coefficients of the quadratic', 'number']],
    source: 'Mathematics curriculum: algebra.',
  },
  {
    test: /v\s*=\s*i\s*r|u\s*=\s*r\s*i|i\s*=\s*u\s*\/\s*r/i,
    title: { en: 'Ohm\'s law', km: 'ច្បាប់អូម' },
    plain: 'U = RI',
    latex: 'U = RI',
    meaning: { en: 'The voltage across a resistor equals the current times the resistance.', km: 'វ៉ុលឆ្លងកាត់រេស៊ីស្ទ័រ ស្មើនឹងចរន្តគុណនឹងរេស៊ីស្តង់។' },
    how: 'Use SI units: volts, amperes and ohms.',
    vars: [['U', 'Voltage', 'V'], ['R', 'Resistance', 'Ω'], ['I', 'Current', 'A']],
    source: 'Physics curriculum: electricity.',
  },
  {
    test: /e\s*k?\s*=\s*1?\s*\/?\s*2\s*m\s*v|ke\s*=\s*1\/2/i,
    title: { en: 'Kinetic energy', km: 'ថាមពលគីនេទិច' },
    plain: 'E_k = ½mv²',
    latex: 'E_k = \\tfrac{1}{2}mv^2',
    meaning: { en: 'A moving body stores energy proportional to its mass and the square of its speed.', km: 'វត្ថុដែលផ្លាស់ទីមានថាមពលសមាមាត្រនឹងម៉ាស់ និងការ៉េនៃល្បឿន។' },
    how: 'Speed must be squared; the unit is the joule (J).',
    vars: [['m', 'Mass', 'kg'], ['v', 'Speed', 'm/s']],
    source: 'Physics curriculum: mechanics and energy.',
  },
  {
    test: /v\s*=\s*f\s*(\*|x)?\s*lambda|v\s*=\s*f\s*λ/i,
    title: { en: 'Wave speed', km: 'ល្បឿនរលក' },
    plain: 'v = fλ',
    latex: 'v = f\\lambda',
    meaning: { en: 'Wave speed equals frequency times wavelength.', km: 'ល្បឿនរលកស្មើនឹងប្រេកង់គុណនឹងប្រវែងរលក។' },
    how: 'Valid for all waves in a uniform medium, including light in vacuum.',
    vars: [['v', 'Wave speed', 'm/s'], ['f', 'Frequency', 'Hz'], ['λ', 'Wavelength', 'm']],
    source: 'Physics curriculum: waves.',
  },
];

function titleCase(s) { return s.replace(/\b[a-z]/g, (c) => c.toUpperCase()); }

const GREEK_LATEX = {
  α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\varepsilon', ζ: '\\zeta', η: '\\eta',
  θ: '\\theta', ι: '\\iota', κ: '\\kappa', λ: '\\lambda', μ: '\\mu', ν: '\\nu', ξ: '\\xi',
  π: '\\pi', ρ: '\\rho', σ: '\\sigma', τ: '\\tau', υ: '\\upsilon', φ: '\\phi', χ: '\\chi', ψ: '\\psi', ω: '\\omega',
  Γ: '\\Gamma', Δ: '\\Delta', Θ: '\\Theta', Λ: '\\Lambda', Ξ: '\\Xi', Π: '\\Pi', Σ: '\\Sigma', Φ: '\\Phi', Ψ: '\\Psi', Ω: '\\Omega',
};
function greekToLatex(text) {
  return text.replace(/[\u0370-\u03FF]/g, (ch) => {
    const tex = GREEK_LATEX[ch] || ch;
    return tex.startsWith('\\') ? `${tex} ` : tex;
  });
}

export function parseFormula(rawInput) {
  const raw = normalizeText(rawInput);
  if (!raw) throw new Error('EMPTY_FORMULA');
  if (raw.length > 400) throw new Error('FORMULA_TOO_LONG');
  const hit = FORMULA_LIBRARY.find((f) => f.test.test(raw));
  if (hit) return { ...hit, test: undefined, matched: true, engine: 'local' };

  const sides = raw.split('=');
  const lhs = (sides[0] || 'LHS').trim();
  const rhs = (sides[1] || 'RHS').trim();
  const symbols = [...new Set(`${lhs} ${rhs}`.match(/[A-Za-z\u0391-\u03C9][A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁺⁻]?/g) || [])]
    .filter((s) => s.length <= 3)
    .slice(0, 8);
  const latex = greekToLatex(raw
    .replace(/\*/g, '\\cdot ')
    .replace(/sqrt\(([^)]+)\)/g, '\\sqrt{$1}'));
  const vars = (symbols.length ? symbols : ['x']).map((s) => [s, 'Identify what this symbol means in your lesson', 'unit']);
  return {
    title: { en: `Personal formula: ${titleCase(lhs.trim())} = ${rhs.trim()}`, km: `រូបមន្តផ្ទាល់ខ្លួន៖ ${lhs.trim()} = ${rhs.trim()}` },
    plain: raw,
    latex,
    meaning: { en: 'A personal formula saved from your own notes. Edit the fields to keep it accurate.', km: 'រូបមន្តផ្ទាល់ខ្លួនដែលបានរក្សាទុកពីកំណត់ត្រារបស់អ្នក។ សូមកែប្រែព័ត៌មានដើម្បីរក្សាភាពត្រឹមត្រូវ។' },
    how: 'Check every symbol against your textbook before using it in an exam.',
    vars,
    source: 'Personal notes. Not verified by the curriculum desk.',
    matched: false,
    engine: 'local',
  };
}

// ---------- Khmer essay evaluation (rubric-based local scorer) ----------
const KM_CONNECTORS = ['ដូច្នេះ', 'លើសពីនេះ', 'ទីមួយ', 'ទីពីរ', 'សរុបមក', 'ផ្ទុយទៅវិញ', 'ឧទាហរណ៍', 'ដោយសារតែ'];
const EN_CONNECTORS = ['firstly', 'moreover', 'however', 'in conclusion', 'therefore', 'for example', 'furthermore', 'in addition'];

// Khmer does not put a space between every word, so estimate words from Khmer characters too.
function wordCount(str) {
  const spaceWords = str ? str.split(/\s+/).filter(Boolean).length : 0;
  const kmChars = (str.match(/[\u1780-\u17FF]/g) || []).length;
  return kmChars > 30 ? Math.max(spaceWords, Math.round(kmChars / 5)) : spaceWords;
}

export function evaluateEssay(input, essayType = 'discussion', prompt = '') {
  const text = normalizeText(input);
  const compact = text.replace(/\s+/g, '');
  const words = wordCount(text);
  if (words < 20 && compact.length < 80) throw new Error('ESSAY_TOO_SHORT');
  const paragraphs = text.split(/\n\s*\n|\n/).map((p) => p.trim()).filter((p) => wordCount(p) > 8);
  const hasConnector = [...KM_CONNECTORS, ...EN_CONNECTORS].filter((c) => text.toLowerCase().includes(c.toLowerCase()));
  const target = 380;
  const lengthScore = Math.min(1, words / target);
  const structureScore = Math.min(1, (paragraphs.length >= 3 ? 0.6 : paragraphs.length === 2 ? 0.35 : 0.15) + Math.min(0.4, hasConnector.length * 0.1));
  const languageScore = Math.min(1, lengthScore * 0.5 + Math.min(0.5, hasConnector.length * 0.12) + 0.15);
  const contentScore = Math.min(1, lengthScore * 0.7 + (/(ឧទាហរណ៍|example|for instance|such as)/i.test(text) ? 0.3 : 0.1));
  const raw = contentScore * 35 + structureScore * 20 + languageScore * 20;
  const score = Math.max(0, Math.min(75, Math.round(raw)));
  const intro = paragraphs[0] ? Math.min(1, wordCount(paragraphs[0]) / 60) : 0;
  const conclusion = paragraphs.length >= 3 ? Math.min(1, wordCount(paragraphs[paragraphs.length - 1]) / 45) : 0;
  const breakdown = {
    introduction: Math.round(intro * 20),
    body: Math.round(Math.max(0, structureScore - 0.2) * 35),
    conclusion: Math.round(conclusion * 20),
  };
  const strengths = [];
  const improvements = [];
  if (words >= 250) strengths.push({ en: 'Your essay has enough length to develop the argument.', km: 'អត្ថបទមានប្រវែងគ្រប់គ្រាន់ដើម្បីពន្យល់គំនិត។' });
  else improvements.push({ en: `Add more developed ideas (about ${target - words} more words) to reach the exam length.`, km: `បន្ថែមគំនិតបន្ថែម (ប្រហែល ${Math.max(0, target - words)} ពាក្យ) ដើម្បីឈានដល់ប្រវែងប្រឡង។` });
  if (paragraphs.length >= 3) strengths.push({ en: 'The three-part structure (introduction, body, conclusion) is visible.', km: 'រចនាសម្ព័ន្ធបីផ្នែក (សេចក្តីផ្តើម ខ្លឹមសារ សេចក្តីសរុប) ច្បាស់លាស់។' });
  else improvements.push({ en: 'Use three clear paragraphs: introduction, body and conclusion.', km: 'ប្រើកថាខណ្ឌបីច្បាស់លាស់៖ សេចក្តីផ្តើម ខ្លឹមសារ និងសេចក្តីសរុប។' });
  if (hasConnector.length >= 2) strengths.push({ en: 'Linking words connect your ideas well.', km: 'ពាក្យភ្ជាប់គំនិតបានល្អ។' });
  else improvements.push({ en: 'Add linking words such as "ដូច្នេះ", "លើសពីនេះ", "សរុបមក".', km: 'បន្ថែមពាក្យភ្ជាប់គំនិត ដូចជា «ដូច្នេះ» «លើសពីនេះ» «សរុបមក»។' });
  if (/(ឧទាហរណ៍|example|for instance|such as)/i.test(text)) strengths.push({ en: 'You support the argument with an example.', km: 'អ្នកបានគាំទ្រគំនិតដោយឧទាហរណ៍។' });
  else improvements.push({ en: 'Include one concrete example to support your main point.', km: 'បញ្ចូលឧទាហរណ៍ជាក់ស្តែងមួយដើម្បីគាំទ្រគំនិតសំខាន់។' });
  return {
    score, max: 75, essayType, words, characters: compact.length, paragraphs: paragraphs.length, breakdown, strengths, improvements,
    engine: 'local-rubric',
    note: { en: 'Local rubric estimate. A teacher should confirm the final mark.', km: 'ការប៉ាន់ស្មានតាមលក្ខណៈវិនិច្ឆ័យក្នុងប្រព័ន្ធ។ គ្រូគួរផ្ទៀងផ្ទាត់ពិន្ទុចុងក្រោយ។' },
  };
}

// ---------- Google Gemini provider (server-side keys only) ----------
const KHMER_STYLE = 'KHMER LANGUAGE RULES: every "km" value must be written in HARD, formal, literary, academic Khmer (Grade 12 MoEYS standard). Translate the full meaning naturally, never English words one by one. Use standard Khmer scientific terms (ឧ. សមីការ, ដេរីវេ, អនុវត្តន៍ដេរីវេ, មាឌ, មុំផាស, កំហាប់). Never copy English sentence structure word for word.';

function providerPrompt(task, payload) {
  const head = `Task: ${task}. ${KHMER_STYLE} Reply with valid JSON only. Every text field is {"en":"…","km":"…"}. KATEX RULE (mandatory): Wrap every mathematical formula, equation, number with units, variable, and numerical result inside inline KaTeX \`$...$\` in all "en" and "km" strings.\nInput JSON: ${JSON.stringify(payload)}`;
  if (task === 'solve_exercise') {
    return `${head}\nReturn: {"subject":"math|physics|chem|bio|khmer|english","topic":{"en":"…","km":"…"},"steps":[{"title":{"en":"…","km":"…"},"detail":{"en":"…","km":"…"}}],"answer":"final answer in plain text","answerLatex":"LaTeX or null","latexSteps":["LaTeX"],"graph":null,"note":{"en":"Solved step-by-step using Gemini 3.8 Flash (Medium). Verify intermediate arithmetic.","km":"ដោះស្រាយជាជំហានដោយ Gemini 3.8 Flash (កម្រិតមធ្យម)។ សូមផ្ទៀងផ្ទាត់ការគណនាឡើងវិញ។"}}. For a function graph use {"type":"function","expr":"… in x","domain":[a,b],"label":"…"}, otherwise null. Give 3-6 clear, rigorous Grade 12 BACII steps with all numbers/math inside \`$...$\`.`;
  }
  if (task === 'parse_formula') {
    return `${head}\nReturn: {"title":{"en":"…","km":"…"},"plain":"plain formula text keeping Greek letters like λ","latex":"LaTeX with \\lambda, \\pi, \\Delta as needed","meaning":{"en":"…","km":"…"},"how":{"en":"one short usage note with inline $...$ for math","km":"កំណត់សម្គាល់ការប្រើប្រាស់សង្ខេប ជាមួយ $...$"},"vars":[["symbol","meaning","unit"]],"source":"General curriculum reference"}.`;
  }
  if (task === 'evaluate_essay') {
    return `${head}\nEvaluate this Cambodian Grade 12 Khmer Literature essay out of 75 marks (Introduction /20, Body /35, Conclusion /20). Return: {"score":number,"max":75,"breakdown":{"introduction":number,"body":number,"conclusion":number},"strengths":[{"en":"…","km":"…"}],"improvements":[{"en":"…","km":"…"}],"note":{"en":"Evaluated by Gemini 3.8 Flash (Medium) against Grade 12 rubric.","km":"វាយតម្លៃដោយ Gemini 3.8 Flash (កម្រិតមធ្យម) តាមលក្ខណៈវិនិច្ឆ័យថ្នាក់ទី១២។"}}.`;
  }
  return head;
}

export async function tryProvider(task, payload) {
  const result = await generateGemini(providerPrompt(task, payload), {
    json: true,
    thinkingLevel: 'medium',
    attemptTimeoutMs: 26000,
    lastTimeoutMs: 32000,
    overallMs: 55000,
    maxOutputTokens: 4096,
  });
  if (!result) return null;
  const cleaned = repairJson(result.text);
  if (!cleaned) return null;
  return { ...cleaned, engine: 'gemini', engineLabel: result.label || modelLabel(result.model, 'medium'), model: result.model };
}

export function repairJson(text) {
  if (typeof text !== 'string') return null;
  let s = text.trim();
  s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = s.indexOf('{'), end = s.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  s = s.slice(start, end + 1);
  s = s.replace(/\\'/g, "'").replace(/,\s*([}\]])/g, '$1');
  try { return JSON.parse(s); } catch {
    try { return JSON.parse(s.replace(/\n/g, '\\n')); } catch { return null; }
  }
}

export function sanitizeDeep(value, depth = 0) {
  if (depth > 8) return null;
  if (typeof value === 'string') return normalizeText(value);
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 60).map((v) => sanitizeDeep(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 80)) out[k] = sanitizeDeep(v, depth + 1);
    return out;
  }
  return null;
}
