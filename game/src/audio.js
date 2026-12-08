// Derby Senja v3 — WebAudio synth SFX only (no external files).
// Every call is guarded: if AudioContext is unavailable (headless shots),
// the call is a silent no-op and never blocks the game.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    } catch (e) {
      this.ctx = null;
    }
    return this.ctx;
  }

  tone(freq, dur, type, vol, slideTo) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + dur);
    } catch (e) { /* never block the game on audio */ }
  }

  noise(dur, vol, lowpass) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    try {
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      // Deterministic pseudo-noise (fixed-seed LCG) — no Math.random anywhere.
      let s = 123456789;
      for (let i = 0; i < len; i++) {
        s = (Math.imul(s, 1103515245) + 12345) | 0;
        data[i] = ((s >>> 8) / 8388608 - 1) * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = vol || 0.1;
      let node = src;
      if (lowpass) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = lowpass;
        src.connect(f); node = f;
      }
      node.connect(g).connect(ctx.destination);
      src.start();
    } catch (e) { /* never block the game on audio */ }
  }

  thump() { this.tone(90, 0.12, 'sine', 0.22, 45); }
  kick() { this.tone(160, 0.09, 'triangle', 0.16, 70); this.noise(0.06, 0.06, 900); }
  whistle(long) {
    this.tone(2350, long ? 0.7 : 0.28, 'square', 0.05);
    if (long) setTimeout(() => this.tone(2350, 0.5, 'square', 0.05), 260);
  }
  cheer() {
    this.noise(1.4, 0.16, 1400);
    this.tone(523, 0.5, 'triangle', 0.06, 784);
  }
  click() { this.tone(660, 0.05, 'square', 0.05); }
}
