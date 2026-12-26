import React, { useMemo, useRef, useState } from 'react';
import { useApp, DAY_NAMES, WEEKEND_MOCK, shiftKey, dayKey } from '../lib/store.jsx';
import { SUBJECTS, TOTAL_LESSONS, subjectById } from '../lib/curriculum.js';
import { Avatar, Bar, BlurText, CountUp, Icon, Tex, Reveal, Ring, Segmented, useTilt, useToast } from '../components/ui.jsx';
import { NEXT_EXAM } from '../lib/config.js';

const MOTTOS = [
  { en: 'Small steps, every evening, make a strong result.', km: 'ជំហានតូចៗរាល់ល្ងាច បង្កើតលទ្ធផលរឹងមាំ។' },
  { en: 'Understand first, then memorise.', km: 'យល់ជាមុន បន្ទាប់មកទើបចងចាំ។' },
  { en: 'One formula, three tiers, real skill.', km: 'រូបមន្តមួយ កម្រិតបី ជំនាញពិត។' },
  { en: 'Calm mind, clear working, full marks.', km: 'ចិត្តស្ងប់ ការងារច្បាស់ ពិន្ទុពេញ។' },
];
const TINTS = {
  math: ['rgba(242,112,74,0.22)', 'rgba(242,112,74,0.34)'],
  physics: ['rgba(156,196,255,0.28)', 'rgba(156,196,255,0.4)'],
  chem: ['rgba(143,224,196,0.28)', 'rgba(143,224,196,0.4)'],
  bio: ['rgba(126,214,140,0.26)', 'rgba(126,214,140,0.4)'],
  khmer: ['rgba(243,160,190,0.28)', 'rgba(243,160,190,0.42)'],
  english: ['rgba(245,196,81,0.3)', 'rgba(245,196,81,0.42)'],
};
const SUBJECT_TINT_VAR = { math: 'var(--accent)', physics: 'var(--blue)', chem: 'var(--mint)', bio: 'var(--mint)', khmer: 'var(--pink)', english: 'var(--yellow)' };

function daysUntil(dateStr) {
  const now = new Date();
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.max(0, Math.ceil((target - now) / 86400000));
}

export default function Dashboard({ navigate, onOpenMenu }) {
  const { state, dispatch, t, tx, derived } = useApp();
  const toast = useToast();
  const carouselRef = useRef(null);
  const tilt = useTilt(6);
  const [processView, setProcessView] = useState('week');
  const [ask, setAsk] = useState('');
  const [editFocus, setEditFocus] = useState(false);
  const [noteDraft, setNoteDraft] = useState(state.focusNote || '');
  const [panelPos, setPanelPos] = useState({ x: 30, y: 20 });
  const [aiPos, setAiPos] = useState({ x: 0, y: 0 });

  const prof = state.profile;
  const todayK = derived.todayK;
  const todayRec = derived.todayRec;
  const todayPresence = Math.min(1, (todayRec.seconds || 0) / 1800);
  const todayFocusRatio = Math.min(1, derived.focusMinutes / Math.max(15, prof.goal));
  const attendance = useMemo(() => {
    let scheduled = 0, present = 0;
    for (let i = 0; i < 30; i++) {
      const k = shiftKey(todayK, -i);
      const rec = state.streak.records[k];
      if (i === 0) { scheduled += 1; if ((todayRec.seconds || 0) >= 1800) present += 1; continue; }
      if (rec && rec.scheduled) { scheduled += 1; if (rec.present) present += 1; }
    }
    return scheduled ? present / scheduled : 0;
  }, [state.streak.records, todayK, todayRec.seconds]);
  const focus = todayFocusRatio;
  const completion = derived.completion;
  const monthActivity = Math.round(((attendance + focus + completion) / 3) * 100);
  const inProgress = state.bookmarks.filter((b) => b && !state.studied.includes(b.lessonId)).length;
  const daysLeft = daysUntil(NEXT_EXAM.date);

  // Today's schedule and next cutoff
  const todayPlan = useMemo(() => {
    const mode = state.schedule.schoolMode;
    if (mode.on) return { slots: [{ subject: mode.subject, start: mode.start, end: mode.end }], override: true };
    const dow = new Date().getDay();
    const list = (dow === 0 || dow === 6 ? WEEKEND_MOCK[dow] : state.schedule.slots[dow]) || [];
    return { slots: list, override: false };
  }, [state.schedule]);
  const nextCutoff = todayPlan.slots[0]?.start || (new Date().getDay() === 0 || new Date().getDay() === 6 ? '07:30' : '19:00');

  // Study process chart values (derived from real activity)
  const chartData = useMemo(() => {
    const week = [
      { key: 'presence', label: t('dash.bar.presence'), value: todayPresence },
      { key: 'focus', label: t('dash.bar.focus'), value: Math.min(1, derived.focusMinutes / 50) },
      { key: 'practice', label: t('dash.bar.practice'), value: Math.min(1, state.history.length / 6) },
      { key: 'mock', label: t('dash.bar.mock'), value: Math.min(1, (derived.mockAvg ?? 0) / 100) },
    ];
    const month = [
      { key: 'presence', label: t('dash.bar.presence'), value: attendance },
      { key: 'focus', label: t('dash.bar.focus'), value: Math.min(1, (derived.focusMinutes / 30) / Math.max(15, prof.goal)) },
      { key: 'practice', label: t('dash.bar.practice'), value: Math.min(1, state.history.length / 25) },
      { key: 'mock', label: t('dash.bar.mock'), value: Math.min(1, (derived.mockAvg ?? 0) / 100) },
    ];
    return processView === 'week' ? week : month;
  }, [processView, todayPresence, derived, state.history.length, attendance, prof.goal, t]);
  const bestIdx = chartData.reduce((best, d, i, arr) => (d.value > arr[best].value ? i : best), 0);

  const scrollCarousel = (dir) => {
    const el = carouselRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 260, behavior: document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth' });
  };

  const saveNote = () => {
    dispatch({ type: 'patch', payload: { focusNote: noteDraft.trim().slice(0, 180) } });
    setEditFocus(false);
    toast(t('action.save'));
  };

  const askSubmit = (e) => {
    e.preventDefault();
    if (!ask.trim()) return;
    navigate('exercise', { problem: ask.trim() });
  };

  return (
    <div className="page-enter">
      <h1 className="hidden">{t('nav.home')}</h1>
      <div className="dash-grid">
        {/* Left statistics card */}
        <Reveal className="dash-stats card">
          <div className="stats-top">
            <div className="avatar-wrap">
              <span className="avatar"><Avatar index={prof.avatar} /></span>
              <svg className="ring-svg" viewBox="0 0 100 100" aria-hidden="true">
                <circle className="ring-track" cx="50" cy="50" r="46" strokeWidth="3" />
                <circle className="ring-fill" cx="50" cy="50" r="46" strokeWidth="3" strokeDasharray={2 * Math.PI * 46} strokeDashoffset={2 * Math.PI * 46 * (1 - todayPresence)} />
              </svg>
              <span className="grade-badge" title={t('dash.targetGrade')}>{prof.targetGrade}</span>
            </div>
            <div className="grow">
              <div className="greeting">{t('dash.welcome')}, {prof.name} 👋</div>
              <h2 style={{ fontSize: '1.4rem', lineHeight: 1.2 }}><BlurText text={tx({ en: 'Your Custom Sanctuary', km: 'វិហារសិក្សាផ្ទាល់ខ្លួនរបស់អ្នក' })} delay={45} /></h2>
              <div className="small muted truncate">{prof.school}</div>
            </div>
          </div>

          <div>
            <div className="tiny upper muted">{t('dash.monthActivity')}</div>
            <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
              <CountUp value={monthActivity} suffix="%" className="display-num big-num grad-text" />
              <span className="small muted" style={{ paddingBottom: 10 }}>{tx({ en: 'this month', km: 'ខែនេះ' })}</span>
            </div>
          </div>

          <div className="stat-bars">
            {[
              { label: t('dash.attendance'), value: attendance, tint: 'coral' },
              { label: t('dash.focus'), value: focus, tint: 'pink' },
              { label: t('dash.completion'), value: completion, tint: 'yellow' },
            ].map((row, i) => (
              <Reveal key={row.label} delay={i * 60} className="stat-bar-row">
                <span className="semibold">{row.label}</span>
                <span className="mono bold">{Math.round(row.value * 100)}%</span>
                <Bar value={row.value} tint={i === 0 ? '' : row.tint} />
              </Reveal>
            ))}
          </div>

          <div className="kpi-row">
            <div className="kpi">
              <span className="icon-circle"><Icon name="book" size="sm" /></span>
              <span className="kpi-val">{inProgress}</span>
              <span className="kpi-label">{t('dash.inProgress')}</span>
            </div>
            <div className="kpi">
              <span className="icon-circle" style={{ background: 'rgba(245,196,81,0.25)' }}><Icon name="calendar" size="sm" /></span>
              <span className="kpi-val">{daysLeft}</span>
              <span className="kpi-label">{t('dash.examDays')}</span>
            </div>
            <div className="kpi">
              <span className="icon-square" style={{ background: 'rgba(143,224,196,0.28)' }}><Icon name="check" size="sm" /></span>
              <span className="kpi-val">{derived.studiedCount}/{TOTAL_LESSONS}</span>
              <span className="kpi-label">{t('dash.completedLessons')}</span>
            </div>
          </div>
        </Reveal>

        {/* Right area */}
        <div className="dash-right">
          <div className="hero-strip">
            <Reveal className="hero-card glass">
              <span className="eyebrow"><Icon name="calendar" size="sm" /> {t('dash.examCountdown')}</span>
              <div className="row" style={{ alignItems: 'flex-end', gap: 8 }}>
                <CountUp value={daysLeft} className="display-num countdown-num grad-text" />
                <span className="countdown-unit" style={{ paddingBottom: 10 }}>{t('dash.days')}</span>
              </div>
              <div className="meta-row">
                <span className="chip">{tx({ en: 'Tentative date', km: 'កាលបរិច្ឆេទបណ្តោះអាសន្ន' })}: {new Date(`${NEXT_EXAM.date}T00:00:00`).toLocaleDateString()}</span>
                <span className="chip"><Icon name="clock" size="sm" /> {t('dash.nextBlock')}: {nextCutoff}</span>
              </div>
              <p className="tiny muted">{tx(NEXT_EXAM.note)}</p>
            </Reveal>

            <Reveal delay={70} className="hero-card glass">
              <span className="eyebrow"><Icon name="flame" size="sm" /> {t('dash.streakOrb')}</span>
              <div className="orb-wrap">
                <div className={`orb ${state.streak.streak > 0 ? 'active' : ''}`} style={{ '--orb-level': todayPresence }} role="img" aria-label={`${t('dash.streakOrb')}: ${Math.round(todayPresence * 100)}%`}>
                  <span className="orb-core" /><span className="orb-sheen" />
                </div>
                <div>
                  <div className="display-num" style={{ fontSize: '2.2rem' }}>{state.streak.streak}</div>
                  <div className="small muted">{t('top.streak')}</div>
                  <div className="tiny muted" style={{ marginTop: 4 }}>{derived.presMinutes}/30 {t('common.min')} · {t('dash.attendance')}</div>
                </div>
              </div>
            </Reveal>

            <Reveal delay={140} className="focus-note glass">
              <div className="row between">
                <span className="eyebrow"><Icon name="target" size="sm" /> {t('dash.todayFocus')}</span>
                {!editFocus && <button className="btn-icon" style={{ width: 32, height: 32, minWidth: 32 }} onClick={() => { setNoteDraft(state.focusNote || ''); setEditFocus(true); }} aria-label={t('action.edit')}><Icon name="edit" size="sm" /></button>}
              </div>
              {editFocus ? (
                <>
                  <textarea className="field" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} maxLength={180} placeholder={t('dash.focusHint')} />
                  <div className="row">
                    <button className="btn btn-sm btn-primary" onClick={saveNote}>{t('action.save')}</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => setEditFocus(false)}>{t('action.cancel')}</button>
                  </div>
                </>
              ) : (
                <p className="small" style={{ fontWeight: 600, minHeight: 40 }}>{state.focusNote || <span className="muted" style={{ fontWeight: 400 }}>{t('dash.focusHint')}</span>}</p>
              )}
              <p className="motto" style={{ marginTop: 'auto' }}>{tx(MOTTOS[state.mottoIndex % MOTTOS.length])}</p>
              <div className="meta-row">
                <span className="chip"><Icon name="focus" size="sm" /> {derived.focusMinutes} / {prof.goal} {t('common.min')}</span>
                <span className="chip"><Icon name="target" size="sm" /> {t('dash.targetGrade')} {prof.targetGrade}</span>
              </div>
            </Reveal>
          </div>

          {/* Accent panel: Your subjects */}
          <Reveal delay={80} className="accent-panel"
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setPanelPos({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
            }}
            style={{ '--mx': `${panelPos.x}%`, '--my': `${panelPos.y}%` }}
          >
            <div className="accent-inner">
              <div className="accent-head">
                <div>
                  <span className="eyebrow" style={{ background: 'rgba(255,255,255,0.4)', borderColor: 'transparent' }}>{t('nav.lessons')}</span>
                  <h2>{t('dash.yourSubjects')}</h2>
                </div>
                <div className="row">
                  <div className="carousel-arrows">
                    <button className="btn-icon" onClick={() => scrollCarousel(-1)} aria-label={t('action.prev')}><Icon name="chevronLeft" /></button>
                    <button className="btn-icon" onClick={() => scrollCarousel(1)} aria-label={t('action.next')}><Icon name="chevronRight" /></button>
                  </div>
                  <button className="btn btn-sm" onClick={() => navigate('study')}>{t('action.viewAll')}</button>
                </div>
              </div>
              <div className="carousel" ref={carouselRef}>
                {SUBJECTS.map((s, i) => {
                  const prog = derived.subjectProgress[s.id];
                  const pct = Math.round(prog.ratio * 100);
                  return (
                    <button key={s.id} className="scard" {...tilt} onClick={() => navigate('study', { subject: s.id })} aria-label={`${tx(s.name)} — ${pct}% ${tx({ en: 'completed', km: 'បានបញ្ចប់' })}`}>
                      <div className="scard-tags">
                        <span className="chip">{s.code}</span>
                        <span className="chip">{prog.total} {t('common.lessons')}</span>
                      </div>
                      <span className="icon-square" style={{ background: TINTS[s.id][0], color: '#241410' }}><Icon name={s.icon} /></span>
                      <h3>{tx(s.name)}</h3>
                      <div className="scard-pct">{pct}% <small>{tx({ en: 'completed', km: 'បានបញ្ចប់' })}</small></div>
                      <Bar value={prog.ratio} thin />
                      <div className="tutor-row">
                        <span className="tutor-avatar">{tx(s.tutor).slice(0, 1)}</span>
                        {tx({ en: 'Tutor', km: 'គ្រូ' })} · {tx(s.tutor)}
                        <span style={{ marginLeft: 'auto' }}><Icon name="chevronRight" size="sm" /></span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Reveal>

          <div className="dash-bottom">
            {/* Study process chart */}
            <Reveal className="card">
              <div className="card-head">
                <h2 className="card-title">{t('dash.studyProcess')}</h2>
                <Segmented label={t('dash.studyProcess')} value={processView} onChange={setProcessView} options={[
                  { value: 'week', label: t('common.week') }, { value: 'month', label: t('common.month') },
                ]} />
              </div>
              <div className="chart-bars" role="img" aria-label={chartData.map((d) => `${d.label} ${Math.round(d.value * 100)}%`).join(', ')}>
                {chartData.map((d, i) => (
                  <div key={d.key} className={`chart-col ${i === bestIdx ? 'active' : ''}`}>
                    <span className="chart-chip">{Math.round(d.value * 100)}%</span>
                    <div className="bar-track"><span className="bar-fill" style={{ '--v': 0.08 + d.value * 0.92 }} /></div>
                    <span className="chart-label">{d.label}</span>
                  </div>
                ))}
              </div>
              <p className="tiny muted mt-2">{tx({ en: 'Bars grow from the baseline and follow your real study records on this device.', km: 'សសរពង្រីកពីបន្ទាត់មូលដ្ឋាន ហើយធ្វើតាមកំណត់ត្រាសិក្សាពិតរបស់អ្នក។' })}</p>
            </Reveal>

            {/* AI assistant card */}
            <Reveal delay={80} className="card ai-card"
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setAiPos({ x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 });
              }}
              style={{ '--px': aiPos.x, '--py': aiPos.y }}
            >
              <div className="ai-art" aria-hidden="true"><i /><i /><i /></div>
              <div className="ai-gloss" aria-hidden="true" />
              <div className="ai-content">
                <div className="row between">
                  <span className="eyebrow" style={{ background: 'var(--glass-strong)' }}><Icon name="sparkles" size="sm" /> {t('dash.aiAssistant')}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="chip" style={{ background: 'var(--glass-strong)' }}>{tx({ en: 'Step solver', km: 'ដោះស្រាយម្តងមួយជំហាន' })}</span>
                    <button className="btn-icon" style={{ width: 34, height: 34, minWidth: 34, background: 'var(--glass-strong)' }} onClick={() => navigate('exercise')} aria-label={t('action.open')}><Icon name="arrowUpRight" size="sm" /></button>
                  </div>
                </div>
                <div style={{ maxWidth: '62%', marginTop: 'auto' }}>
                  <p className="small semibold">{tx({ en: 'Ask for a solved example.', km: 'សួរគំរូលំហាត់ដែលបានដោះស្រាយ។' })}</p>
                  <p className="tiny muted">{tx({ en: 'Maths, physics, chemistry and more — steps checked before display.', km: 'គណិត រូប គីមី និងផ្សេងទៀត — ជំហានត្រូវបានផ្ទៀងផ្ទាត់មុនបង្ហាញ។' })}</p>
                </div>
                <form className="ai-input-row" onSubmit={askSubmit}>
                  <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={t('dash.ask')} aria-label={t('dash.ask')} maxLength={300} />
                  <button className="send-btn" type="submit" aria-label={t('action.open')}><Icon name="send" size="sm" /></button>
                </form>
              </div>
            </Reveal>
          </div>

          {/* Banner row */}
          <Reveal delay={120} className="banner-row">
            <button className="banner accent" onClick={() => navigate('exam')}>
              <span className="icon-circle"><Icon name="exam" /></span>
              <span className="grow"><h3>{t('dash.mockRoom')}</h3><p>{t('dash.mockRoomSub')}</p></span>
              <span className="btn-orb"><Icon name="arrowUpRight" size="sm" /></span>
            </button>
            <button className="banner glass" onClick={() => navigate('scholarship', { tab: 'overview' })}>
              <span className="icon-circle"><Icon name="medal" /></span>
              <span className="grow"><h3>{t('nav.scholarship')} <span className="chip" style={{ marginLeft: 4 }}>{t('common.preview')}</span></h3><p>{t('dash.scholarshipSub')}</p></span>
              <span className="btn-orb" style={{ background: 'var(--accent-soft)' }}><Icon name="arrowUpRight" size="sm" /></span>
            </button>
            <button className="banner glass" onClick={() => navigate('home', { open: 'focus' })}>
              <span className="icon-circle"><Icon name="focus" /></span>
              <span className="grow"><h3>{t('nav.focus')}</h3><p>{t('dash.focusSub')}</p></span>
              <span className="btn-orb" style={{ background: 'var(--accent-soft)' }}><Icon name="arrowUpRight" size="sm" /></span>
            </button>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
