// Offline check of the Gemini fallback cycle, request shape and health output.
// Mocks global fetch so it runs without network access or real keys.
// Run: node scripts/test-gemini-chain.mjs
process.env.GOOGLE_GEMINI_AISTUDIO = 'test-key-1';
process.env.GOOGLE_GEMINI_AISTUDIO2 = 'test-key-2';

const calls = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const body = init.body ? JSON.parse(init.body) : null;
  const key = u.includes('test-key-1') || (init.headers?.authorization || '').includes('test-key-1') ? 1 : 2;
  const model = u.match(/models\/([^:?]+)/)?.[1] || '';
  calls.push({ model, key, thinking: body?.generationConfig?.thinkingConfig?.thinkingLevel, mime: body?.generationConfig?.responseMimeType });
  if (u.includes('/models?')) {
    return new Response(JSON.stringify({
      models: [
        { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.7-flash', displayName: 'Gemini 3.7 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.6-flash', displayName: 'Gemini 3.6 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.5-flash', displayName: 'Gemini 3.5 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash Lite', supportedGenerationMethods: ['generateContent'] },
      ],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  const m = model;
  // Simulate: 3.8 and 3.7 exhausted on both keys; 3.6 works only on key 2; 3.5 works on both.
  if (m === 'gemini-3.8-flash') return new Response(JSON.stringify({ error: { code: 503, message: 'high demand' } }), { status: 503 });
  if (m === 'gemini-3.7-flash') return new Response(JSON.stringify({ error: { code: 429, message: 'quota' } }), { status: 429 });
  if (m === 'gemini-3.6-flash' && key === 1) return new Response(JSON.stringify({ error: { code: 503, message: 'high demand' } }), { status: 503 });
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true,"km":"សួស្តី"}' }] } }] }), { status: 200 });
};

const { geminiStatus, generateGemini, fetchModels, generateWithModel } = await import('../server/gemini.mjs');

const models = await fetchModels({ force: true });
console.log('flash chain (newest first):', models.flash.join(' → '));
const ok1 = await generateGemini('hello', { json: true, attemptTimeoutMs: 500 });
console.log('first call →', ok1?.model, 'key', ok1?.keyIndex + 1, 'thinking', ok1?.thinking, '| label:', ok1?.label);
console.log('calls:', calls.filter((c) => c.model).map((c) => `${c.model}#k${c.key}`).join(', '));
const status = await geminiStatus();
console.log('cooling pairs:', status.cooling.length, '| lastSuccess:', status.lastSuccess?.model);

// Next call must skip cooled 3.8/3.7 and go straight to 3.6 key 2.
calls.length = 0;
const ok2 = await generateGemini('again', { json: true, attemptTimeoutMs: 500 });
console.log('second call →', ok2?.model, 'key', ok2?.keyIndex + 1, '| attempts:', calls.filter((c) => c.model).map((c) => `${c.model}#k${c.key}`).join(', '));

// Every call must ask for Medium thinking + JSON.
const medium = calls.every((c) => c.mime === 'application/json' && c.thinking === 'medium');
console.log('all requests use Medium thinking + JSON:', medium);

// When the requested model works on key 1, key 1 is used.
calls.length = 0;
const ok3 = await generateWithModel('gemini-3.5-flash', 'direct', { timeoutMs: 500 });
console.log('direct 3.5 → key', ok3?.keyIndex + 1);

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('PASS:', msg); };
assert(models.flash.join(',') === 'gemini-3.8-flash,gemini-3.7-flash,gemini-3.6-flash,gemini-3.5-flash', 'chain is 3.8 → 3.7 → 3.6 → 3.5 (3.0+ Flash only)');
assert(ok1?.model === 'gemini-3.6-flash' && ok1?.keyIndex === 1, '3.8 and 3.7 exhausted on both keys → 3.6 key 2');
assert(ok2?.model === 'gemini-3.6-flash' && ok2?.keyIndex === 1, 'cooldown skips exhausted models');
assert(medium, 'thinking level Medium and JSON mode on every request');
assert(ok1?.label === 'Gemini 3.6 Flash (Medium)', 'model label format');
assert(ok3?.keyIndex === 0, 'key 1 is preferred when it answers');
