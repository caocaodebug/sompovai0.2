// Offline check of AI exam generation: full lesson digest, style rotation
// prompt, Hard-Khmer guard (including អនុវត្តន៍ដេរីវេ), and point normalisation.
// Mocks global fetch (handling Request objects from @google/genai) with no network calls.
// Run: node scripts/test-exam-ai.mjs
process.env.GEMINI_API_KEY = 'test-key-1';
process.env.GOOGLE_GEMINI_AISTUDIO2 = 'test-key-2';

const captured = [];
let reply = null;
globalThis.fetch = async (urlOrReq, init = {}) => {
  const isReq = typeof Request !== 'undefined' && urlOrReq instanceof Request;
  const u = isReq ? urlOrReq.url : String(urlOrReq);
  if (u.includes('/models?')) {
    return new Response(JSON.stringify({ models: [
      { name: 'models/gemini-helium', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] },
    ] }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const rawBody = isReq ? await urlOrReq.text() : (init.body || '{}');
  const body = JSON.parse(rawBody || '{}');
  captured.push({
    url: u,
    model: body.model,
    prompt: typeof body.input === 'string' ? body.input : '',
    config: body.generation_config || {},
    responseFormat: body.response_format || {},
  });
  const txt = JSON.stringify(reply);
  return new Response(JSON.stringify({
    id: 'int-exam',
    model: body.model || 'gemini-helium',
    status: 'completed',
    output_text: txt,
    outputs: [{ type: 'text', text: txt }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { lessonDigest, generatePaperAI, isHardKhmer, normalizePaper } = await import('../server/examAI.js');
const { EXAM_STYLES } = await import('../server/examStyles.js');
const { LESSONS } = await import('../src/lib/curriculum.js');

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('PASS:', msg); };
const KH = 'ចូរគណនាតម្លៃនៃ x ហើយបញ្ជាក់ហេតុផលនៃជំហាននីមួយៗឱ្យបានច្បាស់លាស់។';
const EN = 'Find the value of x for the quadratic equation.';

// 1. Whole-lesson digest & curriculum terminology
const digest = lessonDigest('math', ['math-1', 'math-4']);
const raw1 = LESSONS.find((l) => l.id === 'math-1');
const math4 = LESSONS.find((l) => l.id === 'math-4');
assert(math4?.title?.km === 'អនុវត្តន៍ដេរីវេ', 'math-4 Khmer title updated to អនុវត្តន៍ដេរីវេ');
assert(digest.length === 2 && digest[0].id === 'math-1' && digest[1].id === 'math-4', 'digest selects exactly the chosen lessons');
assert(digest[0].formulas[0].latex === raw1.formulas[0].expr, 'digest carries formula LaTeX (expr)');
assert(digest[0].formulas[0].tiers.length === 3 && digest[0].formulas[0].tiers[0].q.en === raw1.formulas[0].tiers[0].q.en, 'digest carries every practice tier');
assert(digest[0].formulas[0].source && Array.isArray(digest[0].sources) && digest[0].tips[0].en === raw1.tips[0].en && digest[0].strategy.en === raw1.strategy.en, 'digest carries tips, strategy, sources and formula source');
assert(JSON.stringify(digest).includes('errata'), 'digest carries errata fields');
const fullMath = lessonDigest('math', LESSONS.filter((l) => l.subject === 'math').map((l) => l.id));
assert(fullMath.length === 9 && lessonDigest('math', []).length === 9, 'empty lesson list falls back to the whole subject (9 math lessons)');

// 2. Hard-Khmer guard
assert(isHardKhmer(KH, EN) === true, 'natural academic Khmer passes');
assert(isHardKhmer('De Moivre បានបង្ហាញថា z^n = r^n(cos nθ + i sin nθ) សម្រាប់ចំនួនកុំផ្លិច z ទាំងអស់។', 'Use De Moivre to expand the power.') === true, 'Khmer with a proper name and math passes');
assert(isHardKhmer(EN, EN) === false, 'English copied into km is rejected');
assert(isHardKhmer('គណនា value of x តាមសមីការ', EN) === false, 'English function word inside Khmer is rejected');
assert(isHardKhmer('រកតម្លៃ x ក្នុង quadratic equation with real roots តាមរូបមន្តស្តង់ដារ', EN) === false, 'run of English words inside Khmer is rejected');
assert(isHardKhmer('គណនា', EN) === false, 'stub Khmer translation is rejected');
assert(isHardKhmer('x = 5', 'x = 5') === false, 'formula-only km is rejected');
assert(isHardKhmer(KH) === true, 'Khmer without English source still passes when it has Khmer script');

// 3. Generate a paper with the model mock
function stage(i, k = KH) {
  return { label: `(${String.fromCharCode(97 + (i % 4))})`, prompt: { en: `${EN} (part ${i})`, km: k }, answer: { en: 'x = 3', km: 'ឫសនៃសមីការគឺ x = 3 ដែលផ្ទៀងផ្ទាត់បានដោយការជំនួសតម្លៃវិញ។' }, points: 5 };
}
function mathPaper() {
  return {
    title: { en: 'Complex Numbers Challenge', km: 'បញ្ហាប្រឈមចំនួនកុំផ្លិច' },
    coverage: ['math-1', 'math-4'],
    sections: [{ title: { en: 'Core', km: 'ស្នូលមូលដ្ឋាន' }, exercises: [] }],
  };
}
function fillPaper(paper, k = KH) {
  let n = 0;
  for (let e = 0; e < 8; e++) {
    paper.sections[0].exercises.push({
      title: { en: `Exercise ${e + 1}`, km: `លំហាត់ទី ${e + 1}` },
      difficulty: ['easy', 'medium', 'hard'][e % 3], formula: 'z^n = r^n(\\cos n\\theta + i\\sin n\\theta)', plain: 'z^n = r^n(cos nθ + i sin nθ)',
      stages: [stage(n++, k), stage(n++, k), e < 1 ? stage(n++, k) : null].filter(Boolean),
    });
  }
  return paper;
}

reply = fillPaper(mathPaper());
const item = { subject: 'math', lessons: ['math-1', 'math-4'] };
const a1 = await generatePaperAI(item, EXAM_STYLES[0], { seed: 111 });
assert(!!a1 && a1.engine === 'gemini:gemini-helium' && a1.engineLabel === 'Gemini Latest Flash (Fast)', 'AI paper accepted from gemini-helium with Gemini Latest Flash (Fast) label');
assert(a1?.paper.sections[0].exercises.length === 8 && a1.paper.sections[0].exercises[0].n === 1, '8 multi-stage exercises normalised and numbered');
const total = a1?.paper.sections[0].exercises.flatMap((e) => e.stages).reduce((n, s) => n + s.points, 0);
assert(total === 125, `points add up to 125 (got ${total})`);
assert(a1?.paper.sections[0].exercises[0].stages[0].prompt.km === KH && a1.paper.sections[0].exercises[0].stages[0].prompt.en.includes('part 0'), 'bilingual stage text preserved');
assert(a1?.paper.style?.id === 'standard', 'style attached to the paper');

const req1 = captured[0];
assert(req1.config.thinking_level === 'low' && req1.responseFormat.mime_type === 'application/json' && !('temperature' in req1.config), 'request uses low thinking, JSON mode, and omits temperature');
assert(req1.prompt.includes('"title":{"en":"Complex numbers"') && req1.prompt.includes('"latex":"|z|=') && req1.prompt.includes('Find |z| for z = 3 + 4i.'), 'prompt carries full lesson content (titles, LaTeX, tiers)');
assert(req1.prompt.includes(EXAM_STYLES[0].brief) && req1.prompt.includes('unmistakably follow this style'), 'prompt carries the selected style brief');
assert(req1.prompt.includes('HARD, formal, literary, academic Khmer') && req1.prompt.includes('អនុវត្តន៍ដេរីវេ'), 'prompt carries hard-Khmer rules and updated terminology');
assert(req1.prompt.includes('math-1') && req1.prompt.includes('math-4') && req1.prompt.includes('Cover every selected lesson carefully'), 'prompt names every selected lesson and demands coverage');

// 4. Every style gets its own brief and a fresh request id
const seenNonces = new Set();
for (let i = 0; i < EXAM_STYLES.length; i++) {
  captured.length = 0;
  reply = fillPaper(mathPaper());
  const res = await generatePaperAI(item, EXAM_STYLES[i], { seed: 200 + i });
  const p = captured[0]?.prompt || '';
  if (!(p.includes(EXAM_STYLES[i].brief) && res?.paper.style.id === EXAM_STYLES[i].id)) { console.error('FAIL: style', EXAM_STYLES[i].id); process.exitCode = 1; }
  const m = /request id ([a-z0-9-]+)/.exec(p);
  if (m) seenNonces.add(m[1]);
}
assert(seenNonces.size === EXAM_STYLES.length, `all ${EXAM_STYLES.length} styles send distinct briefs and fresh request ids`);

// 5. Soft Khmer is rejected -> caller falls back to local builder
captured.length = 0;
reply = fillPaper(mathPaper(), 'គណនា the value of x for the quadratic equation តាមរូបមន្ត');
const bad1 = await generatePaperAI(item, EXAM_STYLES[1], { seed: 300 });
assert(bad1 === null, 'paper with word-by-word English-leaking Khmer is rejected');
reply = fillPaper(mathPaper(), 'គណនា');
const bad2 = await generatePaperAI(item, EXAM_STYLES[1], { seed: 301 });
assert(bad2 === null, 'paper with stub Khmer is rejected');
const mixed = fillPaper(mathPaper());
mixed.sections[0].exercises[3].stages[1].prompt.km = 'គណនា the value of x តាមរូបមន្ត';
reply = mixed;
const bad3 = await generatePaperAI(item, EXAM_STYLES[1], { seed: 302 });
assert(bad3 === null, 'one soft-Khmer stage rejects the whole paper (no mixed quality)');
assert(normalizePaper(null, item, EXAM_STYLES[1]) === null, 'null raw paper is rejected');

// 6. Non-Khmer subject (English) still requires Khmer for the km field
captured.length = 0;
reply = { title: { en: 'English Paper', km: 'វិញ្ញាសាភាសាអង់គ្លេស' }, sections: [{ title: { en: 'A', km: 'ផ្នែកទី១' }, exercises: [
  { title: { en: 'Grammar', km: 'វេយ្យាករណ៍' }, stages: [stage(0), stage(1)] },
  { title: { en: 'Writing', km: 'ការសរសេរ' }, stages: [stage(2), stage(3)] },
] }] };
const en = await generatePaperAI({ subject: 'english', lessons: ['english-1'] }, EXAM_STYLES[3], { seed: 400 });
assert(!!en && en.paper.points === 50 && en.paper.sections[0].exercises.length === 2, 'English paper accepted and normalised to 50 points');
assert(captured[0].prompt.includes('"English" (english)') && captured[0].prompt.includes('english-1') && !captured[0].prompt.includes('"Mathematics" (math)'), 'English prompt is for the English subject and its selected lesson');

console.log(process.exitCode ? 'RESULT: failures above' : 'RESULT: all AI exam checks pass');
