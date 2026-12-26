// AI exam generation. Sends the full selected lesson content to Gemini 3.8 Flash
// (Medium), with automatic fallback to 3.7 Flash (Medium), and requests a paper
// in the exact rotating MoEYS style, in formal academic Hard-Khmer and English,
// with all numbers, variables, and equations typeset in KaTeX ($...$).
import { LESSONS, subjectById } from '../src/lib/curriculum.js';
import { generateGemini, parseJsonLoose, modelLabel } from './gemini.mjs';

const KHMER_STYLE = 'KHMER LANGUAGE RULES (mandatory): Every "km" field must be written in HARD, formal, literary, academic Khmer at Grade 12 BACII standard. Translate the complete mathematical or scientific meaning naturally, never English words one by one. Use authentic Khmer syntax, complete formal clauses, standard MoEYS Khmer terminology (for example: សមីការ, ដេរីវេ, អនុវត្តន៍ដេរីវេ, អាំងតេក្រាល, អាំប៉េដង់, កំហាប់អ៊ីយ៉ុងអ៊ីដ្រូសែន, ម៉ូលេគុល, មាឌ, មុំផាស, អាំងទែផេរ៉ង់), and Khmer punctuation (។ ៖ « »). Never leave English function words or English sentence structure inside Khmer text. BAD (soft literal Khmer): «គណនា តម្លៃ នៃ x ដោយ ការ ប្រើ រូបមន្ត» — NEVER write like this. GOOD (hard academic Khmer): «ចូរអនុវត្តរូបមន្តស្តង់ដារ ដើម្បីគណនាតម្លៃនៃ $x$ ព្រមទាំងបញ្ជាក់ហេតុផលនៃជំហានដោះស្រាយនីមួយៗឱ្យបានក្បោះក្បាយ។»';
const BILINGUAL = 'Every text field except "difficulty", "formula" and "plain" must be an object {"en": "English text", "km": "អក្សរខ្មែរ"}. The "km" text must be complete formal academic Khmer in its own right. KATEX RULE (mandatory): Wrap every mathematical expression, equation, variable, formula, calculation step, and numerical quantity with units in inline KaTeX `$...$` inside both "en" and "km" (for example `$z = 3 + 4i$`, `$R = 40\\,\\Omega$`, `$\\mathrm{pH} = 2.87$`, `$125\\ \\text{pts}$`). Put raw LaTeX (without `$` delimiters) inside "formula". Reply with valid JSON only.';
const KHMER_RE = /[\u1780-\u17FF]/;
const LATIN_STOP = /\b(the|and|of|to|for|with|from|this|that|these|those|find|show|explain|calculate|what|which|where|when|is|are|was|were|be|by|in|on|at|as|or|not|if|then|solve|value|step|answer|question|each|using|given)\b/i;

export function isHardKhmer(km, en = '') {
  const k = String(km || '').trim();
  const e = String(en || '').trim();
  if (!KHMER_RE.test(k)) return false;
  if (e && k.toLowerCase() === e.toLowerCase()) return false;
  if (/(?:[A-Za-z][A-Za-z'-]{1,}\s+){3,}[A-Za-z][A-Za-z'-]{1,}/.test(k)) return false;
  if (LATIN_STOP.test(k.replace(/\\[A-Za-z]+/g, ' '))) return false;
  const khmerChars = (k.match(/[\u1780-\u17FF]/g) || []).length;
  const latinLetters = k.replace(/\$[^$]+\$/g, ' ').replace(/[^A-Za-z]/g, '').length;
  if (latinLetters > khmerChars) return false;
  if (e.length >= 24 && k.length < e.length * 0.35) return false;
  return true;
}

export function lessonDigest(subject, lessonIds) {
  let lessons = LESSONS.filter((l) => l.subject === subject);
  if (Array.isArray(lessonIds) && lessonIds.length) {
    const set = new Set(lessonIds);
    const picked = lessons.filter((l) => set.has(l.id));
    if (picked.length) lessons = picked;
  }
  return lessons.map((l) => ({
    id: l.id,
    title: l.title,
    chapter: l.chapter,
    summary: l.summary,
    tips: l.tips,
    strategy: l.strategy,
    sources: l.sources,
    errata: l.errata,
    formulas: l.formulas.map((f) => ({
      title: f.title,
      latex: f.expr || '',
      plain: f.plain,
      meaning: f.meaning,
      how: f.how,
      vars: f.vars,
      tiers: f.tiers.map((t) => ({ tier: t.tier, q: t.q, a: t.a })),
      source: f.source,
      errata: f.errata,
    })),
  }));
}

function subjectStructureRule(subject, essayType) {
  if (subject === 'math') {
    return 'Exact MoEYS Math structure: 1 section containing EXACTLY 8 multi-stage exercises (2 easy, 3 medium, 3 hard), totaling EXACTLY 125 points in 140 minutes. Include "graphItem": true on exercises 6 and 8 (function/curve analysis).';
  }
  if (['physics', 'chem', 'bio'].includes(subject)) {
    return 'Exact MoEYS Science structure: 1 section containing EXACTLY 5 connected multi-stage exercises (3 to 5 stages each), totaling EXACTLY 75 points.';
  }
  if (subject === 'english') {
    return 'Exact MoEYS English structure (50 points total): Section A ("Section A: Double-stage questions (20 points)") has 3 exercises, each with 2 stages (A scored 7, 7, 6; B unmarked grammar rule verification with points: 0, noMark: true). Section B ("Section B: Multi-stage exercises (30 points)") has 3 exercises, each with stage (A) worth 8 pts and stage (B) worth 2 pts.';
  }
  if (subject === 'khmer') {
    return `Exact MoEYS Khmer Literature structure (75 points, 80 minutes): 1 formal ${essayType} essay topic (Introduction 20 + Body 35 + Conclusion 20).`;
  }
  return '';
}

export async function generatePaperAI(item, style, { seed = 1 } = {}) {
  const subject = item.subject;
  const s = subjectById(subject);
  if (!s) return null;
  const lessons = lessonDigest(subject, item.lessons);
  if (!lessons.length) return null;
  const digest = JSON.stringify(lessons);
  const isKhmer = subject === 'khmer';
  const isEnglish = subject === 'english';
  const essayType = item.essayType === 'explanatory' ? 'explanatory' : 'discussion';

  const lessonIds = lessons.map((l) => l.id);
  const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const shape = isKhmer
    ? `Return: {"title":{"en":"...","km":"..."},"coverage":["lesson-id",...],"essay":{"prompt":{"en":"...","km":"..."}},"sections":[]}. The essay prompt is one ${essayType} task about the selected Khmer literature lessons.`
    : `Return: {"title":{"en":"...","km":"..."},"coverage":["lesson-id",...],"sections":[{"title":{"en":"...","km":"..."},"exercises":[{"title":{"en":"...","km":"..."},"difficulty":"easy|medium|hard","formula":"LaTeX optional","plain":"plain text optional","graphItem":false,"stages":[{"label":"(a)","prompt":{"en":"...","km":"..."},"points":5,"answer":{"en":"...","km":"..."}}]}]}]}.`;

  const prompt = [
    `You are a senior Cambodian national exam (BACII) paper setter. Create a complete, original mock examination in the exam style "${style.name.en}" for the subject "${s.name.en}" (${subject}).`,
    `Style instructions: ${style.brief} (${style.kmBrief})`,
    `The whole paper must unmistakably follow this style. If an exercise or stage could sit in an ordinary paper, rewrite it so the style is obvious from the question itself, not only from the title.`,
    `Paper structure: ${shape}`,
    subjectStructureRule(subject, essayType),
    `Selected lessons: ${lessons.length} lesson(s) — ${lessonIds.join(', ')}. Cover every selected lesson carefully using its chapter, summary, tips, strategy, formulas, variables, and tiers. List every used lesson id in "coverage". Never repeat a question or number pattern.`,
    `Total points: ${s.exam.points}. Time: ${s.exam.minutes} minutes. Points across all marked stages must add up to exactly ${s.exam.points}.`,
    `Originality: fresh request (seed ${seed}, request id ${nonce}). Invent new numbers, contexts, and wording.`,
    isEnglish
      ? 'For English, write crisp academic questions in English and formal Khmer translations in "km".'
      : 'Mathematics and science prompts: provide exact LaTeX in "formula" and complete worked answers with KaTeX `$...$` in both languages.',
    isKhmer ? 'The Khmer essay prompt must be a formal literary Khmer topic (ប្រធានបទអត្ថបទតែងសេចក្តី) using high academic register.' : '',
    KHMER_STYLE,
    BILINGUAL,
    `Selected lessons (full content): ${digest}`,
  ].filter(Boolean).join('\n\n');

  // Use Gemini 3.8 Flash (Medium thinking), falling back cleanly to 3.7 Flash (Medium)
  const result = await generateGemini(prompt, {
    json: true,
    thinkingLevel: 'medium',
    attemptTimeoutMs: 32000,
    lastTimeoutMs: 36000,
    overallMs: 65000,
    maxOutputTokens: 8192,
    seed: Number.isInteger(seed) ? seed : undefined,
  });
  if (!result) return null;
  const raw = parseJsonLoose(result.text);
  if (!raw) return null;
  const paper = normalizePaper(raw, item, style);
  if (!paper) return null;
  return {
    paper,
    engine: `gemini:${result.model}`,
    engineLabel: result.label || modelLabel(result.model, 'medium'),
    model: result.model,
  };
}

function pair(value, requireKhmer = true, issues = null) {
  const fail = (soft = false) => { if (soft && issues) issues.soft += 1; return null; };
  if (value == null) return fail();
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return fail();
    return fail(requireKhmer && !KHMER_RE.test(text));
  }
  if (typeof value === 'object') {
    const en = typeof value.en === 'string' ? value.en.trim() : '';
    const km = typeof value.km === 'string' ? value.km.trim() : '';
    if (!en || !km) return fail();
    if (requireKhmer && !isHardKhmer(km, en)) return fail(true);
    return { en, km };
  }
  return fail();
}

function normalizePoints(stages, total) {
  const marked = stages.filter((st) => !st.noMark);
  if (!marked.length) return stages;
  const sum = marked.reduce((n, st) => n + (Number(st.points) > 0 ? Number(st.points) : 1), 0);
  let assigned = 0;
  marked.forEach((st, i) => {
    if (i === marked.length - 1) st.points = Math.max(1, total - assigned);
    else {
      const p = Math.max(1, Math.round((Number(st.points) > 0 ? Number(st.points) : 1) / sum * total));
      st.points = p;
      assigned += p;
    }
  });
  return stages;
}

export function normalizePaper(raw, item, style) {
  const subject = item.subject;
  const s = subjectById(subject);
  if (!raw || typeof raw !== 'object' || !s) return null;
  const issues = { soft: 0 };
  const title = pair(raw.title, true, issues) || { ...s.name };

  if (subject === 'khmer') {
    const essayPrompt = pair(raw.essay?.prompt || raw.essay?.topic || raw.prompt, true, issues);
    if (!essayPrompt || issues.soft > 0) return null;
    return {
      subject,
      title: s.name,
      points: s.exam.points,
      minutes: s.exam.minutes,
      essay: {
        type: item.essayType === 'explanatory' ? 'explanatory' : 'discussion',
        prompt: essayPrompt,
        points: s.exam.points,
        minutes: s.exam.minutes,
      },
      sections: [],
      paperTitle: title,
      style: { id: style.id, name: style.name },
    };
  }

  if (!Array.isArray(raw.sections) || !raw.sections.length) return null;
  const sections = [];
  let markedStages = 0;
  let exerciseCount = 0;
  for (const sec of raw.sections.slice(0, 6)) {
    if (!sec || !Array.isArray(sec.exercises)) continue;
    const exercises = [];
    for (const ex of sec.exercises.slice(0, 10)) {
      if (!ex || !Array.isArray(ex.stages) || !ex.stages.length) continue;
      const exTitle = pair(ex.title, true, issues);
      if (!exTitle) continue;
      const stages = [];
      for (const st of ex.stages.slice(0, 8)) {
        if (!st) continue;
        const prompt = pair(st.prompt, true, issues);
        if (!prompt) continue;
        const answer = pair(st.answer, true, issues) || { en: 'See marking scheme.', km: 'សូមពិនិត្យតារាងអត្រាកំណែពិន្ទុ។' };
        const noMark = st.noMark === true || Number(st.points) === 0;
        stages.push({
          label: String(st.label || `(${String.fromCharCode(97 + stages.length)})`).slice(0, 6),
          prompt,
          answer,
          points: noMark ? 0 : Math.max(1, Math.round(Number(st.points) || 1)),
          ...(noMark ? { noMark: true } : {}),
        });
      }
      if (!stages.length) continue;
      markedStages += stages.filter((st) => !st.noMark).length;
      exerciseCount += 1;
      exercises.push({
        n: 0,
        title: exTitle,
        formula: typeof ex.formula === 'string' ? ex.formula.slice(0, 200) : '',
        plain: typeof ex.plain === 'string' ? ex.plain.slice(0, 200) : '',
        difficulty: ['easy', 'medium', 'hard'].includes(ex.difficulty) ? ex.difficulty : 'medium',
        stages,
        ...(ex.graphItem ? { graphItem: true } : {}),
      });
    }
    if (exercises.length) {
      const secTitle = pair(sec.title, true, issues) || { en: 'Written exercises', km: 'វិញ្ញាសាសរសេរ' };
      sections.push({ title: secTitle, exercises });
    }
  }
  if (issues.soft > 0) return null;
  if (!sections.length || markedStages < 4 || exerciseCount < 2) return null;
  let n = 0;
  const allStages = [];
  for (const sec of sections) {
    for (const ex of sec.exercises) {
      ex.n = ++n;
      allStages.push(...ex.stages);
    }
  }
  normalizePoints(allStages, s.exam.points);
  return {
    subject,
    title: s.name,
    points: s.exam.points,
    minutes: s.exam.minutes,
    sections,
    paperTitle: title,
    style: { id: style.id, name: style.name },
  };
}
