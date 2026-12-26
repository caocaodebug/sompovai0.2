// Builds written MoEYS-format mock papers from the curriculum seed pack.
// Used only on the server side (imported by server/api.mjs).
import { LESSONS, subjectById } from './curriculum.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFormulas(subject, lessonIds, rand) {
  let lessons = LESSONS.filter((l) => l.subject === subject);
  if (Array.isArray(lessonIds) && lessonIds.length) {
    const set = new Set(lessonIds);
    const filtered = lessons.filter((l) => set.has(l.id));
    if (filtered.length) lessons = filtered;
  }
  const formulas = lessons.flatMap((l) => l.formulas.map((f) => ({ ...f, lessonTitle: l.title, lessonId: l.id })));
  return formulas.length ? formulas : [{ id: 'fallback', title: { en: 'Core skills', km: 'ជំនាញមូលដ្ឋាន' }, plain: '', expr: '', tiers: [], lessonTitle: { en: '', km: '' } }];
}

const STAGE_LABELS = ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'];

function makeStages(formula, tier, state, count, totalPoints) {
  const t = formula.tiers.find((x) => x.tier === tier) || formula.tiers[0];
  const base = totalPoints / count;
  const stages = [];
  for (let i = 0; i < count; i++) {
    const pts = i === count - 1 ? totalPoints - Math.round(base) * (count - 1) : Math.round(base);
    const prompt = i === 0
      ? (t ? t.q : 'Apply the result above.')
      : i === 1
        ? `Show each step clearly for the previous result. State the rule you used.`
        : i === 2
          ? `Check your answer and explain why it is valid. Give units or exact form where needed.`
          : `Extend the result: state one exam-level condition where this method fails, and justify it.`;
    stages.push({ label: STAGE_LABELS[i] || `(${i + 1})`, prompt, points: Math.max(1, pts), answer: i === 0 ? (t ? t.a : 'Answer key in the marking scheme.') : 'See stage 1 result and marking notes.' });
  }
  return stages;
}

function distribute(total, parts) {
  const base = Math.floor(total / parts);
  const rem = total - base * parts;
  const out = Array(parts).fill(base);
  for (let i = parts - rem; i < parts; i++) out[i] += 1;
  return out;
}

function buildExercises(subject, lessonIds, spec, rand) {
  // spec: array of {tier, stages, exercises}
  const pool = pickFormulas(subject, lessonIds, rand);
  const exercises = [];
  let n = 0;
  const weights = spec.flatMap((s) => Array(s.exercises).fill({ tier: s.tier, stages: s.stages }));
  // points: per subject totals handled in caller through a proportional split
  return { weights, pool, exercises, next: () => ++n };
}

function mathPaper(lessonIds, rand) {
  const pool = pickFormulas('math', lessonIds, rand);
  const shuffled = [...pool].sort(() => rand() - 0.5);
  const plan = [
    ...Array(2).fill({ tier: 1, stages: 2 }),
    ...Array(3).fill({ tier: 2, stages: 3 }),
    ...Array(3).fill({ tier: 3, stages: 4 }),
  ];
  const totalStages = plan.reduce((s, p) => s + p.stages, 0);
  const points = distribute(125, totalStages);
  let pi = 0;
  const exercises = plan.map((p, idx) => {
    const f = shuffled[idx % shuffled.length];
    const stages = makeStages(f, p.tier, `Exercise ${idx + 1}`, p.stages, 0).map((st) => ({ ...st, points: points[pi++] }));
    return {
      n: idx + 1,
      title: { en: `${f.lessonTitle?.en || 'Mathematics'}: ${f.title.en}`, km: `${f.lessonTitle?.km || 'គណិតវិទ្យា'}៖ ${f.title.km}` },
      formula: f.expr, plain: f.plain, difficulty: p.tier === 1 ? 'easy' : p.tier === 2 ? 'medium' : 'hard',
      stages,
      graphItem: idx === 5 || idx === 7,
    };
  });
  return { sections: [{ title: { en: 'Eight multi-stage exercises', km: 'លំហាត់ច្រើនដំណាក់កាល ចំនួនប្រាំបី' }, exercises }] };
}

function sciencePaper(subject, lessonIds, rand) {
  const pool = pickFormulas(subject, lessonIds, rand);
  const shuffled = [...pool].sort(() => rand() - 0.5);
  const plan = [{ tier: 1, stages: 3 }, { tier: 2, stages: 3 }, { tier: 2, stages: 4 }, { tier: 3, stages: 4 }, { tier: 3, stages: 5 }];
  const totalStages = plan.reduce((s, p) => s + p.stages, 0);
  const points = distribute(75, totalStages);
  let pi = 0;
  const exercises = plan.map((p, idx) => {
    const f = shuffled[idx % shuffled.length];
    const stages = makeStages(f, p.tier, `Exercise ${idx + 1}`, p.stages, 0).map((st) => ({ ...st, points: points[pi++] }));
    return { n: idx + 1, title: { en: f.title.en, km: f.title.km }, formula: f.expr, plain: f.plain, difficulty: p.tier === 1 ? 'easy' : p.tier === 2 ? 'medium' : 'hard', stages };
  });
  return { sections: [{ title: { en: 'Five connected multi-stage exercises', km: 'លំហាត់ភ្ជាប់ច្រើនដំណាក់កាល ចំនួនប្រាំ' }, exercises }] };
}

function englishPaper(rand) {
  const qa = [
    ['Choose the correct tense: She ___ (study) here since 2022.', 'has studied', 'Correct tense of a “since” clause uses present perfect.'],
    ['Rewrite in the passive: “They built the bridge in 2010.”', 'The bridge was built in 2010.', 'Past simple passive: was/were + past participle.'],
    ['Report this: He said, “I will come tomorrow.”', 'He said that he would come the next day.', 'Will → would; tomorrow → the next day.'],
  ];
  const multi = [
    ['Combine into a conditional (type 2): “I do not have time, so I cannot travel.”', 'If I had time, I could travel / I would travel.', 'Type 2: If + past simple, would + base verb.'],
    ['Transform using “so ... that”: “The box is very heavy. I cannot lift it.”', 'The box is so heavy that I cannot lift it.', 'Use “so + adjective + that + clause”.'],
    ['Rewrite in reported speech: “Where do you live?” she asked me.', 'She asked me where I lived.', 'Reported wh-question: statement order, tense backshift.'],
  ];
  const first = qa.map((q, i) => ({ n: i + 1, title: { en: `Double-stage question ${i + 1}`, km: `សំណួរពីរដំណាក់កាលទី ${i + 1}` }, stages: [{ label: `(A)`, prompt: q[0], points: [7, 7, 6][i], answer: q[1] }, { label: `(B)`, prompt: 'Explain the grammar rule you used in one sentence.', points: 0, answer: q[2], noMark: true }] }));
  // 20 points across three double-stage questions: 7 + 7 + 6
  const second = multi.map((q, i) => ({ n: i + 4, title: { en: `Multi-stage exercise ${i + 1}`, km: `លំហាត់ច្រើនដំណាក់កាលទី ${i + 1}` }, stages: [{ label: '(A)', prompt: q[0], points: 8, answer: q[1] }, { label: '(B)', prompt: 'Explain the rule you applied.', points: 2, answer: q[2] }] }));
  return { sections: [{ title: { en: 'Section A: Double-stage questions (20 points)', km: 'ផ្នែក A៖ សំណួរពីរដំណាក់កាល (20 ពិន្ទុ)' }, exercises: first }, { title: { en: 'Section B: Multi-stage exercises (30 points)', km: 'ផ្នែក B៖ លំហាត់ច្រើនដំណាក់កាល (30 ពិន្ទុ)' }, exercises: second }] };
}

function khmerPaper(essayType) {
  const prompt = essayType === 'explanatory'
    ? { en: 'Write an explanatory essay on a topic from the Khmer Literature curriculum assigned by your teacher. Explain the causes and effects in a clear step-by-step structure.', km: 'សរសេរអត្ថបទពន្យល់លើប្រធានមួយក្នុងកម្មវិធីអក្សរសាស្ត្រខ្មែរដែលគ្រូផ្តល់ឱ្យ។ ពន្យល់មូលហេតុ និងផលប៉ះពាល់តាមលំដាប់ច្បាស់លាស់។' }
    : { en: 'Write a discussion essay on a topic from the Khmer Literature curriculum assigned by your teacher. Present at least two sides of the argument with examples from the core works.', km: 'សរសេរអត្ថបទពិភាក្សាលើប្រធានមួយក្នុងកម្មវិធីអក្សរសាស្ត្រខ្មែរដែលគ្រូផ្តល់ឱ្យ។ បង្ហាញយោបល់យ៉ាងតិចពីរផ្នែក ជាមួយឧទាហរណ៍ពីស្នាដៃសំខាន់ៗ។' };
  return {
    essay: { type: essayType, prompt, points: 75, minutes: 80 },
    sections: [],
  };
}

export function buildPaper(queue, seed = 1) {
  const rand = rng(seed * 7919 + 17);
  return queue.map((item) => {
    const subjectId = item.subject;
    const s = subjectById(subjectId);
    if (!s) throw new Error('BAD_SUBJECT');
    const lessonIds = Array.isArray(item.lessons) ? item.lessons.filter((id) => typeof id === 'string').slice(0, 12) : [];
    let body;
    if (subjectId === 'math') body = mathPaper(lessonIds, rand);
    else if (['physics', 'chem', 'bio'].includes(subjectId)) body = sciencePaper(subjectId, lessonIds, rand);
    else if (subjectId === 'khmer') body = khmerPaper(item.essayType === 'explanatory' ? 'explanatory' : 'discussion');
    else body = englishPaper(rand);
    return {
      subject: subjectId,
      title: s.name,
      points: s.exam.points,
      minutes: s.exam.minutes,
      ...body,
    };
  });
}
