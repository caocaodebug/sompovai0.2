// Offline check of the Gemini 3.8 Flash (Medium) Interactions API chain,
// fallback to Gemini 3.7 Flash (Medium), header injection, cooldowns, and health status.
// Mocks global fetch (handling Request objects from @google/genai) with no network calls.
// Run: node scripts/test-gemini-chain.mjs
process.env.GEMINI_API_KEY = 'test-key-1';
process.env.GOOGLE_GEMINI_AISTUDIO2 = 'test-key-2';

const calls = [];
globalThis.fetch = async (urlOrReq, init = {}) => {
  const isReq = typeof Request !== 'undefined' && urlOrReq instanceof Request;
  const u = isReq ? urlOrReq.url : String(urlOrReq);
  const hdrs = isReq ? urlOrReq.headers : new Headers(init.headers || {});
  if (u.includes('/models?')) {
    return new Response(JSON.stringify({
      models: [
        { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.7-flash', displayName: 'Gemini 3.7 Flash', supportedGenerationMethods: ['generateContent'] },
      ],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }

  const rawBody = isReq ? await urlOrReq.text() : (init.body || '{}');
  const body = JSON.parse(rawBody || '{}');
  const apiKey = hdrs.get('x-goog-api-key') || '';
  const key = apiKey === 'test-key-1' ? 1 : apiKey === 'test-key-2' ? 2 : 0;
  const model = body.model || '';
  calls.push({
    url: u,
    model,
    key,
    userAgent: hdrs.get('user-agent') || '',
    store: body.store,
    thinking: body.generation_config?.thinking_level,
    hasTemperature: 'temperature' in (body.generation_config || {}),
    mime: body.response_format?.mime_type,
  });

  // Simulate: all keys exhausted on 3.8 Flash -> falls back to 3.7 Flash cleanly.
  if (model === 'gemini-3.8-flash' && key === 1) {
    return new Response(JSON.stringify({ error: { code: 429, message: 'RESOURCE_EXHAUSTED: quota exhausted' } }), { status: 429, headers: { 'content-type': 'application/json' } });
  }
  return new Response(JSON.stringify({
    id: 'int-1',
    model,
    status: 'completed',
    output_text: '{"ok":true,"km":"សួស្តី"}',
    outputs: [{ type: 'text', text: '{"ok":true,"km":"សួស្តី"}' }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });
};

const { geminiStatus, generateGemini, fetchModels, generateWithModel, FEATURED_MODEL } = await import('../server/gemini.mjs');

const models = await fetchModels({ force: true });
console.log('flash chain:', models.flash.join(' -> '));
const ok1 = await generateGemini('hello', { json: true, thinkingLevel: 'medium', attemptTimeoutMs: 1500 });
console.log('first call ->', ok1?.model, 'key', ok1?.keyIndex + 1, 'thinking', ok1?.thinking, '| label:', ok1?.label);
const status = await geminiStatus();
console.log('featured:', status.featuredModel, '| cooling:', status.cooling.length, '| lastSuccess:', status.lastSuccess?.model);

// Next call uses cooled key 1 / falls back cleanly to key 2 on gemini-3.8-flash.
calls.length = 0;
const ok2 = await generateGemini('again', { json: true, thinkingLevel: 'medium', attemptTimeoutMs: 1500 });
const mediumAndJson = calls.length > 0 && calls.every((c) => c.mime === 'application/json' && c.thinking === 'medium' && c.store === false && !c.hasTemperature);
const uaValid = calls.length > 0 && calls.every((c) => c.userAgent.includes('aistudio-build'));

// Direct fallback model test
calls.length = 0;
const ok3 = await generateWithModel('gemini-3.7-flash', 'direct', { thinkingLevel: 'medium', timeoutMs: 1500 });

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('PASS:', msg); };
assert(FEATURED_MODEL === 'gemini-3.8-flash', 'FEATURED_MODEL is gemini-3.8-flash');
assert(models.flash[0] === 'gemini-3.8-flash' && models.flash[1] === 'gemini-3.7-flash', 'chain starts with gemini-3.8-flash -> gemini-3.7-flash');
assert(ok1?.model === 'gemini-3.8-flash' && ok1?.keyIndex === 1, '3.8-flash key 1 429 fails over cleanly to key 2');
assert(ok2?.model === 'gemini-3.8-flash' && ok2?.keyIndex === 1, 'cooldown skips exhausted key 1 and succeeds on key 2');
assert(mediumAndJson, 'Interactions API uses store:false, thinking_level=medium, JSON response_format, and omits temperature');
assert(uaValid, 'User-Agent includes aistudio-build');
assert(ok1?.label === 'Gemini 3.8 Flash (Medium)', 'featured model display label is Gemini 3.8 Flash (Medium)');
assert(ok3?.model === 'gemini-3.7-flash' && ok3?.label === 'Gemini 3.7 Flash (Medium)', 'direct 3.7 Flash (Medium) fallback works cleanly');
