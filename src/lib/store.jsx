import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { makeT, tx } from './i18n.js';
import { LESSONS, SUBJECTS, TOTAL_LESSONS } from './curriculum.js';
import { loadUserWorkspace, saveUserWorkspace, subscribeAuth } from './firebase.js';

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
    customVideos: [],
    watchedVideos: [],
    videoNotes: {},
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
        customVideos: Array.isArray(parsed.customVideos) ? parsed.customVideos : [],
        watchedVideos: Array.isArray(parsed.watchedVideos) ? parsed.watchedVideos : [],
        videoNotes: parsed.videoNotes && typeof parsed.videoNotes === 'object' ? parsed.videoNotes : {},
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
    case 'addCustomVideo': {
      const rest = (state.customVideos || []).filter((v) => v.id !== action.video.id);
      return { ...state, customVideos: [action.video, ...rest].slice(0, 50) };
    }
    case 'removeCustomVideo': return { ...state, customVideos: (state.customVideos || []).filter((v) => v.id !== action.id) };
    case 'toggleWatchedVideo': {
      const cur = state.watchedVideos || [];
      const has = cur.includes(action.id);
      return { ...state, watchedVideos: has ? cur.filter((x) => x !== action.id) : [...cur, action.id].slice(-200) };
    }
    case 'setVideoNote': {
      const next = { ...(state.videoNotes || {}) };
      if (!action.text || !action.text.trim()) delete next[action.id];
      else next[action.id] = action.text.slice(0, 2000);
      return { ...state, videoNotes: next };
    }
    case 'hydrateCloud': {
      const r = action.remote || {};
      const unionStr = (a = [], b = [], max = 200) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])].slice(0, max);
      const mergeObjById = (a = [], b = [], max = 100) => {
        const seen = new Set();
        const out = [];
        for (const item of [...(Array.isArray(b) ? b : []), ...(Array.isArray(a) ? a : [])]) {
          if (!item || typeof item !== 'object') continue;
          const k = item.id || JSON.stringify(item);
          if (seen.has(k)) continue;
          seen.add(k);
          out.push(item);
          if (out.length >= max) break;
        }
        return out;
      };
      return {
        ...state,
        profile: { ...state.profile, ...(r.profile || {}) },
        prefs: { ...state.prefs, ...(r.prefs || {}) },
        streak: r.streak ? {
          ...state.streak,
          ...r.streak,
          streak: Math.max(state.streak?.streak || 0, r.streak.streak || 0),
          best: Math.max(state.streak?.best || 0, r.streak.best || 0),
          activeSeconds: Math.max(state.streak?.activeSeconds || 0, r.streak.activeSeconds || 0),
          focusSeconds: Math.max(state.streak?.focusSeconds || 0, r.streak.focusSeconds || 0),
          records: { ...(r.streak.records || {}), ...(state.streak?.records || {}) },
        } : state.streak,
        studied: unionStr(state.studied, r.studied, 100),
        personalFormulas: mergeObjById(state.personalFormulas, r.personalFormulas, 100),
        examResults: mergeObjById(state.examResults, r.examResults, 100),
        schoolScores: Array.isArray(r.schoolScores) && r.schoolScores.length ? r.schoolScores : state.schoolScores,
        schedule: r.schedule ? { ...state.schedule, ...r.schedule } : state.schedule,
        history: mergeObjById(state.history, r.history, 40),
        bookmarks: Array.isArray(r.bookmarks) && r.bookmarks.some(Boolean) ? r.bookmarks : state.bookmarks,
        focusNote: r.focusNote || state.focusNote,
        mottoIndex: typeof r.mottoIndex === 'number' ? r.mottoIndex : state.mottoIndex,
        customVideos: mergeObjById(state.customVideos, r.customVideos, 50),
        watchedVideos: unionStr(state.watchedVideos, r.watchedVideos, 200),
        videoNotes: { ...(r.videoNotes || {}), ...(state.videoNotes || {}) },
      };
    }
    default: return state;
  }
}

function syncDigest(state) {
  return JSON.stringify({
    profile: state.profile,
    prefs: state.prefs,
    streakMeta: {
      streak: state.streak?.streak || 0,
      best: state.streak?.best || 0,
      awardedDay: state.streak?.awardedDay || '',
      focusMin: Math.floor((state.streak?.focusSeconds || 0) / 60),
    },
    studied: state.studied,
    personalFormulas: state.personalFormulas,
    examResults: state.examResults,
    schoolScores: state.schoolScores,
    schedule: state.schedule,
    history: state.history,
    bookmarks: state.bookmarks,
    focusNote: state.focusNote,
    mottoIndex: state.mottoIndex,
    customVideos: state.customVideos,
    watchedVideos: state.watchedVideos,
    videoNotes: state.videoNotes,
  });
}

const Ctx = createContext(null);

export function AppProvider({ children, onWarning }) {
  const initial = useRef(null);
  if (!initial.current) initial.current = loadState();
  const [state, dispatch] = useReducer(reducer, initial.current.state);
  const warned = useRef(false);
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const remoteExistsRef = useRef(false);
  const hydratedUidRef = useRef('');
  const lastDigestRef = useRef('');
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (initial.current.warning && !warned.current) { warned.current = true; onWarning?.(initial.current.warning); }
  }, [onWarning]);

  // Persist on every state change (after the unreadable-data backup has been made).
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  }, [state]);

  // Subscribe to Firebase Auth (Google Login) and hydrate workspace from Firestore.
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      setAuthUser(user || null);
      setAuthReady(true);
      if (!user) {
        remoteExistsRef.current = false;
        hydratedUidRef.current = '';
        lastDigestRef.current = '';
        dispatch({ type: 'patch', payload: { syncUser: null } });
        return;
      }
      const syncUser = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
      };
      dispatch({ type: 'patch', payload: { syncUser } });
      if (stateRef.current.profile?.name === 'Sophea' && user.displayName) {
        dispatch({ type: 'profile', payload: { name: user.displayName.slice(0, 60) } });
      }
      if (hydratedUidRef.current === user.uid) return;
      hydratedUidRef.current = user.uid;
      setSyncing(true);
      try {
        const remote = await loadUserWorkspace(user.uid);
        if (remote) {
          remoteExistsRef.current = true;
          dispatch({ type: 'hydrateCloud', remote });
          lastDigestRef.current = syncDigest(stateRef.current);
        } else {
          remoteExistsRef.current = false;
          await saveUserWorkspace(user.uid, user, stateRef.current, false);
          remoteExistsRef.current = true;
          lastDigestRef.current = syncDigest(stateRef.current);
        }
      } catch (err) {
        console.error('Workspace sync load failed:', err);
      } finally {
        setSyncing(false);
      }
    });
    return () => unsub();
  }, []);

  // Debounced cloud sync (>= 2500ms), skipping noisy 5-second streak ticks.
  const digest = syncDigest(state);
  useEffect(() => {
    if (!authReady || !authUser?.uid || hydratedUidRef.current !== authUser.uid) return;
    if (digest === lastDigestRef.current) return;
    const timer = setTimeout(async () => {
      if (!authUser?.uid) return;
      setSyncing(true);
      try {
        await saveUserWorkspace(authUser.uid, authUser, stateRef.current, remoteExistsRef.current);
        remoteExistsRef.current = true;
        lastDigestRef.current = syncDigest(stateRef.current);
      } catch (err) {
        console.error('Workspace sync save failed:', err);
      } finally {
        setSyncing(false);
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [digest, authReady, authUser]);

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
        authReady, syncing,
      },
    };
  }, [state, authReady, syncing]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp outside provider');
  return ctx;
}
