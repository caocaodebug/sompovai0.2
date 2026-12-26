import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { makeT, tx } from './i18n.js';
import { LESSONS, SUBJECTS, TOTAL_LESSONS } from './curriculum.js';

export const STORAGE_KEY = 'sanctuary.v2';
export const PRESENT_SECONDS = 1800;

export const SUBJECT_ORDER = ['math', 'physics', 'chem', 'bio', 'khmer', 'english'];
export const DAY_NAMES = [
  { en: 'Sunday', km: 'អាទិត្យ' }, { en: 'Monday', km: 'ចន្ទ' }, { en: 'Tuesday', km: 'អង្គារ' },
  { en: 'Wednesday', km: 'ពុធ' }, { en: 'Thursday', km: 'ព្រហស្បតិ៍' }, { en: 'Friday', km: 'សុក្រ' }, { en: 'Saturday', km: 'សៅរ៍' },
];

export const DEFAULT_WEEK = {
  1: [{ subject: 'math', start: '19:00', end: '20:15' }, { subject: 'chem', start: '20:40', end: '21:55' }],
  2: [{ subject: 'bio', start: '19:00', end: '20:15' }, { subject: 'physics', start: '20:40', end: '21:55' }],
  3: [{ subject: 'math', start: '19:00', end: '20:15' }, { subject: 'khmer', start: '20:40', end: '21:55' }],
  4: [{ subject: 'chem', start: '19:00', end: '20:15' }, { subject: 'english', start: '20:40', end: '21:55' }],
  5: [{ subject: 'math', start: '19:00', end: '20:15' }, { subject: 'physics', start: '20:40', end: '21:55' }],
  6: [],
  0: [],
};
export const WEEKEND_MOCK = {
  6: [{ subject: 'math', start: '07:30', end: '09:50' }, { subject: 'chem', start: '10:10', end: '11:30' }, { subject: 'physics', start: '13:30', end: '14:50' }],
  0: [{ subject: 'bio', start: '07:30', end: '08:50' }, { subject: 'khmer', start: '09:10', end: '10:30' }, { subject: 'english', start: '10:50', end: '11:40' }],
};

export function dayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function shiftKey(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return dayKey(dt);
}
export function minutesOf(hhmm) {
  if (typeof hhmm !== 'string' || !/^\d{2}:\d{2}$/.test(hhmm)) return NaN;
  const [h, m] = hhmm.split(':').map(Number);
  if (h > 23 || m > 59) return NaN;
  return h * 60 + m;
}
export function isScheduledDay(date) {
  const s = new Date(date);
  const dow = s.getDay();
  return dow >= 1 && dow <= 6 || dow === 0;
}

function defaultState() {
  const today = dayKey();
  return {
    profile: { name: 'Sophea', school: 'Bak Touk High School', stream: 'science', targetGrade: 'B', goal: 120, avatar: 0 },
    prefs: { lang: 'km', theme: 'dawn', fontSize: 'md', mist: 70, wind: 1, chimes: true, motion: 'full', glass: true },
    streak: { activeSeconds: 0, focusSeconds: 0, lastDay: today, records: {}, streak: 0, best: 0, awardedDay: '' },
    studied: [],
    personalFormulas: [],
    examResults: [],
    schoolScores: [
      { month: '2026-08', score: 68.5, baseline: true },
      { month: '2026-09', score: 71.25, baseline: false },
      { month: '2026-10', score: 74.0, baseline: false },
      { month: '2026-11', score: 76.5, baseline: false },
      { month: '2026-12', score: 79.25, baseline: false },
    ],
    schedule: { slots: JSON.parse(JSON.stringify(DEFAULT_WEEK)), schoolMode: { on: false, subject: 'math', lessonId: '', start: '18:00', end: '20:00', note: '' } },
    history: [],
    bookmarks: [null, null, null, null],
    focusNote: '',
    mottoIndex: 0,
    waitlist: [],
    syncUser: null,
  };
}

function loadState() {
  const base = defaultState();
  let raw = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { return { state: base, warning: null }; }
  if (!raw) return { state: base, warning: null };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('BAD_SHAPE');
    return {
      state: {
        ...base, ...parsed,
        profile: { ...base.profile, ...(parsed.profile || {}) },
        prefs: { ...base.prefs, ...(parsed.prefs || {}) },
        streak: { ...base.streak, ...(parsed.streak || {}) },
        schedule: { ...base.schedule, ...(parsed.schedule || {}) },
        bookmarks: Array.isArray(parsed.bookmarks) && parsed.bookmarks.length === 4 ? parsed.bookmarks : base.bookmarks,
      },
      warning: null,
    };
  } catch {
    // Never overwrite unreadable data: keep a copy, then start from defaults.
    try { localStorage.setItem(`${STORAGE_KEY}.backup.${Date.now()}`, raw); } catch { /* ignore */ }
    return { state: base, warning: 'storage_unreadable' };
  }
}

/** Close every scheduled day between lastDay and today. Present needs 30 active minutes. */
export function closePastDays(streak, todayK) {
  let { records, streak: n, best, lastDay } = streak;
  let day = lastDay;
  let guard = 0;
  while (day && day < todayK && guard < 400) {
    const rec = records[day] || { seconds: 0 };
    const scheduled = isScheduledDay(new Date(`${day}T12:00:00`));
    const present = scheduled ? rec.seconds >= PRESENT_SECONDS : true;
    records = { ...records, [day]: { ...rec, present, scheduled } };
    if (scheduled && !present) n = 0;
    day = shiftKey(day, 1);
    guard++;
  }
  return { ...streak, records, streak: n, best: Math.max(best || 0, n), lastDay: todayK };
}

/** Award today's presence once active time passes 30 minutes. */
export function tickStreak(streak, todayK, deltaSeconds = 1) {
  const rec = streak.records[todayK] || { seconds: 0 };
  const seconds = rec.seconds + deltaSeconds;
  const records = { ...streak.records, [todayK]: { ...rec, seconds, scheduled: true } };
  let n = streak.streak, awardedDay = streak.awardedDay, best = streak.best || 0;
  if (seconds >= PRESENT_SECONDS && awardedDay !== todayK) {
    awardedDay = todayK;
    records[todayK] = { ...records[todayK], present: true };
    if (streak.lastDay === todayK) n = n + 0; // already counted today if streak > 0 from earlier award
    if (streak.records[todayK]?.present !== true) n = n + 1;
    if (awardedDay === todayK && !streak.records[todayK]?.present) n += 1;
  }
  // Ensure presence counts once per day, and only once.
  return { ...streak, records, streak: n, best: Math.max(best, n), awardedDay, lastDay: todayK };
}

export function awardDay(streak, todayK) {
  const rec = streak.records[todayK] || { seconds: 0 };
  const records = { ...streak.records, [todayK]: { ...rec, present: true, scheduled: true } };
  if (streak.awardedDay === todayK) return { ...streak, records };
  const n = streak.streak + 1;
  return { ...streak, records, streak: n, best: Math.max(streak.best || 0, n), awardedDay: todayK, lastDay: todayK };
}

function reducer(state, action) {
  switch (action.type) {
    case 'patch': return { ...state, ...action.payload };
    case 'prefs': return { ...state, prefs: { ...state.prefs, ...action.payload } };
    case 'profile': return { ...state, profile: { ...state.profile, ...action.payload } };
    case 'streak': return { ...state, streak: action.payload };
    case 'toggleStudied': {
      const id = action.id;
      const has = state.studied.includes(id);
      return { ...state, studied: has ? state.studied.filter((x) => x !== id) : [...state.studied, id] };
    }
    case 'addPersonalFormula': return { ...state, personalFormulas: [...state.personalFormulas, action.formula] };
    case 'updatePersonalFormula': return { ...state, personalFormulas: state.personalFormulas.map((f) => (f.id === action.id ? { ...f, ...action.patch } : f)) };
    case 'removePersonalFormula': return { ...state, personalFormulas: state.personalFormulas.filter((f) => f.id !== action.id) };
    case 'addExamResult': return { ...state, examResults: [action.result, ...state.examResults].slice(0, 100) };
    case 'updateSchoolScore': return {
      ...state,
      schoolScores: state.schoolScores.map((row) => (row.month === action.month ? { ...row, ...action.patch } : row)),
    };
    case 'addSchoolMonth': return {
      ...state,
      schoolScores: [...state.schoolScores, { month: action.month, score: 0, baseline: false }].slice(-18),
    };
    case 'setSchedule': return { ...state, schedule: { ...state.schedule, ...action.patch } };
    case 'addHistory': return { ...state, history: [action.item, ...state.history].slice(0, 40) };
    case 'removeHistory': return { ...state, history: state.history.filter((h) => h.id !== action.id) };
    case 'clearHistory': return { ...state, history: [] };
    case 'setBookmark': {
      const next = [...state.bookmarks];
      next[action.slot] = action.bookmark;
      return { ...state, bookmarks: next };
    }
    case 'addWaitlist': return { ...state, waitlist: [...state.waitlist, action.email] };
    default: return state;
  }
}

const Ctx = createContext(null);

export function AppProvider({ children, onWarning }) {
  const initial = useRef(null);
  if (!initial.current) initial.current = loadState();
  const [state, dispatch] = useReducer(reducer, initial.current.state);
  const warned = useRef(false);

  useEffect(() => {
    if (initial.current.warning && !warned.current) { warned.current = true; onWarning?.(initial.current.warning); }
  }, [onWarning]);

  // Persist on every state change (after the unreadable-data backup has been made).
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  }, [state]);

  // Apply preferences to the document root.
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = state.prefs.theme;
    html.dataset.fontsize = state.prefs.fontSize;
    html.dataset.motion = state.prefs.motion;
    html.classList.toggle('low-fx', state.prefs.glass === false);
    html.lang = state.prefs.lang === 'km' ? 'km' : 'en';
    html.style.setProperty('--mist-opacity', String(state.prefs.mist / 100));
    html.style.setProperty('--wind', String(state.prefs.wind));
  }, [state.prefs]);

  // Active-time streak ticker. Counts active seconds in small steps while the tab is visible.
  // Steps are batched to 5 seconds to keep re-renders light on mid-range phones.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const todayK = dayKey();
      dispatch({ type: 'streak', payload: (() => {
        let s = state.streak;
        if (s.lastDay !== todayK) s = closePastDays(s, todayK);
        const rec = s.records[todayK] || { seconds: 0 };
        const seconds = rec.seconds + 5;
        let records = { ...s.records, [todayK]: { ...rec, seconds, scheduled: true } };
        if (seconds >= PRESENT_SECONDS && !records[todayK].present) {
          records[todayK] = { ...records[todayK], present: true };
          if (s.awardedDay !== todayK) {
            const n = s.streak + 1;
            return { ...s, records, streak: n, best: Math.max(s.best || 0, n), awardedDay: todayK, lastDay: todayK };
          }
        }
        return { ...s, records, lastDay: todayK };
      })() });
    }, 5000);
    return () => clearInterval(id);
  }, [state.streak]);

  // On open, close days that passed while the app was closed.
  useEffect(() => {
    const todayK = dayKey();
    if (state.streak.lastDay !== todayK) dispatch({ type: 'streak', payload: closePastDays(state.streak, todayK) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo(() => {
    const lang = state.prefs.lang;
    const t = makeT(lang);
    const studiedCount = state.studied.length;
    const completion = TOTAL_LESSONS ? studiedCount / TOTAL_LESSONS : 0;
    const todayK = dayKey();
    const todayRec = state.streak.records[todayK] || { seconds: 0 };
    const presMinutes = Math.min(30, Math.floor((todayRec.seconds || 0) / 60));
    const mockResults = state.examResults.filter((r) => r.percent != null);
    const mockAvg = mockResults.length ? mockResults.reduce((s, r) => s + r.percent, 0) / mockResults.length : null;
    const lastSchool = state.schoolScores[state.schoolScores.length - 1] || null;
    const prevSchool = state.schoolScores[state.schoolScores.length - 2] || null;
    const subjectProgress = Object.fromEntries(SUBJECTS.map((s) => {
      const ls = LESSONS.filter((l) => l.subject === s.id);
      const done = ls.filter((l) => state.studied.includes(l.id)).length;
      return [s.id, { done, total: ls.length, ratio: ls.length ? done / ls.length : 0 }];
    }));
    return {
      state, dispatch, lang, t, tx: (v) => tx(v, lang),
      derived: {
        todayK, todayRec, presMinutes, mockAvg, lastSchool, prevSchool,
        studiedCount, completion, subjectProgress,
        focusMinutes: Math.floor((state.streak.focusSeconds || 0) / 60),
        activeMinutes: Math.floor((state.streak.activeSeconds || 0) / 60),
      },
    };
  }, [state]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp outside provider');
  return ctx;
}
