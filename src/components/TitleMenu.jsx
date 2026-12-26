import React, { useEffect, useMemo, useState } from 'react';
import { useApp, WEEKEND_MOCK, DAY_NAMES, dayKey } from '../lib/store.jsx';
import { lessonById, subjectById } from '../lib/curriculum.js';
import { Icon } from './ui.jsx';
import { sound } from '../lib/sound.js';

const MOTTOS = [
  { en: 'Small steps, every evening, make a strong result.', km: 'ជំហានតូចៗរាល់ល្ងាច បង្កើតលទ្ធផលរឹងមាំ។' },
  { en: 'Understand first, then memorise.', km: 'យល់ជាមុន បន្ទាប់មកទើបចងចាំ។' },
  { en: 'One formula, three tiers, real skill.', km: 'រូបមន្តមួយ កម្រិតបី ជំនាញពិត។' },
  { en: 'Calm mind, clear working, full marks.', km: 'ចិត្តស្ងប់ ការងារច្បាស់ ពិន្ទុពេញ។' },
];
const ORDER = ['dawn', 'dusk', 'nebula', 'emerald'];

export default function TitleMenu({ open, onClose, navigate, openOverlay }) {
  const { state, dispatch, t, tx } = useApp();
  const [view, setView] = useState('main');
  const slots = state.bookmarks;
  const occupied = slots.filter(Boolean);
  const today = dayKey();
  const todayName = { en: DAY_NAMES[new Date().getDay()].en, km: DAY_NAMES[new Date().getDay()].km };
  const todaySubjects = useMemo(() => {
    const mode = state.schedule.schoolMode;
    if (mode.on) return [subjectById(mode.subject)].filter(Boolean);
    const dow = new Date().getDay();
    const list = (dow === 0 || dow === 6 ? WEEKEND_MOCK[dow] : state.schedule.slots[dow]) || [];
    return [...new Set(list.map((s) => s.subject))].map(subjectById).filter(Boolean);
  }, [state.schedule]);
  const motto = MOTTOS[state.mottoIndex % MOTTOS.length];

  useEffect(() => {
    if (!open) { setView('main'); return; }
    const id = setInterval(() => dispatch({ type: 'patch', payload: { mottoIndex: (state.mottoIndex + 1) % MOTTOS.length } }), 6500);
    return () => clearInterval(id);
  }, [open, state.mottoIndex, dispatch]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); if (view !== 'main') setView('main'); else onClose(); }
      if (e.key === 'Enter' && view === 'main' && document.activeElement === document.body) { e.preventDefault(); continueStudy(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const bm = slots[0];
  const continueStudy = () => {
    if (bm) { onClose(); navigate('study', { subject: bm.subject, lessonId: bm.lessonId, slide: bm.slide || 0 }); }
    else { onClose(); navigate('study'); }
  };
  const copySlot = (idx) => {
    const target = slots.findIndex((s, i) => i !== idx && !s);
    if (target < 0) return;
    dispatch({ type: 'setBookmark', slot: target, bookmark: { ...slots[idx], copiedAt: Date.now() } });
  };
  const cycleTheme = () => {
    const next = ORDER[(ORDER.indexOf(state.prefs.theme) + 1) % ORDER.length];
    dispatch({ type: 'prefs', payload: { theme: next } });
  };

  const FEATURES = [
    { key: 'exam', icon: 'exam', title: { en: 'AI Mock Exam Room', km: 'បន្ទប់ប្រឡងសាកល្បង' }, sub: { en: 'Printable A4 papers, timer and self-grading', km: 'វិញ្ញាសា A4 បោះពុម្ព នាឡិកា និងដាក់ពិន្ទុ' }, go: () => { onClose(); navigate('exam'); } },
    { key: 'video', icon: 'video', title: { en: 'Video Classroom', km: 'ថ្នាក់រៀនវីដេអូ' }, sub: { en: 'Curated Cambodian lessons with embed checks', km: 'មេរៀនវីដេអូកម្ពុជាដែលបានពិនិត្យ' }, go: () => { onClose(); navigate('video'); } },
    { key: 'progress', icon: 'chart', title: { en: 'Progress and School Comparison', km: 'ការរីកចម្រើន និងការប្រៀបធៀបសាលា' }, sub: { en: 'Mastery ring, monthly scores and archive', km: 'រង្វង់គ្របដណ្តប់ ពិន្ទុប្រចាំខែ និងបណ្ណសារ' }, go: () => { onClose(); navigate('progress'); } },
    { key: 'exercise', icon: 'calculator', title: { en: 'Exercise Helper', km: 'ជំនួយដោះស្រាយលំហាត់' }, sub: { en: 'Step-by-step reasoning and math graphs', km: 'ជំហានហេតុផល និងក្រាបគណិតវិទ្យា' }, go: () => { onClose(); navigate('exercise'); } },
    { key: 'focus', icon: 'focus', title: { en: 'Cozy Focus Room', km: 'បន្ទប់អានស្ងប់ស្ងាត់' }, sub: { en: 'Pomodoro timer and on-device soundscapes', km: 'នាឡិកា Pomodoro និងសំឡេងធម្មជាតិ' }, go: () => { onClose(); openOverlay('focus'); } },
    { key: 'compass', icon: 'compass', title: { en: 'Pocket Formula Compass', km: 'ត្រីវិស័យរូបមន្តហោប៉ៅ' }, sub: { en: 'Core constants and your personal formulas', km: 'ថេរសំខាន់ៗ និងរូបមន្តផ្ទាល់ខ្លួន' }, go: () => { onClose(); openOverlay('compass'); } },
  ];

  return (
    <div className="titlemenu" role="dialog" aria-modal="true" aria-label={t('top.menu')}>
      <div className="titlemenu-inner">
        <div className="titlemenu-strip">
          <div className="row wrap gap-2">
            <span className="streak-pill"><Icon name="flame" size="sm" /> {state.streak.streak} {t('top.streak')}</span>
            <span className="chip"><Icon name="calendar" size="sm" /> {tx(todayName)}: {todaySubjects.map((s) => tx(s.name)).join(' · ') || '—'}</span>
          </div>
          <div className="row">
            <button className="chip" onClick={() => { dispatch({ type: 'prefs', payload: { chimes: !state.prefs.chimes } }); sound.setEnabled(!state.prefs.chimes); }}>
              <Icon name="headphones" size="sm" /> {state.prefs.chimes ? t('settings.chimesOn') : t('settings.chimesOff')}
            </button>
            <button className="chip" onClick={cycleTheme}><Icon name="sparkles" size="sm" /> {t(`theme.${state.prefs.theme}`)}</button>
            <button className="btn-icon" onClick={onClose} aria-label={t('action.close')}><Icon name="close" /></button>
          </div>
        </div>

        {view === 'main' && (
          <div className="titlemenu-split">
            <div className="bookmark-card">
              <span className="eyebrow" style={{ background: 'rgba(255,255,255,0.4)', borderColor: 'transparent', alignSelf: 'flex-start' }}>{t('menu.bookmark')}</span>
              {bm ? (
                <>
                  <h3 style={{ fontSize: '1.5rem' }}>{tx(subjectById(bm.subject)?.name || { en: '', km: '' })}</h3>
                  <p style={{ fontWeight: 700, fontSize: '1.05rem' }}>{tx(lessonById(bm.lessonId)?.title || { en: 'Lesson', km: 'មេរៀន' })}</p>
                  <p className="small" style={{ opacity: 0.8 }}>{t('study.slide')} {(bm.slide || 0) + 1} · {bm.slideTitle || ''}</p>
                  <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="small" style={{ opacity: 0.75 }}>{bm.at ? new Date(bm.at).toLocaleString() : ''}</span>
                    <span className="icon-circle" style={{ background: 'rgba(255,255,255,0.5)' }}><Icon name="play" /></span>
                  </div>
                </>
              ) : (
                <>
                  <h3 style={{ fontSize: '1.4rem' }}>{t('menu.noBookmark')}</h3>
                  <div style={{ marginTop: 'auto' }}><span className="icon-circle" style={{ background: 'rgba(255,255,255,0.5)' }}><Icon name="book" /></span></div>
                </>
              )}
            </div>
            <div className="col gap-3">
              <div>
                <h1 className="titlemenu-title">{t('menu.main')}</h1>
                <p className="motto">{tx(motto)}</p>
              </div>
              <div className="col" style={{ gap: 10 }}>
                <button className="menu-btn primary" onClick={continueStudy}>
                  <span className="idx">01</span><Icon name="playCircle" /> {bm ? t('menu.continue') : t('menu.enter')}
                  <span className="btn-orb" style={{ marginLeft: 'auto' }}><Icon name="arrowUpRight" size="sm" /></span>
                </button>
                <button className="menu-btn" onClick={() => setView('slots')}><span className="idx">02</span><Icon name="book" /> {t('menu.slots')} <span className="chip" style={{ marginLeft: 'auto' }}>{occupied.length}/4</span></button>
                <button className="menu-btn" onClick={() => setView('features')}><span className="idx">03</span><Icon name="layers" /> {t('menu.features')}</button>
                <button className="menu-btn" onClick={() => { onClose(); openOverlay('settings'); }}><span className="idx">04</span><Icon name="sliders" /> {t('menu.atmosphere')}</button>
                <button className="menu-btn" onClick={onClose}><span className="idx">05</span><Icon name="home" /> {t('menu.hub')}</button>
              </div>
            </div>
          </div>
        )}

        {view === 'slots' && (
          <div className="col gap-3">
            <div className="row between wrap">
              <button className="btn btn-ghost" onClick={() => setView('main')}><Icon name="chevronLeft" size="sm" /> {t('action.back')}</button>
              <h2 className="section-title">{t('menu.slots')}</h2>
              <span className="small muted">{today}</span>
            </div>
            <div className="slots-grid">
              {[0, 1, 2, 3].map((i) => {
                const s = slots[i];
                if (!s) {
                  return (
                    <button key={i} className="slot-card glass empty" onClick={() => { onClose(); navigate('study'); }}>
                      <span className="eyebrow">{t('common.lesson')} {i + 1}</span>
                      <strong>{t('menu.slotEmpty')}</strong>
                      <span className="small muted">{t('menu.slotHint')}</span>
                    </button>
                  );
                }
                return (
                  <div key={i} className="slot-card glass">
                    <div className="row between">
                      <span className="eyebrow">{t('study.slide')} {(s.slide || 0) + 1}</span>
                      <span className="small muted">{s.at ? new Date(s.at).toLocaleDateString() : ''}</span>
                    </div>
                    <button className="btn btn-ghost" style={{ padding: 0, justifyContent: 'flex-start', fontWeight: 700, fontSize: '0.98rem' }} onClick={() => { onClose(); navigate('study', { subject: s.subject, lessonId: s.lessonId, slide: s.slide || 0 }); }}>
                      {tx(subjectById(s.subject)?.name || { en: '', km: '' })} — {tx(lessonById(s.lessonId)?.title || { en: 'Lesson', km: 'មេរៀន' })}
                    </button>
                    <div className="row" style={{ marginTop: 'auto' }}>
                      <button className="btn btn-sm" onClick={() => copySlot(i)} disabled={slots.every((x, j) => j === i || x)}><Icon name="copy" size="sm" /> {t('action.copy')}</button>
                      <button className="btn btn-sm" onClick={() => dispatch({ type: 'setBookmark', slot: i, bookmark: null })}><Icon name="trash" size="sm" /> {t('action.delete')}</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {view === 'features' && (
          <div className="col gap-3">
            <div className="row between wrap">
              <button className="btn btn-ghost" onClick={() => setView('main')}><Icon name="chevronLeft" size="sm" /> {t('action.back')}</button>
              <h2 className="section-title">{t('menu.features')}</h2>
              <span />
            </div>
            <div className="feature-list">
              {FEATURES.map((f, i) => (
                <button key={f.key} className="feature-ribbon glass" onClick={f.go}>
                  <span className="num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="icon-circle"><Icon name={f.icon} /></span>
                  <span className="col grow" style={{ gap: 2 }}>
                    <strong>{tx(f.title)}</strong>
                    <span className="small muted">{tx(f.sub)}</span>
                  </span>
                  <span className="btn-orb" style={{ background: 'var(--accent-soft)', color: 'var(--ink)' }}><Icon name="arrowUpRight" size="sm" /></span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
