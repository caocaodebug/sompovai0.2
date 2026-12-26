import React, { useEffect, useMemo, useState } from 'react';
import { useApp, DAY_NAMES, shiftKey, minutesOf, WEEKEND_MOCK } from '../lib/store.jsx';
import { SUBJECTS, LESSONS, TOTAL_LESSONS, lessonsBySubject, subjectById } from '../lib/curriculum.js';
import { Bar, CountUp, Icon, Reveal, Segmented, useToast } from '../components/ui.jsx';
import { sound } from '../lib/sound.js';

const TARGET_MAP = { A: 90, B: 80, C: 70 };

function MasterySphere({ ratio, done, total, label, sub }) {
  const segments = 34;
  const lit = Math.round(ratio * segments);
  const R = 74, C = 100;
  const arcs = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 0.82) / segments) * Math.PI * 2 - Math.PI / 2;
    const r0 = 62 - (i % 2) * 6;
    const x0 = C + Math.cos(a0) * r0, y0 = C + Math.sin(a0) * r0;
    const x1 = C + Math.cos(a1) * r0, y1 = C + Math.sin(a1) * r0;
    arcs.push(
      <path key={i} d={`M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r0} ${r0} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`}
        stroke={i < lit ? 'url(#mg)' : 'var(--hairline)'} strokeWidth={i < lit ? 6 : 4} strokeLinecap="round" fill="none" />
    );
  }
  return (
    <div style={{ position: 'relative', width: 'min(260px, 70vw)', aspectRatio: '1', margin: '0 auto' }} role="img" aria-label={`${label}: ${Math.round(ratio * 100)}% — ${done}/${total} ${sub}`}>
      <svg viewBox="0 0 200 200" style={{ width: '100%', height: '100%', transform: 'rotate(0deg)', filter: 'drop-shadow(0 20px 24px rgba(242,112,74,0.28))' }}>
        <defs>
          <radialGradient id="sphere" cx="34%" cy="28%" r="80%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
            <stop offset="45%" stopColor="rgba(243,160,190,0.28)" />
            <stop offset="100%" stopColor="rgba(242,112,74,0.22)" />
          </radialGradient>
          <linearGradient id="mg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F2704A" /><stop offset="60%" stopColor="#F3A0BE" /><stop offset="100%" stopColor="#F5C451" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="92" fill="url(#sphere)" stroke="var(--border)" />
        {arcs}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div className="display-num" style={{ fontSize: '3rem' }}>{Math.round(ratio * 100)}%</div>
        <div className="tiny muted">{done}/{total} {sub}</div>
      </div>
    </div>
  );
}

export default function Progress({ navigate }) {
  const { state, dispatch, t, tx, derived } = useApp();
  const toast = useToast();
  const [target, setTarget] = useState(state.profile.targetGrade || 'B');
  const [archiveFilter, setArchiveFilter] = useState('all');
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setGrown(true), 120);
    return () => clearTimeout(id);
  }, []);

  const targetPct = TARGET_MAP[target];
  const masteryRatio = derived.completion;
  const gap = Math.max(0, targetPct - Math.round(masteryRatio * 100));

  const personalBySubject = useMemo(() => {
    const map = {};
    SUBJECTS.forEach((s) => { map[s.id] = state.personalFormulas.filter((f) => f.subject === s.id).length; });
    return map;
  }, [state.personalFormulas]);

  const mockBySubject = useMemo(() => {
    const map = {};
    SUBJECTS.forEach((s) => {
      const rows = state.examResults.filter((r) => r.subject === s.id && r.percent != null);
      map[s.id] = rows.length ? rows.reduce((a, r) => a + r.percent, 0) / rows.length : null;
    });
    return map;
  }, [state.examResults]);

  const months = state.schoolScores;
  const latest = months[months.length - 1] || null;
  const prev = months[months.length - 2] || null;
  const schoolDelta = latest && prev ? latest.score - prev.score : null;

  const mockByMonth = useMemo(() => {
    const map = {};
    state.examResults.forEach((r) => {
      const d = new Date(r.at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!map[key]) map[key] = [];
      map[key].push(r.percent);
    });
    return Object.fromEntries(Object.entries(map).map(([k, arr]) => [k, arr.reduce((a, b) => a + b, 0) / arr.length]));
  }, [state.examResults]);

  // Next cutoff for today
  const cutoff = useMemo(() => {
    const mode = state.schedule.schoolMode;
    if (mode.on) return mode.start;
    const dow = new Date().getDay();
    if (dow === 0 || dow === 6) return '07:30';
    const list = state.schedule.slots[dow] || [];
    return list[0]?.start || '19:00';
  }, [state.schedule]);

  const sevenDays = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const k = shiftKey(derived.todayK, -i);
      const rec = state.streak.records[k];
      let status = 'pending';
      if (rec) status = rec.present ? 'present' : (i === 0 ? 'pending' : 'absent');
      const d = new Date(`${k}T12:00:00`);
      out.push({ key: k, day: DAY_NAMES[d.getDay()], status, minutes: rec ? Math.floor((rec.seconds || 0) / 60) : 0, today: i === 0 });
    }
    return out;
  }, [state.streak.records, derived.todayK]);

  const archive = useMemo(() => {
    const list = state.examResults;
    return archiveFilter === 'all' ? list : list.filter((r) => r.subject === archiveFilter);
  }, [state.examResults, archiveFilter]);

  const updateScore = (month, raw) => {
    const num = Math.max(0, Math.min(100, Number(raw)));
    dispatch({ type: 'updateSchoolScore', month, patch: { score: Number.isFinite(num) ? Math.round(num * 100) / 100 : 0 } });
  };

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Icon name="chart" size="sm" /> {t('nav.progress')}</span>
          <h1>{t('prog.title')}</h1>
          <p>{tx({ en: 'Everything you need to see how close you are to your target grade.', km: 'អ្វីៗដែលអ្នកត្រូវដឹងដើម្បីមើលថាអ្នកជិតដល់ពិន្ទុគោលដៅប៉ុណ្ណា។' })}</p>
        </div>
      </div>

      {/* Band 1: command hero */}
      <Reveal className="card mastery-hero">
        <MasterySphere ratio={masteryRatio} done={derived.studiedCount} total={TOTAL_LESSONS} label={t('prog.mastery')} sub={t('common.lessons')} />
        <div className="col gap-3">
          <div className="row wrap between">
            <div>
              <span className="eyebrow"><Icon name="target" size="sm" /> {t('dash.targetGrade')}</span>
              <h2 style={{ fontSize: '1.4rem', marginTop: 6 }}>{t('prog.mastery')}</h2>
            </div>
            <div className="row">
              {['A', 'B', 'C'].map((g) => (
                <button key={g} className={`chip ${target === g ? 'active' : ''}`} onClick={() => { setTarget(g); dispatch({ type: 'profile', payload: { targetGrade: g } }); sound.chime('tap'); }} aria-pressed={target === g}>
                  {g} · {TARGET_MAP[g]}%
                </button>
              ))}
            </div>
          </div>
          <div className="meta-row">
            <span className="chip"><Icon name="book" size="sm" /> {t('prog.lessonsDone')}: {derived.studiedCount}/{TOTAL_LESSONS}</span>
            <span className="chip"><Icon name="target" size="sm" /> {t('prog.gap')}: {gap}%</span>
            <span className="chip"><Icon name="sparkles" size="sm" /> {t('prog.personalFormulas')}: {state.personalFormulas.length}</span>
          </div>
          <Bar value={Math.min(1, masteryRatio / (targetPct / 100))} />
          <div className="kpi-row four">
            <div className="kpi">
              <span className="icon-circle"><Icon name="exam" size="sm" /></span>
              <span className="kpi-val">{latest ? `${latest.score}%` : '—'}</span>
              <span className="kpi-label">{t('prog.latestSchool')}{schoolDelta != null ? ` (${schoolDelta >= 0 ? '+' : ''}${schoolDelta.toFixed(1)})` : ''}</span>
            </div>
            <div className="kpi">
              <span className="icon-circle" style={{ background: 'rgba(243,160,190,0.3)' }}><Icon name="chart" size="sm" /></span>
              <span className="kpi-val">{derived.mockAvg != null ? `${Math.round(derived.mockAvg * 10) / 10}%` : '—'}</span>
              <span className="kpi-label">{t('prog.mockAvg')} ({state.examResults.length})</span>
            </div>
            <div className="kpi">
              <span className="icon-circle" style={{ background: 'rgba(245,196,81,0.3)' }}><Icon name="flame" size="sm" /></span>
              <span className="kpi-val">{state.streak.streak}</span>
              <span className="kpi-label">{t('prog.streak')}</span>
            </div>
            <div className="kpi">
              <span className="icon-circle" style={{ background: 'rgba(143,224,196,0.3)' }}><Icon name="focus" size="sm" /></span>
              <span className="kpi-val">{derived.focusMinutes}<span className="small muted">/{state.profile.goal}</span></span>
              <span className="kpi-label">{t('prog.focusToday')}</span>
            </div>
          </div>
        </div>
      </Reveal>

      {/* Band 2: six-subject mastery grid */}
      <section className="section">
        <div className="section-head"><h2>{t('prog.subjectMastery')}</h2></div>
        <div className="mastery-grid">
          {SUBJECTS.map((s, i) => {
            const prog = derived.subjectProgress[s.id];
            const ls = lessonsBySubject(s.id);
            const next = ls.find((l) => !state.studied.includes(l.id));
            return (
              <Reveal key={s.id} delay={i * 50} className="mastery-card glass">
                <div className="row between">
                  <div className="row">
                    <span className="icon-circle"><Icon name={s.icon} size="sm" /></span>
                    <strong className="small">{tx(s.name)}</strong>
                  </div>
                  <span className="chip">{prog.done}/{prog.total}</span>
                </div>
                <Bar value={prog.ratio} tint={i % 2 ? 'pink' : ''} />
                <div className="row between small muted">
                  <span>{t('prog.personalFormulas')}: {personalBySubject[s.id]}</span>
                  <span>{t('prog.mockAvg')}: {mockBySubject[s.id] != null ? `${Math.round(mockBySubject[s.id])}%` : '—'}</span>
                </div>
                <div className="tiny muted">{t('prog.nextLesson')}: {next ? tx(next.title) : '✓'}</div>
                <div className="row">
                  <button className="btn btn-sm" onClick={() => navigate('study', { subject: s.id })}>{t('nav.lessons')}</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => navigate('exam')}>{t('nav.exam')}</button>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Band 3: monthly trajectory */}
      <section className="section">
        <div className="section-head">
          <h2>{t('prog.trajectory')}</h2>
          <span className="legend"><span><i style={{ background: 'var(--accent)' }} /> {t('prog.school')}</span><span><i style={{ background: 'var(--ink-soft)' }} /> {t('prog.mock')}</span><span><i style={{ background: 'transparent', border: '1px dashed var(--accent)' }} /> {t('prog.target')} {targetPct}%</span></span>
        </div>
        <div className="prog-grid">
          <div className="card">
            <div className="grouped-chart" role="img" aria-label={months.map((m) => `${m.month}: school ${m.score}%`).join(', ')}>
              <div className="target-line" style={{ bottom: `${targetPct}%` }}><span>{targetPct}%</span></div>
              {months.map((m) => {
                const mockV = m.baseline ? null : mockByMonth[m.month];
                return (
                  <div key={m.month} className="grouped-col">
                    <div className="pair">
                      <span className="bar-fill school" style={{ height: '100%', '--v': grown ? Math.min(1, m.score / 100) : 0, transform: `scaleY(${grown ? Math.min(1, m.score / 100) : 0})` }} title={`${t('prog.school')} ${m.score}%`} />
                      {mockV != null ? (
                        <span className="bar-fill mock" style={{ height: '100%', '--v': grown ? Math.min(1, mockV / 100) : 0, transform: `scaleY(${grown ? Math.min(1, mockV / 100) : 0})` }} title={`${t('prog.mock')} ${Math.round(mockV)}%`} />
                      ) : null}
                    </div>
                    <span className="chart-label">{m.month.slice(2)}{m.baseline ? '*' : ''}</span>
                  </div>
                );
              })}
            </div>
            <p className="tiny muted mt-2">{tx({ en: '* Baseline month: no mock comparison. Mock bars appear for months with finished mock exams.', km: '* ខែមូលដ្ឋាន៖ គ្មានការប្រៀបធៀបសាកល្បង។ សសរសាកល្បងបង្ហាញសម្រាប់ខែដែលមានប្រឡងសាកល្បងបានបញ្ចប់។' })}</p>
          </div>
          <div className="card">
            <div className="card-head"><h3 className="card-title">{t('prog.ledger')}</h3></div>
            {months.map((m) => (
              <div key={m.month} className="ledger-row">
                <span className="mono">{m.month}</span>
                <input type="number" min="0" max="100" step="0.01" value={m.score} onChange={(e) => updateScore(m.month, e.target.value)} aria-label={`${m.month} ${t('prog.school')}`} />
                <button className={`chip ${m.baseline ? 'active' : ''}`} onClick={() => dispatch({ type: 'updateSchoolScore', month: m.month, patch: { baseline: !m.baseline } })} aria-pressed={m.baseline}>{t('prog.baseline')}</button>
                <span className="tiny muted">{m.baseline ? '—' : (mockByMonth[m.month] != null ? `${t('prog.mock')} ${Math.round(mockByMonth[m.month])}%` : '')}</span>
              </div>
            ))}
            <p className="tiny muted mt-2">{tx({ en: 'Scores accept 0 to 100 with two decimals.', km: 'ពិន្ទុទទួលយកពី ០ ដល់ ១០០ ជាមួយទសភាគពីរ។' })}</p>
          </div>
        </div>
      </section>

      {/* Band 4: daily presence */}
      <section className="section">
        <div className="section-head"><h2>{t('prog.presence')}</h2></div>
        <div className="card">
          <div className="row between wrap gap-2">
            <div>
              <div className="small semibold">{derived.presMinutes} / 30 {t('common.min')} · {t('common.today')}</div>
              <div className="tiny muted">{t('dash.attendanceHint')} {t('dash.nextBlock')}: {cutoff}</div>
            </div>
            <span className="chip coral"><CountUp value={derived.presMinutes} suffix={` / 30 ${t('common.min')}`} /></span>
          </div>
          <div className="mt-2"><Bar value={Math.min(1, derived.presMinutes / 30)} /></div>
          <div className="presence-strip">
            {sevenDays.map((d) => (
              <div key={d.key} className={`presence-cell ${d.status === 'present' ? 'present' : d.status === 'absent' ? 'absent' : 'pending'}`} title={`${d.minutes} ${t('common.min')}`}>
                <span>{tx(d.day).slice(0, 3)}</span>
                <span>{d.minutes}m</span>
                <span className="tiny">{d.status === 'present' ? t('prog.present') : d.status === 'absent' ? t('prog.absent') : t('prog.pending')}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Band 5: exam archive */}
      <section className="section">
        <div className="section-head">
          <h2>{t('prog.archive')} <span className="muted small">({state.examResults.length})</span></h2>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className={`chip ${archiveFilter === 'all' ? 'active' : ''}`} onClick={() => setArchiveFilter('all')}>{t('common.all')}</button>
            {SUBJECTS.map((s) => (
              <button key={s.id} className={`chip ${archiveFilter === s.id ? 'active' : ''}`} onClick={() => setArchiveFilter(s.id)}>{tx(s.name)}</button>
            ))}
          </div>
        </div>
        {archive.length === 0 ? (
          <div className="card empty-state"><p className="small muted">{t('prog.archiveEmpty')}</p></div>
        ) : (
          <div className="col gap-2">
            {archive.map((r, i) => (
              <details key={r.id} className="archive-row">
                <summary>
                  <span className="mono muted">#{String(archive.length - i).padStart(2, '0')}</span>
                  <span className="chip">{tx(subjectById(r.subject)?.name || { en: r.subject, km: r.subject })}</span>
                  <span className="chip coral">{r.grade}</span>
                  <span>{new Date(r.at).toLocaleDateString()} · {r.score}/{r.total} · {r.percent}%</span>
                  <span className="tiny muted" style={{ marginLeft: 'auto' }}>{r.minutes} {t('common.min')}</span>
                </summary>
                <div className="detail">{r.feedback || tx({ en: 'No written feedback.', km: 'គ្មានមតិកែលម្អជាលាយលក្ខណ៍អក្សរ។' })}</div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
