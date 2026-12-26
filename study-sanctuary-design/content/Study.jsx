import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { SUBJECTS, LESSONS, lessonsBySubject, lessonById, subjectById } from '../lib/curriculum.js';
import { apiPost } from '../lib/api.js';
import { Collapsible, Icon, MathText, Tex, Reveal, Segmented, useToast } from '../components/ui.jsx';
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
  const ansText = tx(tier.a);
  const formulaTex = formula.expr || formula.latex || formula.plain || '';
  const steps = [
    { en: `Select the governing formula: $${formulaTex}$`, km: `ជ្រើសរើសរូបមន្តគោល៖ $${formulaTex}$` },
    { en: 'Substitute the given quantities and verify consistent SI units.', km: 'ជំនួសតម្លៃបរិមាណដែលប្រាប់ ដោយផ្ទៀងផ្ទាត់ឯកតា SI ឱ្យត្រឹមត្រូវ។' },
    { en: `Evaluate and simplify: ${ansText}`, km: `គណនា និងសម្រួលលទ្ធផល៖ ${ansText}` },
  ];
  return (
    <>
      {steps.map((s, i) => (
        <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 8 }}>
          <span className="tier-badge"><Tex tex={String(i + 1)} /></span>
          <span className="small"><MathText text={tx(s)} /></span>
        </div>
      ))}
      <div className="answer-inline small">{t('study.answer')}: <MathText text={ansText} /></div>
    </>
  );
}

function FormulaCard({ formula, index, total, isPersonal, onEdit, onDelete }) {
  const { t, tx } = useApp();
  const tierLabel = (n) => (n === 1 ? t('study.tier1') : n === 2 ? t('study.tier2') : t('study.tier3'));
  return (
    <article className={`fcard glass ${isPersonal ? 'personal' : ''}`} style={{ width: '100%' }} aria-label={tx(formula.title)}>
      <div className="fcard-top">
        <div>
          {isPersonal && <span className="eyebrow" style={{ marginBottom: 6 }}><Icon name="sparkles" size="sm" /> {t('study.personal')}</span>}
          <h3><MathText text={tx(formula.title)} /></h3>
          <div className="tiny muted">{t('study.partLabel')} <Tex tex={`${index + 1} / ${total}`} /></div>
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
        <p className="small" style={{ fontWeight: 600 }}><MathText text={tx(formula.meaning)} /></p>
        <p className="small muted"><MathText text={tx(formula.how)} /></p>
      </div>
      <div>
        <div className="tiny upper muted" style={{ marginBottom: 6 }}>{t('study.variables')}</div>
        <table className="vtable">
          <thead><tr><th>{tx({ en: 'Symbol', km: 'និមិត្តសញ្ញា' })}</th><th>{tx({ en: 'Meaning', km: 'អត្ថន័យ' })}</th><th>{tx({ en: 'Unit', km: 'ឯកតា' })}</th></tr></thead>
          <tbody>
            {(formula.vars || []).map((v, i) => (
              <tr key={i}><td><Tex tex={String(v[0])} /></td><td><MathText text={tx(v[1])} /></td><td><MathText text={tx(v[2])} /></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {(formula.tiers || []).length > 0 && (
        <div>
          <div className="tiny upper muted" style={{ marginBottom: 6 }}>{t('study.practice')}</div>
          <div className="tiers">
            {formula.tiers.map((tier) => (
              <Collapsible key={tier.tier} badge={<Tex tex={String(tier.tier)} />} title={<>{tierLabel(tier.tier)} — <MathText text={tx(tier.q)} /></>}>
                <div className="small semibold">{t('study.steps')}</div>
                <TierSteps formula={formula} tier={tier} />
              </Collapsible>
            ))}
          </div>
        </div>
      )}
      <p className="tiny muted">{tx({ en: 'Source', km: 'ប្រភព' })}: <MathText text={tx(formula.source)} /></p>
    </article>
  );
}

export default function Study({ navigate, params = {} }) {
  const { state, dispatch, t, tx, derived } = useApp();
  const toast = useToast();
  const [subjectId, setSubjectId] = useState(params.subject || null);
  const [lessonId, setLessonId] = useState(params.lessonId || null);
  // null = Part picker overview inside lesson; 0..n-1 = focused single formula part view
  const [activePart, setActivePart] = useState(typeof params.slide === 'number' ? params.slide : null);
  const [chapterFilter, setChapterFilter] = useState('all');
  const [composer, setComposer] = useState('');
  const [preview, setPreview] = useState(null);
  const [parseErr, setParseErr] = useState('');
  const [parsing, setParsing] = useState(false);
  const [editingPersonal, setEditingPersonal] = useState(null);
  const lastBookmarkKey = useRef('');

  // React to deep links (dashboard subject card, compass jump, bookmark resume, video back)
  useEffect(() => {
    if (params.subject !== undefined) {
      const targetLesson = params.lessonId || null;
      const lessonObj = targetLesson ? lessonById(targetLesson) : null;
      withTransition(() => {
        setSubjectId(params.subject || (lessonObj ? lessonObj.subject : null));
        setLessonId(targetLesson);
        setChapterFilter('all');
      });
      setActivePart(typeof params.slide === 'number' ? params.slide : null);
    } else if (params.lessonId) {
      const l = lessonById(params.lessonId);
      if (l) {
        setSubjectId(l.subject);
        setLessonId(l.id);
        setActivePart(typeof params.slide === 'number' ? params.slide : null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.ts]);

  const subject = subjectId ? subjectById(subjectId) : null;
  const lesson = lessonId ? lessonById(lessonId) : null;
  const personal = useMemo(
    () => state.personalFormulas.filter((f) => f.lessonId === lessonId && f.subject === subjectId),
    [state.personalFormulas, lessonId, subjectId],
  );
  const formulas = useMemo(() => {
    if (!lesson) return [];
    const official = lesson.formulas.map((f) => ({ ...f, personal: false }));
    return [...official, ...personal.map((f) => ({ ...f, personal: true, expr: f.latex || f.plain, tiers: [] }))];
  }, [lesson, personal]);

  // Clamp activePart if formulas list shrinks (e.g. deleting a personal formula)
  const safePartIndex = activePart !== null && formulas.length > 0
    ? Math.max(0, Math.min(activePart, formulas.length - 1))
    : null;
  const activeFormula = safePartIndex !== null ? formulas[safePartIndex] : null;

  // Jump directly to a specific formula requested by Compass
  useEffect(() => {
    if (params.formulaId && lesson) {
      const idx = formulas.findIndex((f) => f.id === params.formulaId);
      if (idx >= 0) setActivePart(idx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.formulaId, lessonId, formulas.length]);

  // Studying a formula part updates bookmark slot 1
  useEffect(() => {
    if (!lesson || !subjectId || safePartIndex === null) return;
    const f = formulas[safePartIndex];
    const key = `${subjectId}|${lessonId}|${safePartIndex}`;
    if (lastBookmarkKey.current === key) return;
    lastBookmarkKey.current = key;
    dispatch({
      type: 'setBookmark',
      slot: 0,
      bookmark: {
        subject: subjectId,
        lessonId,
        slide: safePartIndex,
        slideTitle: f ? tx(f.title) : tx(lesson.title),
        at: Date.now(),
      },
    });
    if (f) { sound.chime('save'); toast(t('study.bookmarked')); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, safePartIndex, formulas.length, subjectId]);

  const filteredLessons = useMemo(() => {
    if (!subjectId) return [];
    const list = lessonsBySubject(subjectId);
    if (subjectId !== 'math' || chapterFilter === 'all') return list;
    const want = chapterFilter === 'algebra' ? 'Algebra' : 'Geometry';
    return list.filter((l) => l.chapter.en === want);
  }, [subjectId, chapterFilter]);

  const pickSubject = (id) => {
    withTransition(() => { setSubjectId(id); setLessonId(null); setChapterFilter('all'); setActivePart(null); });
    sound.chime('tap');
  };

  const pickLesson = (id) => {
    withTransition(() => { setLessonId(id); setActivePart(null); setEditingPersonal(null); setPreview(null); });
    sound.chime('tap');
  };

  const openPart = (idx) => {
    withTransition(() => { setActivePart(idx); });
    window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth' });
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
      setParseErr(e.code === 'RATE_LIMITED'
        ? tx({ en: 'Too many requests. Please wait one minute and try again.', km: 'សំណើច្រើនពេក។ សូមរង់ចាំមួយនាទី រួចព្យាយាមម្តងទៀត។' })
        : tx({ en: 'Unable to parse this formula. Verify the notation and try again.', km: 'មិនអាចញែករូបមន្តនេះបានទេ។ សូមពិនិត្យសំណេររូបមន្ត រួចព្យាយាមម្តងទៀត។' }));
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
      setActivePart(formulas.length);
    }
    sound.chime('save');
    setPreview(null);
    setComposer('');
  };

  const startEdit = (f) => {
    setEditingPersonal({ id: f.id, varsText: (f.vars || []).map((v) => v.join(' | ')).join('\n') });
    setPreview({
      title: { ...f.title },
      plain: f.plain,
      latex: f.latex || f.plain,
      meaning: { ...f.meaning },
      how: typeof f.how === 'string' ? f.how : tx(f.how),
      source: f.source,
      varsText: (f.vars || []).map((v) => v.join(' | ')).join('\n'),
    });
    setComposer(f.plain || '');
    setActivePart(null);
    window.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth' });
  };

  const removePersonal = (f) => {
    dispatch({ type: 'removePersonalFormula', id: f.id });
    toast(t('action.delete'));
    setActivePart(null);
  };

  /* ---------------- Step 1: Subject picker ---------------- */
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
                    <span><Tex tex={`${prog.done}/${prog.total}`} /> {t('common.lessons')}</span>
                    <span><Tex tex={String(formulaCount)} /> {t('study.partsUnit')}</span>
                  </div>
                </button>
              </Reveal>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---------------- Step 2: Lesson picker ---------------- */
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
              <div className="row between small"><span>{tx({ en: 'Progress', km: 'វឌ្ឍនភាព' })}</span><b><Tex tex={`${prog.done}/${prog.total}`} /></b></div>
              <div className="progress"><span style={{ transform: `scaleX(${prog.ratio})` }} /></div>
            </div>
          </div>
        </div>
        <div className="lesson-grid">
          {filteredLessons.map((l, i) => {
            const done = state.studied.includes(l.id);
            return (
              <Reveal key={l.id} delay={i * 45} className="lesson-card glass">
                <button className="row grow" style={{ border: 0, background: 'transparent', textAlign: 'left', gap: 14, padding: 0, color: 'inherit' }} onClick={() => pickLesson(l.id)}>
                  <span className="lesson-num mono"><Tex tex={String(LESSONS.indexOf(l) + 1).padStart(2, '0')} /></span>
                  <span className="col grow" style={{ gap: 4 }}>
                    <span className="tiny upper muted">{tx(l.chapter)}</span>
                    <strong style={{ fontSize: '1rem' }}><MathText text={tx(l.title)} /></strong>
                    <span className="small muted"><Tex tex={String(l.formulas.length)} /> {t('study.partsUnit')}</span>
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

  const done = state.studied.includes(lesson.id);
  const siblingLessons = lessonsBySubject(subject.id);

  /* ---------------- Step 4: Focused single formula part view ---------------- */
  if (safePartIndex !== null && activeFormula) {
    const isFirst = safePartIndex === 0;
    const isLast = safePartIndex === formulas.length - 1;
    return (
      <div className="page-enter">
        <div className="reader-toolbar glass no-print">
          <button className="btn btn-sm" onClick={() => withTransition(() => setActivePart(null))}>
            <Icon name="chevronLeft" size="sm" /> {t('study.backParts')}
          </button>
          <button className="btn btn-sm btn-ghost" onClick={() => { setLessonId(null); setActivePart(null); }}>
            {t('study.backLessons')}
          </button>
          <span className="chip coral">{t('study.partLabel')} <Tex tex={`${safePartIndex + 1} / ${formulas.length}`} /></span>
          <span className="grow" />
          <span className="small muted hide-sm truncate" style={{ maxWidth: 240 }}><MathText text={tx(lesson.title)} /></span>
          <button className="btn btn-sm btn-primary" onClick={() => navigate('video', { subject: subject.id, lessonId: lesson.id, part: safePartIndex + 1 })}>
            <Icon name="playCircle" size="sm" /> {t('study.lessonVideo')}
          </button>
        </div>

        <div id={`formula-${activeFormula.id}`}>
          <FormulaCard
            formula={activeFormula}
            index={safePartIndex}
            total={formulas.length}
            isPersonal={!!activeFormula.personal}
            onEdit={startEdit}
            onDelete={removePersonal}
          />
        </div>

        <div className="row between wrap gap-2 mt-3 no-print">
          <button
            className="btn"
            onClick={() => openPart(isFirst ? null : safePartIndex - 1)}
          >
            <Icon name="chevronLeft" size="sm" /> {isFirst ? t('study.backParts') : t('study.prevPart')}
          </button>

          <div className="dots" role="tablist" aria-label={t('study.pickPart')} style={{ marginTop: 0 }}>
            {formulas.map((f, i) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={safePartIndex === i}
                className={`dot ${safePartIndex === i ? 'active' : ''} ${f.personal ? 'personal' : ''}`}
                onClick={() => openPart(i)}
                aria-label={`${t('study.partLabel')} ${i + 1}`}
              >
                <Tex tex={String(i + 1)} />
              </button>
            ))}
          </div>

          {!isLast ? (
            <button className="btn btn-primary" onClick={() => openPart(safePartIndex + 1)}>
              {t('study.nextPart')} <Icon name="chevronRight" size="sm" />
            </button>
          ) : (
            <button
              className="btn btn-accent"
              onClick={() => {
                if (!done) {
                  dispatch({ type: 'toggleStudied', id: lesson.id });
                  sound.chime('complete');
                  toast(t('study.marked'));
                }
                withTransition(() => setActivePart(null));
              }}
            >
              <Icon name="check" size="sm" /> {t('study.finishLesson')}
            </button>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- Step 3: Part / Formula picker inside lesson ---------------- */
  return (
    <div className="page-enter">
      <div className="reader-toolbar glass no-print">
        <button className="btn btn-sm" onClick={() => { setLessonId(null); setActivePart(null); }}><Icon name="chevronLeft" size="sm" /> {t('study.backLessons')}</button>
        <button className="btn btn-sm btn-ghost" onClick={() => { setLessonId(null); setSubjectId(null); setActivePart(null); }}>{t('study.backSubjects')}</button>
        <span className="grow" />
        <label className="row small" style={{ gap: 6 }}>
          <span className="muted nowrap">{t('study.switch')}</span>
          <select className="field select" style={{ padding: '6px 30px 6px 12px', width: 'auto', maxWidth: 200 }} value={lessonId} onChange={(e) => { setLessonId(e.target.value); setActivePart(null); }} aria-label={t('study.switch')}>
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
            <h1><MathText text={tx(lesson.title)} /></h1>
          </div>
          <div className="row wrap gap-2">
            {formulas.length > 0 && (
              <button className="btn btn-primary" onClick={() => openPart(0)}>
                {t('study.startPart1')} <Icon name="chevronRight" size="sm" />
              </button>
            )}
            <button className={`btn ${done ? 'btn-accent' : ''}`} onClick={() => { dispatch({ type: 'toggleStudied', id: lesson.id }); sound.chime(done ? 'tap' : 'complete'); if (!done) toast(t('study.marked')); }} aria-pressed={done}>
              <span className="check-btn on" style={{ width: 24, height: 24, minWidth: 24, background: done ? 'rgba(255,255,255,0.25)' : 'var(--ink-soft)' }}>{done ? <Icon name="check" size="sm" /> : null}</span>
              {done ? t('common.studied') : t('study.markStudied')}
            </button>
          </div>
        </div>
        <p className="small"><MathText text={tx(lesson.summary)} /></p>
        <div className="source-notes">
          <div className="row" style={{ fontWeight: 700, gap: 6 }}><Icon name="info" size="sm" /> {t('study.sourceNotes')}</div>
          {lesson.sources.map((s, i) => <div key={i} className="small muted"><MathText text={s} /></div>)}
          {lesson.errata && (
            <div className="source-notes errata" style={{ marginTop: 4 }}>
              <div className="row" style={{ fontWeight: 700, gap: 6 }}><Icon name="alert" size="sm" /> {t('study.errata')}</div>
              <div className="small"><MathText text={tx(lesson.errata)} /></div>
            </div>
          )}
        </div>
        {lesson.formulas.length === 0 && <p className="small muted">{t('study.noFormulaLessons')}</p>}
      </section>

      {formulas.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t('study.pickPart')} <span className="muted small">· <Tex tex={String(formulas.length)} /> {t('study.partsUnit')}</span></h2>
          </div>
          <div className="lesson-grid">
            {formulas.map((f, i) => (
              <Reveal key={f.id} delay={i * 35} className="lesson-card glass">
                <button
                  className="row grow"
                  style={{ border: 0, background: 'transparent', textAlign: 'left', gap: 14, padding: 0, color: 'inherit', width: '100%' }}
                  onClick={() => openPart(i)}
                >
                  <span className="lesson-num mono"><Tex tex={String(i + 1).padStart(2, '0')} /></span>
                  <span className="col grow" style={{ gap: 6, minWidth: 0 }}>
                    <span className="row wrap" style={{ gap: 6 }}>
                      <span className="tiny upper muted">{t('study.partLabel')} <Tex tex={`${i + 1} / ${formulas.length}`} /></span>
                      {f.personal && <span className="chip coral">{t('study.personal')}</span>}
                    </span>
                    <strong style={{ fontSize: '1rem' }}><MathText text={tx(f.title)} /></strong>
                    {(f.expr || f.latex || f.plain) ? <div style={{ overflowX: 'auto' }}><Tex tex={f.expr || f.latex || f.plain} /></div> : null}
                    <span className="small muted" style={{ overflowWrap: 'anywhere' }}><MathText text={tx(f.meaning)} /></span>
                  </span>
                  <Icon name="chevronRight" size="sm" />
                </button>
              </Reveal>
            ))}
          </div>
        </section>
      )}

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
                <label>{tx({ en: 'How it works', km: 'របៀបប្រើប្រាស់' })}
                  <input className="field" value={typeof preview.how === 'string' ? preview.how : tx(preview.how)} onChange={(e) => setPreview({ ...preview, how: e.target.value })} />
                </label>
                <label>{tx({ en: 'Variables: one per line as symbol | meaning | unit', km: 'អថេរ៖ មួយក្នុងមួយបន្ទាត់ ជា សញ្ញា | អត្ថន័យ | ឯកតា' })}
                  <textarea className="field mono" value={preview.varsText || ''} onChange={(e) => setPreview({ ...preview, varsText: e.target.value })} />
                </label>
                <div className="row">
                  <button className="btn btn-primary" onClick={savePreview}><Icon name="check" size="sm" /> {t('study.saveFormula')}</button>
                  <button className="btn btn-ghost" onClick={() => { setPreview(null); setEditingPersonal(null); }}>{t('action.cancel')}</button>
                </div>
                <p className="tiny muted">{preview.matched ? tx({ en: 'Matched a verified formula pattern. Review the fields before saving.', km: 'ត្រូវនឹងទម្រង់រូបមន្តដែលបានផ្ទៀងផ្ទាត់។ សូមពិនិត្យព័ត៌មានមុនរក្សាទុក។' }) : tx({ en: 'Parsed from your notes via Gemini. Review before saving.', km: 'បានញែកពីកំណត់ត្រារបស់អ្នក។ សូមពិនិត្យផ្ទៀងផ្ទាត់មុនរក្សាទុក។' })}</p>
              </div>
            </div>
          )}
        </>
      )}

      <section className="section">
        <div className="section-head"><h2>{t('study.tips')} & {t('study.strategy')}</h2></div>
        <div className="prog-grid">
          <div className="card">
            <h3 className="card-title">{t('study.tips')}</h3>
            <ul className="col" style={{ paddingLeft: 18, margin: '8px 0 0', gap: 8 }}>
              {(lesson.tips || []).map((tip, i) => <li key={i} className="small"><MathText text={tx(tip)} /></li>)}
            </ul>
          </div>
          <div className="card">
            <h3 className="card-title">{t('study.strategy')}</h3>
            <p className="small mt-1"><MathText text={tx(lesson.strategy)} /></p>
            <div className="row wrap mt-2">
              <span className="chip">{tx(subject.name)}</span>
              <span className="chip"><Tex tex={String(subject.exam.points)} /> {t('common.pts')}</span>
              <span className="chip"><Tex tex={String(subject.exam.minutes)} /> {t('common.min')}</span>
              <span className="chip"><Tex tex={`\\times ${subject.coefficient}`} /></span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
