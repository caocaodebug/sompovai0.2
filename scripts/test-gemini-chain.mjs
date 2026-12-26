// Offline check of the Gemini Latest Flash ('gemini-helium') Interactions API chain,
// fallback to 'gemini-4-hydrogen', header injection, cooldowns, and health status.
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
        { name: 'models/gemini-helium', displayName: 'Gemini Latest Flash (Fast)', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Flash-Lite', supportedGenerationMethods: ['generateContent'] },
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

  // Simulate: key 1 returns 503 on gemini-helium, key 2 succeeds on gemini-helium.
  if (model === 'gemini-helium' && key === 1) {
    return new Response(JSON.stringify({ error: { code: 503, message: 'high demand' } }), { status: 503, headers: { 'content-type': 'application/json' } });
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
const ok1 = await generateGemini('hello', { json: true, thinkingLevel: 'low', attemptTimeoutMs: 1500 });
console.log('first call ->', ok1?.model, 'key', ok1?.keyIndex + 1, 'thinking', ok1?.thinking, '| label:', ok1?.label);
const status = await geminiStatus();
console.log('featured:', status.featuredModel, '| cooling:', status.cooling.length, '| lastSuccess:', status.lastSuccess?.model);

// Next call uses cooled key 1 / falls back cleanly to key 2 on gemini-helium.
calls.length = 0;
const ok2 = await generateGemini('again', { json: true, thinkingLevel: 'low', attemptTimeoutMs: 1500 });
const lowAndJson = calls.length > 0 && calls.every((c) => c.mime === 'application/json' && c.thinking === 'low' && c.store === false && !c.hasTemperature);
const uaValid = calls.length > 0 && calls.every((c) => c.userAgent.includes('aistudio-build'));

// Direct fallback model test
calls.length = 0;
const ok3 = await generateWithModel('gemini-4-hydrogen', 'direct', { timeoutMs: 1500 });

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('PASS:', msg); };
assert(FEATURED_MODEL === 'gemini-helium', 'FEATURED_MODEL is gemini-helium');
assert(models.flash.join(',') === 'gemini-helium,gemini-4-hydrogen', 'chain is gemini-helium -> gemini-4-hydrogen');
assert(ok1?.model === 'gemini-helium' && ok1?.keyIndex === 1, 'helium key 1 503 fails over cleanly to key 2');
assert(ok2?.model === 'gemini-helium' && ok2?.keyIndex === 1, 'cooldown skips exhausted key 1 and succeeds on key 2');
assert(lowAndJson, 'Interactions API uses store:false, thinking_level, JSON response_format, and omits temperature');
assert(uaValid, 'User-Agent includes aistudio-build');
assert(ok1?.label === 'Gemini Latest Flash (Fast)', 'featured model display label is Gemini Latest Flash (Fast)');
assert(ok3?.model === 'gemini-4-hydrogen', 'direct fallback model works cleanly');
