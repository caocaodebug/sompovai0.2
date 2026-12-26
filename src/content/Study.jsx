import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { SUBJECTS, LESSONS, lessonsBySubject, lessonById, subjectById } from '../lib/curriculum.js';
import { apiPost } from '../lib/api.js';
import { Collapsible, Icon, Tex, Reveal, Segmented, useToast } from '../components/ui.jsx';
import { sound } from '../lib/sound.js';

const TINT = {
  math: ['rgba(242,112,74,0.22)', 'rgba(242,112,74,0.36)'],
  physics: ['rgba(156,196,255,0.3)', 'rgba(156,196,255,0.42)'],
  chem: ['rgba(143,224,196,0.3)', 'rgba(143,224,196,0.42)'],
  bio: ['rgba(126,214,140,0.28)', 'rgba(126,214,140,0.4)'],
  khmer: ['rgba(243,160,190,0.3)', 'rgba(243,160,190,0.42)'],
  english: ['rgba(245,196,81,0.32)', 'rgba(245,196,81,0.42)'],
};

function withTransition(fn) {
  const doc = document;
  const reduced = doc.documentElement.dataset.motion === 'reduced';
  if (!reduced && typeof doc.startViewTransition === 'function') {
    try { doc.startViewTransition(() => fn()); return; } catch { /* fall through */ }
  }
  fn();
}

function TierSteps({ formula, tier }) {
  const { tx, t } = useApp();
  const steps = [
    { en: `Choose the rule: ${formula.plain}`, km: 'ជ្រើសរើសរូបមន្តដែលត្រូវប្រើ។' },
    { en: 'Substitute the given values and keep the units consistent.', km: 'ជំនួសតម្លៃដែលដឹង ហើយរក្សាឯកតាឱ្យស្របគ្នា។' },
    { en: `Simplify: ${tier.a}`, km: `សម្រួល៖ ${tier.a}` },
  ];
  return (
    <>
      {steps.map((s, i) => (
        <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
          <span className="tier-badge">{i + 1}</span>
          <span className="small">{tx(s)}</span>
        </div>
      ))}
      <div className="answer-inline small">{t('study.answer')}: {tier.a}</div>
    </>
  );
}

function FormulaCard({ formula, index, total, isPersonal, onEdit, onDelete }) {
  const { t, tx } = useApp();
  const tierLabel = (n) => (n === 1 ? t('study.tier1') : n === 2 ? t('study.tier2') : t('study.tier3'));
  return (
    <article className={`fcard glass ${isPersonal ? 'personal' : ''}`} aria-label={tx(formula.title)}>
      <div className="fcard-top">
        <div>
          {isPersonal && <span className="eyebrow" style={{ marginBottom: 6 }}><Icon name="sparkles" size="sm" /> {t('study.personal')}</span>}
          <h3>{tx(formula.title)}</h3>
          <div className="tiny muted">{t('study.slide')} {index + 1} / {total}</div>
        </div>
        {isPersonal && (
          <div className="row">
            <button className="btn-icon" style={{ width: 34, height: 34, minWidth: 34 }} onClick={() => onEdit(formula)} aria-label={t('action.edit')}><Icon name="edit" size="sm" /></button>
            <button className="btn-icon" style={{ width: 34, height: 34, minWidth: 34 }} onClick={() => onDelete(formula)} aria-label={t('action.delete')}><Icon name="trash" size="sm" /></button>
          </div>
        )}
      </div>
      <div className="formula-stage"><Tex tex={formula.expr || formula.latex || formula.plain} block /></div>
      <div className="col" style={{ gap: 6 }}>
        <p className="small" style={{ fontWeight: 600 }}>{tx(formula.meaning)}</p>
        <p className="small muted">{tx(formula.how)}</p>
      </div>
      <div>
        <div className="tiny upper muted" style={{ marginBottom: 6 }}>{t('study.variables')}</div>
        <table className="vtable">
          <thead><tr><th>{tx({ en: 'Symbol', km: 'សញ្ញា' })}</th><th>{tx({ en: 'Meaning', km: 'អត្ថន័យ' })}</th><th>{tx({ en: 'Unit', km: 'ឯកតា' })}</th></tr></thead>
          <tbody>
            {(formula.vars || []).map((v, i) => (
              <tr key={i}><td><Tex tex={String(v[0])} /></td><td>{v[1]}</td><td>{v[2]}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {(formula.tiers || []).length > 0 && (
        <div>
          <div className="tiny upper muted" style={{ marginBottom: 6 }}>{t('study.practice')}</div>
          <div className="tiers">
            {formula.tiers.map((tier) => (
              <Collapsible key={tier.tier} badge={tier.tier} title={`${tierLabel(tier.tier)} — ${tier.q}`}>
                <div className="small semibold">{t('study.steps')}</div>
                <TierSteps formula={formula} tier={tier} />
              </Collapsible>
            ))}
          </div>
        </div>
      )}
      <p className="tiny muted">{tx({ en: 'Source', km: 'ប្រភព' })}: {tx(formula.source)}</p>
    </article>
  );
}

export default function Study({ navigate, params = {} }) {
  const { state, dispatch, t, tx, derived } = useApp();
  const toast = useToast();
  const [subjectId, setSubjectId] = useState(params.subject || null);
  const [lessonId, setLessonId] = useState(params.lessonId || null);
  const [slide, setSlide] = useState(0);
  const [viewMode, setViewMode] = useState('cards');
  const [chapterFilter, setChapterFilter] = useState('all');
  const [composer, setComposer] = useState('');
  const [preview, setPreview] = useState(null);
  const [parseErr, setParseErr] = useState('');
  const [parsing, setParsing] = useState(false);
  const [editingPersonal, setEditingPersonal] = useState(null);
  const deckRef = useRef(null);
  const lastBookmarkKey = useRef('');

  // React to deep links (dashboard subject card, compass jump, video back, etc.)
  useEffect(() => {
    if (params.subject !== undefined) {
      const targetLesson = params.lessonId || null;
      const lesson = targetLesson ? lessonById(targetLesson) : null;
      const nextSubject = params.subject || (lesson ? lesson.subject : null);
      withTransition(() => {
        setSubjectId(params.subject || null);
        setLessonId(targetLesson);
        setChapterFilter('all');
      });
      setSlide(params.slide || 0);
    } else if (params.lessonId) {
      const l = lessonById(params.lessonId);
      if (l) { setSubjectId(l.subject); setLessonId(l.id); setSlide(params.slide || 0); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.ts]);

  const subject = subjectId ? subjectById(subjectId) : null;
  const lesson = lessonId ? lessonById(lessonId) : null;
  const personal = useMemo(() => state.personalFormulas.filter((f) => f.lessonId === lessonId && f.subject === subjectId), [state.personalFormulas, lessonId, subjectId]);
  const formulas = useMemo(() => {
    if (!lesson) return [];
    const official = lesson.formulas.map((f) => ({ ...f, personal: false }));
    return [...official, ...personal.map((f) => ({ ...f, personal: true, expr: f.latex || f.plain, tiers: [] }))];
  }, [lesson, personal]);
  const activeFormula = formulas[slide] || null;

  // Jump to a formula requested by the compass.
  useEffect(() => {
    if (params.formulaId && lesson) {
      const idx = formulas.findIndex((f) => f.id === params.formulaId);
      if (idx >= 0) { setSlide(idx); setTimeout(() => document.getElementById(`formula-${params.formulaId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 220); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.formulaId, lessonId, formulas.length]);

  // Reading a slide saves it to bookmark slot 1 with a soft chime.
  useEffect(() => {
    if (!lesson || !subjectId) return;
    const f = formulas[slide];
    const key = `${subjectId}|${lessonId}|${slide}`;
    if (lastBookmarkKey.current === key) return;
    lastBookmarkKey.current = key;
    dispatch({
      type: 'setBookmark', slot: 0,
      bookmark: { subject: subjectId, lessonId, slide, slideTitle: f ? tx(f.title) : tx(lesson.title), at: Date.now() },
    });
    if (f) { sound.chime('save'); toast(t('study.bookmarked')); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, slide, formulas.length, subjectId]);

  // Keep the deck snapped to the active slide.
  useEffect(() => {
    if (viewMode !== 'cards' || !deckRef.current || !activeFormula) return;
    const child = deckRef.current.children[slide];
    if (child && document.documentElement.dataset.motion !== 'reduced') {
      deckRef.current.scrollTo({ left: child.offsetLeft - deckRef.current.offsetLeft, behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide, viewMode, formulas.length]);

  const filteredLessons = useMemo(() => {
    if (!subjectId) return [];
    const list = lessonsBySubject(subjectId);
    if (subjectId !== 'math' || chapterFilter === 'all') return list;
    const want = chapterFilter === 'algebra' ? 'Algebra' : 'Geometry';
    return list.filter((l) => l.chapter.en === want);
  }, [subjectId, chapterFilter]);

  const pickSubject = (id) => {
    withTransition(() => { setSubjectId(id); setLessonId(null); setChapterFilter('all'); setSlide(0); });
    sound.chime('tap');
  };
  const pickLesson = (id) => {
    withTransition(() => { setLessonId(id); setSlide(0); setEditingPersonal(null); });
    sound.chime('tap');
  };

  const parseFormula = async (text) => {
    const input = (text ?? composer).trim();
    if (!input) return;
    setParsing(true); setParseErr('');
    try {
      const data = await apiPost('/api/formula', { input }, { timeout: 85000 });
      setPreview({ ...data, varsText: (data.vars || []).map((v) => v.join(' | ')).join('\n') });
    } catch (e) {
      setParseErr(e.code === 'RATE_LIMITED' ? tx({ en: 'Too many requests. Wait a minute and try again.', km: 'ស្នើច្រើនពេក។ រង់ចាំមួយនាទី រួចព្យាយាមម្តងទៀត។' }) : tx({ en: 'Could not parse this formula. Check the text and try again.', km: 'មិនអាចញែករូបមន្តនេះបានទេ។ ពិនិត្យអក្សរ រួចព្យាយាមម្តងទៀត។' }));
    } finally { setParsing(false); }
  };

  const savePreview = () => {
    if (!preview) return;
    const vars = (editingPersonal?.varsText ?? preview.varsText ?? '')
      .split('\n').map((line) => line.split('|').map((p) => p.trim())).filter((p) => p[0]).slice(0, 12)
      .map((p) => [p[0], p[1] || '', p[2] || '']);
    if (editingPersonal) {
      dispatch({ type: 'updatePersonalFormula', id: editingPersonal.id, patch: { title: preview.title, plain: preview.plain, latex: preview.latex, meaning: preview.meaning, how: preview.how, vars } });
      toast(t('settings.saved'));
      setEditingPersonal(null);
    } else {
      const id = `pf-${Date.now()}`;
      dispatch({
        type: 'addPersonalFormula',
        formula: { id, subject: subjectId, lessonId: lessonId || '', title: preview.title, plain: preview.plain, latex: preview.latex, meaning: preview.meaning, how: preview.how, vars, source: preview.source, createdAt: Date.now() },
      });
      toast(t('action.save') + ' ✓');
      setSlide(formulas.length);
    }
    sound.chime('save');
    setPreview(null);
    setComposer('');
  };

  const startEdit = (f) => {
    setEditingPersonal({ id: f.id, varsText: (f.vars || []).map((v) => v.join(' | ')).join('\n') });
    setPreview({ title: { ...f.title }, plain: f.plain, latex: f.latex || f.plain, meaning: { ...f.meaning }, how: f.how, source: f.source, varsText: (f.vars || []).map((v) => v.join(' | ')).join('\n') });
    setComposer(f.plain || '');
    window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth' });
  };

  const removePersonal = (f) => {
    dispatch({ type: 'removePersonalFormula', id: f.id });
    toast(t('action.delete'));
    setSlide(0);
  };

  /* ---------------- Step 1: subject picker ---------------- */
  if (!subject) {
    return (
      <div className="page-enter">
        <div className="page-head">
          <div>
            <span className="eyebrow"><Icon name="book" size="sm" /> {t('nav.lessons')}</span>
            <h1>{t('study.pickSubject')}</h1>
            <p>{t('study.pickSubjectSub')}</p>
          </div>
        </div>
        <div className="subject-grid">
          {SUBJECTS.map((s, i) => {
            const prog = derived.subjectProgress[s.id];
            const isToday = (() => {
              const dow = new Date().getDay();
              if (state.schedule.schoolMode.on) return state.schedule.schoolMode.subject === s.id;
              const list = dow === 0 || dow === 6 ? [] : state.schedule.slots[dow] || [];
              return list.some((b) => b.subject === s.id);
            })();
            const formulaCount = LESSONS.filter((l) => l.subject === s.id).reduce((n, l) => n + l.formulas.length, 0);
            return (
              <Reveal key={s.id} delay={i * 55}>
                <button
                  className="subject-card"
                  style={{ '--tint': TINT[s.id][1], '--tint-soft': TINT[s.id][0], viewTransitionName: 'none' }}
                  onClick={() => pickSubject(s.id)}
                  onPointerMove={(e) => {
                    if (document.documentElement.dataset.motion === 'reduced') return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
                    e.currentTarget.style.setProperty('--tilt-x', `${(-py * 8).toFixed(2)}deg`);
                    e.currentTarget.style.setProperty('--tilt-y', `${(px * 8).toFixed(2)}deg`);
                  }}
                  onPointerLeave={(e) => { e.currentTarget.style.setProperty('--tilt-x', '0deg'); e.currentTarget.style.setProperty('--tilt-y', '0deg'); }}
                >
                  <span className="glow" aria-hidden="true" />
                  <div className="row between">
                    <span className="icon-square"><Icon name={s.icon} size="lg" /></span>
                    {isToday && <span className="chip coral">{t('common.today')}</span>}
                  </div>
                  <h3>{tx(s.name)}</h3>
                  <p>{tx(s.blurb)}</p>
                  <div className="progress"><span style={{ transform: `scaleX(${prog.ratio})` }} /></div>
                  <div className="sc-foot">
                    <span>{prog.done}/{prog.total} {t('common.lessons')}</span>
                    <span>{formulaCount} {t('common.formulas')}</span>
                  </div>
                </button>
              </Reveal>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---------------- Step 2: lesson picker ---------------- */
  if (!lesson) {
    const prog = derived.subjectProgress[subject.id];
    return (
      <div className="page-enter">
        <div className="lesson-toolbar">
          <button className="btn" onClick={() => setSubjectId(null)}><Icon name="chevronLeft" size="sm" /> {t('study.backSubjects')}</button>
          {subjectId === 'math' && (
            <Segmented label={t('study.filterSubject')} value={chapterFilter} onChange={setChapterFilter} options={[
              { value: 'all', label: t('study.all') }, { value: 'algebra', label: t('study.algebra') }, { value: 'geometry', label: t('study.geometry') },
            ]} />
          )}
        </div>
        <div className="card lesson-head" style={{ viewTransitionName: 'subject-hero', marginBottom: 18, background: `linear-gradient(135deg, ${TINT[subject.id][0]}, transparent 70%)` }}>
          <div className="row between wrap gap-2">
            <div className="row">
              <span className="icon-square" style={{ width: 56, height: 56, borderRadius: 20 }}><Icon name={subject.icon} size="lg" /></span>
              <div>
                <span className="eyebrow">{subject.code} · {tx(subject.name)}</span>
                <h1 style={{ fontSize: 'clamp(1.5rem, 2.6vw, 2.2rem)' }}>{t('study.pickLesson')}</h1>
              </div>
            </div>
            <div className="col" style={{ gap: 6, minWidth: 180 }}>
              <div className="row between small"><span>{tx({ en: 'Progress', km: 'ការរីចម្រើន' })}</span><b>{prog.done}/{prog.total}</b></div>
              <div className="progress"><span style={{ transform: `scaleX(${prog.ratio})` }} /></div>
            </div>
          </div>
        </div>
        <div className="lesson-grid">
          {filteredLessons.map((l, i) => {
            const done = state.studied.includes(l.id);
            return (
              <Reveal key={l.id} delay={i * 45} className={`lesson-card glass`}>
                <button className="row grow" style={{ border: 0, background: 'transparent', textAlign: 'left', gap: 14, padding: 0, color: 'inherit' }} onClick={() => pickLesson(l.id)}>
                  <span className="lesson-num mono">{String(LESSONS.indexOf(l) + 1).padStart(2, '0')}</span>
                  <span className="col grow" style={{ gap: 4 }}>
                    <span className="tiny upper muted">{tx(l.chapter)}</span>
                    <strong style={{ fontSize: '1rem' }}>{tx(l.title)}</strong>
                    <span className="small muted">{l.formulas.length} {t('common.formulas')}</span>
                  </span>
                </button>
                <button
                  className={`check-btn ${done ? 'on' : ''}`}
                  aria-label={done ? t('common.studied') : t('study.markStudied')}
                  aria-pressed={done}
                  onClick={() => { dispatch({ type: 'toggleStudied', id: l.id }); sound.chime(done ? 'tap' : 'complete'); if (!done) toast(t('study.marked')); }}
                >
                  {done ? <Icon name="check" size="sm" /> : null}
                </button>
              </Reveal>
            );
          })}
        </div>
        {filteredLessons.length === 0 && <div className="empty-state card mt-3"><p className="muted small">{t('common.empty')}</p></div>}
      </div>
    );
  }

  /* ---------------- Step 3: lesson reader ---------------- */
  const done = state.studied.includes(lesson.id);
  const siblingLessons = lessonsBySubject(subject.id);
  return (
    <div className="page-enter">
      <div className="reader-toolbar glass no-print">
        <button className="btn btn-sm" onClick={() => setLessonId(null)}><Icon name="chevronLeft" size="sm" /> {t('study.backLessons')}</button>
        <button className="btn btn-sm btn-ghost" onClick={() => { setLessonId(null); setSubjectId(null); }}>{t('study.backSubjects')}</button>
        <span className="grow" />
        <label className="row small" style={{ gap: 6 }}>
          <span className="muted nowrap">{t('study.switch')}</span>
          <select className="field select" style={{ padding: '6px 30px 6px 12px', width: 'auto', maxWidth: 200 }} value={lessonId} onChange={(e) => { setLessonId(e.target.value); setSlide(0); }} aria-label={t('study.switch')}>
            {siblingLessons.map((l) => <option key={l.id} value={l.id}>{tx(l.title)}</option>)}
          </select>
        </label>
        <button className="btn btn-sm btn-primary" onClick={() => navigate('video', { subject: subject.id, lessonId: lesson.id })}>
          <Icon name="playCircle" size="sm" /> {t('study.lessonVideo')}
        </button>
      </div>

      <section className="card lesson-head">
        <div className="row between wrap gap-2">
          <div>
            <span className="eyebrow">{tx(subject.name)} · {tx(lesson.chapter)}</span>
            <h1>{tx(lesson.title)}</h1>
          </div>
          <button className={`btn ${done ? 'btn-accent' : 'btn-primary'}`} onClick={() => { dispatch({ type: 'toggleStudied', id: lesson.id }); sound.chime(done ? 'tap' : 'complete'); if (!done) toast(t('study.marked')); }} aria-pressed={done}>
            <span className="check-btn on" style={{ width: 24, height: 24, minWidth: 24, background: 'rgba(255,255,255,0.25)' }}>{done ? <Icon name="check" size="sm" /> : null}</span>
            {done ? t('common.studied') : t('study.markStudied')}
          </button>
        </div>
        <p className="small">{tx(lesson.summary)}</p>
        <div className="source-notes">
          <div className="row" style={{ fontWeight: 700, gap: 6 }}><Icon name="info" size="sm" /> {t('study.sourceNotes')}</div>
          {lesson.sources.map((s, i) => <div key={i} className="small muted">{s}</div>)}
          {lesson.errata && (
            <div className="source-notes errata" style={{ marginTop: 4 }}>
              <div className="row" style={{ fontWeight: 700, gap: 6 }}><Icon name="alert" size="sm" /> {t('study.errata')}</div>
              <div className="small">{tx(lesson.errata)}</div>
            </div>
          )}
        </div>
        {lesson.formulas.length === 0 && <p className="small muted">{t('study.noFormulaLessons')}</p>}
      </section>

      {lesson.formulas.length > 0 && (
        <>
          <div className="composer glass no-print mt-3">
            <span className="icon-circle" style={{ width: 34, height: 34, minWidth: 34 }}><Icon name="sparkles" size="sm" /></span>
            <input
              className="field"
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              placeholder={t('study.composerHint')}
              aria-label={t('study.composer')}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); parseFormula(); } }}
              maxLength={400}
            />
            <button className="btn btn-accent" onClick={() => parseFormula()} disabled={parsing || !composer.trim()}>
              {parsing ? t('common.loading') : t('study.parse')}
            </button>
          </div>
          {parseErr ? <div className="dim-message" role="alert"><Icon name="alert" size="sm" /> {parseErr}</div> : null}

          {preview && (
            <div className="card mt-3" style={{ borderColor: 'var(--accent)' }}>
              <div className="row between wrap">
                <span className="eyebrow"><Icon name="layers" size="sm" /> {editingPersonal ? t('action.edit') : t('study.composer')}</span>
                <div className="row">
                  <button className="btn btn-sm" onClick={() => parseFormula(preview.plain)} disabled={parsing}><Icon name="refresh" size="sm" /> {t('study.reparse')}</button>
                </div>
              </div>
              <div className="formula-stage mt-2"><Tex tex={preview.latex || preview.plain} block /></div>
              <div className="preview-edit">
                <label>{tx({ en: 'Title (English)', km: 'ចំណងជើង (អង់គ្លេស)' })}
                  <input className="field" value={preview.title?.en || ''} onChange={(e) => setPreview({ ...preview, title: { ...preview.title, en: e.target.value } })} />
                </label>
                <label>{tx({ en: 'Title (Khmer)', km: 'ចំណងជើង (ខ្មែរ)' })}
                  <input className="field" value={preview.title?.km || ''} onChange={(e) => setPreview({ ...preview, title: { ...preview.title, km: e.target.value } })} />
                </label>
                <label>{tx({ en: 'Formula in plain text', km: 'រូបមន្តជាអក្សរធម្មតា' })}
                  <input className="field mono" value={preview.plain || ''} onChange={(e) => setPreview({ ...preview, plain: e.target.value })} />
                </label>
                <label>{tx({ en: 'Meaning (English)', km: 'អត្ថន័យ (អង់គ្លេស)' })}
                  <input className="field" value={preview.meaning?.en || ''} onChange={(e) => setPreview({ ...preview, meaning: { ...preview.meaning, en: e.target.value } })} />
                </label>
                <label>{tx({ en: 'Meaning (Khmer)', km: 'អត្ថន័យ (ខ្មែរ)' })}
                  <input className="field" value={preview.meaning?.km || ''} onChange={(e) => setPreview({ ...preview, meaning: { ...preview.meaning, km: e.target.value } })} />
                </label>
                <label>{tx({ en: 'How it works', km: 'របៀបប្រើ' })}
                  <input className="field" value={preview.how || ''} onChange={(e) => setPreview({ ...preview, how: e.target.value })} />
                </label>
                <label>{tx({ en: 'Variables: one per line as symbol | meaning | unit', km: 'អថេរ៖ មួយក្នុងមួយបន្ទាត់ ជា សញ្ញា | អត្ថន័យ | ឯកតា' })}
                  <textarea className="field mono" value={preview.varsText || ''} onChange={(e) => setPreview({ ...preview, varsText: e.target.value })} />
                </label>
                <div className="row">
                  <button className="btn btn-primary" onClick={savePreview}><Icon name="check" size="sm" /> {t('study.saveFormula')}</button>
                  <button className="btn btn-ghost" onClick={() => { setPreview(null); setEditingPersonal(null); }}>{t('action.cancel')}</button>
                </div>
                <p className="tiny muted">{preview.matched ? tx({ en: 'Matched a verified formula pattern. Check the fields before saving.', km: 'ត្រូវនឹងទម្រង់រូបមន្តដែលបានផ្ទៀងផ្ទាត់។ ពិនិត្យព័ត៌មានមុនរក្សាទុក។' }) : tx({ en: 'Parsed from your notes. Not curriculum-verified.', km: 'ញែកពីកំណត់ត្រារបស់អ្នក។ មិនទាន់ផ្ទៀងផ្ទាត់តាមកម្មវិធីសិក្សាទេ។' })}</p>
              </div>
            </div>
          )}
        </>
      )}

      {formulas.length > 0 && (
        <section className="section">
          <div className="section-head no-print">
            <h2>{t('study.reader')} <span className="muted small">· {formulas.length} {t('common.formulas')}</span></h2>
            <Segmented label="view" value={viewMode} onChange={setViewMode} options={[
              { value: 'cards', label: t('study.viewCards') }, { value: 'list', label: t('study.viewList') },
            ]} />
          </div>
          <div className={`deck-wrap ${viewMode}`} ref={deckRef}>
            <div className={`deck ${viewMode === 'list' ? 'list' : ''}`}>
              {formulas.map((f, i) => (
                <div key={f.id} id={`formula-${f.id}`} className={viewMode === 'cards' ? '' : 'w-full'} style={{ flex: viewMode === 'cards' ? undefined : '1 1 auto', width: viewMode === 'list' ? '100%' : undefined }} onPointerEnter={() => { if (viewMode === 'cards') setSlide(i); }}>
                  <FormulaCard formula={f} index={i} total={formulas.length} isPersonal={!!f.personal} onEdit={startEdit} onDelete={removePersonal} />
                </div>
              ))}
            </div>
          </div>
          <div className="dots no-print" role="tablist" aria-label={t('study.slide')}>
            {formulas.map((f, i) => (
              <button key={f.id} role="tab" aria-selected={slide === i} className={`dot ${slide === i ? 'active' : ''} ${f.personal ? 'personal' : ''}`} onClick={() => { setSlide(i); }} aria-label={`${t('study.slide')} ${i + 1}${f.personal ? ` (${t('study.personal')})` : ''}`}>
                {i + 1}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head"><h2>{t('study.tips')} & {t('study.strategy')}</h2></div>
        <div className="prog-grid">
          <div className="card">
            <h3 className="card-title">{t('study.tips')}</h3>
            <ul className="col" style={{ paddingLeft: 18, margin: '8px 0 0', gap: 8 }}>
              {(lesson.tips || []).map((tip, i) => <li key={i} className="small">{tx(tip)}</li>)}
            </ul>
          </div>
          <div className="card">
            <h3 className="card-title">{t('study.strategy')}</h3>
            <p className="small mt-1">{tx(lesson.strategy)}</p>
            <div className="row wrap mt-2">
              <span className="chip">{tx(subject.name)}</span>
              <span className="chip">{subject.exam.points} {t('common.pts')}</span>
              <span className="chip">{subject.exam.minutes} {t('common.min')}</span>
              <span className="chip">×{subject.coefficient}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
