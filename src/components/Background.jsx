import React, { useEffect, useRef } from 'react';
import { useApp } from '../lib/store.jsx';

// Ambient layer: slow-drifting blooms, horizon mist, floating particles.
// Reacts softly to the pointer; stops moving in reduced-motion mode; lighter on small screens.
export default function Background() {
  const { state } = useApp();
  const canvasRef = useRef(null);
  const layerRef = useRef(null);
  const { mist, wind, motion } = state.prefs;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const ctx = canvas.getContext('2d');
    let raf = 0, w = 0, h = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
    let particles = [];
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = w < 768 ? 22 : 52;
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: 1 + Math.random() * 2.6, s: 0.15 + Math.random() * 0.5,
        a: 0.12 + Math.random() * 0.35, drift: Math.random() * Math.PI * 2,
        hue: Math.random() < 0.45 ? '242,112,74' : Math.random() < 0.5 ? '243,160,190' : '255,255,255',
      }));
    };
    resize();
    window.addEventListener('resize', resize);
    let visible = true;
    const onVis = () => { visible = document.visibilityState === 'visible'; if (visible) raf = requestAnimationFrame(loop); };
    document.addEventListener('visibilitychange', onVis);
    let t = 0;
    const loop = () => {
      if (!visible) return;
      t += 0.016;
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.y -= p.s * wind * 0.6;
        p.x += Math.sin(t + p.drift) * 0.25 * wind;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        ctx.beginPath();
        ctx.fillStyle = `rgba(${p.hue},${p.a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); };
  }, [wind, motion]);

  useEffect(() => {
    const reduced = motion === 'reduced';
    if (reduced) { if (layerRef.current) layerRef.current.style.transform = ''; return; }
    const onMove = (e) => {
      const px = e.clientX / window.innerWidth - 0.5;
      const py = e.clientY / window.innerHeight - 0.5;
      if (layerRef.current) layerRef.current.style.transform = `translate3d(${(px * -18).toFixed(1)}px, ${(py * -12).toFixed(1)}px, 0)`;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [motion]);

  return (
    <div className="ambient" aria-hidden="true">
      <div ref={layerRef} style={{ position: 'absolute', inset: 0, transition: 'transform 900ms cubic-bezier(0.22,1,0.36,1)' }}>
        <span className="bloom b1" /><span className="bloom b2" /><span className="bloom b3" />
      </div>
      <div className="horizon-mist" style={{ opacity: mist / 100 }} />
      <canvas ref={canvasRef} />
    </div>
  );
}
