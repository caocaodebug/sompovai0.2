// Server-side API router. Used by both Vite dev middleware and production server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { solveExercise, parseFormula, evaluateEssay, tryProvider, sanitizeDeep, normalizeText } from './engine.mjs';
import { buildPaper } from '../src/lib/examBuilder.js';
import { subjectById, lessonById } from '../src/lib/curriculum.js';
import { EXAM_STYLES } from './examStyles.js';
import { generatePaperAI } from './examAI.js';
import { geminiConfigured, geminiStatus, fetchModels, modelLabel, generateGemini, FEATURED_MODEL } from './gemini.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const RATE = new Map();
const VIDEO_CACHE = new Map();

function tooMany(ip) {
  const now = Date.now();
  const win = 60_000, limit = 60;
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

export function extractYouTubeId(input) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const m = /^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/.exec(u.pathname);
      if (m) return m[1];
    }
  } catch { /* ignore */ }
  return null;
}

async function verifyYouTubeOembed(id, meta = {}) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const data = await r.json();
    if (!data?.title) return null;
    return {
      id,
      title: data.title,
      channel: data.author_name || meta.channel || 'YouTube',
      summary: meta.summary || '',
      url: watchUrl,
      embedUrl: `https://www.youtube.com/embed/${id}?rel=0`,
      thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      subject: meta.subject || 'auto',
      lessonId: meta.lessonId || '',
      tags: meta.tags || ['bacii', 'g12'],
      part: meta.part || 0,
      embedAllowed: true,
      source: meta.source || 'gemini-search',
    };
  } catch {
    return null;
  }
}

async function youtubeSearch({ query, subject, lessonId, keyword, part }) {
  const token = process.env.YOUTUBE_ACCESS_TOKEN;
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!token && !apiKey) return { configured: false, reason: 'NO_YOUTUBE_CREDENTIALS' };
  const subjectName = subjectById(subject)?.name?.en || '';
  const lessonObj = lessonId ? lessonById(lessonId) : null;
  const bits = [
    query,
    subject && subject !== 'auto' ? subjectName : '',
    lessonObj ? lessonObj.title.en : '',
    keyword === 'bacii' ? 'BACII' : keyword === 'g12' ? 'Grade 12' : 'BACII Grade 12',
    'Cambodia',
  ].filter(Boolean);
  const params = new URLSearchParams({
    part: 'snippet', type: 'video', maxResults: '12', q: bits.join(' ').trim(), videoEmbeddable: 'true', safeSearch: 'strict', relevanceLanguage: 'km', order: 'relevance',
  });
  if (!token) params.set('key', apiKey);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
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
        embedUrl: `https://www.youtube.com/embed/${id}?rel=0`,
        thumbnail: it.snippet?.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        subject,
        lessonId: lessonId || '',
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

async function youtubePublicSearch({ query, subject, lessonId, keyword, part }) {
  const cacheKey = JSON.stringify({ kind: 'yt-pub', q: (query || '').toLowerCase(), subject, lessonId, keyword, part });
  const hit = VIDEO_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.videos;

  const subjectObj = subject && subject !== 'auto' ? subjectById(subject) : null;
  const lessonObj = lessonId ? lessonById(lessonId) : null;
  const formulaObj = lessonObj && part > 0 ? lessonObj.formulas[part - 1] : null;
  const searchTerms = [
    query,
    lessonObj ? lessonObj.title.en : '',
    formulaObj ? formulaObj.title.en : '',
    !lessonObj && subjectObj ? subjectObj.name.en : '',
    keyword === 'g12' ? 'Grade 12' : 'BACII',
    subject === 'khmer' || subject === 'english' ? 'Cambodia' : 'Cambodia Grade 12',
  ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  const fetchYtCandidates = async (searchStr) => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const r = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(searchStr)}&sp=EgIQAQ%3D%3D`,
        {
          headers: {
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
            'accept-language': 'en-US,en;q=0.9,km;q=0.8',
          },
          signal: ctrl.signal,
        },
      );
      clearTimeout(timer);
      if (!r.ok) return [];
      const html = await r.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
      if (!match) return [];
      const data = JSON.parse(match[1]);
      const found = [];
      const seen = new Set();
      const walk = (node) => {
        if (!node || typeof node !== 'object' || found.length >= 16) return;
        const vr = node.videoRenderer;
        if (vr && vr.videoId && /^[A-Za-z0-9_-]{11}$/.test(vr.videoId) && !seen.has(vr.videoId)) {
          seen.add(vr.videoId);
          const title = (vr.title?.runs || []).map((x) => x.text).join('').trim();
          const channel = (vr.ownerText?.runs || []).map((x) => x.text).join('').trim();
          const duration = vr.lengthText?.simpleText || '';
          const desc = (vr.detailedMetadataSnippets?.[0]?.snippetText?.runs || []).map((x) => x.text).join('').trim();
          if (title) found.push({ id: vr.videoId, title, channel, duration, summary: desc.slice(0, 180) });
        }
        for (const v of Object.values(node)) {
          if (v && typeof v === 'object') walk(v);
        }
      };
      walk(data);
      return found;
    } catch {
      return [];
    }
  };

  let candidates = await fetchYtCandidates(searchTerms || 'BACII Grade 12 Cambodia');
  if (!candidates.length && subjectObj) {
    candidates = await fetchYtCandidates(`${subjectObj.name.en} BACII Grade 12 Cambodia`);
  }
  if (!candidates.length) return [];

  const verified = await Promise.all(
    candidates.slice(0, 10).map(async (c) => {
      const base = await verifyYouTubeOembed(c.id, {
        subject,
        lessonId,
        part: part || 0,
        channel: c.channel,
        summary: c.summary || (c.duration ? `Duration ${c.duration}` : ''),
        tags: [keyword === 'both' ? 'bacii' : keyword, 'g12'],
        source: 'youtube',
      });
      return base ? { ...base, duration: c.duration || '' } : null;
    }),
  );
  const videos = verified.filter(Boolean);
  if (videos.length) VIDEO_CACHE.set(cacheKey, { at: Date.now(), videos });
  return videos;
}

async function geminiGroundedVideoSearch({ query, subject, lessonId, keyword, part }) {
  if (!geminiConfigured()) return [];
  const cacheKey = JSON.stringify({ query: query.toLowerCase(), subject, lessonId, keyword, part });
  const hit = VIDEO_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.videos;

  const subjectObj = subject && subject !== 'auto' ? subjectById(subject) : null;
  const lessonObj = lessonId ? lessonById(lessonId) : null;
  const formulaObj = lessonObj && part > 0 ? lessonObj.formulas[part - 1] : null;
  const topicText = [
    query,
    lessonObj ? `${lessonObj.title.en} (${lessonObj.title.km})` : '',
    formulaObj ? formulaObj.title.en : '',
    subjectObj ? `${subjectObj.name.en} (${subjectObj.name.km})` : 'Grade 12 BACII',
  ].filter(Boolean).join(' — ');

  const searchPrompt = `Search YouTube (site:youtube.com) for Cambodian Grade 12 / BACII (បាក់ឌុប / ទី១២) educational tutorial videos teaching: ${topicText}. ${keyword === 'bacii' ? 'Focus on BACII exam prep.' : keyword === 'g12' ? 'Focus on Grade 12 curriculum lessons.' : ''} List real YouTube watch links (youtube.com/watch?v=...) from teachers or MoEYS / E-School Cambodia channels with brief summaries.`;

  const res = await generateGemini(searchPrompt, {
    json: false,
    thinkingLevel: 'medium',
    tools: [{ type: 'google_search' }],
    attemptTimeoutMs: 18000,
    lastTimeoutMs: 22000,
    overallMs: 28000,
  });
  if (!res) return [];

  const candidateIds = new Map();
  for (const src of res.sources || []) {
    const id = extractYouTubeId(src.url);
    if (id && !candidateIds.has(id)) {
      candidateIds.set(id, { title: src.title || '' });
    }
  }
  const urlMatches = String(res.text || '').matchAll(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/g);
  for (const m of urlMatches) {
    if (m[1] && !candidateIds.has(m[1])) candidateIds.set(m[1], {});
  }

  const ids = [...candidateIds.keys()].slice(0, 8);
  if (!ids.length) return [];
  const verified = await Promise.all(
    ids.map((id) => verifyYouTubeOembed(id, {
      subject,
      lessonId,
      part: part || 0,
      tags: ['bacii', 'g12'],
      source: 'gemini-search',
    }))
  );
  const videos = verified.filter(Boolean);
  if (videos.length) VIDEO_CACHE.set(cacheKey, { at: Date.now(), videos });
  return videos;
}

async function handle(req, res, pathname) {
  const queryUrl = new URL(req.url, 'http://localhost');
  const ip = req.socket?.remoteAddress || 'unknown';
  if (req.method === 'POST' && tooMany(ip)) return send(res, 429, { ok: false, error: 'RATE_LIMITED' });

  if (pathname === '/api/health') {
    const configured = geminiConfigured();
    const status = configured ? await geminiStatus() : null;
    const activeModel = status?.lastSuccess?.model || status?.featuredModel || FEATURED_MODEL;
    const thinking = status?.thinking || 'medium';
    return send(res, 200, {
      ok: true,
      engine: configured ? 'gemini+local' : 'local',
      provider: configured ? 'gemini' : null,
      model: configured ? activeModel : null,
      modelLabel: configured ? modelLabel(activeModel, thinking) : null,
      featuredModel: FEATURED_MODEL,
      models: status?.models || [],
      thinking,
      time: new Date().toISOString(),
    });
  }

  if ((pathname === '/api/download-design' || pathname === '/study-sanctuary-design.zip') && (req.method === 'GET' || req.method === 'HEAD')) {
    const zipPath = path.join(__dirname, '..', 'public', 'study-sanctuary-design.zip');
    if (fs.existsSync(zipPath)) {
      const stat = fs.statSync(zipPath);
      res.statusCode = 200;
      res.setHeader('content-type', 'application/zip');
      res.setHeader('content-disposition', 'attachment; filename="study-sanctuary-design.zip"');
      res.setHeader('content-length', stat.size);
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(zipPath).pipe(res);
    }
    return send(res, 404, { ok: false, error: 'NOT_FOUND' });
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

    // Feature Gemini 3.8 Flash (Medium) first when configured.
    if (geminiConfigured()) {
      const remote = await tryProvider('solve_exercise', { problem, subject });
      const checked = remote && sanitizeDeep(remote);
      if (checked && Array.isArray(checked.steps) && checked.steps.length >= 2 && checked.answer) {
        const effSubject = checked.subject || (subject === 'auto' ? 'math' : subject);
        return send(res, 200, {
          ok: true,
          data: {
            ...checked,
            subject: effSubject,
            graph: effSubject === 'math' ? checked.graph || null : null,
          },
        });
      }
    }

    // Fallback to deterministic exact local solver for Grade 12 math/science problems.
    try {
      const local = solveExercise(problem, subject);
      return send(res, 200, { ok: true, data: { ...local, engineLabel: 'Built-in exact solver' } });
    } catch (e) {
      if (e.code === 'NO_LOCAL_SOLVER' || e.message === 'NO_LOCAL_SOLVER') {
        return send(res, 422, {
          ok: false,
          error: 'NO_SOLVER',
          message: 'Write the equation or values clearly (for example: z^2 - 6z + 13 = 0, derivative of x^3 - 4x, integral of 2x + 1, RLC with R, L, C, or pH with M and Ka).',
        });
      }
      return send(res, 422, { ok: false, error: e.message || 'SOLVE_FAILED' });
    }
  }

  if (pathname === '/api/formula') {
    const input = normalizeText(body.input || '');
    if (!input) return send(res, 422, { ok: false, error: 'EMPTY_FORMULA' });
    if (input.length > 400) return send(res, 422, { ok: false, error: 'FORMULA_TOO_LONG' });
    try {
      if (geminiConfigured()) {
        const remote = await tryProvider('parse_formula', { input });
        const checked = remote && sanitizeDeep(remote);
        if (checked && checked.latex && checked.title) {
          return send(res, 200, {
            ok: true,
            data: { ...checked, matched: true, engine: 'gemini', engineLabel: checked.engineLabel || modelLabel(FEATURED_MODEL) },
          });
        }
      }
      const data = parseFormula(input);
      return send(res, 200, { ok: true, data });
    } catch (e) { return send(res, 422, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/essay') {
    const text = normalizeText(body.text || '');
    const essayType = body.essayType === 'explanatory' ? 'explanatory' : 'discussion';
    const prompt = normalizeText(body.prompt || '');
    if (text.length < 40) return send(res, 422, { ok: false, error: 'ESSAY_TOO_SHORT' });
    if (text.length > 12000) return send(res, 422, { ok: false, error: 'ESSAY_TOO_LONG' });
    try {
      if (geminiConfigured()) {
        const remote = await tryProvider('evaluate_essay', { text, essayType, prompt });
        const checked = remote && sanitizeDeep(remote);
        if (checked && typeof checked.score === 'number' && checked.breakdown && Array.isArray(checked.strengths) && Array.isArray(checked.improvements)) {
          const localStats = evaluateEssay(text, essayType, prompt);
          return send(res, 200, {
            ok: true,
            data: {
              ...localStats,
              score: Math.max(0, Math.min(75, Math.round(checked.score))),
              breakdown: {
                introduction: Math.max(0, Math.min(20, Math.round(Number(checked.breakdown.introduction) || 0))),
                body: Math.max(0, Math.min(35, Math.round(Number(checked.breakdown.body) || 0))),
                conclusion: Math.max(0, Math.min(20, Math.round(Number(checked.breakdown.conclusion) || 0))),
              },
              strengths: checked.strengths,
              improvements: checked.improvements,
              note: checked.note || localStats.note,
              engine: checked.engineLabel || modelLabel(FEATURED_MODEL),
            },
          });
        }
      }
      return send(res, 200, { ok: true, data: evaluateEssay(text, essayType, prompt) });
    } catch (e) { return send(res, 422, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/exam') {
    const queue = Array.isArray(body.queue) ? body.queue : [];
    if (!queue.length || queue.length > 6) return send(res, 422, { ok: false, error: 'BAD_QUEUE' });
    const seed = Number.isFinite(body.seed) ? Number(body.seed) : 1;
    try {
      const cycle = readCycle();
      const picks = queue.map((item) => nextStyle(cycle, examSlotKey(item)));
      const local = buildPaper(queue, seed, picks.map((p) => p.style));
      const papers = await Promise.all(queue.map(async (item, i) => {
        const pick = picks[i];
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
          engineLabel: ai ? ai.engineLabel : 'Curriculum exam engine',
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
    } catch { /* best effort */ }
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/videos/resolve') {
    const url = String(body.url || '').trim();
    const id = extractYouTubeId(url);
    if (!id) return send(res, 422, { ok: false, error: 'BAD_YOUTUBE_URL' });
    const resolved = await verifyYouTubeOembed(id, {
      subject: body.subject || 'auto',
      lessonId: body.lessonId || '',
      part: Number(body.part || 0),
      source: 'user',
    });
    if (!resolved) return send(res, 422, { ok: false, error: 'VIDEO_NOT_EMBEDDABLE' });
    return send(res, 200, { ok: true, data: resolved });
  }

  if (pathname === '/api/videos') {
    const rawQuery = normalizeText(body.query || '');
    const q = rawQuery.toLowerCase();
    const subject = body.subject || 'auto';
    const lessonId = typeof body.lessonId === 'string' ? body.lessonId : '';
    const keywordFilter = body.keyword || 'both';
    const part = Number(body.part || 0);

    // 1. Try YouTube Data API v3 if credentials are present
    const yt = await youtubeSearch({ query: rawQuery, subject, lessonId, keyword: keywordFilter, part });
    if (yt.configured && yt.videos?.length) {
      return send(res, 200, { ok: true, data: { videos: yt.videos, configured: true, source: 'youtube', sourceCount: yt.videos.length, reason: null } });
    }

    // 2. Check curated data/videos.json if present
    let list = [];
    try { list = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'videos.json'), 'utf8')); } catch { list = []; }
    const filtered = (Array.isArray(list) ? list : []).filter((v) => {
      if (subject !== 'auto' && v.subject !== subject) return false;
      if (lessonId && v.lessonId && v.lessonId !== lessonId) return false;
      if (keywordFilter !== 'both' && !(v.tags || []).includes(keywordFilter)) return false;
      if (part > 0 && Number(v.part) !== part) return false;
      if (q && !(`${v.title || ''} ${v.channel || ''}`.toLowerCase().includes(q))) return false;
      return v.embedAllowed === true;
    });
    if (filtered.length) {
      return send(res, 200, { ok: true, data: { videos: filtered, configured: true, source: 'curated', sourceCount: filtered.length, reason: null } });
    }

    // 3. Key-free public YouTube discovery + oEmbed verification
    const pubVideos = await youtubePublicSearch({ query: rawQuery, subject, lessonId, keyword: keywordFilter, part });
    if (pubVideos.length) {
      return send(res, 200, { ok: true, data: { videos: pubVideos, configured: true, source: 'youtube', sourceCount: pubVideos.length, reason: null } });
    }

    // 4. Discover verified embeddable YouTube study videos via Gemini Google Search + YouTube oEmbed
    const grounded = await geminiGroundedVideoSearch({ query: rawQuery, subject, lessonId, keyword: keywordFilter, part });
    if (grounded.length) {
      return send(res, 200, { ok: true, data: { videos: grounded, configured: true, source: 'gemini-search', sourceCount: grounded.length, reason: null } });
    }

    return send(res, 200, {
      ok: true,
      data: {
        videos: [],
        configured: true,
        source: 'none',
        sourceCount: 0,
        reason: 'NO_RESULTS',
        message: 'No matching embeddable videos were returned for this filter yet. You can paste any YouTube lesson link below to study it right inside the classroom.',
      },
    });
  }

  return send(res, 404, { ok: false, error: 'NOT_FOUND' });
}

export function attachApi(req, res) {
  const url = new URL(req.url, 'http://localhost');
  handle(req, res, url.pathname).catch(() => send(res, 500, { ok: false, error: 'SERVER_ERROR' }));
}
