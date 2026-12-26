// Offline check of AI exam generation, curriculum fallback exam builder, and symbolic solver:
// full lesson digest, 8-style rotation, MoEYS point rules, Hard-Khmer guard, and KaTeX output.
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
      { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-3.7-flash', supportedGenerationMethods: ['generateContent'] },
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
    model: body.model || 'gemini-3.8-flash',
    status: 'completed',
    output_text: txt,
    outputs: [{ type: 'text', text: txt }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { lessonDigest, generatePaperAI, isHardKhmer, normalizePaper } = await import('../server/examAI.js');
const { EXAM_STYLES } = await import('../server/examStyles.js');
const { LESSONS } = await import('../src/lib/curriculum.js');
const { buildPaper } = await import('../src/lib/examBuilder.js');
const { solveExercise } = await import('../server/engine.mjs');

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('PASS:', msg); };
const KH = 'ចូរគណនាតម្លៃនៃ $x$ ហើយបញ្ជាក់ហេតុផលនៃជំហាននីមួយៗឱ្យបានច្បាស់លាស់។';
const EN = 'Find the value of $x$ for the quadratic equation.';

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

// 2. Hard-Khmer guard (including LaTeX commands inside $...$)
assert(isHardKhmer(KH, EN) === true, 'natural academic Khmer with KaTeX passes');
assert(isHardKhmer('De Moivre បានបង្ហាញថា $z^n = r^n(\\cos n\\theta + i\\sin n\\theta)$ សម្រាប់ចំនួនកុំផ្លិច $z$ ទាំងអស់។', 'Use De Moivre to expand the power.') === true, 'Khmer with proper name and LaTeX passes');
assert(isHardKhmer(EN, EN) === false, 'English copied into km is rejected');
assert(isHardKhmer('គណនា value of x តាមសមីការ', EN) === false, 'English function word inside Khmer is rejected');
assert(isHardKhmer('រកតម្លៃ x ក្នុង quadratic equation with real roots តាមរូបមន្តស្តង់ដារ', EN) === false, 'run of English words inside Khmer is rejected');
assert(isHardKhmer('គណនា', EN) === false, 'stub Khmer translation is rejected');
assert(isHardKhmer('x = 5', 'x = 5') === false, 'formula-only km is rejected');
assert(isHardKhmer(KH) === true, 'Khmer without English source still passes when it has Khmer script');

// 3. Generate a paper with Gemini 3.8 Flash (Medium)
function stage(i, k = KH) {
  return { label: `(${String.fromCharCode(97 + (i % 4))})`, prompt: { en: `${EN} (part ${i})`, km: k }, answer: { en: '$x = 3$', km: 'ឫសនៃសមីការគឺ $x = 3$ ដែលផ្ទៀងផ្ទាត់បានដោយការជំនួសតម្លៃវិញ។' }, points: 5 };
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
assert(!!a1 && a1.engine === 'gemini:gemini-3.8-flash' && a1.engineLabel === 'Gemini 3.8 Flash (Medium)', 'AI paper accepted from gemini-3.8-flash with Gemini 3.8 Flash (Medium) label');
assert(a1?.paper.sections[0].exercises.length === 8 && a1.paper.sections[0].exercises[0].n === 1, '8 multi-stage exercises normalised and numbered');
const total = a1?.paper.sections[0].exercises.flatMap((e) => e.stages).reduce((n, s) => n + s.points, 0);
assert(total === 125, `points add up to 125 (got ${total})`);
assert(a1?.paper.sections[0].exercises[0].stages[0].prompt.km === KH && a1.paper.sections[0].exercises[0].stages[0].prompt.en.includes('part 0'), 'bilingual stage text preserved');
assert(a1?.paper.style?.id === 'standard', 'style attached to the paper');

const req1 = captured[0];
assert(req1.config.thinking_level === 'medium' && req1.responseFormat.mime_type === 'application/json' && !('temperature' in req1.config), 'request uses medium thinking, JSON mode, and omits temperature');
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

// 5. Soft Khmer is rejected -> caller falls back cleanly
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

// 6. Local fallback exam builder obeys MoEYS rules across all subjects and 8 styles
const sumPts = (paper) => paper.essay ? paper.essay.points : paper.sections.flatMap((s) => s.exercises).flatMap((e) => e.stages).reduce((n, st) => n + (st.noMark ? 0 : st.points), 0);
const builtAll = buildPaper([
  { subject: 'math', lessons: ['math-1', 'math-4'] },
  { subject: 'physics', lessons: [] },
  { subject: 'english', lessons: [] },
  { subject: 'khmer', essayType: 'discussion', lessons: [] },
], 42, [EXAM_STYLES[5], EXAM_STYLES[2], EXAM_STYLES[3], EXAM_STYLES[0]]);
assert(builtAll[0].sections[0].exercises.length === 8 && sumPts(builtAll[0]) === 125 && builtAll[0].style?.id === 'debug', 'local math paper has 8 exercises, 125 pts, and carries active debug style');
assert(builtAll[1].sections[0].exercises.length === 5 && sumPts(builtAll[1]) === 75, 'local physics paper has 5 connected exercises totaling 75 pts');
assert(builtAll[2].sections.length === 2 && sumPts(builtAll[2]) === 50 && builtAll[2].sections[0].exercises[0].stages[1].noMark === true, 'local english paper has Sections A+B totaling 50 pts with unmarked stage (b)');
assert(builtAll[3].essay?.points === 75 && builtAll[3].minutes === 80, 'local khmer essay paper is 75 pts / 80 min');

// 7. Symbolic solver covers core BACII problems cleanly
const sQuad = solveExercise('Find the complex roots of z² − 6z + 13 = 0.');
const sDeriv = solveExercise('Find the derivative of 3x^2 - 4x + 5');
const sInteg = solveExercise('Integrate x^2 + 2x from 0 to 3');
const sRlc = solveExercise('A series RLC circuit has R = 40 Ω, L = 0.2 H, C = 50 μF at f = 50 Hz.');
const sPh = solveExercise('Find the pH of 0.10 M CH₃COOH with Ka = 1.8 × 10⁻⁵.');
const sLin = solveExercise('Solve 3x + 7 = 22');
const sPure = solveExercise('x^2 - 9 = 0');
assert(sQuad?.answerLatex && sQuad.graph, 'symbolic solver handles complex-root quadratics with graph');
assert(sDeriv?.answerLatex?.includes('6x - 4'), 'symbolic solver computes polynomial derivative');
assert(sInteg?.answer === '18', 'symbolic solver computes definite integral');
assert(sRlc?.subject === 'physics' && sRlc.steps.length === 4, 'symbolic solver handles series RLC circuit');
assert(sPh?.subject === 'chem' && sPh.answer.includes('2.87'), 'symbolic solver handles weak acid equilibrium pH');
assert(sLin?.answer === 'x = 5', 'symbolic solver strips prompts and solves linear equations');
assert(sPure?.answer?.includes('3') && sPure?.answer?.includes('-3'), 'symbolic solver handles x^2 - 9 = 0 correctly');

console.log(process.exitCode ? 'RESULT: failures above' : 'RESULT: all AI exam, builder & solver checks pass');
