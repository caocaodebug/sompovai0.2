import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppProvider, useApp, SUBJECT_ORDER } from './lib/store.jsx';
import { Avatar, Icon, ToastProvider, useToast } from './components/ui.jsx';
import Background from './components/Background.jsx';
import BootScreen from './components/BootScreen.jsx';
import TitleMenu from './components/TitleMenu.jsx';
import FocusRoom from './content/overlays/FocusRoom.jsx';
import Compass from './content/overlays/Compass.jsx';
import SettingsPanel from './content/overlays/Settings.jsx';
import SignIn from './content/overlays/SignIn.jsx';
import WaitlistModal from './content/overlays/Waitlist.jsx';
import Recovery from './content/Recovery.jsx';
import Dashboard from './content/Dashboard.jsx';
import Schedule from './content/Schedule.jsx';
import Study from './content/Study.jsx';
import Video from './content/Video.jsx';
import Exercise from './content/Exercise.jsx';
import Exam from './content/Exam.jsx';
import Progress from './content/Progress.jsx';
import Scholarship from './content/Scholarship.jsx';
import { sound } from './lib/sound.js';

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { /* logged by the browser; data stays local */ }
  render() {
    if (this.state.error) return <Recovery error={this.state.error} />;
    return this.props.children;
  }
}

const DOCK = [
  { route: 'home', icon: 'home', key: 'nav.home' },
  { route: 'schedule', icon: 'calendar', key: 'nav.schedule' },
  { route: 'study', icon: 'book', key: 'nav.lessons' },
  { route: 'video', icon: 'video', key: 'nav.video' },
  { route: 'exercise', icon: 'calculator', key: 'nav.exercise' },
  { route: 'exam', icon: 'exam', key: 'nav.exam' },
  { route: 'progress', icon: 'chart', key: 'nav.progress' },
];
const THEMES = ['dawn', 'dusk', 'nebula', 'emerald'];

function Root({ warning }) {
  const { state, dispatch, t, tx, lang, derived } = useApp();
  const toast = useToast();
  const [booted, setBooted] = useState(false);
  const [route, setRoute] = useState({ name: 'home', params: {} });
  const [overlay, setOverlay] = useState(null); // 'menu' | 'focus' | 'compass' | 'settings' | 'signin' | 'waitlist'
  const [curtain, setCurtain] = useState(false);
  const [dockHidden, setDockHidden] = useState(false);
  const lastScroll = useRef(0);
  const warnedRef = useRef(false);
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);

  // Sound sync + unlock on first gesture.
  useEffect(() => { sound.setEnabled(state.prefs.chimes); }, [state.prefs.chimes]);
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  useEffect(() => {
    if (warning && !warnedRef.current) {
      warnedRef.current = true;
      toast(tx({ en: 'Saved data could not be read. A backup copy was kept and the app started from defaults.', km: 'មិនអាចអានទិន្នន័យដែលបានរក្សាទុកបានទេ។ បានរក្សាច្បាប់ចម្លងបម្រុង ហើយកម្មវិធីចាប់ផ្តើមពីលំនាំដើម។' }));
    }
  }, [warning, toast, tx]);

  // Hide the dock gently on scroll down, bring it back on scroll up.
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const goingDown = y > lastScroll.current + 6;
      const goingUp = y < lastScroll.current - 6;
      if (y > 160 && goingDown) setDockHidden(true);
      else if (goingUp || y < 80) setDockHidden(false);
      lastScroll.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigate = useCallback((name, params = {}) => {
    if (name === 'home' && params.open) { setOverlay(params.open); return; }
    setRoute({ name, params: { ...params, ts: Date.now() } });
    setDockHidden(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openOverlay = useCallback((name) => setOverlay(name), []);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const activeIdx = DOCK.findIndex((d) => d.route === route.name);
  const pageTitle = route.name === 'home' ? '' : t(`nav.${route.name === 'study' ? 'lessons' : route.name === 'scholarship' ? 'scholarship' : route.name}`);
  const prof = state.profile;

  const cycleTheme = () => {
    const next = THEMES[(THEMES.indexOf(state.prefs.theme) + 1) % THEMES.length];
    dispatch({ type: 'prefs', payload: { theme: next } });
    toast(t(`theme.${next}`));
  };

  if (warning && !recoveryDismissed) {
    return (
      <>
        <Background />
        <div className="grain" aria-hidden="true" />
        <Recovery warning={warning} onContinue={() => setRecoveryDismissed(true)} />
      </>
    );
  }

  return (
    <>
      <Background />
      <div className="grain" aria-hidden="true" />
      <div className={`curtain ${curtain ? 'on' : ''}`} aria-hidden="true" />

      <div className="app-shell">
        <header className="topbar no-print">
          <div className="topbar-inner">
            <button className="brand" onClick={() => (route.name === 'home' ? setOverlay('menu') : navigate('home'))} aria-label={route.name === 'home' ? t('top.menu') : t('brand')}>
              <span className="brand-mark" aria-hidden="true"><Icon name="layers" /></span>
              <span className="brand-name">{t('brand')}</span>
            </button>
            <span className="top-title">{pageTitle}</span>
            <div className="top-actions">
              <span className="streak-pill" title={t('top.streak')}><Icon name="flame" size="sm" /> {state.streak.streak}</span>
              <button className="btn-icon hide-sm" onClick={() => setOverlay('focus')} aria-label={t('top.focus')} title={t('top.focus')}><Icon name="focus" /></button>
              <button className="btn-icon hide-sm" onClick={() => setOverlay('compass')} aria-label={t('top.compass')} title={t('top.compass')}><Icon name="compass" /></button>
              <button className="btn-icon hide-sm" onClick={() => navigate('scholarship', { tab: 'overview' })} aria-label={t('nav.scholarship')} title={t('nav.scholarship')}><Icon name="medal" /></button>
              <button className="btn lang-btn" onClick={() => { dispatch({ type: 'prefs', payload: { lang: lang === 'km' ? 'en' : 'km' } }); sound.chime('tap'); }} aria-label={t('top.language')} title={t('top.language')}>
                {lang === 'km' ? 'EN' : 'ខ្មែរ'}
              </button>
              <button className="btn-icon hide-sm" onClick={cycleTheme} aria-label={t('top.theme')} title={t('top.theme')}><Icon name="sparkles" /></button>
              <button className="btn-icon hide-sm" onClick={() => toast(tx({ en: 'No new messages. Your schedule reminders show here.', km: 'គ្មានសារថ្មីទេ។ ការរំលឹកកាលវិភាគបង្ហាញនៅទីនេះ។' }))} aria-label={t('top.notifications')} title={t('top.notifications')}><Icon name="bell" /><span className="dot-red" /></button>
              <button className="btn-icon" onClick={() => setOverlay('settings')} aria-label={t('top.settings')} title={t('top.settings')}><Icon name="settings" /></button>
              <button className="avatar-wrap" onClick={() => setOverlay('signin')} aria-label={t('settings.account')} title={state.syncUser?.email || t('settings.account')}>
                <span className="avatar" style={{ overflow: 'hidden' }}>
                  {state.syncUser?.photoURL
                    ? <img src={state.syncUser.photoURL} alt={state.syncUser.displayName || 'Account'} referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                    : <Avatar index={prof.avatar} />}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="content-stage" id="main">
          {route.name === 'home' && <Dashboard navigate={navigate} onOpenMenu={() => setOverlay('menu')} />}
          {route.name === 'schedule' && <Schedule navigate={navigate} />}
          {route.name === 'study' && <Study navigate={navigate} params={route.params} />}
          {route.name === 'video' && <Video navigate={navigate} params={route.params} />}
          {route.name === 'exercise' && <Exercise navigate={navigate} params={route.params} />}
          {route.name === 'exam' && <Exam navigate={navigate} params={route.params} />}
          {route.name === 'progress' && <Progress navigate={navigate} params={route.params} />}
          {route.name === 'scholarship' && <Scholarship navigate={navigate} params={route.params} openWaitlist={() => setOverlay('waitlist')} />}
        </main>

        <footer className="footer glass no-print">
          <div className="col" style={{ gap: 4 }}>
            <strong>{t('brand')}</strong>
            <span className="small muted">{t('tagline')}</span>
            <span className="tiny muted">© {new Date().getFullYear()} {t('footer.rights')}</span>
          </div>
          <div className="footer-links">
            <button className="link-btn" onClick={() => navigate('home')}>{t('nav.home')}</button>
            <button className="link-btn" onClick={() => navigate('study')}>{t('nav.lessons')}</button>
            <button className="link-btn" onClick={() => navigate('scholarship', { tab: 'overview' })}>{t('nav.scholarship')}</button>
            <button className="link-btn" onClick={() => setOverlay('compass')}>{t('top.compass')}</button>
            <button className="link-btn" onClick={() => setOverlay('waitlist')}>{t('footer.launchNotify')}</button>
            <button className="link-btn" onClick={() => setOverlay('settings')}>{t('top.settings')}</button>
          </div>
          <button className="btn btn-sm" onClick={() => { dispatch({ type: 'prefs', payload: { chimes: !state.prefs.chimes } }); toast(!state.prefs.chimes ? t('settings.chimesOn') : t('settings.chimesOff')); }} aria-pressed={state.prefs.chimes}>
            <Icon name="headphones" size="sm" /> {state.prefs.chimes ? t('settings.chimesOn') : t('settings.chimesOff')}
          </button>
        </footer>
      </div>

      {/* Floating bottom dock: the seven main destinations */}
      <nav className={`dock-wrap no-print ${dockHidden && booted ? 'dock-hidden' : ''}`} aria-label={t('nav.home')}>
        <div className="dock" role="tablist">
          <span className="dock-ind" style={{ transform: `translateX(${Math.max(0, activeIdx) * 100}%)`, opacity: activeIdx < 0 ? 0 : 1 }} aria-hidden="true" />
          {DOCK.map((d) => (
            <button key={d.route} role="tab" aria-selected={activeIdx === DOCK.indexOf(d)} className={`dock-item ${activeIdx === DOCK.indexOf(d) ? 'active' : ''}`} onClick={() => { navigate(d.route); sound.chime('tap'); }} aria-label={t(d.key)} title={t(d.key)}>
              <Icon name={d.icon} />
              <span className="dock-label">{t(d.key)}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Overlays */}
      {!booted && <BootScreen onDone={() => { setBooted(true); setOverlay('menu'); }} />}
      <TitleMenu open={overlay === 'menu'} onClose={closeOverlay} navigate={navigate} openOverlay={openOverlay} />
      <FocusRoom open={overlay === 'focus'} onClose={closeOverlay} onCurtain={setCurtain} />
      <Compass open={overlay === 'compass'} onClose={closeOverlay} navigate={navigate} />
      <SettingsPanel open={overlay === 'settings'} onClose={closeOverlay} openSignIn={() => setOverlay('signin')} />
      <SignIn open={overlay === 'signin'} onClose={closeOverlay} />
      <WaitlistModal open={overlay === 'waitlist'} onClose={closeOverlay} />
    </>
  );
}

export default function App() {
  const [warning, setWarning] = useState(null);
  return (
    <ErrorBoundary>
      <AppProvider onWarning={setWarning}>
        <ToastProvider>
          <Root warning={warning} />
        </ToastProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
