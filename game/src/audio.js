// DERBY SENJA — synthesized sound only (WebAudio, no files, no network).
// Whistle, kick thump, pass tick, goal-cheer noise swell, post clang.
// Everything is guarded: if there is no AudioContext, nothing happens.
// Noise comes from a seeded generator, never from an unseeded source.
function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx || typeof window === 'undefined' || !window.AudioContext) return null;
    try {
      ctx = new window.AudioContext();
      const rng = mulberry32(20261207);
      const len = ctx.sampleRate * 1.5;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = rng() * 2 - 1;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted || !ensure()) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration, never fatal */ }
  }

  function noise(dur, gain, filterFreq) {
    if (muted || !ensure() || !noiseBuf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterFreq || 900;
      f.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain || 0.2, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.connect(f).connect(g).connect(ctx.destination);
      src.start();
      src.stop(ctx.currentTime + dur);
    } catch { /* sound is decoration, never fatal */ }
  }

  return {
    unlock() { ensure(); },
    setMuted(v) { muted = !!v; },
    isMuted() { return muted; },
    whistle(long) {
      tone(2350, long ? 0.9 : 0.32, 'square', 0.05);
      if (long) setTimeout(() => tone(2350, 0.9, 'square', 0.05), 0);
    },
    kick(power) { tone(140, 0.12, 'sine', 0.1 + 0.14 * (power || 0.5), 55); noise(0.06, 0.08, 500); },
    pass() { tone(880, 0.06, 'triangle', 0.07, 620); },
    cheer() { noise(1.8, 0.28, 1100); tone(523, 0.5, 'triangle', 0.05, 784); },
    post() { tone(1180, 0.5, 'triangle', 0.09, 1120); tone(1760, 0.3, 'sine', 0.05); },
  };
}
