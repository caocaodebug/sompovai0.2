import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { SUBJECTS, lessonById, lessonsBySubject, subjectById } from '../lib/curriculum.js';
import { apiPost } from '../lib/api.js';
import { Icon, MathText, Reveal, Segmented, Skeleton, Tex, useToast } from '../components/ui.jsx';
import { sound } from '../lib/sound.js';

const CACHE_KEY = 'sanctuary.videos.v3';

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch { return {}; }
}
function writeCache(cache) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* full */ }
}

export default function Video({ params = {}, navigate }) {
  const { state, dispatch, t, tx } = useApp();
  const toast = useToast();
  const [subject, setSubject] = useState(params.subject || null);
  const [lessonId, setLessonId] = useState(params.lessonId || '');
  const [mode, setMode] = useState('single');
  const [keyword, setKeyword] = useState('both');
  const [part, setPart] = useState(Number(params.part || 0));
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [linkInput, setLinkInput] = useState('');
  const [addingLink, setAddingLink] = useState(false);
  const [linkErr, setLinkErr] = useState('');
  const reqId = useRef(0);

  const subjectObj = subject ? subjectById(subject) : null;
  const subjectLessons = useMemo(() => (subject ? lessonsBySubject(subject) : []), [subject]);
  const lesson = lessonId ? lessonById(lessonId) : null;

  useEffect(() => {
    if (params.subject !== undefined) {
      setSubject(params.subject || null);
      setLessonId(params.lessonId || '');
      setPart(Number(params.part || 0));
      setQuery('');
      setSearchOpen(false);
    } else if (params.lessonId) {
      const l = lessonById(params.lessonId);
      if (l) {
        setSubject(l.subject);
        setLessonId(l.id);
        setPart(Number(params.part || 0));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.ts]);

  const fetchVideos = useCallback(async ({ force = false } = {}) => {
    if (!subject) return;
    const key = JSON.stringify({ subject, lessonId, mode, keyword, part, query: query.trim().toLowerCase() });
    const cache = readCache();
    if (!force && cache[key] && Date.now() - cache[key].at < 10 * 60 * 1000) {
      setResult({ ...cache[key].data, cached: true });
      setActiveIdx(0);
      return;
    }
    setLoading(true); setError('');
    const id = ++reqId.current;
    try {
      const data = await apiPost('/api/videos', {
        subject,
        lessonId,
        mode,
        keyword,
        part: part || 0,
        query: query.trim(),
      }, { timeout: 32000 });
      if (id !== reqId.current) return;
      setResult({ ...data, cached: false });
      setActiveIdx(0);
      if (Array.isArray(data?.videos) && data.videos.length > 0) {
        cache[key] = { at: Date.now(), data };
        writeCache(cache);
      }
      if (force) toast(t('video.refresh') + ' ✓');
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e.code === 'RATE_LIMITED'
        ? tx({ en: 'Too many requests. Please wait one minute and try again.', km: 'សំណើច្រើនពេក។ សូមរង់ចាំមួយនាទី រួចព្យាយាមម្តងទៀត។' })
        : tx({ en: 'Could not load videos right now. You can still add a YouTube study link below.', km: 'មិនអាចស្វែងរកវីដេអូបានទេនៅពេលនេះ។ អ្នកអាចបន្ថែមតំណ YouTube សម្រាប់សិក្សាដោយផ្ទាល់ខាងក្រោម។' }));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [subject, lessonId, mode, keyword, part, query, toast, t, tx]);

  useEffect(() => {
    if (subject) fetchVideos();
  }, [subject, lessonId, keyword, part]); // eslint-disable-line react-hooks/exhaustive-deps

  // Merge user-saved study videos for this subject/lesson with server-discovered videos
  const customMatches = useMemo(() => {
    if (!subject) return [];
    const q = query.trim().toLowerCase();
    return (state.customVideos || []).filter((v) => {
      if (v.subject && v.subject !== 'auto' && v.subject !== subject) return false;
      if (lessonId && v.lessonId && v.lessonId !== lessonId) return false;
      if (part > 0 && v.part > 0 && Number(v.part) !== part) return false;
      if (q && !(`${v.title || ''} ${v.channel || ''}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [state.customVideos, subject, lessonId, part, query]);

  const videos = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const v of [...customMatches, ...(result?.videos || [])]) {
      if (!v || !v.id || seen.has(v.id)) continue;
      seen.add(v.id);
      out.push(v);
    }
    return out;
  }, [customMatches, result]);

  const active = videos[activeIdx] || videos[0] || null;
  const alternatives = videos.filter((v) => v !== active).slice(0, 3);
  const watchedSet = useMemo(() => new Set(state.watchedVideos || []), [state.watchedVideos]);
  const noteKey = active ? `video:${active.id}` : `lesson:${subject}:${lessonId || 'general'}`;
  const currentNote = (state.videoNotes || {})[noteKey] || '';

  const searchLink = useMemo(() => {
    const q = query.trim() || `${subjectObj?.name.en || ''} ${lesson ? lesson.title.en : ''} BACII`.trim();
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  }, [query, subjectObj, lesson]);

  const addCustomLink = async (e) => {
    e.preventDefault();
    const url = linkInput.trim();
    if (!url) return;
    setAddingLink(true);
    setLinkErr('');
    try {
      const resolved = await apiPost('/api/videos/resolve', {
        url,
        subject,
        lessonId,
        part: part || 0,
      });
      dispatch({ type: 'addCustomVideo', video: resolved });
      setLinkInput('');
      setActiveIdx(0);
      sound.chime('save');
      toast(t('video.savedLink'));
    } catch (err) {
      setLinkErr(
        err.code === 'BAD_YOUTUBE_URL'
          ? tx({ en: 'Paste a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).', km: 'សូមបិទភ្ជាប់តំណវីដេអូ YouTube ឱ្យបានត្រឹមត្រូវ (youtube.com/watch?v=... ឬ youtu.be/...)។' })
          : tx({ en: 'This YouTube video could not be embedded or reached.', km: 'មិនអាចភ្ជាប់វីដេអូ YouTube នេះសម្រាប់បញ្ចាំងក្នុងថ្នាក់បានទេ។' }),
      );
    } finally {
      setAddingLink(false);
    }
  };

  if (!subject) {
    return (
      <div className="page-enter">
        <div className="page-head">
          <div>
            <span className="eyebrow"><Icon name="video" size="sm" /> {t('nav.video')}</span>
            <h1>{t('video.title')}</h1>
            <p>{t('video.pickSubject')}</p>
          </div>
        </div>
        <div className="subject-grid">
          {SUBJECTS.map((s, i) => (
            <Reveal key={s.id} delay={i * 50}>
              <button className="subject-card" onClick={() => { setSubject(s.id); setLessonId(''); setPart(0); }}>
                <span className="icon-square"><Icon name={s.icon} size="lg" /></span>
                <h3>{tx(s.name)}</h3>
                <p>{tx(s.blurb)}</p>
                <div className="sc-foot"><span>{s.code}</span><span>{t('action.open')} →</span></div>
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
          <span className="eyebrow"><Icon name="video" size="sm" /> {t('nav.video')} · {tx(subjectObj?.name || { en: '', km: '' })}</span>
          <h1>{t('video.title')}</h1>
          <p>{t('video.subtitle')}</p>
        </div>
        <div className="row wrap gap-2">
          {lesson && (
            <button
              className="btn btn-primary"
              onClick={() => navigate('study', { subject, lessonId: lesson.id, slide: part > 0 ? part - 1 : undefined })}
            >
              <Icon name="book" size="sm" /> {t('video.openStudy')}
            </button>
          )}
          <button className="btn" onClick={() => { setSubject(null); setLessonId(''); setPart(0); }}>
            <Icon name="grid" size="sm" /> {t('video.pickSubject')}
          </button>
        </div>
      </div>

      <div className="video-bar glass">
        <Segmented
          label="mode"
          value={mode}
          onChange={setMode}
          options={[{ value: 'single', label: t('video.single') }, { value: 'playlist', label: t('video.playlist') }]}
        />

        <label className="row small" style={{ gap: 6 }}>
          <span className="tiny muted nowrap">{t('common.lesson')}</span>
          <select
            className="field select"
            style={{ padding: '7px 28px 7px 12px', width: 'auto', maxWidth: 220 }}
            value={lessonId}
            onChange={(e) => { setLessonId(e.target.value); setPart(0); }}
            aria-label={t('common.lesson')}
          >
            <option value="">{t('common.all')}</option>
            {subjectLessons.map((l) => (
              <option key={l.id} value={l.id}>{tx(l.title)}</option>
            ))}
          </select>
        </label>

        <div className="row wrap" style={{ gap: 6 }}>
          {[{ k: 'both', l: t('video.both') }, { k: 'bacii', l: t('video.bacii') }, { k: 'g12', l: t('video.g12') }].map((o) => (
            <button key={o.k} className={`chip ${keyword === o.k ? 'active' : ''}`} onClick={() => setKeyword(o.k)}>{o.l}</button>
          ))}
        </div>

        <div className="row" style={{ gap: 4 }}>
          <span className="tiny muted">{t('video.part')}</span>
          <button className="btn-icon" style={{ width: 32, height: 32, minWidth: 32 }} onClick={() => setPart((p) => Math.max(0, (p || 1) - 1))} aria-label={t('action.prev')}><Icon name="chevronLeft" size="sm" /></button>
          <input className="field mono" style={{ width: 64, padding: '7px 8px', textAlign: 'center' }} type="number" min="1" max="50" value={part || ''} placeholder={t('common.all')} onChange={(e) => { const v = Number(e.target.value); setPart(Number.isFinite(v) && v >= 1 && v <= 50 ? Math.floor(v) : 0); }} aria-label={t('video.part')} />
          <button className="btn-icon" style={{ width: 32, height: 32, minWidth: 32 }} onClick={() => setPart((p) => Math.min(50, (p || 0) + 1))} aria-label={t('action.next')}><Icon name="chevronRight" size="sm" /></button>
          {part ? <button className="chip" onClick={() => setPart(0)}><Icon name="close" size="sm" /> {t('action.clear')}</button> : null}
        </div>

        <span className="grow" />
        {searchOpen ? (
          <form className="row" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); fetchVideos(); }}>
            <input className="field" style={{ width: 'min(240px, 44vw)', padding: '8px 14px' }} autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('video.search')} aria-label={t('video.search')} maxLength={120} />
            <button className="btn btn-sm btn-primary" type="submit"><Icon name="search" size="sm" /></button>
            <button className="btn-icon" style={{ width: 34, height: 34, minWidth: 34 }} type="button" onClick={() => { setSearchOpen(false); setQuery(''); }} aria-label={t('action.clear')}><Icon name="close" size="sm" /></button>
          </form>
        ) : (
          <button className="btn btn-sm" onClick={() => setSearchOpen(true)}><Icon name="search" size="sm" /> {t('video.search')}</button>
        )}
        <button className="btn-icon" onClick={() => fetchVideos({ force: true })} aria-label={t('video.refresh')} title={t('video.refresh')}><Icon name="refresh" size="sm" /></button>
      </div>

      {/* Add custom YouTube lesson URL directly for studying */}
      <form className="composer glass mt-3" onSubmit={addCustomLink}>
        <span className="icon-circle" style={{ width: 34, height: 34, minWidth: 34 }}><Icon name="playCircle" size="sm" /></span>
        <input
          className="field"
          value={linkInput}
          onChange={(e) => setLinkInput(e.target.value)}
          placeholder={t('video.addUrlHint')}
          aria-label={t('video.addUrl')}
          maxLength={240}
        />
        <button className="btn btn-primary" type="submit" disabled={addingLink || !linkInput.trim()}>
          {addingLink ? t('common.loading') : t('video.addUrl')}
        </button>
      </form>
      {linkErr ? <div className="dim-message mt-2" role="alert"><Icon name="alert" size="sm" /> {linkErr}</div> : null}

      {error ? <div className="dim-message mt-2" role="alert"><Icon name="alert" size="sm" /> {error}</div> : null}

      {loading ? (
        <div className="card mt-3">
          <Skeleton height={380} radius={26} />
          <div className="row mt-3" style={{ gap: 12 }}>
            <Skeleton height={20} width={180} /><Skeleton height={20} width={110} /><Skeleton height={20} width={140} />
          </div>
        </div>
      ) : active ? (
        <>
          <div className="card mt-3" style={{ padding: 14 }}>
            <div className="player-frame">
              {active.embedUrl ? (
                <iframe src={active.embedUrl} title={active.title} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
              ) : (
                <div className="col center gap-2" style={{ textAlign: 'center', padding: 20 }}>
                  <span className="play-orb"><Icon name="play" size="lg" /></span>
                  <strong><MathText text={active.title} /></strong>
                </div>
              )}
            </div>
            <div className="row between wrap gap-2 mt-3">
              <div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <strong><MathText text={active.title} /></strong>
                  <span className="chip coral" style={{ boxShadow: '0 0 18px -4px var(--accent)' }}>
                    <Icon name="check" size="sm" />{' '}
                    {active.source === 'user'
                      ? t('video.savedSource')
                      : active.source === 'gemini-search'
                        ? t('video.verifiedSearch')
                        : result?.source === 'youtube'
                          ? 'YouTube'
                          : t('video.trusted')}
                  </span>
                  {active.part ? <span className="chip">{t('video.part')} <Tex tex={String(active.part)} /></span> : null}
                  {watchedSet.has(active.id) && <span className="chip"><Icon name="check" size="sm" /> {t('video.watched')}</span>}
                </div>
                <div className="small muted">{active.channel}{active.summary ? <> · <MathText text={tx(active.summary)} /></> : null}</div>
              </div>
              <div className="row wrap gap-2">
                <button
                  className={`btn btn-sm ${watchedSet.has(active.id) ? 'btn-accent' : ''}`}
                  onClick={() => {
                    const wasWatched = watchedSet.has(active.id);
                    dispatch({ type: 'toggleWatchedVideo', id: active.id });
                    sound.chime(wasWatched ? 'tap' : 'complete');
                  }}
                  aria-pressed={watchedSet.has(active.id)}
                >
                  <Icon name="check" size="sm" /> {watchedSet.has(active.id) ? t('video.watched') : t('video.markWatched')}
                </button>
                {active.source === 'user' && (
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      dispatch({ type: 'removeCustomVideo', id: active.id });
                      setActiveIdx(0);
                      toast(t('action.delete'));
                    }}
                  >
                    <Icon name="trash" size="sm" /> {t('action.delete')}
                  </button>
                )}
                {active.url ? <a className="btn btn-sm btn-primary" href={active.url} target="_blank" rel="noopener noreferrer"><Icon name="arrowUpRight" size="sm" /> {t('video.watchExternal')}</a> : null}
              </div>
            </div>
          </div>

          {/* Video study notes synced locally & to Google Cloud */}
          <div className="card mt-3">
            <div className="row between wrap gap-2">
              <div className="card-title">{t('video.notes')}</div>
              {lesson && (
                <button
                  className="btn btn-sm"
                  onClick={() => navigate('study', { subject, lessonId: lesson.id, slide: part > 0 ? part - 1 : undefined })}
                >
                  <Icon name="book" size="sm" /> {t('video.openStudy')}
                </button>
              )}
            </div>
            <textarea
              className="field mt-2"
              rows={3}
              value={currentNote}
              onChange={(e) => dispatch({ type: 'setVideoNote', id: noteKey, text: e.target.value })}
              placeholder={t('video.notesHint')}
              maxLength={2000}
            />
          </div>

          {(mode === 'playlist' || videos.length > 1) && videos.length > 1 && (
            <div className="card mt-3">
              <div className="card-title">{t('video.playlist')} (<Tex tex={String(videos.length)} />)</div>
              <div className="col mt-2" style={{ gap: 6 }}>
                {videos.map((v, i) => (
                  <button key={v.id || i} className={`menu-btn ${i === activeIdx ? 'primary' : ''}`} onClick={() => setActiveIdx(i)}>
                    <span className="idx"><Tex tex={String(i + 1).padStart(2, '0')} /></span>
                    <span className="grow truncate"><MathText text={v.title} /></span>
                    {watchedSet.has(v.id) && <span className="chip">{t('video.watched')}</span>}
                    <span className="small">{v.channel}</span>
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
                    <div className="alt-thumb" style={v.thumbnail ? { backgroundImage: `url(${v.thumbnail})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
                    <strong className="small"><MathText text={v.title} /></strong>
                    <span className="tiny muted">{v.channel}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="card mt-3">
          <div className="player-frame" role="img" aria-label={t('video.unconfiguredTitle')}>
            <div className="col center gap-2" style={{ textAlign: 'center', padding: 24, maxWidth: 520 }}>
              <span className="play-orb"><Icon name="video" size="lg" /></span>
              <strong>{t('video.unconfiguredTitle')}</strong>
            </div>
          </div>
          <div className="empty-state">
            <p className="small muted" style={{ maxWidth: '62ch' }}>{t('video.unconfiguredBody')}</p>
            {result?.message ? <p className="tiny muted" style={{ maxWidth: '62ch' }}>{result.message}</p> : null}
            <div className="row wrap center gap-2">
              <a className="btn btn-sm btn-primary" href={searchLink} target="_blank" rel="noopener noreferrer"><Icon name="arrowUpRight" size="sm" /> {tx({ en: 'Search on YouTube', km: 'ស្វែងរកលើ YouTube' })}</a>
              <button className="btn btn-sm" onClick={() => fetchVideos({ force: true })}><Icon name="refresh" size="sm" /> {t('video.refresh')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
