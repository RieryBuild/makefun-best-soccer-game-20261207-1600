// Procedural WebAudio: every sound is synthesized, no audio files, no network.
// The context starts on the first user gesture (autoplay policy).
export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdSrc = null;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Crowd bed: looped filtered noise, quiet until a goal swells it.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = buf;
    crowdSrc.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    crowdSrc.connect(filter).connect(crowdGain).connect(ctx.destination);
    crowdSrc.start();
    return ctx;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq = 1200) {
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  }

  return {
    unlock() { ensure(); },
    kick(power = 0.5) {
      tone(150, 0.09, 'sine', 0.35 + power * 0.3, 0, 60);
      noiseBurst(0.05, 0.12 + power * 0.15, 900);
    },
    pass() { tone(220, 0.06, 'sine', 0.18, 0, 140); },
    whistle(long = false) {
      const c = ensure();
      if (!c) return;
      tone(2350, 0.16, 'square', 0.12);
      tone(2350, 0.16, 'square', 0.12, 0.2);
      if (long) tone(2350, 0.5, 'square', 0.12, 0.44);
    },
    click() { tone(660, 0.05, 'sine', 0.12); },
    goalCheer() {
      // Crowd swells, then a goal horn: three rising saw notes.
      const c = ensure();
      if (!c) return;
      const t0 = c.currentTime;
      crowdGain.gain.cancelScheduledValues(t0);
      crowdGain.gain.setValueAtTime(0.05, t0);
      crowdGain.gain.linearRampToValueAtTime(0.5, t0 + 0.4);
      crowdGain.gain.exponentialRampToValueAtTime(0.06, t0 + 3.0);
      tone(220, 0.5, 'sawtooth', 0.16);
      tone(277, 0.5, 'sawtooth', 0.16, 0.12);
      tone(330, 0.9, 'sawtooth', 0.18, 0.24);
      noiseBurst(0.8, 0.25, 2500);
    },
    tackle() { noiseBurst(0.08, 0.2, 600); },
  };
}
