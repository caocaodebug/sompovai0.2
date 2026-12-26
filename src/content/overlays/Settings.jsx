import React, { useEffect, useState } from 'react';
import { useApp } from '../../lib/store.jsx';
import { apiGet } from '../../lib/api.js';
import { Avatar, Icon, Modal, Segmented, useToast } from '../../components/ui.jsx';

const THEMES = [
  { key: 'dawn', dot: 'linear-gradient(135deg,#9CC4FF,#F3A0BE)' },
  { key: 'dusk', dot: 'linear-gradient(135deg,#F3A0BE,#F5C451)' },
  { key: 'nebula', dot: 'linear-gradient(135deg,#2B2350,#F2704A)' },
  { key: 'emerald', dot: 'linear-gradient(135deg,#0E3B31,#8FE0C4)' },
];

export default function SettingsPanel({ open, onClose, openSignIn }) {
  const { state, dispatch, t, tx, lang } = useApp();
  const toast = useToast();
  const p = state.prefs;
  const prof = state.profile;
  const setP = (patch) => dispatch({ type: 'prefs', payload: patch });
  const setProfile = (patch) => dispatch({ type: 'profile', payload: patch });
  const [name, setName] = useState(prof.name);
  const [aiHealth, setAiHealth] = useState(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    apiGet('/api/health').then((h) => { if (alive) setAiHealth(h); }).catch(() => { if (alive) setAiHealth({ engine: 'local' }); });
    return () => { alive = false; };
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} className="sheet" labelledBy="settings-title">
      <div className="row between" style={{ marginBottom: 14 }}>
        <h2 id="settings-title" className="section-title">{t('settings.title')}</h2>
        <button className="btn-icon" onClick={onClose} aria-label={t('action.close')}><Icon name="close" /></button>
      </div>
      <div className="settings-grid">
        <section className="settings-block">
          <div className="card-title">{t('settings.fontSize')}</div>
          <Segmented label={t('settings.fontSize')} value={p.fontSize} onChange={(v) => setP({ fontSize: v })} options={[
            { value: 'sm', label: t('settings.small') }, { value: 'md', label: t('settings.normal') },
            { value: 'lg', label: t('settings.large') }, { value: 'xl', label: t('settings.xlarge') },
          ]} />
          <div className="card-title" style={{ marginTop: 6 }}>{t('settings.theme')}</div>
          <div className="theme-swatches">
            {THEMES.map((th) => (
              <button key={th.key} className={`swatch ${p.theme === th.key ? 'active' : ''}`} onClick={() => setP({ theme: th.key })} aria-pressed={p.theme === th.key}>
                <i style={{ background: th.dot }} /> {t(`theme.${th.key}`)}
              </button>
            ))}
          </div>
        </section>

        <section className="settings-block">
          <div className="gauge-wrap">
            <label htmlFor="mist">{t('settings.mist')}: {p.mist}%</label>
            <input id="mist" type="range" min="25" max="100" step="5" value={p.mist} onChange={(e) => setP({ mist: Number(e.target.value) })} />
          </div>
          <div className="gauge-wrap">
            <label htmlFor="wind">{t('settings.wind')}: {p.wind.toFixed(1)}×</label>
            <input id="wind" type="range" min="0.5" max="2" step="0.1" value={p.wind} onChange={(e) => setP({ wind: Number(e.target.value) })} />
          </div>
          <div className="row wrap gap-2">
            <span className="small semibold">{t('settings.chimes')}</span>
            <Segmented label={t('settings.chimes')} value={p.chimes ? 'on' : 'off'} onChange={(v) => setP({ chimes: v === 'on' })} options={[
              { value: 'on', label: t('settings.chimesOn') }, { value: 'off', label: t('settings.chimesOff') },
            ]} />
          </div>
          <div className="row wrap gap-2">
            <span className="small semibold">{t('settings.motion')}</span>
            <Segmented label={t('settings.motion')} value={p.motion} onChange={(v) => setP({ motion: v })} options={[
              { value: 'full', label: t('settings.motionFull') }, { value: 'reduced', label: t('settings.motionReduced') },
            ]} />
          </div>
          <div className="row between">
            <span className="small semibold">{t('settings.glass')}</span>
            <button className={`chip ${p.glass ? 'active' : ''}`} onClick={() => setP({ glass: !p.glass })} aria-pressed={p.glass}>
              {p.glass ? t('settings.chimesOn') : t('settings.chimesOff')}
            </button>
          </div>
        </section>

        <section className="settings-block">
          <div className="card-title">{t('settings.profile')}</div>
          <label className="small semibold">{t('settings.name')}
            <input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { setProfile({ name: name.trim() || 'Student' }); toast(t('settings.saved')); }} maxLength={40} />
          </label>
          <label className="small semibold">{t('settings.school')}
            <input className="field mt-1" value={prof.school} onChange={(e) => setProfile({ school: e.target.value })} maxLength={70} />
          </label>
          <div className="row wrap gap-2">
            <span className="small semibold">{t('settings.stream')}</span>
            <Segmented label={t('settings.stream')} value={prof.stream} onChange={(v) => setProfile({ stream: v })} options={[
              { value: 'science', label: t('settings.science') }, { value: 'social', label: t('settings.social') },
            ]} />
            <span className="small semibold">{t('dash.targetGrade')}</span>
            <Segmented label={t('dash.targetGrade')} value={prof.targetGrade} onChange={(v) => setProfile({ targetGrade: v })} options={[
              { value: 'A', label: 'A' }, { value: 'B', label: 'B' }, { value: 'C', label: 'C' },
            ]} />
          </div>
          <div className="gauge-wrap">
            <label htmlFor="goal">{t('settings.goal')}: {prof.goal} {t('common.min')}</label>
            <input id="goal" type="range" min="15" max="240" step="15" value={prof.goal} onChange={(e) => setProfile({ goal: Number(e.target.value) })} />
          </div>
          <div>
            <div className="small semibold" style={{ marginBottom: 6 }}>{t('settings.avatar')}</div>
            <div className="avatar-pick">
              {[0, 1, 2, 3, 4].map((i) => (
                <button key={i} className={`avatar-choice ${prof.avatar === i ? 'active' : ''}`} onClick={() => setProfile({ avatar: i })} aria-label={`${t('settings.avatar')} ${i + 1}`} aria-pressed={prof.avatar === i}>
                  <Avatar index={i} />
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="settings-block">
          <div className="card-title">{tx({ en: 'AI model', km: 'គំរូ AI ចម្បង' })}</div>
          {aiHealth ? (
            <div className="col" style={{ gap: 6 }}>
              <span className="chip coral"><Icon name="sparkles" size="sm" /> {aiHealth.modelLabel || tx({ en: 'Built-in symbolic engine', km: 'ម៉ាស៊ីនគណនាក្នុងប្រព័ន្ធ' })}</span>
              {aiHealth.models?.length ? <span className="tiny muted">{aiHealth.models.slice(0, 3).join(' → ')} · {tx({ en: 'Medium thinking · Balanced', km: 'គិតកម្រិតមធ្យម · ច្បាស់លាស់' })}</span> : null}
              <span className="tiny muted">{tx({ en: 'Featured: Gemini 3.8 Flash (Medium), with automatic fallback to Gemini 3.7 Flash (Medium) for AI Exercise Helper, Mock Exam Generation, and Essay Grading.', km: 'ម៉ូដែលចម្បង៖ Gemini 3.8 Flash (កម្រិតមធ្យម) ដោយប្តូរដោយស្វ័យប្រវត្តិទៅ Gemini 3.7 Flash (កម្រិតមធ្យម) សម្រាប់ជំនួយលំហាត់ ការបង្កើតវិញ្ញាសាប្រឡង និងការវាយតម្លៃអត្ថបទ។' })}</span>
            </div>
          ) : <span className="tiny muted">{t('common.loading')}</span>}
        </section>

        <section className="settings-block">
          <div className="card-title">{tx({ en: 'Design system export', km: 'ទាញយកកញ្ចប់រចនា (Design System .zip)' })}</div>
          <p className="tiny muted">{tx({ en: 'Export 100% of this webapp’s full design, tokens, CSS, UI components, sound design, and preview in a single .zip archive.', km: 'ទាញយកឯកសាររចនាទាំងអស់ រួមទាំង Design Tokens, CSS, UI Components និងរូបភាពគំរូជាឯកសារ .zip តែមួយ។' })}</p>
          <div className="row wrap mt-2">
            <a className="btn btn-sm btn-primary" href="/study-sanctuary-design.zip" download="study-sanctuary-design.zip">
              <Icon name="sparkles" size="sm" /> {tx({ en: 'Download Design (.zip)', km: 'ទាញយក Design System (.zip)' })}
            </a>
          </div>
        </section>

        <section className="settings-block">
          <div className="card-title">{t('settings.account')}</div>
          <p className="small">
            {state.syncUser
              ? `${t('settings.signedInAs')} ${state.syncUser.displayName || state.syncUser.email || state.syncUser}`
              : t('settings.guest')}
          </p>
          <p className="tiny muted">{t('settings.syncNote')}</p>
          <div className="row wrap">
            {state.syncUser ? (
              <button className="btn btn-sm" onClick={openSignIn}><Icon name="user" size="sm" /> {t('settings.manageAccount')}</button>
            ) : (
              <button className="btn btn-sm btn-primary" onClick={openSignIn}><Icon name="user" size="sm" /> {t('signIn.googleBtn')}</button>
            )}
            <span className="chip"><Icon name="globe" size="sm" /> {lang === 'km' ? 'ខ្មែរ' : 'English'}</span>
          </div>
        </section>
      </div>
    </Modal>
  );
}
