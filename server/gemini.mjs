// Google Gemini provider (server only). Keys never leave this process.
// Features 'gemini-3.8-flash' (Medium thinking) first, falling back to
// 'gemini-3.7-flash' (Medium thinking) when quota/credit is exhausted, and
// then any discovered newer/compatible Flash text models across configured keys.
import { GoogleGenAI } from '@google/genai';

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
export const FEATURED_MODEL = 'gemini-3.8-flash';
export const FALLBACK_FLASH = [
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];
const MODEL_TTL = 10 * 60 * 1000;
const DEFAULT_THINKING = 'medium';

const cache = { at: 0, all: [], flash: [...FALLBACK_FLASH] };
const cooldown = new Map(); // "<keyIndex>:<model>" -> until (ms)
let lastSuccess = null;
let lastFailures = [];
let keyInvalid = false;

function keyList() {
  const raw = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GEMINI_AISTUDIO,
    process.env.GOOGLE_GEMINI_AISTUDIO2,
  ]
    .map((k) => (typeof k === 'string' ? k.trim() : ''))
    .filter((k) => k && !/^your_|^placeholder|^replace_/i.test(k));
  return [...new Set(raw)];
}

function keyName(index) {
  if (index === 0) return process.env.GEMINI_API_KEY ? 'GEMINI_API_KEY' : 'GEMINI_KEY_1';
  return `GEMINI_KEY_${index + 1}`;
}

function sanitizeMsg(msg) {
  let s = String(msg || '');
  for (const k of keyList()) {
    if (k && k.length > 6) s = s.split(k).join('[REDACTED]');
  }
  return s.slice(0, 320);
}

function makeClient(apiKey, apiVersion) {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function geminiConfigured() {
  return keyList().length > 0;
}

export function modelLabel(model, thinking = DEFAULT_THINKING) {
  if (!model) return 'Gemini 3.8 Flash (Medium)';
  const m = /^gemini-(\d+(?:\.\d+)?)-flash(?:-preview)?$/.exec(model);
  const name = m ? `Gemini ${m[1]} Flash` : model === 'gemini-helium' ? 'Gemini Flash' : model;
  const level = thinking ? thinking.charAt(0).toUpperCase() + thinking.slice(1) : 'Medium';
  return `${name} (${level})`;
}

function rankFlashModels(discoveredIds = []) {
  const preferred = [...FALLBACK_FLASH];
  const extras = discoveredIds
    .filter((id) => /^gemini-(?:3(?:\.\d+)?|2\.5)-flash(?:-preview)?$/.test(id) && !preferred.includes(id))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  return [...preferred, ...extras];
}

export async function fetchModels({ force = false } = {}) {
  const fresh = cache.at && Date.now() - cache.at < MODEL_TTL;
  if (!force && fresh) return cache;
  const all = [];
  const seen = new Set();
  const discoveredIds = [];
  let anyValidKey = false;

  for (const key of keyList()) {
    if (!key) continue;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch(`${API_ROOT}/models?key=${encodeURIComponent(key)}&pageSize=200`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) continue;
      anyValidKey = true;
      const data = await r.json();
      for (const m of data.models || []) {
        const id = String(m.name || '').replace(/^models\//, '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        discoveredIds.push(id);
        const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        all.push({
          id,
          displayName: m.displayName || id,
          version: m.version || '',
          textGeneration: methods.includes('generateContent'),
        });
      }
    } catch { /* keep fallback list */ }
  }

  if (anyValidKey) keyInvalid = false;
  cache.at = Date.now();
  cache.all = all;
  cache.flash = rankFlashModels(discoveredIds);
  return cache;
}

export async function modelChain() {
  const { flash } = await fetchModels();
  const keys = keyList();
  const chain = [];
  for (const model of flash) {
    keys.forEach((k, i) => {
      if (k) chain.push({ model, keyIndex: i, keyName: keyName(i), thinking: DEFAULT_THINKING });
    });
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

function extractCitations(interaction) {
  const sources = [];
  const seen = new Set();
  for (const step of interaction?.steps || []) {
    if (step?.type === 'model_output') {
      for (const block of step.content || []) {
        if (block?.type === 'text') {
          for (const ann of block.annotations || []) {
            if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title || '' });
            }
          }
        }
      }
    }
  }
  return sources;
}

async function callViaInteractions(key, model, prompt, opts, timeoutMs) {
  const thinkingLevel = opts.thinkingLevel || DEFAULT_THINKING;
  const ai = makeClient(key);
  const params = {
    model,
    input: prompt,
    store: false,
  };
  if (opts.systemInstruction) params.system_instruction = opts.systemInstruction;
  if (Array.isArray(opts.tools) && opts.tools.length) params.tools = opts.tools;
  if (opts.json !== false && !params.tools) {
    params.response_format = { type: 'text', mime_type: 'application/json' };
  }
  const genCfg = { thinking_level: thinkingLevel };
  if (opts.maxOutputTokens) genCfg.max_output_tokens = opts.maxOutputTokens;
  if (Number.isInteger(opts.seed)) genCfg.seed = opts.seed;
  params.generation_config = genCfg;

  let timer;
  try {
    const interaction = await Promise.race([
      ai.interactions.create(params),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('TIMEOUT');
          err.name = 'AbortError';
          reject(err);
        }, timeoutMs);
      }),
    ]);
    clearTimeout(timer);
    const text = String(interaction?.output_text || '').trim();
    const sources = extractCitations(interaction);
    return { ok: Boolean(text || sources.length), text, sources, thinkingLevel };
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
}

async function callOne(key, keyIndex, model, prompt, opts = {}) {
  const thinkingLevel = opts.thinkingLevel || DEFAULT_THINKING;
  const timeoutMs = opts.timeoutMs || 26000;
  try {
    const res = await callViaInteractions(key, model, prompt, opts, timeoutMs);
    if (!res.ok) {
      setCooldown(keyIndex, model, 60 * 1000);
      return { ok: false, status: 500, error: 'EMPTY_RESPONSE' };
    }
    keyInvalid = false;
    return res;
  } catch (e) {
    const status = Number(e?.status || e?.statusCode || e?.code || 0);
    const rawErr = e?.body || e?.rawBody || (e?.data$ ? JSON.stringify(e.data$) : '') || e?.message || 'ERROR';
    const msg = sanitizeMsg(rawErr);
    if (/API_KEY_INVALID|API key not valid/i.test(msg)) {
      keyInvalid = true;
      setCooldown(keyIndex, model, 15 * 60 * 1000);
    } else if (status === 400 || status === 401 || status === 403) {
      setCooldown(keyIndex, model, 15 * 60 * 1000);
    } else if (status === 404) {
      setCooldown(keyIndex, model, 10 * 60 * 1000);
    } else if (status === 429 || status === 503) {
      setCooldown(keyIndex, model, 90 * 1000);
    } else {
      setCooldown(keyIndex, model, 45 * 1000);
    }
    return { ok: false, status, error: e?.name === 'AbortError' ? 'TIMEOUT' : msg };
  }
}

function pickSuccess(results, model, failures, thinkingLevel) {
  for (const { p, res } of results) {
    if (res.ok) {
      lastSuccess = {
        model,
        label: modelLabel(model, thinkingLevel),
        keyIndex: p.i,
        keyName: keyName(p.i),
        at: new Date().toISOString(),
      };
      lastFailures = failures;
      return {
        text: res.text,
        sources: res.sources || [],
        model,
        keyIndex: p.i,
        keyName: keyName(p.i),
        thinking: thinkingLevel,
        label: modelLabel(model, thinkingLevel),
      };
    }
    failures.push({ model, key: keyName(p.i), status: res.status, error: res.error });
  }
  return null;
}

// Ask Gemini 3.8 Flash (Medium) first, falling back to 3.7 Flash (Medium) and the rest of the chain.
export async function generateGemini(prompt, opts = {}) {
  if (!geminiConfigured()) return null;
  const { flash } = await fetchModels();
  const keys = keyList();
  const thinkingLevel = opts.thinkingLevel || DEFAULT_THINKING;
  const deadline = Date.now() + (opts.overallMs || 65000);
  const failures = [];

  for (let mi = 0; mi < flash.length; mi++) {
    const model = flash[mi];
    const isLast = mi === flash.length - 1;
    let active = keys.map((k, i) => ({ k, i })).filter(({ k, i }) => k && !isCooling(i, model));
    if (!active.length) {
      failures.push({ model, error: 'COOLDOWN' });
      continue;
    }
    const remaining = deadline - Date.now();
    if (remaining < 3000) break;
    const timeoutMs = Math.min(remaining, isLast ? (opts.lastTimeoutMs || 35000) : (opts.attemptTimeoutMs || 28000));
    let results = await Promise.all(active.map(async (p) => ({
      p,
      res: await callOne(p.k, p.i, model, prompt, { ...opts, thinkingLevel, timeoutMs }),
    })));
    results.sort((a, b) => a.p.i - b.p.i);
    let hit = pickSuccess(results, model, failures, thinkingLevel);
    if (hit) return hit;

    const transient = results.some(({ res }) => [429, 503, 0].includes(res.status));
    if (transient && Date.now() + 2000 < deadline) {
      await new Promise((r) => setTimeout(r, 900));
      const retryTimeout = Math.min(deadline - Date.now(), 25000);
      if (retryTimeout > 3000) {
        results = await Promise.all(active.map(async (p) => ({
          p,
          res: await callOne(p.k, p.i, model, prompt, { ...opts, thinkingLevel, timeoutMs: retryTimeout }),
        })));
        results.sort((a, b) => a.p.i - b.p.i);
        hit = pickSuccess(results, model, failures, thinkingLevel);
        if (hit) return hit;
      }
    }
  }
  lastFailures = failures;
  return null;
}

export async function generateWithModel(model, prompt, opts = {}) {
  const keys = keyList();
  const thinkingLevel = opts.thinkingLevel || DEFAULT_THINKING;
  const results = await Promise.all(
    keys.map(async (k, i) => (k ? { i, res: await callOne(k, i, model, prompt, { timeoutMs: opts.timeoutMs || 20000, thinkingLevel, ...opts }) } : null))
  ).then((arr) => arr.filter(Boolean));
  results.sort((a, b) => a.i - b.i);
  const hit = results.find((r) => r.res.ok);
  if (!hit) return null;
  return {
    text: hit.res.text,
    sources: hit.res.sources || [],
    model,
    keyIndex: hit.i,
    keyName: keyName(hit.i),
    thinking: thinkingLevel,
    label: modelLabel(model, thinkingLevel),
  };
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
  const cooling = [...cooldown.entries()]
    .filter(([, until]) => until > now)
    .map(([k, until]) => ({ pair: k, retryInSeconds: Math.round((until - now) / 1000) }));
  return {
    configured: geminiConfigured() && !keyInvalid,
    hasKey: geminiConfigured(),
    keyInvalid,
    provider: 'gemini',
    featuredModel: FEATURED_MODEL,
    featuredLabel: modelLabel(FEATURED_MODEL, DEFAULT_THINKING),
    thinking: DEFAULT_THINKING,
    models: flash,
    chain: flash.map((m) => ({ model: m, label: modelLabel(m, DEFAULT_THINKING), keys: keyList().length })),
    allModels: all,
    lastSuccess,
    lastFailures,
    cooling,
  };
}
