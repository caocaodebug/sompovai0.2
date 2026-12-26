// Server-side API router. Pure Node, no dependencies, used by both the Vite dev
// server middleware and the production static server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { solveExercise, parseFormula, evaluateEssay, tryProvider, sanitizeDeep, normalizeText } from './engine.mjs';
import { buildPaper } from '../src/lib/examBuilder.js';
import { subjectById } from '../src/lib/curriculum.js';
import { EXAM_STYLES } from './examStyles.js';
import { generatePaperAI } from './examAI.js';
import { geminiConfigured, geminiStatus, fetchModels, modelLabel } from './gemini.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const RATE = new Map();

function tooMany(ip) {
  const now = Date.now();
  const win = 60_000, limit = 40;
  const arr = (RATE.get(ip) || []).filter((t) => now - t < win);
  arr.push(now);
  RATE.set(ip, arr);
  return arr.length > limit;
}

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 200_000) { reject(new Error('BODY_TOO_LARGE')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('BAD_JSON')); }
    });
    req.on('error', reject);
  });
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/;
const CYCLE_FILE = path.join(DATA_DIR, 'exam-cycle.json');

function readCycle() {
  try { const v = JSON.parse(fs.readFileSync(CYCLE_FILE, 'utf8')); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function writeCycle(cycle) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(CYCLE_FILE, JSON.stringify(cycle, null, 2)); } catch { /* best effort */ }
}
function examSlotKey(item) {
  const lessons = Array.isArray(item.lessons) ? [...item.lessons].sort() : [];
  return `${item.subject}|${lessons.join(',')}|${item.subject === 'khmer' ? item.essayType || 'discussion' : ''}`;
}
function nextStyle(cycle, slot) {
  const count = Number.isInteger(cycle[slot]) && cycle[slot] >= 0 ? cycle[slot] : 0;
  const index = count % EXAM_STYLES.length;
  cycle[slot] = count + 1;
  return {
    style: EXAM_STYLES[index],
    index,
    cycleNo: Math.floor(count / EXAM_STYLES.length) + 1,
    wrapped: count > 0 && index === 0,
  };
}

async function youtubeSearch({ query, subject, keyword, part }) {
  const token = process.env.YOUTUBE_ACCESS_TOKEN;
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!token && !apiKey) return { configured: false, reason: 'NO_YOUTUBE_CREDENTIALS' };
  const subjectName = subjectById(subject)?.name?.en || '';
  const bits = [query, subject && subject !== 'auto' ? subjectName : '', keyword === 'bacii' ? 'BACII' : keyword === 'g12' ? 'Grade 12' : 'BACII Grade 12', 'Cambodia'].filter(Boolean);
  const params = new URLSearchParams({
    part: 'snippet', type: 'video', maxResults: '12', q: bits.join(' ').trim(), videoEmbeddable: 'true', safeSearch: 'strict', relevanceLanguage: 'km', order: 'relevance',
  });
  if (!token) params.set('key', apiKey);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined,
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) {
      let message = `HTTP_${r.status}`;
      try { const j = await r.json(); message = j?.error?.message || message; } catch { /* ignore */ }
      return { configured: true, error: String(message).slice(0, 200) };
    }
    const data = await r.json();
    const videos = (data.items || []).map((it) => {
      const id = it.id?.videoId;
      if (!id) return null;
      return {
        id,
        title: it.snippet?.title || 'Video',
        channel: it.snippet?.channelTitle || '',
        summary: (it.snippet?.description || '').replace(/\s+/g, ' ').slice(0, 180),
        url: `https://www.youtube.com/watch?v=${id}`,
        embedUrl: `https://www.youtube.com/embed/${id}`,
        thumbnail: it.snippet?.thumbnails?.medium?.url || '',
        subject,
        tags: [keyword],
        part: part || 0,
        embedAllowed: true,
        source: 'youtube',
      };
    }).filter(Boolean);
    return { configured: true, videos };
  } catch (e) {
    return { configured: true, error: e?.name === 'AbortError' ? 'YOUTUBE_TIMEOUT' : 'YOUTUBE_NETWORK' };
  }
}

async function handle(req, res, pathname) {
  const queryUrl = new URL(req.url, 'http://localhost');
  const ip = req.socket?.remoteAddress || 'unknown';
  if (req.method === 'POST' && tooMany(ip)) return send(res, 429, { ok: false, error: 'RATE_LIMITED' });

  if (pathname === '/api/health') {
    const configured = geminiConfigured();
    const status = configured ? await geminiStatus() : null;
    const activeModel = status?.lastSuccess?.model || status?.models?.[0] || null;
    return send(res, 200, {
      ok: true,
      engine: configured ? 'gemini+local' : 'local',
      provider: configured ? 'gemini' : null,
      model: activeModel,
      modelLabel: activeModel ? modelLabel(activeModel) : null,
      models: status?.models || [],
      thinking: status?.thinking || 'medium',
      time: new Date().toISOString(),
    });
  }

  if (pathname === '/api/ai/models' && req.method === 'GET') {
    const force = queryUrl.searchParams.get('refresh') === '1';
    if (force) await fetchModels({ force: true });
    const status = await geminiStatus();
    return send(res, 200, { ok: true, data: status });
  }

  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  let body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { ok: false, error: e.message }); }

  if (pathname === '/api/exercise') {
    const problem = normalizeText(body.problem || '');
    const subject = ['auto', 'math', 'physics', 'chem', 'bio', 'khmer', 'english'].includes(body.subject) ? body.subject : 'auto';
    if (problem.length < 3) return send(res, 422, { ok: false, error: 'EMPTY_PROBLEM' });
    if (problem.length > 1800) return send(res, 422, { ok: false, error: 'PROBLEM_TOO_LONG' });
    try {
      const local = solveExercise(problem, subject);
      return send(res, 200, { ok: true, data: { ...local, engineLabel: 'Built-in exact solver' } });
    } catch (e) {
      if (e.code === 'NO_LOCAL_SOLVER' || e.message === 'NO_LOCAL_SOLVER') {
        const remote = await tryProvider('solve_exercise', { problem, subject });
        const checked = remote && sanitizeDeep(remote);
        if (checked && Array.isArray(checked.steps) && checked.steps.length >= 2 && checked.answer) {
          return send(res, 200, { ok: true, data: { ...checked, graph: checked.subject === 'math' || (subject === 'math') ? checked.graph || null : null } });
        }
        return send(res, 422, { ok: false, error: 'NO_SOLVER', message: 'The built-in solver covers quadratic equations, series RLC circuits and weak-acid pH. Add GOOGLE_GEMINI_AISTUDIO or GOOGLE_GEMINI_AISTUDIO2 on the server and retry if Gemini is available for open-ended problems.' });
      }
      return send(res, 422, { ok: false, error: e.message || 'SOLVE_FAILED' });
    }
  }

  if (pathname === '/api/formula') {
    const input = normalizeText(body.input || '');
    if (!input) return send(res, 422, { ok: false, error: 'EMPTY_FORMULA' });
    if (input.length > 400) return send(res, 422, { ok: false, error: 'FORMULA_TOO_LONG' });
    try {
      let data = parseFormula(input);
      if (!data.matched) {
        const remote = await tryProvider('parse_formula', { input });
        const checked = remote && sanitizeDeep(remote);
        if (checked && checked.formula) data = { ...checked, matched: false, engine: 'gemini', engineLabel: checked.engineLabel || 'AI model' };
      }
      return send(res, 200, { ok: true, data });
    } catch (e) { return send(res, 422, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/essay') {
    const text = normalizeText(body.text || '');
    const essayType = body.essayType === 'explanatory' ? 'explanatory' : 'discussion';
    if (text.length < 40) return send(res, 422, { ok: false, error: 'ESSAY_TOO_SHORT' });
    if (text.length > 12000) return send(res, 422, { ok: false, error: 'ESSAY_TOO_LONG' });
    try { return send(res, 200, { ok: true, data: evaluateEssay(text, essayType, normalizeText(body.prompt || '')) }); }
    catch (e) { return send(res, 422, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/exam') {
    const queue = Array.isArray(body.queue) ? body.queue : [];
    if (!queue.length || queue.length > 6) return send(res, 422, { ok: false, error: 'BAD_QUEUE' });
    const seed = Number.isFinite(body.seed) ? Number(body.seed) : 1;
    try {
      const local = buildPaper(queue, seed);
      const cycle = readCycle();
      const papers = await Promise.all(queue.map(async (item, i) => {
        const slot = examSlotKey(item);
        const pick = nextStyle(cycle, slot);
        let ai = null;
        if (geminiConfigured()) {
          try { ai = await generatePaperAI(item, pick.style, { seed: seed + i }); } catch { ai = null; }
        }
        const base = ai?.paper || local[i];
        return {
          ...base,
          style: {
            id: pick.style.id,
            name: pick.style.name,
            index: pick.index,
            total: EXAM_STYLES.length,
            cycleNo: pick.cycleNo,
            wrapped: pick.wrapped,
            next: EXAM_STYLES[(pick.index + 1) % EXAM_STYLES.length].name,
            nextIsRestart: pick.index === EXAM_STYLES.length - 1,
          },
          engine: ai ? 'gemini' : 'local',
          engineLabel: ai ? ai.engineLabel : 'Local builder',
          model: ai?.model || null,
        };
      }));
      writeCycle(cycle);
      const usedAi = papers.some((p) => p.engine === 'gemini');
      return send(res, 200, { ok: true, data: { papers, engine: usedAi ? 'gemini' : 'local', style: papers[0]?.style || null } });
    } catch (e) { return send(res, 422, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/waitlist') {
    const email = normalizeText(body.email || '').slice(0, 200);
    if (!EMAIL_RE.test(email)) return send(res, 422, { ok: false, error: 'BAD_EMAIL' });
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.appendFileSync(path.join(DATA_DIR, 'waitlist.jsonl'), JSON.stringify({ email, at: new Date().toISOString() }) + '\n');
    } catch { /* storage is best-effort on small hosts */ }
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/videos') {
    // Source 1: YouTube Data API v3 when YOUTUBE_API_KEY or YOUTUBE_ACCESS_TOKEN is set.
    const q = normalizeText(body.query || '').toLowerCase();
    const subject = body.subject || 'auto';
    const keywordFilter = body.keyword || 'both';
    const part = Number(body.part || 0);
    const yt = await youtubeSearch({ query: normalizeText(body.query || ''), subject, keyword: keywordFilter, part });
    if (yt.configured && yt.videos?.length) {
      return send(res, 200, { ok: true, data: { videos: yt.videos, configured: true, source: 'youtube', sourceCount: yt.videos.length, reason: null } });
    }
    // Source 2: curated entries in data/videos.json (owner-verified).
    let list = [];
    try { list = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'videos.json'), 'utf8')); } catch { list = []; }
    const filtered = (Array.isArray(list) ? list : []).filter((v) => {
      if (subject !== 'auto' && v.subject !== subject) return false;
      if (keywordFilter !== 'both' && !(v.tags || []).includes(keywordFilter)) return false;
      if (part > 0 && Number(v.part) !== part) return false;
      if (q && !(`${v.title || ''} ${v.channel || ''}`.toLowerCase().includes(q))) return false;
      return v.embedAllowed === true;
    });
    if (filtered.length) {
      return send(res, 200, { ok: true, data: { videos: filtered, configured: true, source: 'curated', sourceCount: filtered.length, reason: yt.error || null } });
    }
    const reason = !yt.configured ? 'NO_YOUTUBE_CREDENTIALS' : (yt.error || 'NO_RESULTS');
    const message = reason === 'NO_YOUTUBE_CREDENTIALS'
      ? 'Add YOUTUBE_API_KEY or YOUTUBE_ACCESS_TOKEN on the server, or put checked entries in data/videos.json.'
      : `YouTube could not return videos (${reason}).`;
    return send(res, 200, { ok: true, data: { videos: [], configured: false, source: 'none', sourceCount: 0, reason, message } });
  }

  return send(res, 404, { ok: false, error: 'NOT_FOUND' });
}

export function attachApi(req, res) {
  const url = new URL(req.url, 'http://localhost');
  handle(req, res, url.pathname).catch(() => send(res, 500, { ok: false, error: 'SERVER_ERROR' }));
}
