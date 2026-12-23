// Procedural sound: engines, wind, door and touchdown thumps. Created on the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let eng = null;
  let noise = null;
  const api = {};

  function start() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // engine: two detuned saws through a low-pass
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'square';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 400;
      const g = ctx.createGain();
      g.gain.value = 0;
      o1.connect(lp);
      o2.connect(lp);
      lp.connect(g);
      g.connect(master);
      o1.start();
      o2.start();
      eng = { o1, o2, lp, g };
      // noise bed: wind and jet roar
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 800;
      bp.Q.value = 0.4;
      const ng = ctx.createGain();
      ng.gain.value = 0;
      src.connect(bp);
      bp.connect(ng);
      ng.connect(master);
      src.start();
      noise = { bp, ng, buf };
    } catch (e) {
      ctx = null;
    }
  }

  const ramp = (param, v, t = 0.08) => param.setTargetAtTime(v, ctx.currentTime, t);

  // mode: 'walk' | 'car' | 'bike' | 'plane'; s: { speed01 (0..1), throttle (0..1), air (0..1) }
  api.update = (mode, s) => {
    if (!ctx) return;
    if (mode === 'walk') {
      ramp(eng.g.gain, 0);
      ramp(noise.ng.gain, 0.012 + s.speed01 * 0.02);
      ramp(noise.bp.frequency, 600);
    } else if (mode === 'plane') {
      ramp(eng.o1.frequency, 55 + s.throttle * 70);
      ramp(eng.o2.frequency, 27 + s.throttle * 35);
      ramp(eng.lp.frequency, 180 + s.throttle * 700);
      ramp(eng.g.gain, 0.07 + s.throttle * 0.1);
      ramp(noise.ng.gain, 0.03 + s.throttle * 0.1 + s.air * 0.12);
      ramp(noise.bp.frequency, 500 + s.throttle * 1500 + s.air * 900);
    } else {
      const base = mode === 'bike' ? 70 : 48;
      const rpm = base * (1 + s.speed01 * (mode === 'bike' ? 4 : 3.2));
      ramp(eng.o1.frequency, rpm);
      ramp(eng.o2.frequency, rpm * 0.5);
      ramp(eng.lp.frequency, 300 + s.speed01 * 900);
      ramp(eng.g.gain, 0.05 + Math.abs(s.throttle) * 0.07);
      ramp(noise.ng.gain, 0.01 + s.speed01 * 0.07);
      ramp(noise.bp.frequency, 400 + s.speed01 * 1400);
    }
  };

  function burst(freq, dur, vol, type = 'lowpass') {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noise.buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start();
    src.stop(ctx.currentTime + dur + 0.05);
  }

  function tone(freq, dur, vol, type = 'square') {
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.05);
  }

  api.resume = start;
  api.setMuted = (m) => {
    muted = m;
    if (ctx) ramp(master.gain, m ? 0 : 0.5, 0.05);
  };
  api.isMuted = () => muted;
  api.sfx = (name) => {
    if (name === 'door') burst(900, 0.5, 0.3, 'bandpass');
    else if (name === 'thump') burst(160, 0.45, 0.7);
    else if (name === 'crash') burst(300, 1.4, 1.0);
    else if (name === 'honk') {
      tone(420, 0.28, 0.12);
      tone(520, 0.28, 0.1);
    } else if (name === 'ding') {
      tone(880, 0.35, 0.12, 'sine');
      setTimeout(() => tone(1320, 0.5, 0.1, 'sine'), 120);
    } else if (name === 'warn') tone(1000, 0.12, 0.06);
  };
  return api;
}
