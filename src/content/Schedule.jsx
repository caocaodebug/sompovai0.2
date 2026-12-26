import React, { useEffect, useMemo, useState } from 'react';
import { useApp, DAY_NAMES, DEFAULT_WEEK, WEEKEND_MOCK, minutesOf } from '../lib/store.jsx';
import { SUBJECTS, lessonsBySubject, subjectById } from '../lib/curriculum.js';
import { Icon, Reveal, useToast } from '../components/ui.jsx';
import { sound } from '../lib/sound.js';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Returns an i18n error key, or null when the day's blocks are valid. */
export function validateDay(slots) {
  if (!Array.isArray(slots)) return 'sch.badTime';
  let prevEnd = -1;
  for (const b of slots) {
    const s = minutesOf(b.start), e = minutesOf(b.end);
    if (!Number.isFinite(s) || !Number.isFinite(e)) return 'sch.badTime';
    if (e - s < 30) return 'sch.tooShort';
    if (s < prevEnd) return 'sch.overlap';
    prevEnd = e;
  }
  return null;
}

export default function Schedule({ navigate }) {
  const { state, dispatch, t, tx } = useApp();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [shakeDay, setShakeDay] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const [modeDraft, setModeDraft] = useState(state.schedule.schoolMode);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { setModeDraft(state.schedule.schoolMode); }, [state.schedule.schoolMode.on]);

  const dow = now.getDay();
  const todayKey = `d${dow}`;
  const slots = state.schedule.slots;
  const mode = state.schedule.schoolMode;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const todayBlocks = useMemo(() => {
    if (mode.on) return [{ subject: mode.subject, start: mode.start, end: mode.end, override: true }];
    return (dow === 0 || dow === 6 ? WEEKEND_MOCK[dow] : slots[dow]) || [];
  }, [mode, dow, slots]);

  // Countdown to the next block today
  const nextBlock = useMemo(() => {
    const upcoming = todayBlocks
      .map((b) => ({ ...b, s: minutesOf(b.start), e: minutesOf(b.end) }))
      .filter((b) => Number.isFinite(b.s) && b.e > nowMin)
      .sort((a, b) => a.s - b.s)[0];
    if (!upcoming) return null;
    const diff = upcoming.s - nowMin;
    return { ...upcoming, inMorning: diff < 0, diff };
  }, [todayBlocks, nowMin]);

  const applyDay = (day, nextSlots) => {
    const err = validateDay(nextSlots);
    if (err) {
      setError(t(err));
      setShakeDay(day);
      setTimeout(() => setShakeDay(null), 500);
      return false;
    }
    setError('');
    dispatch({ type: 'setSchedule', payload: { slots: { ...slots, [day]: nextSlots } } });
    return true;
  };

  const changeTime = (day, idx, field, value) => {
    const current = slots[day] || [];
    if (!value) return;
    const next = current.map((b, i) => (i === idx ? { ...b, [field]: value } : b));
    if (applyDay(day, next)) sound.chime('tap');
  };

  const swapDay = (day) => {
    const current = slots[day] || [];
    if (current.length < 2) return;
    const [a, b] = current;
    // Swap slot order while keeping each slot's own duration; times stay valid.
    const aDur = minutesOf(a.end) - minutesOf(a.start);
    const bDur = minutesOf(b.end) - minutesOf(b.start);
    const next = [
      { ...b, start: a.start, end: fmt(minutesOf(a.start) + bDur) },
      { ...a, start: fmt(minutesOf(a.start) + bDur + 10), end: fmt(minutesOf(a.start) + bDur + 10 + aDur) },
    ];
    if (applyDay(day, next)) toast(t('sch.saved'));
  };

  const resetWeek = () => {
    dispatch({ type: 'setSchedule', payload: { slots: JSON.parse(JSON.stringify(DEFAULT_WEEK)) } });
    setError('');
    toast(t('sch.reset') + ' ✓');
  };

  const saveSchoolMode = (patch) => {
    const next = { ...modeDraft, ...patch };
    setModeDraft(next);
    if (next.on) {
      const s = minutesOf(next.start), e = minutesOf(next.end);
      if (!Number.isFinite(s) || !Number.isFinite(e) || e - s < 30) { setError(t('sch.tooShort')); if (patch.on) return; }
      else setError('');
    } else setError('');
    dispatch({ type: 'setSchedule', payload: { schoolMode: { ...next, note: (next.note || '').slice(0, 300) } } });
  };

  const countdownText = () => {
    if (!nextBlock) return null;
    const total = Math.max(0, (nextBlock.s - nowMin)) * 60 - now.getSeconds();
    const mm = Math.floor(total / 60), ss = total % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  };

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Icon name="calendar" size="sm" /> {t('nav.schedule')}</span>
          <h1>{t('sch.title')}</h1>
          <p>{tx({ en: 'Weekday evening blocks are locked to the official plan. Adjust times, swap order, or start a school exam override.', km: 'ប្លុកល្ងាចថ្ងៃច័ន្ទ–សុក្រត្រូវបានកំណត់តាមផែនការផ្លូវការ។ អ្នកអាចកែពេលវេលា ប្តូរលំដាប់ ឬបើករបៀបប្រឡងសាលា។' })}</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={resetWeek}><Icon name="refresh" size="sm" /> {t('sch.reset')}</button>
          <button className={`btn ${editing ? 'btn-primary' : ''}`} onClick={() => { setEditing((e) => !e); setError(''); }}>
            <Icon name={editing ? 'check' : 'edit'} size="sm" /> {editing ? t('sch.done') : t('sch.edit')}
          </button>
        </div>
      </div>

      {mode.on && (
        <div className="today-banner glass" style={{ borderColor: 'var(--accent)' }}>
          <div className="row grow">
            <span className="icon-circle"><Icon name="focus" /></span>
            <div>
              <strong>{tx({ en: 'School exam mode', km: 'របៀបប្រឡងសាលា' })}: {tx(subjectById(mode.subject)?.name || { en: '', km: '' })}</strong>
              <div className="small muted">{mode.start}–{mode.end} · {mode.note || tx({ en: 'Saved weekly schedule is paused, not deleted.', km: 'កាលវិភាគប្រចាំសប្តាហ៍ត្រូវបានផ្អាក មិនមែនលុបទេ។' })}</div>
            </div>
          </div>
          <button className="btn btn-sm" onClick={() => saveSchoolMode({ on: false })}>{t('action.disable')}</button>
        </div>
      )}

      <div className="today-banner glass">
        <div className="row grow">
          <span className="icon-square"><Icon name="clock" /></span>
          <div>
            <strong>{t('common.today')} · {tx(DAY_NAMES[dow])}</strong>
            <div className="small muted">
              {mode.on ? t('sch.todayOverride') : todayBlocks.length
                ? todayBlocks.map((b) => `${tx(subjectById(b.subject)?.name || { en: b.subject, km: b.subject })} ${b.start}–${b.end}`).join(' · ')
                : tx({ en: 'No blocks scheduled today.', km: 'គ្មានប្លុកកំណត់ថ្ងៃនេះទេ។' })}
              {(dow === 0 || dow === 6) && !mode.on ? ` · ${t('sch.cutoff')}` : ''}
            </div>
          </div>
        </div>
        <div className="row wrap">
          {nextBlock && (
            <span className="chip coral"><Icon name="clock" size="sm" /> {t('sch.nextBlock')} {countdownText()}</span>
          )}
          <button className="btn btn-sm btn-primary" onClick={() => navigate('study', { subject: todayBlocks[0]?.subject })}>{t('sch.jumpStudy')}</button>
          <button className="btn btn-sm" onClick={() => navigate('exam')}>{t('sch.jumpExam')}</button>
        </div>
      </div>

      {error ? <div className="dim-message" role="alert" style={{ background: 'rgba(234,33,67,0.14)' }}><Icon name="alert" size="sm" /> {error}</div> : null}

      {/* School exam mode editor */}
      <details className="card" style={{ marginBottom: 18 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 650, display: 'flex', alignItems: 'center', gap: 10, listStyle: 'none' }}>
          <span className="icon-circle"><Icon name="focus" size="sm" /></span>
          {t('sch.schoolMode')}
          <span className={`chip ${modeDraft.on ? 'active' : ''}`} style={{ marginLeft: 'auto' }}>{modeDraft.on ? t('settings.chimesOn') : t('focus.off')}</span>
        </summary>
        <div className="col gap-2 mt-3">
          <div className="row wrap gap-2">
            <label className="small semibold">{t('sch.schoolFocus')}
              <select className="field select mt-1" value={modeDraft.subject} onChange={(e) => saveSchoolMode({ subject: e.target.value, lessonId: '' })} disabled={!modeDraft.on}>
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>{tx(s.name)}</option>
                ))}
              </select>
            </label>
            <label className="small semibold">{t('common.lesson')}
              <select className="field select mt-1" value={modeDraft.lessonId} onChange={(e) => saveSchoolMode({ lessonId: e.target.value })} disabled={!modeDraft.on}>
                <option value="">{tx({ en: 'Whole subject', km: 'មុខវិជ្ជាទាំងមូល' })}</option>
                {lessonsBySubject(modeDraft.subject).map((l) => (
                  <option key={l.id} value={l.id}>{tx(l.title)}</option>
                ))}
              </select>
            </label>
            <label className="small semibold">{t('sch.window')}
              <span className="row" style={{ gap: 6, marginTop: 6 }}>
                <input className="field" style={{ width: 112 }} type="time" value={modeDraft.start} onChange={(e) => saveSchoolMode({ start: e.target.value })} disabled={!modeDraft.on} aria-label="start" />
                <span>–</span>
                <input className="field" style={{ width: 112 }} type="time" value={modeDraft.end} onChange={(e) => saveSchoolMode({ end: e.target.value })} disabled={!modeDraft.on} aria-label="end" />
              </span>
            </label>
            <button className={`btn ${modeDraft.on ? '' : 'btn-primary'}`} style={{ marginTop: 22 }} onClick={() => saveSchoolMode({ on: !modeDraft.on })}>
              {modeDraft.on ? t('action.disable') : t('action.enable')}
            </button>
          </div>
          <label className="small semibold">{t('sch.note')} ({modeDraft.note?.length || 0}/300)
            <textarea className="field mt-1" maxLength={300} value={modeDraft.note} onChange={(e) => saveSchoolMode({ note: e.target.value })} disabled={!modeDraft.on} placeholder={tx({ en: 'Optional reminder for this exam window.', km: 'កំណត់ចំណាំស្រេចចិត្តសម្រាប់រយៈពេលប្រឡងនេះ។' })} />
          </label>
          <p className="tiny muted">{tx({ en: 'The override changes today’s cutoff to the window start. Turning it off restores your saved weekly schedule.', km: 'ការជំនួសប្តូរពេលកាត់ថ្ងៃនេះទៅពេលចាប់ផ្តើម។ បិទវិញនឹងស្តារកាលវិភាគប្រចាំសប្តាហ៍ដើមវិញ។' })}</p>
        </div>
      </details>

      <div className={mode.on ? 'school-on' : ''}>
        <div className="week-grid">
          {WEEK_ORDER.map((day) => {
            const isWeekend = day === 0 || day === 6;
            const list = isWeekend ? WEEKEND_MOCK[day] : slots[day] || [];
            const isToday = day === dow;
            return (
              <Reveal key={day} delay={WEEK_ORDER.indexOf(day) * 45} className={`day-col ${isToday ? 'today' : ''}`}>
                <div className="day-name">
                  <span>{tx(DAY_NAMES[day])}</span>
                  {isToday && <span className="chip coral" style={{ fontSize: '0.62rem', padding: '1px 7px' }}>{t('common.today')}</span>}
                </div>
                {isWeekend && (
                  <div className="tiny muted">{day === 6 ? tx({ en: 'Mock exam day · Math, Chemistry, Physics', km: 'ថ្ងៃប្រឡងសាកល្បង · គណិត គីមី រូប' }) : tx({ en: 'Mock exam day · Biology, Khmer, English', km: 'ថ្ងៃប្រឡងសាកល្បង · ជីវ ខ្មែរ អង់គ្លេស' })} · 07:30</div>
                )}
                {list.map((b, idx) => {
                  const s = subjectById(b.subject);
                  return (
                    <div key={`${day}-${idx}`} className={`block ${!isWeekend ? 'fixed' : ''} ${shakeDay === day ? 'shake' : ''}`}>
                      <div className="blk-head">
                        <span className="icon-circle" style={{ width: 26, height: 26, minWidth: 26 }}><Icon name={s?.icon || 'book'} size="sm" /></span>
                        <span className="truncate">{tx(s?.name || { en: b.subject, km: b.subject })}</span>
                        {!isWeekend && <span className="muted" style={{ marginLeft: 'auto' }} title={t('sch.locked')}><Icon name="lock" size="sm" /></span>}
                      </div>
                      {editing && !isWeekend && !mode.on ? (
                        <div className="row" style={{ gap: 4 }}>
                          <input className="time-input" type="time" value={b.start} onChange={(e) => changeTime(day, idx, 'start', e.target.value)} aria-label={`${tx(s?.name || { en: '', km: '' })} start`} />
                          <input className="time-input" type="time" value={b.end} onChange={(e) => changeTime(day, idx, 'end', e.target.value)} aria-label={`${tx(s?.name || { en: '', km: '' })} end`} />
                        </div>
                      ) : (
                        <div className="mono small">{b.start}–{b.end}</div>
                      )}
                    </div>
                  );
                })}
                {editing && !isWeekend && (slots[day] || []).length === 2 && !mode.on && (
                  <button className="btn btn-sm" onClick={() => swapDay(day)}><Icon name="swap" size="sm" /> {t('sch.swap')}</button>
                )}
                {isWeekend && <div className="tiny muted" style={{ marginTop: 'auto' }}>{t('sch.cutoff')}</div>}
              </Reveal>
            );
          })}
        </div>
      </div>
    </div>
  );
}
