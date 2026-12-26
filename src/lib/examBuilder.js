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
      ? (t ? t.q : { en: 'Apply the formula above to solve the stated problem.', km: 'ចូរអនុវត្តរូបមន្តខាងលើដើម្បីដោះស្រាយលំហាត់នេះ។' })
      : i === 1
        ? { en: 'Show every algebraic or physical derivation step clearly for the previous result and state the governing rule.', km: 'ចូរបង្ហាញជំហានគណនានីមួយៗឱ្យបានក្បោះក្បាយសម្រាប់លទ្ធផលខាងលើ ព្រមទាំងបញ្ជាក់វិធានឬទ្រឹស្តីបទដែលបានប្រើប្រាស់។' }
        : i === 2
          ? { en: 'Verify the solution, justify its mathematical or physical validity, and state exact form or SI units.', km: 'ចូរផ្ទៀងផ្ទាត់ចម្លើយរបស់អ្នក ពន្យល់ពីភាពត្រឹមត្រូវតាមលក្ខខណ្ឌកំណត់ និងបញ្ជាក់ទម្រង់ជាក់លាក់ ឬខ្នាតអន្តរជាតិឱ្យបានច្បាស់លាស់។' }
          : { en: 'Extend the analysis: identify one exam-level boundary condition where this standard method ceases to apply and justify rigorously.', km: 'ពង្រីកការវិភាគ៖ ចូរបញ្ជាក់លក្ខខណ្ឌពិសេសកម្រិតប្រឡងបាក់ឌុបមួយករណី ដែលវិធីសាស្ត្រខាងលើពុំអាចអនុវត្តបាន ព្រមទាំងផ្តល់ហេតុផលបញ្ជាក់ឱ្យបានម៉ឺងម៉ាត់។' };
    stages.push({
      label: STAGE_LABELS[i] || `(${i + 1})`,
      prompt,
      points: Math.max(1, pts),
      answer: i === 0
        ? (t ? t.a : { en: 'Refer to the official marking scheme.', km: 'សូមពិនិត្យតារាងអត្រាកំណែពិន្ទុ។' })
        : { en: 'Verify against stage (a) using the stated theorem and boundary conditions.', km: 'សូមផ្ទៀងផ្ទាត់ជាមួយលទ្ធផលនៃផ្នែក (a) ដោយអនុលោមតាមទ្រឹស្តីបទ និងលក្ខខណ្ឌកំណត់។' },
    });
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
    [
      { en: 'Choose the correct tense: She ___ (study) here since 2022.', km: 'ចូរបំពេញកាលកិរិយាសព្ទឱ្យបានត្រឹមត្រូវ៖ She ___ (study) here since 2022។' },
      { en: 'has studied', km: 'has studied (បច្ចុប្បន្នកាលបរិបូរណ៍)' },
      { en: 'A clause introduced by “since” denoting an action continuing to the present requires the present perfect tense.', km: 'ឃ្លាដែលភ្ជាប់ដោយ «since» បង្ហាញពីសកម្មភាពបន្តមកដល់បច្ចុប្បន្ន ត្រូវប្រើកាល Present Perfect (has/have + V3)។' },
    ],
    [
      { en: 'Rewrite in the passive voice: “They built the bridge in 2010.”', km: 'ចូរសរសេរប្រយោគខាងក្រោមជាទម្រង់កម្មវាទ (Passive Voice)៖ “They built the bridge in 2010.”' },
      { en: 'The bridge was built in 2010.', km: 'The bridge was built in 2010.' },
      { en: 'Past simple passive follows the structure was/were + past participle (V3).', km: 'ទម្រង់កម្មវាទនៃអតីតកាលធម្មតាប្រើរចនាសម្ព័ន្ធ was/were + គុណកិរិយាអតីតកាល (V3)។' },
    ],
    [
      { en: 'Convert to reported speech: He said, “I will come tomorrow.”', km: 'ចូរប្តូរប្រយោគផ្ទាល់ខាងក្រោមទៅជាសម្តីបញ្ជូន (Reported Speech)៖ He said, “I will come tomorrow.”' },
      { en: 'He said that he would come the next day.', km: 'He said that he would come the next day.' },
      { en: 'In reported speech after a past reporting verb, “will” backshifts to “would” and “tomorrow” shifts to “the next day”.', km: 'ក្នុងសម្តីបញ្ជូនដែលកិរិយាសព្ទរាយការណ៍ជាអតីតកាល «will» ត្រូវប្តូរទៅជា «would» ហើយ «tomorrow» ទៅជា «the next day»។' },
    ],
  ];
  const multi = [
    [
      { en: 'Combine into a second-conditional sentence: “I do not have time, so I cannot travel.”', km: 'ចូរផ្សំប្រយោគខាងក្រោមទៅជាល្បះលក្ខខណ្ឌប្រភេទទី ២ (Type 2 Conditional)៖ “I do not have time, so I cannot travel.”' },
      { en: 'If I had time, I could travel / I would travel.', km: 'If I had time, I could travel / I would travel.' },
      { en: 'Second conditional expresses an unreal present situation: If + past simple, would/could + base verb.', km: 'ល្បះលក្ខខណ្ឌប្រភេទទី ២ ប្រើសម្រាប់ស្ថានភាពផ្ទុយពីការពិតក្នុងបច្ចុប្បន្ន៖ If + Past Simple, would/could + V1។' },
    ],
    [
      { en: 'Transform using “so ... that”: “The box is very heavy. I cannot lift it.”', km: 'ចូរកែសម្រួលប្រយោគដោយប្រើរចនាសម្ព័ន្ធ “so ... that”៖ “The box is very heavy. I cannot lift it.”' },
      { en: 'The box is so heavy that I cannot lift it.', km: 'The box is so heavy that I cannot lift it.' },
      { en: 'Express result with the pattern “so + adjective + that + result clause”.', km: 'បង្ហាញលទ្ធផលតាមរចនាសម្ព័ន្ធ «so + គុណនាម + that + ឃ្លាលទ្ធផល»។' },
    ],
    [
      { en: 'Rewrite in reported speech: “Where do you live?” she asked me.', km: 'ចូរសរសេរសំណួរខាងក្រោមជាសម្តីបញ្ជូន៖ “Where do you live?” she asked me.' },
      { en: 'She asked me where I lived.', km: 'She asked me where I lived.' },
      { en: 'Reported wh-questions keep statement word order (subject + verb) and apply tense backshift.', km: 'សំណួរបញ្ជូនប្រភេទ Wh- ត្រូវប្រើលំដាប់ប្រយោគបញ្ជាក់ (ប្រធាន + កិរិយាសព្ទ) ព្រមទាំងបន្ថយកាលកិរិយាសព្ទ។' },
    ],
  ];
  const first = qa.map((q, i) => ({
    n: i + 1,
    title: { en: `Double-stage question ${i + 1}`, km: `សំណួរពីរដំណាក់កាលទី ${i + 1}` },
    stages: [
      { label: '(A)', prompt: q[0], points: [7, 7, 6][i], answer: q[1] },
      { label: '(B)', prompt: { en: 'State the governing grammar rule in one clear sentence.', km: 'ចូរបញ្ជាក់វិធានវេយ្យាករណ៍ដែលបានអនុវត្តក្នុងប្រយោគខាងលើឱ្យបានច្បាស់លាស់។' }, points: 0, answer: q[2], noMark: true },
    ],
  }));
  const second = multi.map((q, i) => ({
    n: i + 4,
    title: { en: `Multi-stage exercise ${i + 1}`, km: `លំហាត់ច្រើនដំណាក់កាលទី ${i + 1}` },
    stages: [
      { label: '(A)', prompt: q[0], points: 8, answer: q[1] },
      { label: '(B)', prompt: { en: 'Explain the syntactic transformation rule applied.', km: 'ចូរពន្យល់ពីវិធានផ្លាស់ប្តូររចនាសម្ព័ន្ធវេយ្យាករណ៍ដែលបានអនុវត្ត។' }, points: 2, answer: q[2] },
    ],
  }));
  return {
    sections: [
      { title: { en: 'Section A: Double-stage questions (20 points)', km: 'ផ្នែក A៖ សំណួរពីរដំណាក់កាល (២០ ពិន្ទុ)' }, exercises: first },
      { title: { en: 'Section B: Multi-stage exercises (30 points)', km: 'ផ្នែក B៖ លំហាត់ច្រើនដំណាក់កាល (៣០ ពិន្ទុ)' }, exercises: second },
    ],
  };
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
