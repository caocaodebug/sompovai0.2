import React, { useMemo, useState } from 'react';
import { useApp } from '../../lib/store.jsx';
import { Drawer, Icon, MathText, Tex, Segmented, useToast } from '../../components/ui.jsx';
import { subjectById, lessonById } from '../../lib/curriculum.js';

// Seven curated reference cards covering the main formula families.
const CORE = [
  {
    id: 'complex', subject: 'math', title: { en: 'Complex numbers', km: 'ចំនួនកុំផ្លិច' }, tags: 'euler moivre modulus argument r theta z iπ',
    entries: [
      { label: { en: 'Euler identity', km: 'អត្តសញ្ញាណអយល័រ' }, tex: 'e^{i\\pi}+1=0', plain: 'e^(iπ) + 1 = 0' },
      { label: { en: 'Euler form', km: 'ទម្រង់អយល័រ' }, tex: 'z=r(\\cos\\theta+i\\sin\\theta)=re^{i\\theta}', plain: 'z = r(cos θ + i sin θ) = r e^(iθ)' },
      { label: { en: 'De Moivre', km: 'De Moivre' }, tex: 'z^n=r^n(\\cos n\\theta+i\\sin n\\theta)', plain: 'z^n = r^n (cos nθ + i sin nθ)' },
    ],
  },
  {
    id: 'calculus', subject: 'math', title: { en: 'Calculus', km: 'គណនាឌីផេរ៉ង់ស្យែល និងអាំងតេក្រាល' }, tags: 'derivative product quotient chain integral parts limit sin x x e',
    entries: [
      { label: { en: 'Limits', km: 'លីមីត' }, tex: '\\lim_{x\\to 0}\\frac{\\sin x}{x}=1,\\quad \\lim_{x\\to\\infty}\\left(1+\\frac1x\\right)^x=e', plain: 'lim (sin x)/x = 1; lim (1 + 1/x)^x = e' },
      { label: { en: 'Derivatives', km: 'ដេរីវេ' }, tex: "(uv)'=u'v+uv',\\quad [f(g)]'=f'(g)g'", plain: "(uv)′ = u′v + uv′; [f(g)]′ = f′(g)·g′" },
      { label: { en: 'Integration by parts', km: 'អាំងតេក្រាលដោយផ្នែក' }, tex: '\\int u\\,dv=uv-\\int v\\,du', plain: '∫u dv = uv − ∫v du' },
    ],
  },
  {
    id: 'mech', subject: 'physics', title: { en: 'Mechanics and thermodynamics', km: 'មេកានិច និងកម្ដៅ' }, tags: 'ideal gas pv nrt first law delta u q w efficiency carnot kinetic energy ohm',
    entries: [
      { label: { en: 'Ideal gas law', km: 'ច្បាប់ឧស្ម័នឧត្តម' }, tex: 'PV=nRT', plain: 'PV = nRT' },
      { label: { en: 'First law', km: 'ច្បាប់ទី១' }, tex: '\\Delta U=Q+W', plain: 'ΔU = Q + W' },
      { label: { en: 'Heat engine efficiency', km: 'ប្រសិទ្ធភាពម៉ាស៊ីនកម្ដៅ' }, tex: '\\eta=1-\\frac{Q_c}{Q_h},\\quad \\eta_{max}=1-\\frac{T_c}{T_h}', plain: 'η = 1 − Qc/Qh; η_max = 1 − Tc/Th' },
    ],
  },
  {
    id: 'em', subject: 'physics', title: { en: 'Electromagnetism and resonance', km: 'អេឡិចត្រូម៉ាញេទិច និងរេសូណង់' }, tags: 'lorentz faraday impedance rlc resonance transformer magnetic force b i l',
    entries: [
      { label: { en: 'Magnetic force on a wire', km: 'កម្លាំងម៉ាញេទិចលើខ្សែ' }, tex: 'F=BIL\\sin\\theta', plain: 'F = BIL sin θ' },
      { label: { en: 'Faraday law', km: 'ច្បាប់ Faraday' }, tex: '\\varepsilon=-N\\frac{\\Delta\\Phi}{\\Delta t}', plain: 'ε = −N ΔΦ/Δt' },
      { label: { en: 'Series RLC impedance and resonance', km: 'អាំប៉េដង់ RLC និងរេសូណង់' }, tex: 'Z=\\sqrt{R^2+(X_L-X_C)^2},\\quad f_0=\\frac{1}{2\\pi\\sqrt{LC}}', plain: 'Z = √(R² + (X_L − X_C)²); f0 = 1/(2π√(LC))' },
    ],
  },
  {
    id: 'equil', subject: 'chem', title: { en: 'Chemical equilibrium and pH', km: 'លំនឹងគីមី និង pH' }, tags: 'kc kp kw ph poh acid base equilibrium titration ksp',
    entries: [
      { label: { en: 'pH and water product', km: 'pH និងផលគុណទឹក' }, tex: '\\mathrm{pH}=-\\log[\\mathrm{H^+}],\\quad K_w=[\\mathrm{H^+}][\\mathrm{OH^-}]=10^{-14}', plain: 'pH = −log[H+]; Kw = [H+][OH−] = 1.0 × 10⁻¹⁴' },
      { label: { en: 'Equilibrium constant', km: 'ថេរលំនឹង' }, tex: 'K_c=\\frac{[C]^c[D]^d}{[A]^a[B]^b},\\quad K_p=K_c(RT)^{\\Delta n}', plain: 'Kc = [C]^c[D]^d/([A]^a[B]^b); Kp = Kc(RT)^Δn' },
    ],
  },
  {
    id: 'genetics', subject: 'bio', title: { en: 'Genetics', km: 'ហ្សែន' }, tags: 'dna length nucleotides hydrogen bonds chargaff replication base pairs mass',
    entries: [
      { label: { en: 'DNA length', km: 'ប្រវែង DNA' }, tex: 'L=\\frac{N}{2}\\times0.34\\ \\text{nm}', plain: 'L = (N/2) × 0.34 nm' },
      { label: { en: 'Hydrogen bonds', km: 'ចំណងអ៊ីដ្រូសែន' }, tex: 'H=2A+3G', plain: 'H = 2A + 3G' },
      { label: { en: 'Replication rounds', km: 'ជុំចម្លង' }, tex: '\\text{molecules}=2^n', plain: 'molecules = 2^n' },
    ],
  },
  {
    id: 'waves', subject: 'physics', title: { en: 'Waves and optics', km: 'រលក និងអុបទិច' }, tags: 'wave speed frequency beats interference fringe spacing young standing string pipe',
    entries: [
      { label: { en: 'Wave speed', km: 'ល្បឿនរលក' }, tex: 'v=f\\lambda', plain: 'v = fλ' },
      { label: { en: 'Young fringe spacing', km: 'ចន្លោះខ្សែភ្លឺ Young' }, tex: 'i=\\frac{\\lambda D}{a}', plain: 'i = λD/a' },
      { label: { en: 'Beat frequency', km: 'ប្រេកង់ប៊ីត' }, tex: 'f_b=|f_1-f_2|', plain: 'fb = |f1 − f2|' },
    ],
  },
];

export default function Compass({ open, onClose, navigate }) {
  const { state, t, tx } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState('core');
  const [q, setQ] = useState('');

  const query = q.trim().toLowerCase();
  const core = useMemo(() => CORE.filter((c) => {
    if (!query) return true;
    const hay = `${c.title.en} ${c.title.km} ${c.tags} ${c.entries.map((e) => `${e.label.en} ${e.label.km} ${e.plain}`).join(' ')}`.toLowerCase();
    return hay.includes(query);
  }), [query]);
  const personal = useMemo(() => state.personalFormulas.filter((f) => {
    if (!query) return true;
    const hay = `${f.title?.en || ''} ${f.title?.km || ''} ${f.plain || ''} ${f.meaning?.en || ''} ${subjectById(f.subject)?.name.en || ''}`.toLowerCase();
    return hay.includes(query);
  }), [state.personalFormulas, query]);

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch { /* clipboard may be blocked */ }
    toast(t('compass.copied'));
  };

  return (
    <Drawer open={open} onClose={onClose} title={t('compass.title')} labelledBy="compass-title">
      <div className="col gap-2">
        <div className="row" style={{ gap: 8 }}>
          <span className="grow" style={{ position: 'relative' }}>
            <input className="field" style={{ paddingLeft: 40 }} placeholder={t('compass.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('compass.search')} />
            <span style={{ position: 'absolute', left: 13, top: 12, color: 'var(--muted)' }}><Icon name="search" size="sm" /></span>
          </span>
        </div>
        <Segmented label={t('compass.title')} value={tab} onChange={setTab} options={[
          { value: 'core', label: `${t('compass.core')} (${CORE.length})` },
          { value: 'personal', label: `${t('compass.personal')} (${state.personalFormulas.length})` },
        ]} />

        {tab === 'core' && core.map((c) => (
          <div key={c.id} className="compass-item">
            <div className="row between">
              <strong><MathText text={tx(c.title)} /></strong>
              <span className="chip">{tx(subjectById(c.subject)?.name || { en: '', km: '' })}</span>
            </div>
            {c.entries.map((e, i) => (
              <div key={i} className="row between" style={{ alignItems: 'flex-start', gap: 10 }}>
                <div className="grow">
                  <div className="tiny muted"><MathText text={tx(e.label)} /></div>
                  <div style={{ overflowX: 'auto' }}><Tex tex={e.tex} /></div>
                </div>
                <button className="btn-icon" style={{ width: 34, height: 34, minWidth: 34 }} onClick={() => copy(e.plain)} aria-label={`${t('action.copy')}: ${e.plain}`} title={t('action.copy')}>
                  <Icon name="copy" size="sm" />
                </button>
              </div>
            ))}
          </div>
        ))}

        {tab === 'personal' && (
          personal.length ? personal.map((f) => (
            <div key={f.id} className="compass-item personal">
              <div className="row between">
                <strong><MathText text={tx(f.title)} /></strong>
                <span className="chip coral">{tx(subjectById(f.subject)?.name || { en: '', km: '' })}</span>
              </div>
              <div style={{ overflowX: 'auto' }}><Tex tex={f.latex || f.plain} /></div>
              <div className="tiny muted"><MathText text={tx(lessonById(f.lessonId)?.title || { en: '', km: '' })} /></div>
              <div className="row">
                <button className="btn btn-sm" onClick={() => copy(f.plain || f.latex)}><Icon name="copy" size="sm" /> {t('action.copy')}</button>
                <button className="btn btn-sm" onClick={() => { onClose(); navigate('study', { subject: f.subject, lessonId: f.lessonId, formulaId: f.id }); }}>
                  <Icon name="arrowUpRight" size="sm" /> {t('compass.jump')}
                </button>
              </div>
            </div>
          )) : (
            <div className="empty-state"><Icon name="compass" size="lg" /><p className="muted small">{t('compass.noPersonal')}</p></div>
          )
        )}
        {tab === 'core' && core.length === 0 && <div className="empty-state"><p className="muted small">{t('common.empty')}</p></div>}
      </div>
    </Drawer>
  );
}
