// ============================================================
//  Sound — fully synthesized with the Web Audio API (no files)
// ============================================================
const Sound = (() => {
  let ctx = null, master = null, sfxBus = null, musicBus = null, comp = null, noiseBuf = null;
  let sfxVol = 0.8, musicVol = 0.5, enabled = true;
  let lx = 0, ly = 0;
  const limiter = {};
  let engine = null;
  const music = { playing: false, mode: 'menu', step: 0, nextTime: 0 };

  function init() {
    if (ctx) { resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5;
    comp.attack.value = 0.002; comp.release.value = 0.22;
    master = ctx.createGain(); master.gain.value = 1;
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol;
    musicBus = ctx.createGain(); musicBus.gain.value = musicVol * 0.55;
    sfxBus.connect(comp); musicBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // iOS unlock: play a silent blip inside the gesture
    try {
      const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    } catch (e) { /* ignore */ }
    resume();
  }
  function resume() { if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* ignore */ } } }
  function suspend() { if (ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) { /* ignore */ } } }
  function ready() { return !!ctx && ctx.state === 'running' && enabled; }

  function setVolumes(sfx, mus) {
    sfxVol = sfx; musicVol = mus;
    if (!ctx) return;
    sfxBus.gain.setTargetAtTime(sfxVol, ctx.currentTime, 0.05);
    musicBus.gain.setTargetAtTime(musicVol * 0.55, ctx.currentTime, 0.05);
  }
  function setListener(x, y) { lx = x; ly = y; }

  function allow(name, max = 3, win = 0.06) {
    const t = ctx.currentTime;
    let l = limiter[name];
    if (!l) l = limiter[name] = { t: -1, n: 0 };
    if (t - l.t > win) { l.t = t; l.n = 0; }
    if (l.n >= max) return false;
    l.n++;
    return true;
  }

  function out(vol, pan) {
    const g = ctx.createGain();
    g.gain.value = vol;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p); p.connect(sfxBus);
      setTimeout(() => { try { g.disconnect(); p.disconnect(); } catch (e) { /* ignore */ } }, 3000);
    } else {
      g.connect(sfxBus);
      setTimeout(() => { try { g.disconnect(); } catch (e) { /* ignore */ } }, 3000);
    }
    return g;
  }

  function tone(dest, type, f0, f1, t0, dur, vol, attack = 0.004) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dest, t0, dur, vol, ftype, f0, f1, Q = 1, attack = 0.003) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = ftype;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    f.Q.value = Q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t0, Math.random() * 1.4, dur + 0.05);
  }

  const SFX = {
    shoot_scout(d, t) { noise(d, t, 0.13, 0.55, 'lowpass', 5000, 700, 0.7); tone(d, 'triangle', 340, 95, t, 0.12, 0.5); },
    shoot_striker(d, t) { noise(d, t, 0.22, 0.65, 'lowpass', 2800, 300, 0.7); tone(d, 'sine', 175, 45, t, 0.2, 0.85); tone(d, 'square', 95, 40, t, 0.07, 0.12); },
    shoot_titan(d, t) { noise(d, t, 0.38, 0.85, 'lowpass', 1900, 140, 0.8); tone(d, 'sine', 115, 28, t, 0.34, 1.0); tone(d, 'sawtooth', 70, 30, t, 0.16, 0.2); },
    explosion(d, t, size = 1) {
      noise(d, t, 1.1 * size, 0.95, 'lowpass', 1700, 70, 0.8, 0.004);
      tone(d, 'sine', 95, 24, t, 0.85 * size, 1.0, 0.004);
      noise(d, t, 0.28, 0.55, 'bandpass', 2600, 500, 1);
      for (let i = 0; i < 4; i++) noise(d, t + 0.08 + Math.random() * 0.5, 0.05, 0.22, 'highpass', 2500, 1200, 1);
    },
    hit(d, t) { tone(d, 'square', 1250, 480, t, 0.07, 0.2); noise(d, t, 0.1, 0.42, 'bandpass', 3200, 1500, 2.2); tone(d, 'triangle', 320, 120, t, 0.1, 0.4); },
    wall(d, t) { noise(d, t, 0.11, 0.45, 'lowpass', 900, 180, 1); tone(d, 'sine', 140, 55, t, 0.08, 0.3); },
    ricochet(d, t) { tone(d, 'sine', 2600 + Math.random() * 600, 650, t, 0.2, 0.22); },
    pickup(d, t) { [523, 659, 784, 1047].forEach((f, i) => tone(d, 'square', f, f, t + i * 0.055, 0.11, 0.11)); tone(d, 'sine', 1047, 2093, t + 0.2, 0.22, 0.14); },
    heal(d, t) { [392, 523, 659].forEach((f, i) => tone(d, 'triangle', f, f * 1.01, t + i * 0.07, 0.2, 0.2)); },
    shield(d, t) { tone(d, 'sine', 820, 1500, t, 0.16, 0.25); noise(d, t, 0.12, 0.2, 'highpass', 5200, 3000, 1); },
    rail(d, t) { tone(d, 'sawtooth', 3200, 110, t, 0.48, 0.32); noise(d, t, 0.32, 0.4, 'bandpass', 6500, 800, 3); tone(d, 'sine', 85, 38, t, 0.32, 0.6); },
    missile(d, t) { noise(d, t, 0.45, 0.45, 'bandpass', 500, 2600, 2, 0.04); tone(d, 'triangle', 210, 80, t, 0.15, 0.3); },
    dash(d, t) { noise(d, t, 0.42, 0.5, 'bandpass', 380, 3200, 1.2, 0.03); tone(d, 'sawtooth', 90, 180, t, 0.3, 0.12); },
    barrage(d, t) { for (let i = 0; i < 3; i++) { noise(d, t + i * 0.035, 0.15, 0.45, 'lowpass', 3000, 400, 0.7); } tone(d, 'sine', 160, 40, t, 0.25, 0.8); },
    minedrop(d, t) { tone(d, 'square', 300, 220, t, 0.06, 0.18); tone(d, 'square', 1700, 1700, t + 0.14, 0.05, 0.12); },
    minebeep(d, t) { tone(d, 'square', 1900, 1900, t, 0.05, 0.1); },
    beep(d, t) { tone(d, 'square', 660, 660, t, 0.13, 0.18); },
    go(d, t) { tone(d, 'square', 990, 990, t, 0.45, 0.2); tone(d, 'square', 495, 495, t, 0.45, 0.14); },
    kill(d, t) { tone(d, 'sine', 880, 880, t, 0.16, 0.3); tone(d, 'sine', 1320, 1320, t + 0.07, 0.3, 0.3); },
    hitmark(d, t) { tone(d, 'square', 2300, 1900, t, 0.035, 0.1); },
    death(d, t) { tone(d, 'sawtooth', 320, 55, t, 0.9, 0.25); noise(d, t, 0.9, 0.3, 'lowpass', 800, 100, 1); },
    announce(d, t) { [0, 4, 7, 12].forEach((s, i) => tone(d, 'sawtooth', 220 * Math.pow(2, s / 12), 0, t + i * 0.035, 0.55, 0.07, 0.01)); },
    thunder(d, t) { noise(d, t, 0.3, 0.5, 'bandpass', 1400, 300, 0.8, 0.01); noise(d, t + 0.12, 2.6, 0.75, 'lowpass', 420, 60, 0.7, 0.12); },
    siren(d, t) { for (let i = 0; i < 2; i++) { tone(d, 'sawtooth', 240, 430, t + i * 0.9, 0.55, 0.09, 0.1); tone(d, 'sawtooth', 430, 250, t + i * 0.9 + 0.5, 0.42, 0.08, 0.04); } },
    whistle(d, t) { tone(d, 'sine', 1700, 420, t, 0.9, 0.12, 0.1); },
    plane(d, t) { noise(d, t, 2.4, 0.4, 'bandpass', 260, 900, 0.9, 0.9); tone(d, 'sawtooth', 92, 70, t, 2.3, 0.14, 0.7); },
    emp(d, t) { tone(d, 'sine', 90, 1500, t, 0.18, 0.4); tone(d, 'sawtooth', 1500, 60, t + 0.12, 0.7, 0.18); noise(d, t + 0.1, 0.6, 0.35, 'highpass', 6000, 900, 1); },
    arc(d, t) { noise(d, t, 0.14, 0.35, 'highpass', 5200, 2600, 2); tone(d, 'square', 2100, 240, t, 0.1, 0.09); },
    charge(d, t) { tone(d, 'sawtooth', 180, 900, t, 0.8, 0.09, 0.3); tone(d, 'sine', 360, 1500, t, 0.8, 0.07, 0.3); },
    rev(d, t) { tone(d, 'sawtooth', 60, 190, t, 0.7, 0.3, 0.1); noise(d, t, 0.7, 0.3, 'lowpass', 300, 1200, 1, 0.2); },
    coin(d, t) { tone(d, 'triangle', 1250 + Math.random() * 260, 1700, t, 0.07, 0.13); },
    buy(d, t) { [660, 880, 1320].forEach((f, i) => tone(d, 'triangle', f, f, t + i * 0.06, 0.14, 0.2)); },
    upgrade(d, t) { [392, 523, 659, 784, 1047].forEach((f, i) => tone(d, 'square', f, f, t + i * 0.05, 0.2, 0.08)); noise(d, t, 0.4, 0.14, 'highpass', 3000, 8000, 1, 0.1); },
    capture(d, t) { [523, 784, 1047].forEach((f, i) => { tone(d, 'sawtooth', f, f, t + i * 0.1, 0.32, 0.08, 0.02); tone(d, 'triangle', f / 2, f / 2, t + i * 0.1, 0.32, 0.18, 0.02); }); },
    lost(d, t) { [440, 349, 262].forEach((f, i) => tone(d, 'sawtooth', f, f * 0.98, t + i * 0.13, 0.34, 0.09, 0.02)); },
    wave(d, t) { [0, 0.34, 0.68].forEach((o, i) => { tone(d, 'sawtooth', 110, 104, t + o, 0.3, 0.2, 0.03); tone(d, 'sawtooth', 165 + i * 28, 160 + i * 28, t + o, 0.3, 0.12, 0.03); }); noise(d, t, 0.9, 0.2, 'lowpass', 200, 900, 1, 0.3); },
    clear(d, t) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(d, 'triangle', f, f, t + i * 0.09, 0.36, 0.2, 0.01)); },
    click(d, t) { tone(d, 'square', 950, 620, t, 0.04, 0.1); },
    teleport(d, t) { tone(d, 'sine', 300, 1900, t, 0.35, 0.28); tone(d, 'triangle', 600, 2600, t + 0.05, 0.3, 0.14); },
    boost(d, t) { noise(d, t, 0.38, 0.42, 'bandpass', 700, 4200, 1.5, 0.02); },
    crate(d, t) { noise(d, t, 0.2, 0.55, 'bandpass', 900, 380, 1.5); tone(d, 'triangle', 230, 85, t, 0.12, 0.3); },
    sizzle(d, t) { noise(d, t, 0.3, 0.2, 'highpass', 3000, 6500, 1); },
    respawn(d, t) { tone(d, 'sine', 200, 900, t, 0.4, 0.2); tone(d, 'triangle', 400, 1800, t + 0.04, 0.35, 0.1); },
    denied(d, t) { tone(d, 'square', 210, 150, t, 0.11, 0.12); },
    victory(d, t) {
      const seq = [[60, 0], [64, 0.14], [67, 0.28], [72, 0.42], [67, 0.62], [72, 0.76]];
      seq.forEach(([m, o]) => { const f = 440 * Math.pow(2, (m - 69) / 12); tone(d, 'square', f, f, t + o, 0.32, 0.12); tone(d, 'sawtooth', f / 2, f / 2, t + o, 0.3, 0.06); });
    },
    defeat(d, t) {
      const seq = [[64, 0], [62, 0.22], [60, 0.44], [55, 0.7]];
      seq.forEach(([m, o]) => { const f = 440 * Math.pow(2, (m - 69) / 12); tone(d, 'triangle', f, f, t + o, 0.4, 0.2); });
    },
  };
  const LIMITS = { explosion: [3, 0.08], hit: [4, 0.05], wall: [3, 0.05], shoot_scout: [3, 0.05], shoot_striker: [3, 0.05], shoot_titan: [2, 0.05], ricochet: [2, 0.06] };

  function play(name, x, y, vol = 1, opt) {
    if (!ready() || sfxVol <= 0.001) return;
    const fn = SFX[name];
    if (!fn) return;
    const lim = LIMITS[name] || [3, 0.05];
    if (!allow(name, lim[0], lim[1])) return;
    let g = vol, pan = 0;
    if (x !== undefined && x !== null) {
      const dx = x - lx, dy = y - ly;
      const d = Math.sqrt(dx * dx + dy * dy);
      const att = clamp(1 - d / 1500, 0, 1);
      g *= att * att;
      pan = clamp(dx / 800, -1, 1) * 0.7;
    }
    if (g < 0.02) return;
    try { fn(out(g, pan), ctx.currentTime + 0.004, opt); } catch (e) { /* ignore audio glitches */ }
  }

  // ---------- player engine rumble ----------
  function engineStart() {
    if (!ctx || engine) return;
    try {
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 36;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 18.3;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200; f.Q.value = 2.5;
      const g = ctx.createGain(); g.gain.value = 0;
      const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 140; nf.Q.value = 0.8;
      const ng = ctx.createGain(); ng.gain.value = 0.5;
      o1.connect(f); o2.connect(f); n.connect(nf); nf.connect(ng); ng.connect(f); f.connect(g); g.connect(sfxBus);
      o1.start(); o2.start(); n.start();
      engine = { o1, o2, f, g, n };
    } catch (e) { engine = null; }
  }
  function engineUpdate(speedRatio, active) {
    if (!engine || !ctx) return;
    const t = ctx.currentTime;
    const v = active && enabled ? 0.05 + speedRatio * 0.085 : 0;
    engine.g.gain.setTargetAtTime(v, t, 0.12);
    engine.o1.frequency.setTargetAtTime(32 + speedRatio * 34, t, 0.15);
    engine.o2.frequency.setTargetAtTime(16 + speedRatio * 17, t, 0.15);
    engine.f.frequency.setTargetAtTime(170 + speedRatio * 520, t, 0.15);
  }
  function engineStop() {
    if (!engine) return;
    const e = engine; engine = null;
    try {
      e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.n.stop(); e.g.disconnect(); } catch (er) { /* ignore */ } }, 300);
    } catch (er) { /* ignore */ }
  }

  // ---------- procedural soundtrack ----------
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const CHORDS = [
    { bass: 45, arp: [69, 72, 76, 81], pad: [57, 60, 64] },
    { bass: 41, arp: [65, 69, 72, 77], pad: [53, 57, 60] },
    { bass: 48, arp: [72, 76, 79, 84], pad: [55, 60, 64] },
    { bass: 43, arp: [67, 71, 74, 79], pad: [55, 59, 62] },
  ];
  function mKick(t, v = 0.75) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.35);
  }
  function mSnare(t, v = 0.22) { noise(musicBus, t, 0.17, v, 'bandpass', 1900, 1100, 0.8); tone(musicBus, 'triangle', 210, 120, t, 0.08, v * 0.8); }
  function mHat(t, v) { noise(musicBus, t, 0.045, v, 'highpass', 7500, 7000, 0.7); }
  function mBass(f, t, dur, v = 0.16) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 4;
    fl.frequency.setValueAtTime(900, t); fl.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function mArp(f, t, dur, v) {
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2200;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function mPad(notes, t, dur, v = 0.028) {
    notes.forEach((m) => {
      [-6, 6].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
        const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 850;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + dur + 0.05);
      });
    });
  }
  function scheduleStep(step, t, spb) {
    const bar = (step >> 4) & 3, s = step & 15;
    const ch = CHORDS[bar];
    if (music.mode === 'battle') {
      if (s === 0 || s === 8 || s === 10) mKick(t);
      if (s === 4 || s === 12) mSnare(t);
      if (bar === 3 && (s === 14 || s === 15)) mSnare(t, 0.14);
      if ((s & 1) === 0) mHat(t, (s & 3) === 2 ? 0.055 : 0.03);
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) mBass(mtof(ch.bass - 12 + (s === 8 ? 12 : 0)), t, spb * 2.3);
      mArp(mtof(ch.arp[s & 3]), t, spb * 0.9, 0.026);
      if (s === 0) mPad(ch.pad, t, spb * 16, 0.018);
    } else {
      if (s === 0) { mPad(ch.pad, t, spb * 16); mBass(mtof(ch.bass - 12), t, spb * 7, 0.13); }
      if (s === 8) mBass(mtof(ch.bass - 5), t, spb * 7, 0.1);
      if ((s & 3) === 0) mArp(mtof(ch.arp[(s >> 2) & 3] + 12), t, spb * 3.2, 0.016);
      if (s === 0 || s === 8) mKick(t, 0.35);
      if (s === 12) mHat(t, 0.03);
    }
  }
  function musicTick() {
    if (!ctx || !music.playing || ctx.state !== 'running') return;
    const spb = 60 / (music.mode === 'battle' ? 104 : 84) / 4;
    if (music.nextTime < ctx.currentTime - 0.3) music.nextTime = ctx.currentTime + 0.05;
    while (music.nextTime < ctx.currentTime + 0.18) {
      try { scheduleStep(music.step, music.nextTime, spb); } catch (e) { /* ignore */ }
      music.nextTime += spb;
      music.step = (music.step + 1) & 63;
    }
  }
  function musicPlay(mode) {
    if (music.mode !== mode) { music.mode = mode; music.step = 0; }
    if (!music.playing) { music.playing = true; music.step = 0; if (ctx) music.nextTime = ctx.currentTime + 0.1; }
  }
  function musicStop() { music.playing = false; }

  return {
    init, resume, suspend, play, setVolumes, setListener,
    engineStart, engineUpdate, engineStop,
    musicPlay, musicStop, musicTick,
    get ctx() { return ctx; },
    set enabled(v) { enabled = v; },
  };
})();
