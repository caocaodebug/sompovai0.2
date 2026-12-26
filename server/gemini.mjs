// Google Gemini provider (server only). Keys never leave this process.
// Model cycle: every available "gemini-<version>-flash" model, highest version
// first (3.8 -> 3.7 -> 3.6 -> 3.5 ...), each with key 1 then key 2, always at
// Medium thinking level. A model/key pair that runs out (429/503), is missing
// (404) or does not answer is cooled down and the cycle moves to the next one.

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
const FALLBACK_FLASH = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash'];
const MODEL_TTL = 10 * 60 * 1000;
const THINKING_LEVEL = 'medium';

const cache = { at: 0, all: [], flash: [] };
const cooldown = new Map(); // "<keyIndex>:<model>" -> until (ms)
let lastSuccess = null;
let lastFailures = [];

function keyList() {
  return [process.env.GOOGLE_GEMINI_AISTUDIO, process.env.GOOGLE_GEMINI_AISTUDIO2];
}
function keyName(index) {
  return index === 0 ? 'GOOGLE_GEMINI_AISTUDIO' : 'GOOGLE_GEMINI_AISTUDIO2';
}

export function geminiConfigured() {
  return keyList().some((k) => typeof k === 'string' && k.trim().length > 0);
}

function flashVersion(id) {
  const m = /^gemini-(\d+(?:\.\d+)?)-flash$/.exec(id);
  return m ? Number(m[1]) : NaN;
}

export function modelLabel(model, thinking = THINKING_LEVEL) {
  if (!model) return 'Gemini (Medium)';
  const m = /^gemini-(\d+(?:\.\d+)?)-flash(?:-preview)?$/.exec(model);
  const name = m ? `Gemini ${m[1]} Flash` : model;
  const level = thinking ? thinking.charAt(0).toUpperCase() + thinking.slice(1) : '';
  return level ? `${name} (${level})` : name;
}

// Fetch every model visible to both keys. The fallback chain is the plain
// text Flash family, sorted from newest version to oldest.
export async function fetchModels({ force = false } = {}) {
  const fresh = cache.at && Date.now() - cache.at < MODEL_TTL;
  if (!force && fresh) return cache;
  const all = [];
  const seen = new Set();
  for (const key of keyList()) {
    if (!key) continue;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const r = await fetch(`${API_ROOT}/models?key=${encodeURIComponent(key)}&pageSize=200`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) continue;
      const data = await r.json();
      for (const m of data.models || []) {
        const id = String(m.name || '').replace(/^models\//, '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        all.push({
          id,
          displayName: m.displayName || id,
          version: m.version || '',
          textGeneration: methods.includes('generateContent'),
        });
      }
    } catch { /* keep the other key's list */ }
  }
  const flash = all
    .map((m) => m.id)
    .filter((id) => /^gemini-\d+(?:\.\d+)?-flash$/.test(id))
    .filter((id) => flashVersion(id) >= 3)
    .sort((a, b) => flashVersion(b) - flashVersion(a));
  cache.at = Date.now();
  cache.all = all;
  cache.flash = flash.length ? flash : FALLBACK_FLASH;
  return cache;
}

export async function modelChain() {
  const { flash } = await fetchModels();
  const keys = keyList();
  const chain = [];
  for (const model of flash) {
    keys.forEach((k, i) => { if (k) chain.push({ model, keyIndex: i, keyName: keyName(i), thinking: THINKING_LEVEL }); });
  }
  return chain;
}

function coolKey(keyIndex, model) { return `${keyIndex}:${model}`; }
function isCooling(keyIndex, model) {
  return (cooldown.get(coolKey(keyIndex, model)) || 0) > Date.now();
}
function setCooldown(keyIndex, model, ms) {
  cooldown.set(coolKey(keyIndex, model), Date.now() + ms);
}

async function callOne(key, keyIndex, model, prompt, opts) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      thinkingConfig: { thinkingLevel: THINKING_LEVEL },
      ...(opts.json !== false ? { responseMimeType: 'application/json' } : {}),
      ...(opts.maxOutputTokens ? { maxOutputTokens: opts.maxOutputTokens } : {}),
      ...(opts.temperature != null ? { temperature: opts.temperature } : {}),
    },
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 15000);
  try {
    const r = await fetch(`${API_ROOT}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) {
      let message = `HTTP_${r.status}`;
      try { const j = await r.json(); message = j?.error?.message || j?.error?.status || message; } catch { /* ignore */ }
      const ms = [400, 401, 403].includes(r.status) ? 60 * 60 * 1000
        : r.status === 404 ? 12 * 60 * 60 * 1000
          : 10 * 60 * 1000;
      setCooldown(keyIndex, model, ms);
      return { ok: false, status: r.status, error: String(message).slice(0, 200) };
    }
    const data = await r.json();
    const parts = data?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts) ? parts.map((p) => p?.text || '').join('').trim() : '';
    if (!text) {
      setCooldown(keyIndex, model, 2 * 60 * 1000);
      return { ok: false, status: r.status, error: 'EMPTY_RESPONSE' };
    }
    return { ok: true, text, usage: data?.usageMetadata || null };
  } catch (e) {
    clearTimeout(timer);
    setCooldown(keyIndex, model, 3 * 60 * 1000);
    return { ok: false, status: 0, error: e?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK' };
  }
}

function pickSuccess(results, model, failures) {
  for (const { p, res } of results) {
    if (res.ok) {
      lastSuccess = { model, keyIndex: p.i, keyName: keyName(p.i), at: new Date().toISOString() };
      lastFailures = failures;
      return { text: res.text, model, keyIndex: p.i, keyName: keyName(p.i), thinking: THINKING_LEVEL, label: modelLabel(model) };
    }
    failures.push({ model, key: keyName(p.i), status: res.status, error: res.error });
  }
  return null;
}

// Ask the best available model. Returns null when no model/key answers, so
// callers can fall back to the local engine.
export async function generateGemini(prompt, opts = {}) {
  if (!geminiConfigured()) return null;
  const { flash } = await fetchModels();
  const keys = keyList();
  const deadline = Date.now() + (opts.overallMs || 90000);
  const failures = [];
  for (let mi = 0; mi < flash.length; mi++) {
    const model = flash[mi];
    const isLast = mi === flash.length - 1;
    const active = keys.map((k, i) => ({ k, i })).filter(({ k, i }) => k && !isCooling(i, model));
    if (!active.length) { failures.push({ model, error: 'COOLDOWN' }); continue; }
    const remaining = deadline - Date.now();
    if (remaining < 4000) break;
    const timeoutMs = Math.min(remaining, isLast ? (opts.lastTimeoutMs || 45000) : (opts.attemptTimeoutMs || 8000));
    let results = await Promise.all(active.map(async (p) => ({
      p,
      res: await callOne(p.k, p.i, model, prompt, { ...opts, timeoutMs }),
    })));
    // Prefer the first key when both answer.
    results.sort((a, b) => a.p.i - b.p.i);
    let hit = pickSuccess(results, model, failures);
    if (hit) return hit;
    // Last model: one gentle retry for transient "high demand" (503/429).
    const transient = results.every(({ res }) => [429, 503].includes(res.status));
    if (isLast && transient && Date.now() + 2000 < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      const retryTimeout = Math.min(deadline - Date.now(), 25000);
      if (retryTimeout > 3000) {
        results = await Promise.all(active.map(async (p) => ({
          p,
          res: await callOne(p.k, p.i, model, prompt, { ...opts, timeoutMs: retryTimeout }),
        })));
        results.sort((a, b) => a.p.i - b.p.i);
        hit = pickSuccess(results, model, failures);
        if (hit) return hit;
      }
    }
  }
  lastFailures = failures;
  return null;
}

/** Ask a specific model (used only for diagnostics). */
export async function generateWithModel(model, prompt, opts = {}) {
  const keys = keyList();
  const results = await Promise.all(keys.map(async (k, i) => (k ? { i, res: await callOne(k, i, model, prompt, { timeoutMs: opts.timeoutMs || 15000, ...opts }) } : null)).filter(Boolean));
  results.sort((a, b) => a.i - b.i);
  const hit = results.find((r) => r.res.ok);
  if (!hit) return null;
  return { text: hit.res.text, model, keyIndex: hit.i, keyName: keyName(hit.i), thinking: THINKING_LEVEL, label: modelLabel(model) };
}

export function parseJsonLoose(text) {
  if (typeof text !== 'string') return null;
  let s = text.trim();
  s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  s = s.slice(start, end + 1);
  s = s.replace(/\\'/g, "'").replace(/,\s*([}\]])/g, '$1');
  try { return JSON.parse(s); } catch {
    try { return JSON.parse(s.replace(/\n/g, '\\n')); } catch { return null; }
  }
}

export async function geminiStatus() {
  const { all, flash } = await fetchModels().catch(() => ({ all: [], flash: FALLBACK_FLASH }));
  const now = Date.now();
  const cooling = [...cooldown.entries()].filter(([, until]) => until > now).map(([k, until]) => ({ pair: k, retryInSeconds: Math.round((until - now) / 1000) }));
  return {
    configured: geminiConfigured(),
    provider: 'gemini',
    thinking: THINKING_LEVEL,
    models: flash,
    chain: flash.map((m) => ({ model: m, label: modelLabel(m), keys: keyList().filter(Boolean).length })),
    allModels: all,
    lastSuccess,
    lastFailures,
    cooling,
  };
}
