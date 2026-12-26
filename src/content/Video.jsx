import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { SUBJECTS, lessonById, subjectById } from '../lib/curriculum.js';
import { apiPost } from '../lib/api.js';
import { Icon, Reveal, Segmented, Skeleton, useToast } from '../components/ui.jsx';

const CACHE_KEY = 'sanctuary.videos.v2';

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch { return {}; }
}
function writeCache(cache) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* full */ }
}

export default function Video({ params = {}, navigate }) {
  const { t, tx } = useApp();
  const toast = useToast();
  const [subject, setSubject] = useState(params.subject || null);
  const [mode, setMode] = useState('single');
  const [keyword, setKeyword] = useState('both');
  const [part, setPart] = useState(0);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const reqId = useRef(0);

  const lesson = params.lessonId ? lessonById(params.lessonId) : null;

  useEffect(() => {
    if (params.subject) { setSubject(params.subject); }
    if (params.lessonId) {
      const l = lessonById(params.lessonId);
      if (l) { setSubject(l.subject); setQuery(l.title.en); setSearchOpen(true); }
    }
  }, [params.ts]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchVideos = useCallback(async ({ force = false } = {}) => {
    if (!subject) return;
    const key = JSON.stringify({ subject, mode, keyword, part, query: query.trim().toLowerCase() });
    const cache = readCache();
    if (!force && cache[key] && Date.now() - cache[key].at < 10 * 60 * 1000) {
      setResult({ ...cache[key].data, cached: true });
      setActiveIdx(0);
      return;
    }
    setLoading(true); setError('');
    const id = ++reqId.current;
    try {
      const data = await apiPost('/api/videos', { subject, mode, keyword, part: part || 0, query: query.trim() });
      if (id !== reqId.current) return;
      setResult({ ...data, cached: false });
      setActiveIdx(0);
      cache[key] = { at: Date.now(), data };
      writeCache(cache);
      if (force) toast(t('video.refresh') + ' ✓');
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e.code === 'RATE_LIMITED'
        ? tx({ en: 'Too many requests. Wait a minute and try again.', km: 'ស្នើច្រើនពេក។ រង់ចាំមួយនាទី រួចព្យាយាមម្តងទៀត។' })
        : tx({ en: 'Could not load videos. Check your connection and try again.', km: 'មិនអាចផ្ទុកវីដេអូបានទេ។ ពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។' }));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [subject, mode, keyword, part, query, toast, t, tx]);

  useEffect(() => { if (subject) fetchVideos(); }, [subject, keyword, part]); // eslint-disable-line react-hooks/exhaustive-deps

  const videos = result?.videos || [];
  const active = videos[activeIdx] || videos[0] || null;
  const alternatives = videos.filter((v) => v !== active).slice(0, 3);
  const searchLink = useMemo(() => {
    const q = query.trim() || `${subjectById(subject)?.name.en || ''} ${lesson ? lesson.title.en : ''} BACII`.trim();
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  }, [query, subject, lesson]);

  if (!subject) {
    return (
      <div className="page-enter">
        <div className="page-head"><div><span className="eyebrow"><Icon name="video" size="sm" /> {t('nav.video')}</span><h1>{t('video.title')}</h1><p>{t('video.pickSubject')}</p></div></div>
        <div className="subject-grid">
          {SUBJECTS.map((s, i) => (
            <Reveal key={s.id} delay={i * 50}>
              <button className="subject-card" onClick={() => setSubject(s.id)}>
                <span className="icon-square"><Icon name={s.icon} size="lg" /></span>
                <h3>{tx(s.name)}</h3>
                <p>{tx(s.blurb)}</p>
                <div className="sc-foot"><span>{subjectById(s.id).code}</span><span>{t('action.open')} →</span></div>
              </button>
            </Reveal>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Icon name="video" size="sm" /> {t('nav.video')} · {tx(subjectById(subject)?.name || { en: '', km: '' })}</span>
          <h1>{t('video.title')}</h1>
          <p>{tx({ en: 'Curated lessons from trusted Cambodian education channels. Every video passes an embed check before it appears.', km: 'មេរៀនជ្រើសរើសពីឆានែលអប់រំកម្ពុជាគួរឱ្យទុកចិត្ត។ វីដេអូនីមួយៗត្រូវឆ្លងការត្រួតពិនិត្យការបញ្ចូលមុនបង្ហាញ។' })}</p>
        </div>
        <button className="btn" onClick={() => setSubject(null)}><Icon name="grid" size="sm" /> {t('video.pickSubject')}</button>
      </div>

      <div className="video-bar glass">
        <Segmented label="mode" value={mode} onChange={setMode} options={[{ value: 'single', label: t('video.single') }, { value: 'playlist', label: t('video.playlist') }]} />
        <div className="row wrap" style={{ gap: 6 }}>
          {[{ k: 'both', l: t('video.both') }, { k: 'bacii', l: t('video.bacii') }, { k: 'g12', l: t('video.g12') }].map((o) => (
            <button key={o.k} className={`chip ${keyword === o.k ? 'active' : ''}`} onClick={() => setKeyword(o.k)}>{o.l}</button>
          ))}
        </div>
        <div className="row" style={{ gap: 4 }}>
          <span className="tiny muted">{t('video.part')}</span>
          <button className="btn-icon" style={{ width: 32, height: 32, minWidth: 32 }} onClick={() => setPart((p) => Math.max(0, (p || 1) - 1))} aria-label={t('action.prev')}><Icon name="chevronLeft" size="sm" /></button>
          <input className="field mono" style={{ width: 70, padding: '7px 8px', textAlign: 'center' }} type="number" min="1" max="50" value={part || ''} placeholder={t('common.all')} onChange={(e) => { const v = Number(e.target.value); setPart(Number.isFinite(v) && v >= 1 && v <= 50 ? Math.floor(v) : 0); }} aria-label={t('video.part')} />
          <button className="btn-icon" style={{ width: 32, height: 32, minWidth: 32 }} onClick={() => setPart((p) => Math.min(50, (p || 0) + 1))} aria-label={t('action.next')}><Icon name="chevronRight" size="sm" /></button>
          {part ? <button className="chip" onClick={() => setPart(0)}><Icon name="close" size="sm" /> {t('action.clear')}</button> : null}
        </div>
        <span className="grow" />
        {searchOpen ? (
          <form className="row" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); fetchVideos(); }}>
            <input className="field" style={{ width: 'min(260px, 48vw)', padding: '8px 14px' }} autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('video.search')} aria-label={t('video.search')} maxLength={120} />
            <button className="btn btn-sm btn-primary" type="submit"><Icon name="search" size="sm" /></button>
            <button className="btn-icon" style={{ width: 34, height: 34, minWidth: 34 }} type="button" onClick={() => { setSearchOpen(false); setQuery(''); }} aria-label={t('action.clear')}><Icon name="close" size="sm" /></button>
          </form>
        ) : (
          <button className="btn btn-sm" onClick={() => setSearchOpen(true)}><Icon name="search" size="sm" /> {t('video.search')}</button>
        )}
        <button className="btn-icon" onClick={() => fetchVideos({ force: true })} aria-label={t('video.refresh')} title={t('video.refresh')}><Icon name="refresh" size="sm" /></button>
      </div>

      {error ? <div className="dim-message" role="alert"><Icon name="alert" size="sm" /> {error}</div> : null}

      {loading ? (
        <div className="card">
          <Skeleton height={380} radius={26} />
          <div className="row mt-3" style={{ gap: 12 }}>
            <Skeleton height={20} width={180} /><Skeleton height={20} width={110} /><Skeleton height={20} width={140} />
          </div>
        </div>
      ) : active ? (
        <>
          <div className="card" style={{ padding: 14 }}>
            <div className="player-frame">
              {active.embedUrl ? (
                <iframe src={active.embedUrl} title={active.title} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
              ) : (
                <div className="col center gap-2" style={{ textAlign: 'center', padding: 20 }}>
                  <span className="play-orb"><Icon name="play" size="lg" /></span>
                  <strong>{active.title}</strong>
                </div>
              )}
            </div>
            <div className="row between wrap gap-2 mt-3">
              <div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <strong>{active.title}</strong>
                  <span className="chip coral" style={{ boxShadow: '0 0 18px -4px var(--accent)' }}><Icon name="check" size="sm" /> {result?.source === 'youtube' ? 'YouTube' : t('video.trusted')}</span>
                  {active.part ? <span className="chip">{t('video.part')} {active.part}</span> : null}
                </div>
                <div className="small muted">{active.channel}{active.summary ? ` · ${tx(active.summary)}` : ''}</div>
              </div>
              <div className="row">
                {active.url ? <a className="btn btn-sm btn-primary" href={active.url} target="_blank" rel="noopener noreferrer"><Icon name="arrowUpRight" size="sm" /> {t('video.watchExternal')}</a> : null}
              </div>
            </div>
          </div>

          {mode === 'playlist' && videos.length > 1 && (
            <div className="card mt-3">
              <div className="card-title">{t('video.playlist')} ({videos.length})</div>
              <div className="col mt-2" style={{ gap: 6 }}>
                {videos.map((v, i) => (
                  <button key={v.id || i} className={`menu-btn ${i === activeIdx ? 'primary' : ''}`} onClick={() => setActiveIdx(i)}>
                    <span className="idx">{String(i + 1).padStart(2, '0')}</span><span className="grow truncate">{v.title}</span><span className="small">{v.channel}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {alternatives.length > 0 && (
            <section className="section">
              <div className="section-head"><h2>{t('video.alternatives')}</h2></div>
              <div className="alt-grid">
                {alternatives.map((v, i) => (
                  <button key={v.id || i} className="alt-card glass" onClick={() => setActiveIdx(videos.indexOf(v))}>
                    <div className="alt-thumb" />
                    <strong className="small">{v.title}</strong>
                    <span className="tiny muted">{v.channel}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="card">
          <div className="player-frame" role="img" aria-label={t('video.unconfiguredTitle')}>
            <div className="col center gap-2" style={{ textAlign: 'center', padding: 24, maxWidth: 520 }}>
              <span className="play-orb"><Icon name="video" size="lg" /></span>
              <strong>{t('video.unconfiguredTitle')}</strong>
            </div>
          </div>
          <div className="empty-state">
            <p className="small muted" style={{ maxWidth: '62ch' }}>{t('video.unconfiguredBody')}</p>
            {result?.message ? <p className="tiny muted" style={{ maxWidth: '62ch' }}>{result.message}</p> : null}
            <a className="btn btn-sm" href={searchLink} target="_blank" rel="noopener noreferrer"><Icon name="arrowUpRight" size="sm" /> {tx({ en: 'Search on the open video platform', km: 'ស្វែងរកនៅលើវេទិកាវីដេអូសាធារណៈ' })}</a>
            <p className="tiny muted">{tx({ en: 'Trusted-channel list and video IDs are an open decision for the owner (blueprint Section 15).', km: 'បញ្ជីឆានែលគួរឱ្យទុកចិត្ត និងលេខសម្គាល់វីដេអូជាការសម្រេចចិត្តរបស់ម្ចាស់គម្រោង (ផ្នែកទី១៥)។' })}</p>
          </div>
        </div>
      )}
    </div>
  );
}
