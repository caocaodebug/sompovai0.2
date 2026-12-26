import React, { useState } from 'react';
import { useApp } from '../../lib/store.jsx';
import { apiGet } from '../../lib/api.js';
import { Icon } from '../../components/ui.jsx';

// Optional account panel. Sync is only enabled when a server-side provider is connected.
export default function SignIn({ open, onClose }) {
  const { t, tx } = useApp();
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle');
  const [msg, setMsg] = useState('');
  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) {
      setMsg(tx({ en: 'Enter a valid email address.', km: 'បញ្ចូលអ៊ីមែលត្រឹមត្រូវ។' }));
      return;
    }
    setState('loading');
    // Ask the server for its sync status. No credentials are ever handled here.
    try { await apiGet('/api/health'); } catch { /* offline is fine */ }
    setMsg(t('signIn.notReady'));
    setState('done');
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('signIn.title')} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal" style={{ maxWidth: 440 }} onSubmit={submit}>
        <div className="col gap-2">
          <div className="row between">
            <span className="eyebrow">{t('signIn.title')}</span>
            <button type="button" className="btn-icon" onClick={onClose} aria-label={t('action.close')}><Icon name="close" /></button>
          </div>
          <h2 style={{ fontSize: '1.4rem' }}>{t('settings.signIn')}</h2>
          <p className="small muted">{t('signIn.body')}</p>
          <label className="small semibold" htmlFor="signin-email">{t('sc.email')}
            <input id="signin-email" className="field mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
          </label>
          {msg ? <p className="small" role="status" style={{ padding: '10px 12px', borderRadius: 14, background: 'var(--accent-soft)' }}>{msg}</p> : null}
          <div className="row">
            <button className="btn btn-primary" type="submit" disabled={state === 'loading'}>{state === 'loading' ? t('common.loading') : t('settings.signIn')}</button>
            <button className="btn btn-ghost" type="button" onClick={onClose}>{t('action.close')}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
