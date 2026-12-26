// All sound is generated on the device with Web Audio. No files are downloaded.
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.scape = null;
    this.scapeName = null;
    this.volume = 0.6;
    this.enabled = true;
  }
  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }
  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
  }
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.enabled) this.master.gain.value = this.volume;
  }
  async unlock() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
  }
  chime(kind = 'tap') {
    const ctx = this.ensure();
    if (!ctx || !this.enabled || !this.master) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const notes = kind === 'complete' ? [523.25, 659.25, 783.99, 1046.5] : kind === 'save' ? [587.33, 880] : [660];
    const now = ctx.currentTime;
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.18, now + i * 0.08 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + (kind === 'complete' ? 0.9 : 0.45));
      osc.connect(g).connect(this.master);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 1.0);
    });
  }
  stopScape() {
    if (this.scape) {
      try { this.scape.stop(); } catch { /* ignore */ }
      this.scape = null;
      this.scapeName = null;
    }
  }
  startScape(name) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.stopScape();
    if (!name || name === 'off') return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const len = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    const cfg = {
      rain: { color: 0.92, gain: 0.16, cutoff: 2600, q: 0.7 },
      cafe: { color: 0.985, gain: 0.22, cutoff: 700, q: 0.6 },
      fire: { color: 0.94, gain: 0.18, cutoff: 1200, q: 0.8 },
      forest: { color: 0.97, gain: 0.14, cutoff: 1800, q: 1.2 },
    }[name] || { color: 0.95, gain: 0.15, cutoff: 1500, q: 0.8 };
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = cfg.color * last + (1 - cfg.color) * white * 2.2;
      let v = last;
      if (name === 'fire' && Math.random() < 0.0016) v += (Math.random() - 0.5) * 1.8;
      if (name === 'cafe' && Math.random() < 0.0004) v *= 2.2;
      data[i] = v;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cfg.cutoff;
    filter.Q.value = cfg.q;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(cfg.gain, ctx.currentTime + 1.2);
    // Gentle modulation so the scape never sounds static.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = name === 'forest' ? 0.08 : 0.05;
    lfoGain.gain.value = cfg.gain * 0.25;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    lfo.start();
    this.scape = src;
    this.scapeStopLfo = lfo;
    this.scapeName = name;
  }
  stopAll() { this.stopScape(); }
}

export const sound = new SoundEngine();
