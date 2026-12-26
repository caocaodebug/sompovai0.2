import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

function clampStr(v, maxLen, fallback = '') {
  const s = typeof v === 'string' ? v : fallback;
  return s.slice(0, maxLen);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeRecordsMap(records) {
  if (!records || typeof records !== 'object') return {};
  const entries = Object.entries(records).slice(-400);
  const out = {};
  for (const [k, val] of entries) {
    if (!k || k.length > 20 || !val || typeof val !== 'object') continue;
    out[k] = {
      seconds: clampNum(val.seconds, 0, 86400 * 30, 0),
      present: Boolean(val.present),
      scheduled: val.scheduled !== false,
    };
  }
  return out;
}

export function sanitizeWorkspaceForCloud(state, user) {
  const email = clampStr(user?.email || '', 254);
  const displayName = clampStr(user?.displayName || state.profile?.name || 'Student', 120);
  const photoURL = clampStr(user?.photoURL || '', 512);

  const p = state.profile || {};
  const profile = {
    name: clampStr(p.name || displayName || 'Student', 60) || 'Student',
    school: clampStr(p.school || '', 100),
    stream: p.stream === 'social' ? 'social' : 'science',
    targetGrade: ['A', 'B', 'C'].includes(p.targetGrade) ? p.targetGrade : 'B',
    goal: clampNum(p.goal, 15, 360, 120),
    avatar: clampNum(p.avatar, 0, 10, 0),
  };

  const pr = state.prefs || {};
  const prefs = {
    lang: pr.lang === 'en' ? 'en' : 'km',
    theme: ['dawn', 'dusk', 'nebula', 'emerald'].includes(pr.theme) ? pr.theme : 'dawn',
    fontSize: ['sm', 'md', 'lg', 'xl'].includes(pr.fontSize) ? pr.fontSize : 'md',
    mist: clampNum(pr.mist, 0, 100, 70),
    wind: clampNum(pr.wind, 0, 5, 1),
    chimes: Boolean(pr.chimes),
    motion: pr.motion === 'reduced' ? 'reduced' : 'full',
    glass: pr.glass !== false,
  };

  const st = state.streak || {};
  const streak = {
    activeSeconds: clampNum(st.activeSeconds, 0, 10000000, 0),
    focusSeconds: clampNum(st.focusSeconds, 0, 10000000, 0),
    lastDay: clampStr(st.lastDay || '', 20),
    records: sanitizeRecordsMap(st.records),
    streak: clampNum(st.streak, 0, 5000, 0),
    best: clampNum(st.best, 0, 5000, 0),
    awardedDay: clampStr(st.awardedDay || '', 20),
  };

  const sc = state.schedule || {};
  const schedule = {
    slots: sc.slots && typeof sc.slots === 'object' ? sc.slots : {},
    schoolMode: sc.schoolMode && typeof sc.schoolMode === 'object' ? sc.schoolMode : { on: false },
  };

  const studied = Array.isArray(state.studied)
    ? state.studied.filter((x) => typeof x === 'string' && x.length <= 60).slice(0, 100)
    : [];

  const personalFormulas = Array.isArray(state.personalFormulas)
    ? state.personalFormulas.filter((x) => x && typeof x === 'object').slice(0, 100)
    : [];

  const examResults = Array.isArray(state.examResults)
    ? state.examResults.filter((x) => x && typeof x === 'object').slice(0, 100)
    : [];

  const schoolScores = Array.isArray(state.schoolScores)
    ? state.schoolScores.filter((x) => x && typeof x === 'object').slice(0, 24)
    : [];

  const history = Array.isArray(state.history)
    ? state.history.filter((x) => x && typeof x === 'object').slice(0, 40)
    : [];

  const bookmarks = Array.isArray(state.bookmarks)
    ? state.bookmarks.slice(0, 4).map((b) => (b && typeof b === 'object' ? b : null))
    : [null, null, null, null];

  const customVideos = Array.isArray(state.customVideos)
    ? state.customVideos.filter((v) => v && typeof v === 'object').slice(0, 50)
    : [];

  const watchedVideos = Array.isArray(state.watchedVideos)
    ? state.watchedVideos.filter((v) => typeof v === 'string' && v.length <= 80).slice(0, 200)
    : [];

  const rawNotes = state.videoNotes && typeof state.videoNotes === 'object' ? state.videoNotes : {};
  const videoNotes = {};
  for (const [k, val] of Object.entries(rawNotes).slice(0, 100)) {
    if (typeof k === 'string' && k.length <= 80 && typeof val === 'string') {
      videoNotes[k] = val.slice(0, 2000);
    }
  }

  return {
    uid: user.uid,
    email,
    displayName,
    photoURL,
    profile,
    prefs,
    streak,
    studied,
    personalFormulas,
    examResults,
    schoolScores,
    schedule,
    history,
    bookmarks,
    focusNote: clampStr(state.focusNote || '', 1000),
    mottoIndex: clampNum(state.mottoIndex, 0, 1000, 0),
    customVideos,
    watchedVideos,
    videoNotes,
  };
}

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle() {
  await signOut(auth);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function loadUserWorkspace(uid) {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserWorkspace(uid, user, state, hasRemoteDoc) {
  const path = `users/${uid}`;
  const payload = sanitizeWorkspaceForCloud(state, user);
  const ref = doc(db, 'users', uid);
  try {
    if (hasRemoteDoc) {
      const { uid: _uid, ...updatable } = payload;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, hasRemoteDoc ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
