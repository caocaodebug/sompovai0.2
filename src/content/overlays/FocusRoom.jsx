import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../lib/store.jsx';
import { Drawer, Icon, Segmented, useToast } from '../../components/ui.jsx';
import { sound } from '../../lib/sound.js';

const WORK = 25 * 60;
const BREAK = 5 * 60;
const PRESETS = [
  { key: 'still', labelKey: 'focus.stillDawn', mist: 60, wind: 0.8 },
  { key: 'breeze', labelKey: 'focus.softBreeze', mist: 70, wind: 1.2 },
  { key: 'mist', labelKey: 'focus.deepMist', mist: 100, wind: 0.6 },
];
const SCOPES = [
  { key: 'off', labelKey: 'focus.off' },
  { key: 'rain', labelKey: 'focus.rain' },
  { key: 'cafe', labelKey: 'focus.cafe' },
  { key: 'fire', labelKey: 'focus.fire' },
  { key: 'forest', labelKey: 'focus.forest' },
];

export default function FocusRoom({ open, onClose, onCurtain }) {
  const { state, dispatch, t, tx } = useApp();
  const toast = useToast();
  const [mode, setMode] = useState('work');
  const [left, setLeft] = useState(WORK);
  const [running, setRunning] = useState(false);
  const [curtain, setCurtain] = useState(false);
  const [scape, setScape] = useState('off');
  const [volume, setVolume] = useState(0.6);
  const finishRef = useRef(false);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          finishRef.current = true;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!finishRef.current) return;
    finishRef.current = false;
    setRunning(false);
    if (mode === 'work') {
      sound.chime('complete');
      const rec = state.streak.records[state.streak.lastDay] || { seconds: 0 };
      dispatch({
        type: 'streak',
        payload: {
          ...state.streak,
          focusSeconds: (state.streak.focusSeconds || 0) + 1500,
          activeSeconds: (state.streak.activeSeconds || 0) + 1500,
          records: { ...state.streak.records, [state.streak.lastDay]: { ...rec, seconds: (rec.seconds || 0) + 1500 } },
        },
      });
      toast(t('focus.sessionDone'));
      setLeft(WORK);
    } else {
      sound.chime('save');
      setLeft(WORK);
      setMode('work');
    }
  }, [left, mode, running, state, dispatch, toast, t]);

  useEffect(() => {
    onCurtain?.(curtain && open);
  }, [curtain, open, onCurtain]);

  useEffect(() => {
    if (!open) { setRunning(false); sound.stopScape(); }
  }, [open]);

  useEffect(() => () => sound.stopScape(), []);

  useEffect(() => {
    sound.setVolume(volume);
  }, [volume]);

  const total = mode === 'work' ? WORK : BREAK;
  const ratio = 1 - left / total;
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const c = 2 * Math.PI * 46;

  const toggle = async () => {
    await sound.unlock();
    if (!running) { sound.chime('tap'); if (scape !== 'off') sound.startScape(scape); } else sound.stopScape();
    setRunning((r) => !r);
  };
  const reset = () => { setRunning(false); setLeft(total); sound.stopScape(); };
  const chooseMode = (m) => { setRunning(false); setMode(m); setLeft(m === 'work' ? WORK : BREAK); };
  const chooseScape = async (k) => {
    setScape(k);
    await sound.unlock();
    if (k === 'off') sound.stopScape(); else { sound.startScape(k); if (!running) setRunning(true); }
  };
  const applyPreset = (p) => {
    dispatch({ type: 'prefs', payload: { mist: p.mist, wind: p.wind } });
    toast(tx({ en: 'Atmosphere preset applied', km: 'បានអនុវត្តបរិយាកាស' }));
  };

  return (
    <Drawer open={open} onClose={onClose} title={t('focus.title')} labelledBy="focus-title">
      <div className="col gap-3">
        <Segmented label={t('focus.title')} value={mode} onChange={chooseMode} options={[
          { value: 'work', label: t('focus.work') }, { value: 'break', label: t('focus.break') },
        ]} />
        <div className="timer-ring" role="timer" aria-live="off" aria-label={`${mm}:${ss}`}>
          <span className={`halo ${running ? '' : 'paused'}`} />
          <svg className="ring-svg" viewBox="0 0 100 100">
            <circle className="ring-track" cx="50" cy="50" r="46" strokeWidth="3" />
            <circle className="ring-fill" cx="50" cy="50" r="46" strokeWidth="3" strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} />
          </svg>
          <div className="timer-readout">{mm}:{ss}<small>{running ? t('focus.pause') : t('focus.play')}</small></div>
        </div>
        <div className="row center gap-2">
          <button className="btn btn-primary" onClick={toggle} style={{ minWidth: 130 }}>
            <Icon name={running ? 'pause' : 'play'} size="sm" /> {running ? t('focus.pause') : t('focus.play')}
          </button>
          <button className="btn" onClick={reset}><Icon name="refresh" size="sm" /> {t('focus.reset')}</button>
        </div>

        <div className="settings-block">
          <div className="row between">
            <span className="semibold small">{t('focus.curtain')}</span>
            <button className={`chip ${curtain ? 'active' : ''}`} onClick={() => setCurtain((c) => !c)} aria-pressed={curtain}>
              {curtain ? t('settings.chimesOn') : t('focus.off')}
            </button>
          </div>
          <p className="tiny muted">{tx({ en: 'Dims everything around the app while you concentrate.', km: 'បន្ថយពន្លឺជុំវិញកម្មវិធីពេលអ្នកផ្តោតអារម្មណ៍។' })}</p>
        </div>

        <div>
          <div className="card-title" style={{ marginBottom: 8 }}>{t('focus.presets')}</div>
          <div className="preset-row">
            {PRESETS.map((p) => (
              <button key={p.key} className={`chip ${state.prefs.mist === p.mist && state.prefs.wind === p.wind ? 'active' : ''}`} onClick={() => applyPreset(p)}>
                {t(p.labelKey)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="card-title" style={{ marginBottom: 8 }}>{t('focus.soundscapes')}</div>
          <div className="preset-row">
            {SCOPES.map((s) => (
              <button key={s.key} className={`chip ${scape === s.key ? 'active' : ''}`} onClick={() => chooseScape(s.key)} aria-pressed={scape === s.key}>
                <Icon name={s.key === 'off' ? 'close' : 'headphones'} size="sm" /> {t(s.labelKey)}
              </button>
            ))}
          </div>
          <div className="gauge-wrap" style={{ marginTop: 14 }}>
            <label htmlFor="vol">{t('focus.volume')}: {Math.round(volume * 100)}%</label>
            <input id="vol" type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
          </div>
          <p className="tiny muted">{tx({ en: 'All sounds are generated on this device. Nothing is downloaded.', km: 'សំឡេងទាំងអស់បង្កើតនៅលើឧបករណ៍នេះ។ គ្មានការទាញយកទេ។' })}</p>
        </div>
      </div>
    </Drawer>
  );
}
