// AI exam generation. Sends the full selected lesson content to Gemini and
// asks for a paper in the requested style, in English and formal academic
// Khmer. Falls back to the local builder when the model is unavailable or the
// JSON fails validation.
import { LESSONS, subjectById } from '../src/lib/curriculum.js';
import { generateGemini, parseJsonLoose, modelLabel } from './gemini.mjs';

const KHMER_STYLE = 'KHMER LANGUAGE RULES (mandatory): Every "km" field must be written in HARD, formal, literary, academic Khmer at Grade 12 level. Translate the meaning of the mathematics or science, never the English words one by one. Use natural Khmer sentence order, complete clauses, correct Khmer technical terms (for example សមីការ, ដេរីវេ, អាំងតេក្រាល, អាំប៉េដង់, ប្រេះអ៉ីដ្រូសែន, ម៉ូលេគុល), and proper Khmer punctuation (។ ៖ « »). Do not transliterate English. Do not leave English words, English phrases or English word order inside Khmer sentences. Do not copy the English structure. The Khmer must read as if it were written originally by a Khmer literature and mathematics teacher for the national exam, so a student who knows no English understands every sentence completely. BAD (soft, word-by-word): «គណនា តម្លៃ នៃ x ដោយ ការ ប្រើ រូបមន្ត» — never write like this. GOOD (hard, natural academic Khmer): «ចូរប្រើរូបមន្តដែលបានរៀន ដើម្បីគណនាតម្លៃនៃ x ហើយបញ្ជាក់ហេតុផលនៃជំហាននីមួយៗឱ្យបានច្បាស់លាស់។»';
const BILINGUAL = 'Every text field except "difficulty", "formula" and "plain" must be an object {"en": "English text", "km": "អក្សរខ្មែរ"}. The "km" text is a complete translation in its own right, not a gloss of the English. Math must use standard LaTeX inside "formula". Reply with JSON only.';
const KHMER_RE = /[\u1780-\u17FF]/;
const LATIN_STOP = /\b(the|and|of|to|for|with|from|this|that|these|those|find|show|explain|calculate|what|which|where|when|is|are|was|were|be|by|in|on|at|as|or|not|if|then|solve|value|step|answer|question|each|using|given)\b/i;

// Guard against soft, word-by-word Khmer or English leaking into a "km"
// field. A Khmer text must carry Khmer script, stay in Khmer, not repeat the
// English verbatim, not contain an English function word or a run of four or
// more Latin words, and not be a stub shorter than a real translation.
export function isHardKhmer(km, en = '') {
  const k = String(km || '').trim();
  const e = String(en || '').trim();
  if (!KHMER_RE.test(k)) return false;
  if (e && k.toLowerCase() === e.toLowerCase()) return false;
  if (/(?:[A-Za-z][A-Za-z'-]{1,}\s+){3,}[A-Za-z][A-Za-z'-]{1,}/.test(k)) return false;
  if (LATIN_STOP.test(k.replace(/\\[A-Za-z]+/g, ' '))) return false;
  const khmerChars = (k.match(/[\u1780-\u17FF]/g) || []).length;
  const latinLetters = k.replace(/[^A-Za-z]/g, '').length;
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
  // Every field of every selected lesson goes to the model: chapter, summary,
  // tips, strategy, sources, errata and each formula with its LaTeX, plain
  // form, meaning, how-to, variables, practice tiers, source and errata.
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

function subjectShape(subject) {
  if (subject === 'math') return '8 multi-stage exercises (about 25 stages) covering the selected lessons; a function/graph stage is welcome.';
  if (['physics', 'chem', 'bio'].includes(subject)) return '5 connected multi-stage exercises (about 19 stages) covering the selected lessons.';
  if (subject === 'english') return '6 grammar/writing questions in 2 sections, 12 stages total, at least one stage with 0 points marked "noMark": true for a rule explanation.';
  return 'one essay question only.';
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
    : `Return: {"title":{"en":"...","km":"..."},"coverage":["lesson-id",...],"sections":[{"title":{"en":"...","km":"..."},"exercises":[{"title":{"en":"...","km":"..."},"difficulty":"easy|medium|hard","formula":"LaTeX optional","plain":"plain text optional","stages":[{"label":"(a)","prompt":{"en":"...","km":"..."},"points":5,"answer":{"en":"...","km":"..."}}]}]}]}.`;

  const prompt = [
    `You are a senior Cambodian national exam (BACII) paper setter. Create a complete, original mock examination in the exam style "${style.name.en}" for the subject "${s.name.en}" (${subject}).`,
    `Style instructions: ${style.brief} (${style.kmBrief})`,
    `The whole paper must unmistakably follow this style. If an exercise or stage could sit in an ordinary paper, rewrite it so the style is obvious from the question itself, not only from the title.`,
    `Paper structure: ${shape}`,
    `Selected lessons: ${lessons.length} lesson(s) — ${lessonIds.join(', ')}. The paper must cover the selected lessons below AS A WHOLE: scan every lesson, its chapter, summary, tips, strategy, sources, errata, and each formula with its LaTeX, plain form, meaning, how-to, variables, practice tiers, source and errata. Every selected lesson must be used by at least one exercise or stage, and "coverage" must list every lesson id you actually used. Never repeat the same question, wording or number pattern twice.`,
    `Total points: ${s.exam.points}. Time: ${s.exam.minutes} minutes. Points across all marked stages must add up to exactly ${s.exam.points}.`,
    `Originality: this is a fresh, never-repeated request (seed ${seed}, request id ${nonce}). Invent new exercises, new numbers, new contexts and new wording; do not reuse any earlier paper.`,
    isEnglish
      ? 'For English, write questions in clear English and give the Khmer translations of instructions and answers in formal Khmer.'
      : 'Mathematics and science prompts: write the question and answer with correct LaTeX in the formula field and clear worked answers in both languages.',
    isKhmer ? 'The Khmer essay prompt must be a hard, literary Khmer topic (សំណុំប្រធានអត្ថបទ) using formal academic register.' : '',
    KHMER_STYLE,
    BILINGUAL,
    `Selected lessons (full content): ${digest}`,
  ].filter(Boolean).join('\n\n');

  const result = await generateGemini(prompt, {
    json: true,
    thinkingLevel: 'medium',
    attemptTimeoutMs: 8000,
    lastTimeoutMs: 40000,
    overallMs: 55000,
    maxOutputTokens: 8192,
    temperature: 1.0,
  });
  if (!result) return null;
  const raw = parseJsonLoose(result.text);
  if (!raw) return null;
  const paper = normalizePaper(raw, item, style);
  if (!paper) return null;
  return {
    paper,
    engine: `gemini:${result.model}`,
    engineLabel: result.label || modelLabel(result.model),
    model: result.model,
  };
}

// Returns an {en, km} pair or null. Whenever a "km" text is present but fails
// the hard-Khmer guard, `issues.soft` is raised so normalizePaper can reject
// the whole AI paper instead of silently dropping stages.
function pair(value, requireKhmer = true, issues = null) {
  const fail = (soft = false) => { if (soft && issues) issues.soft += 1; return null; };
  if (value == null) return fail();
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return fail();
    // A bare string is not a bilingual pair; never mirror English into "km".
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
        const answer = pair(st.answer, true, issues) || { en: 'See marking notes.', km: 'សូមមើលកំណត់សម្គាល់ពិន្ទុ។' };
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
      const secTitle = pair(sec.title, true, issues) || { en: 'Written exercises', km: 'លំហាត់សរសេរ' };
      sections.push({ title: secTitle, exercises });
    }
  }
  // Strict hard-Khmer rule: one soft, word-by-word or English-leaking Khmer
  // text rejects the whole AI paper, so the caller falls back to the local
  // builder instead of showing a mixed-quality paper.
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
