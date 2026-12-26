import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { SUBJECTS, subjectById } from '../lib/curriculum.js';
import { apiPost } from '../lib/api.js';
import { Icon, MathText, Tex, Reveal, useToast } from '../components/ui.jsx';

/* ---------------- Safe expression evaluator + 2D/3D graph viewer ---------------- */
function compile(expr) {
  const clean = String(expr || '').replace(/\^/g, '**').replace(/\s+/g, '');
  if (!/^[0-9x+\-*/().eE*]+$/.test(clean)) return () => NaN;
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function('x', `"use strict"; return (${clean});`);
    return (x) => { try { const v = fn(x); return Number.isFinite(v) ? v : NaN; } catch { return NaN; } };
  } catch { return () => NaN; }
}

function GraphViewer({ graph, onClose, t, tx }) {
  const canvasRef = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1, tilt: false, rot: 0.5 });
  const fn = useMemo(() => compile(graph.expr), [graph.expr]);
  const domain = graph.domain || [-6, 6];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const reduced = document.documentElement.dataset.motion === 'reduced';
    const scaleBase = Math.min(W, H) / (Math.abs(domain[1] - domain[0]) * 1.35) * view.zoom;
    const cx = W / 2 + view.x, cy = H / 2 + view.y;
    const toScreen = (x, y, z = 0) => {
      if (!view.tilt) return [cx + x * scaleBase, cy - y * scaleBase];
      const a = view.rot, cosA = Math.cos(a), sinA = Math.sin(a);
      const y2 = y * cosA - z * sinA;
      return [cx + x * scaleBase, cy - y2 * scaleBase * 0.82 - z * 0.2 * scaleBase];
    };

    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink') || '#17171F';
    const hair = getComputedStyle(document.documentElement).getPropertyValue('--hairline') || 'rgba(0,0,0,0.1)';
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#F2704A';

    // Grid
    ctx.strokeStyle = hair; ctx.lineWidth = 1;
    const step = scaleBase >= 30 ? 1 : 2;
    const xmin = Math.floor((-cx) / scaleBase / step) * step, xmax = Math.ceil((W - cx) / scaleBase / step) * step;
    for (let gx = xmin; gx <= xmax; gx += step) {
      const [sx] = toScreen(gx, 0);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke();
    }
    const yCount = Math.ceil(H / (scaleBase * step)) + 2;
    for (let gy = -yCount; gy <= yCount; gy += step) {
      const sy = cy + gy * scaleBase * (view.tilt ? 0.82 : 1);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke();
    }
    // Axes
    ctx.strokeStyle = ink; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.6;
    const [ax, ay] = toScreen(0, 0);
    ctx.beginPath(); ctx.moveTo(0, ay); ctx.lineTo(W, ay); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax, H); ctx.stroke();
    ctx.globalAlpha = 1;

    // Curve (in 3D mode also draw a surface ribbon around the curve)
    const drawCurve = (offsetZ) => {
      ctx.beginPath();
      let started = false;
      for (let px = 0; px <= W; px += 2) {
        const wx = (px - cx) / scaleBase;
        const wy = fn(wx);
        if (!Number.isFinite(wy)) { started = false; continue; }
        const [sx, sy] = toScreen(wx, wy, offsetZ);
        if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    };
    if (view.tilt) {
      ctx.lineWidth = 2;
      for (let k = -3; k <= 3; k++) {
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.16 + 0.05 * Math.abs(k);
        drawCurve(k * 0.35);
      }
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    drawCurve(0);

    // Labels
    ctx.fillStyle = ink; ctx.globalAlpha = 0.75; ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillText('x', W - 14, ay - 6); ctx.fillText('y', ax + 6, 14);
    ctx.globalAlpha = 1;
    if (reduced) return;
  }, [view, fn, domain]);

  const drag = useRef(null);
  const onDown = (e) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, rot: view.rot }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const onMove = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    if (view.tilt) setView((v) => ({ ...v, rot: drag.current.rot + dx * 0.006 }));
    else setView((v) => ({ ...v, x: drag.current.vx + dx, y: drag.current.vy + dy }));
  };
  const onUp = () => { drag.current = null; };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={tx({ en: 'Function graph', km: 'ក្រាបអនុគមន៍' })} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="graph-modal glass">
        <div className="row between wrap gap-2">
          <div>
            <span className="eyebrow">{tx({ en: 'Math graph', km: 'ក្រាបគណិតវិទ្យា' })}</span>
            <h3 style={{ marginTop: 4 }}><Tex tex={graph.label || 'y=f(x)'} /></h3>
          </div>
          <div className="row wrap">
            <button className="btn btn-sm" onClick={() => setView((v) => ({ ...v, zoom: Math.min(4, v.zoom * 1.25) }))} aria-label="zoom in"><Icon name="plus" size="sm" /></button>
            <button className="btn btn-sm" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.3, v.zoom / 1.25) }))} aria-label="zoom out">−</button>
            <button className={`btn btn-sm ${view.tilt ? 'btn-primary' : ''}`} onClick={() => setView((v) => ({ ...v, tilt: !v.tilt }))}>{view.tilt ? tx({ en: '2D view', km: 'មើល ២D' }) : tx({ en: '3D tilt view', km: 'មើល ៣D' })}</button>
            <button className="btn btn-sm" onClick={() => setView({ x: 0, y: 0, zoom: 1, tilt: false, rot: 0.5 })}><Icon name="refresh" size="sm" /> {t('action.reset')}</button>
            <button className="btn-icon" onClick={onClose} aria-label={t('action.close')}><Icon name="close" /></button>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          className="graph-canvas mt-3"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
          onWheel={(e) => { e.preventDefault(); setView((v) => ({ ...v, zoom: Math.min(4, Math.max(0.3, v.zoom * (e.deltaY < 0 ? 1.1 : 0.9))) })); }}
          role="img"
          aria-label={tx({ en: `Graph of ${graph.label || graph.expr}. Drag to pan or rotate, scroll to zoom.`, km: `ក្រាបនៃ ${graph.label || graph.expr}។ អូសដើម្បីផ្លាស់ទី ឬបង្វិល រមូរដើម្បីពង្រីក។` })}
        />
        <p className="tiny muted mt-2">{tx({ en: 'Drag to pan. Scroll or use +/− to zoom. The 3D tilt view rotates the curve around the x-axis.', km: 'អូសដើម្បីផ្លាស់ទី។ រមូរឬប្រើ +/− ដើម្បីពង្រីក។ ការមើល ៣D បង្វិលខ្សែក្រាបជុំវិញអ័ក្ស x។' })}</p>
      </div>
    </div>
  );
}

export default function Exercise({ params = {} }) {
  const { state, dispatch, t, tx } = useApp();
  const toast = useToast();
  const [subject, setSubject] = useState('auto');
  const [problem, setProblem] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [showGraph, setShowGraph] = useState(false);
  const autoRef = useRef('');

  const solve = async (text, subj, { silent = false } = {}) => {
    const input = (text ?? problem).trim();
    if (!input) return;
    setLoading(true); setErr(''); setData(null);
    try {
      const res = await apiPost('/api/exercise', { problem: input, subject: subj ?? subject }, { timeout: 95000 });
      setData(res);
      const item = {
        id: `h-${Date.now()}`, problem: input, subject: res.subject, topic: res.topic, steps: res.steps, answer: res.answer,
        answerLatex: res.answerLatex, latexSteps: res.latexSteps, graph: res.graph, note: res.note, engine: res.engine, engineLabel: res.engineLabel, at: Date.now(),
      };
      dispatch({ type: 'addHistory', item });
      if (!silent) toast(tx({ en: 'Solved. Check each step.', km: 'ដោះស្រាយរួច។ ពិនិត្យជំហាននីមួយៗ។' }));
    } catch (e) {
      if (e.code === 'NO_SOLVER') setErr(t('ex.noSolver'));
      else if (e.code === 'RATE_LIMITED') setErr(tx({ en: 'Too many requests. Wait a minute and try again.', km: 'ការស្នើសុំលើសកម្រិតបណ្តោះអាសន្ន។ សូមរង់ចាំមួយនាទី រួចព្យាយាមម្តងទៀត។' }));
      else setErr(t('ex.error'));
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (params.problem && autoRef.current !== params.problem) {
      autoRef.current = params.problem;
      setProblem(params.problem);
      solve(params.problem, 'auto', { silent: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.problem]);

  const samples = [
    { key: 's1', text: t('ex.sample1') },
    { key: 's2', text: t('ex.sample2') },
    { key: 's3', text: t('ex.sample3') },
  ];

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Icon name="calculator" size="sm" /> {t('nav.exercise')}</span>
          <h1>{t('ex.title')}</h1>
          <p>{t('ex.sub')}</p>
        </div>
      </div>

      <div className="ex-grid">
        <section className="card">
          <div className="row between wrap gap-2">
            <label className="small semibold">{t('common.subject')}
              <select className="field select mt-1" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="auto">{t('ex.auto')}</option>
                {SUBJECTS.map((s) => <option key={s.id} value={s.id}>{tx(s.name)}</option>)}
              </select>
            </label>
            <button className="btn btn-sm" onClick={() => { setProblem(''); setData(null); setErr(''); }}><Icon name="refresh" size="sm" /> {t('action.clear')}</button>
          </div>
          <textarea className="field mt-2" rows="7" style={{ minHeight: 170 }} placeholder={t('ex.placeholder')} value={problem} onChange={(e) => setProblem(e.target.value)} maxLength={1800} aria-label={t('ex.placeholder')} />
          <div className="row wrap mt-2">
            <button className="btn btn-accent" onClick={() => solve()} disabled={loading || !problem.trim()}>
              {loading ? t('common.loading') : t('ex.solve')} <span className="btn-orb"><Icon name="arrowUpRight" size="sm" /></span>
            </button>
            <span className="tiny muted">{problem.length}/1800</span>
          </div>
          <div className="mt-3">
            <div className="tiny upper muted" style={{ marginBottom: 6 }}>{t('ex.samples')}</div>
            <div className="preset-row">
              {samples.map((s) => (
                <button key={s.key} className="chip" onClick={() => { setProblem(s.text); setData(null); setErr(''); }}><MathText text={tx({ en: `Sample ${s.key.slice(1)}`, km: `គំរូ ${s.key.slice(1)}` })} /></button>
              ))}
            </div>
          </div>
          <p className="tiny muted mt-3">{tx({ en: 'Solved step-by-step using Gemini 3.8 Flash (Medium) with automatic 3.7 Flash (Medium) fallback and an exact built-in symbolic solver.', km: 'ដោះស្រាយម្តងមួយជំហានដោយ Gemini 3.8 Flash (កម្រិតមធ្យម) ប្តូរស្វ័យប្រវត្តិទៅ 3.7 Flash (កម្រិតមធ្យម) រួមជាមួយម៉ាស៊ីនគណនាជាក់លាក់ក្នុងប្រព័ន្ធ។' })}</p>
        </section>

        <section className="card" aria-live="polite">
          <div className="card-head">
            <h2 className="card-title">{t('ex.solution')}</h2>
            {data && <span className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
              <span className="chip coral">{tx(subjectById(data.subject)?.name || { en: data.subject, km: data.subject })}</span>
              {data.engineLabel || data.engine ? <span className="chip" title={tx({ en: 'Solver engine', km: 'ម៉ាស៊ីនដោះស្រាយ' })}><Icon name="sparkles" size="sm" /> {data.engineLabel || data.engine}</span> : null}
            </span>}
          </div>

          {loading && (
            <div className="col gap-2">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 74, borderRadius: 20 }} />)}
            </div>
          )}

          {!loading && err && (
            <div className="dim-message" role="alert" style={{ background: 'rgba(234,33,67,0.12)', flexDirection: 'column', alignItems: 'flex-start' }}>
              <div className="row"><Icon name="alert" size="sm" /> <strong>{t('ex.error')}</strong></div>
              <span className="small"><MathText text={err} /></span>
              <button className="btn btn-sm" onClick={() => solve()}><Icon name="refresh" size="sm" /> {t('action.retry')}</button>
            </div>
          )}

          {!loading && !data && !err && (
            <div className="empty-state">
              <span className="icon-circle" style={{ width: 56, height: 56 }}><Icon name="calculator" size="lg" /></span>
              <p className="small muted">{tx({ en: 'Your steps will appear here, one by one.', km: 'ជំហានរបស់អ្នកនឹងបង្ហាញនៅទីនេះ មួយបន្ទាប់ពីមួយ។' })}</p>
            </div>
          )}

          {!loading && data && (
            <div className="col gap-2">
              <div className="small muted">{t('ex.topic')}: <strong style={{ color: 'var(--ink)' }}><MathText text={tx(data.topic)} /></strong></div>
              {data.latexSteps?.length ? (
                <div className="formula-stage"><Tex tex={data.latexSteps.join(' \\qquad ')} block /></div>
              ) : null}
              {data.steps.map((s, i) => (
                <div key={i} className="step-card" style={{ animationDelay: `${i * 90}ms` }}>
                  <span className="step-num"><Tex tex={String(i + 1)} /></span>
                  <div className="col" style={{ gap: 3 }}>
                    <strong className="small"><MathText text={tx(s.title)} /></strong>
                    <span className="small muted"><MathText text={tx(s.detail)} /></span>
                  </div>
                </div>
              ))}
              <div className="answer-card" style={{ animation: 'pageIn 520ms var(--spring) both', animationDelay: `${data.steps.length * 90}ms` }}>
                <div className="tiny upper">{t('ex.answer')}</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{data.answerLatex ? <Tex tex={data.answerLatex} /> : <MathText text={data.answer} />}</div>
              </div>
              {data.note ? <p className="tiny muted"><MathText text={tx(data.note)} /></p> : null}
              {data.subject === 'math' && data.graph ? (
                <button className="btn btn-primary" onClick={() => setShowGraph(true)}><Icon name="chart" size="sm" /> {t('ex.revealGraph')}</button>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <section className="section">
        <div className="section-head">
          <h2>{t('ex.archive')} <span className="muted small">(<Tex tex={`${state.history.length}/40`} />)</span></h2>
          {state.history.length > 0 && <button className="btn btn-sm" onClick={() => dispatch({ type: 'clearHistory' })}><Icon name="trash" size="sm" /> {t('ex.archiveClear')}</button>}
        </div>
        {state.history.length === 0 ? (
          <div className="card empty-state"><p className="small muted">{t('common.empty')}</p></div>
        ) : (
          <div className="col gap-2">
            {state.history.map((h) => (
              <details key={h.id} className="archive-item">
                <summary>
                  <span className="chip">{tx(subjectById(h.subject)?.name || { en: h.subject, km: h.subject })}</span>
                  <span className="grow truncate"><MathText text={h.problem} /></span>
                  <span className="tiny muted">{new Date(h.at).toLocaleString()}</span>
                  <button className="btn-icon" style={{ width: 30, height: 30, minWidth: 30 }} onClick={(e) => { e.preventDefault(); dispatch({ type: 'removeHistory', id: h.id }); }} aria-label={t('action.delete')}><Icon name="trash" size="sm" /></button>
                </summary>
                <div className="col mt-2" style={{ gap: 8 }}>
                  {h.engineLabel ? <div className="tiny muted">{h.engineLabel}</div> : null}
                  {h.steps.map((s, i) => <div key={i} className="small"><b><Tex tex={`${i + 1}.`} /> <MathText text={tx(s.title)} /></b> — <MathText text={tx(s.detail)} /></div>)}
                  <div className="answer-inline small">{t('ex.answer')}: {h.answerLatex ? <Tex tex={h.answerLatex} /> : <MathText text={h.answer} />}</div>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      {showGraph && data?.graph && data.subject === 'math' && (
        <GraphViewer graph={data.graph} onClose={() => setShowGraph(false)} t={t} tx={tx} />
      )}
    </div>
  );
}
