// Builds written MoEYS-format mock papers across all 8 rotating exam styles
// covering every selected lesson with inline KaTeX math formatting.
// Used on the server side (imported by server/api.mjs).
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

function selectedLessons(subject, lessonIds) {
  let lessons = LESSONS.filter((l) => l.subject === subject);
  if (Array.isArray(lessonIds) && lessonIds.length) {
    const set = new Set(lessonIds);
    const filtered = lessons.filter((l) => set.has(l.id));
    if (filtered.length) lessons = filtered;
  }
  return lessons;
}

// Round-robin across selected lessons so every chosen lesson appears in the paper.
function pickFormulas(subject, lessonIds, rand) {
  const lessons = selectedLessons(subject, lessonIds);
  const buckets = lessons.map((l) => {
    const list = l.formulas.map((f) => ({ ...f, lessonTitle: l.title, lessonId: l.id }));
    return list.sort(() => rand() - 0.5);
  }).filter((b) => b.length > 0);
  const out = [];
  let depth = 0;
  while (buckets.some((b) => depth < b.length)) {
    const round = [];
    for (const b of buckets) {
      if (depth < b.length) round.push(b[depth]);
    }
    round.sort(() => rand() - 0.5);
    out.push(...round);
    depth += 1;
  }
  return out.length ? out : [{ id: 'fallback', title: { en: 'Core skills', km: 'ជំនាញមូលដ្ឋាន' }, plain: '', expr: '', tiers: [], lessonTitle: { en: '', km: '' } }];
}

const STAGE_LABELS = ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'];

const STYLE_INTROS = {
  standard: null,
  applied: {
    en: 'Real-life application context: Model the physical or practical measurement in Cambodia using this formula and interpret the numerical answer with units.',
    km: 'បរិបទអនុវត្តជាក់ស្តែង៖ ចូរបង្កើតគំរូគណនាសម្រាប់ស្ថានភាពជាក់ស្តែងដោយប្រើរូបមន្តនេះ ព្រមទាំងបកស្រាយលទ្ធផលជាមួយខ្នាតឱ្យបានច្បាស់លាស់។',
  },
  proof: {
    en: 'Proof focus: Derive or justify the formula step by step before computing any numerical value.',
    km: 'ការស្រាយបញ្ជាក់៖ ចូរទាញយក និងបញ្ជាក់ហេតុផលនៃរូបមន្តមុននឹងធ្វើការគណនាតម្លៃលេខ។',
  },
  spiral: {
    en: 'Integrated skill check: Identify the appropriate theorem independently and combine intermediate results.',
    km: 'លំហាត់ចម្រុះ៖ ចូរកំណត់ទ្រឹស្តីបទដែលសមស្របដោយខ្លួនឯង រួចផ្សំលទ្ធផលតាមដំណាក់កាល។',
  },
  data: {
    en: 'Data analysis: Extract all required parameters cleanly from the given relation and describe the trend.',
    km: 'ការវិភាគទិន្នន័យ៖ ចូរទាញយកប៉ារ៉ាម៉ែត្រចាំបាច់ពីទំនាក់ទំនងដែលប្រាប់ ព្រមទាំងវិភាគទំនោរប្រែប្រួល។',
  },
  debug: {
    en: 'Error analysis: Suppose a student forgot a sign, factor, or domain constraint while solving. Identify the mistake, correct it, and compute the valid result.',
    km: 'ការវិភាគកំហុស៖ ឧបមាថាសិស្សម្នាក់ភ្លេចសញ្ញា មេគុណ ឬលក្ខខណ្ឌកំណត់ក្នុងពេលគណនា។ ចូរចង្អុលបង្ហាញកំហុស កែតម្រូវ និងគណនាចម្លើយត្រឹមត្រូវ។',
  },
  reverse: {
    en: 'Reverse reasoning: Starting from the target answer, work backward to determine the missing input condition and verify by substitution.',
    km: 'ការគិតបញ្ច្រាស៖ ផ្តើមពីលទ្ធផលគោលដៅ ចូរគណនាត្រឡប់ក្រោយដើម្បីរកទិន្នន័យដែលខ្វះ និងផ្ទៀងផ្ទាត់ដោយជំនួសតម្លៃវិញ។',
  },
  olympiad: {
    en: 'Challenge synthesis: Combine this relation with an auxiliary constraint and examine limiting or extremal cases.',
    km: 'សំយោគកម្រិតខ្ពស់៖ ចូរផ្សំទំនាក់ទំនងនេះជាមួយលក្ខខណ្ឌបន្ថែម ហើយវិភាគករណីបរមា ឬដែនកំណត់។',
  },
};

function makeStages(formula, tier, count, styleId = 'standard') {
  const t = formula.tiers.find((x) => x.tier === tier) || formula.tiers[0];
  const fTex = formula.expr ? `$${formula.expr}$` : (formula.plain || '');
  const styleIntro = STYLE_INTROS[styleId];
  const stages = [];
  for (let i = 0; i < count; i++) {
    let prompt;
    if (i === 0) {
      const baseEn = t ? t.q.en : `Apply ${fTex} to solve the stated problem.`;
      const baseKm = t ? t.q.km : `ចូរអនុវត្តរូបមន្ត ${fTex} ដើម្បីដោះស្រាយលំហាត់នេះ។`;
      prompt = styleIntro
        ? { en: `${styleIntro.en} ${baseEn}`, km: `${styleIntro.km} ${baseKm}` }
        : { en: baseEn, km: baseKm };
    } else if (i === 1) {
      if (styleId === 'debug') {
        prompt = {
          en: `Check the sign, domain constraint, and units used in ${fTex} for stage (a), and explain how skipping that check causes an incorrect result.`,
          km: `ចូរផ្ទៀងផ្ទាត់សញ្ញា លក្ខខណ្ឌកំណត់ និងខ្នាតក្នុងរូបមន្ត ${fTex} សម្រាប់ផ្នែក (a) ព្រមទាំងពន្យល់ពីកំហុសដែលកើតឡើងប្រសិនបើភ្លេចពិនិត្យលក្ខខណ្ឌទាំងនោះ។`,
        };
      } else if (styleId === 'reverse') {
        prompt = {
          en: `Using the answer obtained in stage (a), work backward to express the primary parameter in terms of the final quantity and verify by direct substitution.`,
          km: `ដោយប្រើលទ្ធផលពីផ្នែក (a) ចូរគណនាបញ្ច្រាសដើម្បីទាញរកប៉ារ៉ាម៉ែត្រដើមធៀបនឹងតម្លៃចុងក្រោយ ព្រមទាំងផ្ទៀងផ្ទាត់ដោយការជំនួសវិញ។`,
        };
      } else {
        prompt = {
          en: `Show every algebraic or physical derivation step clearly using ${fTex} and state the governing rule.`,
          km: `ចូរបង្ហាញជំហានគណនានីមួយៗឱ្យបានក្បោះក្បាយដោយប្រើ ${fTex} ព្រមទាំងបញ្ជាក់វិធានឬទ្រឹស្តីបទដែលបានប្រើប្រាស់។`,
        };
      }
    } else if (i === 2) {
      prompt = {
        en: 'Verify the solution against all boundary or domain conditions, and state the final result in exact form or standard SI units.',
        km: 'ចូរផ្ទៀងផ្ទាត់ចម្លើយរបស់អ្នកជាមួយលក្ខខណ្ឌកំណត់ទាំងអស់ និងសរសេរលទ្ធផលចុងក្រោយជាទម្រង់ជាក់លាក់ ឬខ្នាតអន្តរជាតិ SI។',
      };
    } else {
      prompt = {
        en: 'Extend the analysis: identify one BACII exam boundary case or parameter variation and explain rigorously how the system behaves.',
        km: 'ពង្រីកការវិភាគ៖ ចូរសិក្សាករណីពិសេសកម្រិតប្រឡងបាក់ឌុបមួយករណី ឬបម្រែបម្រួលប៉ារ៉ាម៉ែត្រ ហើយពន្យល់អំពីឥទ្ធិពលលើលទ្ធផលឱ្យបានម៉ឺងម៉ាត់។',
      };
    }

    stages.push({
      label: STAGE_LABELS[i] || `(${i + 1})`,
      prompt,
      points: 1,
      answer: i === 0
        ? (t ? t.a : { en: 'Refer to the official marking scheme.', km: 'សូមពិនិត្យតារាងអត្រាកំណែពិន្ទុ។' })
        : {
          en: `Derived from stage (a) via ${fTex}: verify signs, boundary conditions, and SI units.`,
          km: `ទាញចេញពីផ្នែក (a) តាមរយៈ ${fTex}៖ ផ្ទៀងផ្ទាត់សញ្ញា លក្ខខណ្ឌកំណត់ និងខ្នាត SI ឱ្យបានត្រឹមត្រូវ។`,
        },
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

function mathPaper(lessonIds, rand, style) {
  const pool = pickFormulas('math', lessonIds, rand);
  const plan = [
    ...Array(2).fill({ tier: 1, stages: 2 }),
    ...Array(3).fill({ tier: 2, stages: 3 }),
    ...Array(3).fill({ tier: 3, stages: 4 }),
  ];
  const totalStages = plan.reduce((s, p) => s + p.stages, 0);
  const points = distribute(125, totalStages);
  let pi = 0;
  const exercises = plan.map((p, idx) => {
    const f = pool[idx % pool.length];
    const stages = makeStages(f, p.tier, p.stages, style?.id || 'standard').map((st) => ({ ...st, points: points[pi++] }));
    return {
      n: idx + 1,
      title: { en: `${f.lessonTitle?.en || 'Mathematics'}: ${f.title.en}`, km: `${f.lessonTitle?.km || 'គណិតវិទ្យា'}៖ ${f.title.km}` },
      formula: f.expr,
      plain: f.plain,
      difficulty: p.tier === 1 ? 'easy' : p.tier === 2 ? 'medium' : 'hard',
      stages,
      graphItem: idx === 5 || idx === 7,
    };
  });
  return {
    paperTitle: style?.name || null,
    sections: [{ title: { en: 'Eight multi-stage exercises', km: 'លំហាត់ច្រើនដំណាក់កាល ចំនួនប្រាំបី' }, exercises }],
  };
}

function sciencePaper(subject, lessonIds, rand, style) {
  const pool = pickFormulas(subject, lessonIds, rand);
  const plan = [{ tier: 1, stages: 3 }, { tier: 2, stages: 3 }, { tier: 2, stages: 4 }, { tier: 3, stages: 4 }, { tier: 3, stages: 5 }];
  const totalStages = plan.reduce((s, p) => s + p.stages, 0);
  const points = distribute(75, totalStages);
  let pi = 0;
  const exercises = plan.map((p, idx) => {
    const f = pool[idx % pool.length];
    const stages = makeStages(f, p.tier, p.stages, style?.id || 'standard').map((st) => ({ ...st, points: points[pi++] }));
    return {
      n: idx + 1,
      title: { en: `${f.lessonTitle?.en ? `${f.lessonTitle.en}: ` : ''}${f.title.en}`, km: `${f.lessonTitle?.km ? `${f.lessonTitle.km}៖ ` : ''}${f.title.km}` },
      formula: f.expr,
      plain: f.plain,
      difficulty: p.tier === 1 ? 'easy' : p.tier === 2 ? 'medium' : 'hard',
      stages,
    };
  });
  return {
    paperTitle: style?.name || null,
    sections: [{ title: { en: 'Five connected multi-stage exercises', km: 'លំហាត់ភ្ជាប់ច្រើនដំណាក់កាល ចំនួនប្រាំ' }, exercises }],
  };
}

function englishPaper(style) {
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
    paperTitle: style?.name || null,
    sections: [
      { title: { en: 'Section A: Double-stage questions (20 points)', km: 'ផ្នែក A៖ សំណួរពីរដំណាក់កាល (២០ ពិន្ទុ)' }, exercises: first },
      { title: { en: 'Section B: Multi-stage exercises (30 points)', km: 'ផ្នែក B៖ លំហាត់ច្រើនដំណាក់កាល (៣០ ពិន្ទុ)' }, exercises: second },
    ],
  };
}

function khmerPaper(essayType, lessonIds, rand, style) {
  const lessons = selectedLessons('khmer', lessonIds);
  const picked = lessons[Math.floor(rand() * lessons.length)] || lessons[0];
  const refWork = picked ? `${picked.title.km} (${picked.title.en})` : 'ស្នាដៃអក្សរសិល្ប៍ខ្មែរថ្នាក់ទី១២';
  const prompt = essayType === 'explanatory'
    ? {
      en: `Write an explanatory essay (ប្រធានបទពន្យល់) grounded in "${picked?.title?.en || 'Khmer Literature'}": explain the literary causes, social values, and artistic structure in an introduction ($20\\ \\text{pts}$), body ($35\\ \\text{pts}$), and conclusion ($20\\ \\text{pts}$).`,
      km: `ប្រធានបទពន្យល់ (${picked?.title?.km || 'អក្សរសាស្ត្រខ្មែរ'})៖ ចូរពន្យល់អំពីតម្លៃអប់រំ ខ្លឹមសារសង្គម និងសិល្ប៍វិធីតែងនិពន្ធក្នុងកម្មវិធីសិក្សា «${refWork}» ដោយរៀបចំតាមលំដាប់ សេចក្តីផ្តើម ($20$ ពិន្ទុ) តួសេចក្តី ($35$ ពិន្ទុ) និងសេចក្តីបញ្ចប់ ($20$ ពិន្ទុ) ឱ្យបានក្បោះក្បាយ។`,
    }
    : {
      en: `Write a discussion essay (ប្រធានបទពិភាក្សា) related to "${picked?.title?.en || 'Khmer Literature'}": examine contrasting viewpoints ("Thesis — Antithesis — Synthesis") with concrete literary evidence ($20 + 35 + 20 = 75\\ \\text{pts}$).`,
      km: `ប្រធានបទពិភាក្សា (${picked?.title?.km || 'អក្សរសាស្ត្រខ្មែរ'})៖ មតិមួយពោលថាអក្សរសិល្ប៍គឺជាកញ្ចក់ឆ្លុះបញ្ចាំងតថភាពសង្គម រីឯមតិមួយទៀតយល់ថាជាសិល្ប៍វិធីអប់រំចរិយាធម៌មនុស្ស។ ចូរពិភាក្សាដោយផ្អែកលើស្នាដៃ «${refWork}» តាមក្បួន ស្រប — ផ្ទុយ — សំយោគ ($20 + 35 + 20 = 75$ ពិន្ទុ)។`,
    };
  return {
    paperTitle: style?.name || null,
    essay: { type: essayType, prompt, points: 75, minutes: 80 },
    sections: [],
  };
}

export function buildPaper(queue, seed = 1, styles = []) {
  const rand = rng(seed * 7919 + 17);
  return queue.map((item, idx) => {
    const subjectId = item.subject;
    const s = subjectById(subjectId);
    if (!s) throw new Error('BAD_SUBJECT');
    const lessonIds = Array.isArray(item.lessons) ? item.lessons.filter((id) => typeof id === 'string').slice(0, 12) : [];
    const style = styles[idx] || null;
    let body;
    if (subjectId === 'math') body = mathPaper(lessonIds, rand, style);
    else if (['physics', 'chem', 'bio'].includes(subjectId)) body = sciencePaper(subjectId, lessonIds, rand, style);
    else if (subjectId === 'khmer') body = khmerPaper(item.essayType === 'explanatory' ? 'explanatory' : 'discussion', lessonIds, rand, style);
    else body = englishPaper(style);
    return {
      subject: subjectId,
      title: s.name,
      points: s.exam.points,
      minutes: s.exam.minutes,
      ...(style ? { style } : {}),
      ...body,
    };
  });
}
