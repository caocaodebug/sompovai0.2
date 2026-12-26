import React, { useEffect, useState } from 'react';
import { Tex } from './ui.jsx';
import { useApp } from '../lib/store.jsx';

// A random math or science identity card shown during the boot screen.
const IDENTITIES = [
  { tex: 'e^{i\\pi} + 1 = 0', en: 'Euler’s identity', km: 'អត្តសញ្ញាណអយល័រ' },
  { tex: '\\lim_{x\\to 0}\\frac{\\sin x}{x} = 1', en: 'A standard limit', km: 'លីមីតស្តង់ដារ' },
  { tex: '\\Delta G = \\Delta H - T\\Delta S', en: 'Gibbs free energy', km: 'ថាមពលសេរី Gibbs' },
  { tex: 'y = A\\sin(\\omega t + \\varphi)', en: 'A simple harmonic wave', km: 'រលកអាម៉ូនិកសាមញ្ញ' },
  { tex: 'z^n = r^n(\\cos n\\theta + i\\sin n\\theta)', en: 'De Moivre theorem', km: 'ទ្រឹស្តីបទ De Moivre' },
  { tex: '\\mathrm{pH} = -\\log[\\mathrm{H^+}]', en: 'The pH scale', km: 'មាត្រដ្ឋាន pH' },
];

export default function BootScreen({ onDone }) {
  const { tx } = useApp();
  const [identity] = useState(() => IDENTITIES[Math.floor(Math.random() * IDENTITIES.length)]);
  const [progress, setProgress] = useState(8);
  const doneRef = React.useRef(false);
  const onDoneRef = React.useRef(onDone);
  onDoneRef.current = onDone;

  const finish = React.useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDoneRef.current?.();
  }, []);

  useEffect(() => {
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 1500);
      const eased = 1 - Math.pow(1 - p, 2);
      setProgress(Math.min(100, Math.round(8 + 92 * eased)));
      if (p < 1) raf = requestAnimationFrame(tick); else finish();
    };
    raf = requestAnimationFrame(tick);
    const onKey = (e) => { if (['Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); finish(); } };
    window.addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); };
  }, [finish]);

  return (
    <div className="boot" role="dialog" aria-modal="true" aria-label="Loading Study Sanctuary" onClick={finish}>
      <div className="boot-card" onClick={(e) => e.stopPropagation()}>
        <div className="brand-mark" aria-hidden="true"><span style={{ fontSize: '1.1rem', fontWeight: 800 }}>SS</span></div>
        <div className="boot-title">Study Sanctuary</div>
        <div className="boot-identity">
          <Tex tex={identity.tex} block />
          <p className="small" style={{ opacity: 0.75, marginTop: 8 }}>{tx(identity)}</p>
        </div>
        <div className="boot-bar" role="progressbar" aria-valuemin="8" aria-valuemax="100" aria-valuenow={progress}><i style={{ width: `${progress}%` }} /></div>
        <button className="btn btn-ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }} onClick={finish}>
          Press Enter to skip · {progress}%
        </button>
      </div>
    </div>
  );
}
