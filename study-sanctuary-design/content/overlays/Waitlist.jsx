import React, { useState } from 'react';
import { useApp } from '../../lib/store.jsx';
import { apiPost } from '../../lib/api.js';
import { Icon, Modal } from '../../components/ui.jsx';

export default function WaitlistModal({ open, onClose }) {
  const { state, dispatch, t, tx } = useApp();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle');
  const [msg, setMsg] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) {
      setMsg(tx({ en: 'Enter a valid email address.', km: 'បញ្ចូលអ៊ីមែលត្រឹមត្រូវ។' })); return;
    }
    setStatus('loading');
    try {
      await apiPost('/api/waitlist', { email });
      dispatch({ type: 'addWaitlist', email });
      setStatus('done');
    } catch (err) {
      setMsg(err.code === 'RATE_LIMITED'
        ? tx({ en: 'Too many attempts. Please wait a minute.', km: 'ព្យាយាមច្រើនពេក។ សូមរង់ចាំមួយនាទី។' })
        : tx({ en: 'Could not save right now. Check your connection and try again.', km: 'មិនអាចរក្សាទុកបានទេឥឡូវនេះ។ ពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។' }));
      setStatus('idle');
    }
  };

  return (
    <Modal open={open} onClose={() => { onClose(); setMsg(''); }} labelledBy="waitlist-title">
      <div className="col gap-2">
        <div className="row between">
          <span className="eyebrow">{t('common.preview')}</span>
          <button className="btn-icon" onClick={onClose} aria-label={t('action.close')}><Icon name="close" /></button>
        </div>
        {status === 'done' ? (
          <div className="col center gap-2" style={{ textAlign: 'center', padding: '10px 0' }}>
            <div className="success-ring"><Icon name="check" size="lg" /></div>
            <h2 id="waitlist-title" style={{ fontSize: '1.4rem' }}>{t('sc.waitlistTitle')}</h2>
            <p className="small muted">{t('sc.waitlistDone')}</p>
            <button className="btn btn-primary mt-2" onClick={onClose}>{t('action.close')}</button>
          </div>
        ) : (
          <form onSubmit={submit} className="col gap-2">
            <h2 id="waitlist-title" style={{ fontSize: '1.45rem' }}>{t('sc.waitlistTitle')}</h2>
            <p className="small muted">{t('sc.lastChecked')}</p>
            <label className="small semibold" htmlFor="waitlist-email">{t('sc.email')}
              <input id="waitlist-email" className="field mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
            </label>
            {msg ? <p className="small" role="alert" style={{ color: 'var(--accent-text)' }}>{msg}</p> : null}
            <div className="row">
              <button className="btn btn-accent" type="submit" disabled={status === 'loading'}>
                {status === 'loading' ? t('common.loading') : t('sc.waitlist')} <span className="btn-orb"><Icon name="arrowUpRight" size="sm" /></span>
              </button>
              {state.waitlist.length ? <span className="tiny muted">{state.waitlist.length} {tx({ en: 'on this device', km: 'នៅលើឧបករណ៍នេះ' })}</span> : null}
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
