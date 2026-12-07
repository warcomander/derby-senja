// DERBY SENJA — WebAudio synth (no files, no network).
// Whistle, kick thump, pass tick, crowd swell, post clang: all synthesized.
// Every call is guarded: no AudioContext, no sound, no crash. Noise comes
// from a fixed-seed generator, never from an unseeded source.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ac() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let a = 99;
      for (let i = 0; i < len; i++) {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        d[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
      }
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function tone(freq, dur, type, vol) {
    const c = ac();
    if (!c || muted) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(vol, c.currentTime + 0.01);
      gain.gain.linearRampToValueAtTime(0, c.currentTime + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur + 0.05);
    } catch (e) {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise(dur, vol, filterFreq) {
    const c = ac();
    if (!c || muted || !noiseBuf) return;
    try {
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = c.createGain();
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(vol, c.currentTime + 0.15);
      gain.gain.linearRampToValueAtTime(0, c.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start();
      src.stop(c.currentTime + dur + 0.05);
    } catch (e) {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    setMuted(v) { muted = !!v; },
    isMuted() { return muted; },
    // Kickoff / full-time whistle: two-tone blast.
    whistle() {
      tone(2300, 0.35, 'square', 0.08);
      tone(1750, 0.35, 'sine', 0.05);
    },
    // A kick: low thump.
    thump() { tone(90, 0.12, 'sine', 0.22); },
    // A pass: short tick.
    tick() { tone(1200, 0.05, 'square', 0.06); },
    // A goal: the crowd swells.
    cheer() { noise(1.4, 0.16, 1200); },
    // The woodwork: a metallic clang.
    post() {
      tone(320, 0.3, 'triangle', 0.12);
      tone(210, 0.3, 'sine', 0.08);
    },
    // A clean tackle: a dull knock.
    knock() { tone(160, 0.09, 'triangle', 0.12); },
  };
}
