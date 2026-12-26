import React, { useState } from 'react';
import { useApp } from '../../lib/store.jsx';
import { signInWithGoogle, signOutGoogle } from '../../lib/firebase.js';
import { Avatar, Icon, useToast } from '../../components/ui.jsx';

export default function SignIn({ open, onClose }) {
  const { state, t, tx, derived } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!open) return null;

  const user = state.syncUser;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErr('');
    try {
      const signed = await signInWithGoogle();
      toast(tx({
        en: `Signed in as ${signed.displayName || signed.email}`,
        km: `បានចូលគណនីជា ${signed.displayName || signed.email}`,
      }));
      onClose();
    } catch (e) {
      const code = e?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErr(tx({ en: 'Google sign-in was cancelled.', km: 'ការចូលគណនី Google ត្រូវបានបោះបង់។' }));
      } else if (code === 'auth/popup-blocked') {
        setErr(tx({ en: 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.', km: 'កម្មវិធីរុករកបានទប់ស្កាត់ផ្ទាំង Pop-up។ សូមអនុញ្ញាត Pop-up រួចព្យាយាមម្តងទៀត។' }));
      } else {
        setErr(tx({ en: 'Could not complete Google sign-in right now. Your local work remains safe.', km: 'មិនអាចចូលគណនី Google បានទេនៅពេលនេះ។ ទិន្នន័យលើឧបករណ៍របស់អ្នកនៅរក្សាសុវត្ថិភាព។' }));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setErr('');
    try {
      await signOutGoogle();
      toast(tx({ en: 'Signed out cleanly.', km: 'បានចាកចេញពីគណនីដោយជោគជ័យ។' }));
      onClose();
    } catch {
      setErr(tx({ en: 'Could not sign out right now.', km: 'មិនអាចចាកចេញបានទេនៅពេលនេះ។' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('signIn.title')} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" style={{ maxWidth: 440 }}>
        <div className="col gap-2">
          <div className="row between">
            <span className="eyebrow">{t('signIn.title')}</span>
            <button type="button" className="btn-icon" onClick={onClose} aria-label={t('action.close')}><Icon name="close" /></button>
          </div>

          {user ? (
            <>
              <div className="row gap-2" style={{ alignItems: 'center' }}>
                <span className="avatar" style={{ overflow: 'hidden' }}>
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName || user.email} referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                  ) : (
                    <Avatar index={state.profile.avatar} />
                  )}
                </span>
                <div className="col" style={{ gap: 2 }}>
                  <strong style={{ fontSize: '1.1rem' }}>{user.displayName || state.profile.name}</strong>
                  <span className="small muted">{user.email}</span>
                </div>
              </div>
              <p className="small muted">
                {derived.syncing
                  ? tx({ en: 'Syncing your study progress with Google Cloud…', km: 'កំពុងធ្វើសមកាលកម្មទិន្នន័យសិក្សារបស់អ្នក…' })
                  : tx({ en: 'Your progress, bookmarks, notes, and formulas automatically sync across devices.', km: 'វឌ្ឍនភាព ចំណាំ កំណត់ត្រា និងរូបមន្តរបស់អ្នកធ្វើសមកាលកម្មដោយស្វ័យប្រវត្តិឆ្លងកាត់ឧបករណ៍។' })}
              </p>
              {err ? <p className="small" role="alert" style={{ padding: '10px 12px', borderRadius: 14, background: 'var(--accent-soft)' }}>{err}</p> : null}
              <div className="row">
                <button className="btn btn-primary" type="button" onClick={handleSignOut} disabled={busy}>
                  {busy ? t('common.loading') : t('settings.signOut')}
                </button>
                <button className="btn btn-ghost" type="button" onClick={onClose}>{t('action.close')}</button>
              </div>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: '1.4rem' }}>{t('signIn.googleBtn')}</h2>
              <p className="small muted">{t('signIn.body')}</p>
              {err ? <p className="small" role="alert" style={{ padding: '10px 12px', borderRadius: 14, background: 'var(--accent-soft)' }}>{err}</p> : null}
              <div className="row wrap">
                <button className="btn btn-primary" type="button" onClick={handleGoogleSignIn} disabled={busy}>
                  <Icon name="user" size="sm" />
                  {busy ? t('common.loading') : t('signIn.googleBtn')}
                </button>
                <button className="btn btn-ghost" type="button" onClick={onClose}>{t('action.close')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
