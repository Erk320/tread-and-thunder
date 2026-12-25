// ============================================================
//  App: scenes, main loop, camera, audio, persistence, boot
// ============================================================
// [effects level, resolution scale], best first
const QUALITY_STEPS = [['high', 1], ['high', 0.85], ['medium', 1], ['medium', 0.85], ['medium', 0.7], ['low', 1]];
const App = {
  canvas: null, renderer: null, input: null, game: null,
  scene: 'menu', paused: false, resultsShown: false, lastCfg: null,
  last: 0, fpsT: 0, fpsN: 0, slowN: 0, fastN: 0,
  dynScale: 1, autoQ: 'high', step: 0, settle: 2, upWait: 0, upBase: 10, capN: 0, capped: false, capFrom: 0, gestured: false, attractT: 90,

  start(hot) {
    loadAll(hot);
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas);
    this.input = new Input(this.canvas, this.renderer);
    this.input.onPause = () => this.pause();
    this.input.onMute = () => { Settings.muted = !Settings.muted; saveAll(); this.applyAudio(); UI.refreshMain(); if (this.game && !this.game.attract) this.game.announce(Settings.muted ? 'Sound off' : 'Sound on', '', '#ffffff', 0.9); };
    this.setStep(Settings.autoStep >= 0 ? Settings.autoStep : this.detectQuality());
    UI.init();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => this.onVisibility());
    const unlock = () => this.userGesture();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('touchend', unlock, true);
    window.addEventListener('keydown', unlock, true);
    try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ settings: Object.assign({}, Settings), setup: Object.assign({}, Setup) })); } catch (e) { /* host without snapshots */ }
    this.startAttract();
    UI.show('main');
    requestAnimationFrame((t) => this.frame(t));
  },

  detectQuality() {
    const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
    return cores <= 4 || mem <= 2 ? 3 : 0;
  },

  userGesture() {
    if (!this.gestured) { this.gestured = true; Sound.init(); this.applyAudio(); }
    else Sound.resume();
    if (this.scene === 'menu' || this.resultsShown) Sound.musicPlay('menu');
  },

  applyAudio() {
    const m = Settings.muted;
    const menuish = this.scene === 'menu';
    Sound.setVolumes(m ? 0 : Settings.sfx * (menuish ? 0.3 : 1), m ? 0 : Settings.music);
    Sound.enabled = !m;
  },

  applySettings() {
    this.applyAudio();
    this.resize();
  },

  readSafe() {
    let el = document.getElementById('safe-probe');
    if (!el) {
      el = document.createElement('div');
      el.id = 'safe-probe';
      el.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
      document.body.appendChild(el);
    }
    const cs = getComputedStyle(el);
    return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  },

  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const q = effQuality();
    const cap = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
    const dpr = Math.max(0.6, Math.min(window.devicePixelRatio || 1, cap) * (Settings.quality === 'auto' ? this.dynScale : 1));
    this.renderer.safe = this.readSafe();
    this.renderer.q = Q_RANK[q]; // effects follow the setting right away, also in the middle of a match
    this.renderer.resize(w, h, dpr);
    this.input.layout();
  },

  // Automatic quality: each step lowers resolution and effects together (see QUALITY_STEPS).
  setStep(n) { this.step = clamp(n, 0, QUALITY_STEPS.length - 1); [this.autoQ, this.dynScale] = QUALITY_STEPS[this.step]; this.slowN = this.fastN = 0; },
  trackFps(dt) {
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT < 1) return;
    const fps = this.fpsN / this.fpsT;
    this.renderer.fps = fps;
    this.fpsT = 0; this.fpsN = 0;
    if (this.upWait > 0) this.upWait--;
    if (Settings.quality !== 'auto' || document.hidden) return;
    if (this.settle > 0) { this.settle--; return; } // ignore the hitch after loading or a change
    // a steady 30 that does not move when quality drops is a browser or battery-saver cap, not a slow phone
    const cap30 = fps > 28.5 && fps < 31.5; this.capN = cap30 ? this.capN + 1 : 0;
    if (this.capped && !cap30) { if (fps > 33 || fps < 27) this.capped = false; }
    if (this.capped) return;
    if (fps < 46) { this.slowN++; this.fastN = 0; } else if (fps > 56) { this.fastN++; this.slowN = 0; } else { this.slowN = 0; this.fastN = 0; }
    const from = this.step;
    if (this.capN >= 3) { this.capped = true; this.setStep(this.capFrom); }
    else if (this.slowN >= (fps < 32 ? 1 : 2) && this.step < QUALITY_STEPS.length - 1) {
      if (this.capN <= 1) this.capFrom = this.step;
      this.setStep(this.step + (fps < 32 && this.step < 2 ? 2 : 1)); this.upWait = this.upBase = Math.min(240, this.upBase * 2);
    } else if (this.fastN >= 10 && this.step > 0 && this.upWait <= 0) this.setStep(this.step - 1);
    if (this.step !== from) { this.settle = 1; this.resize(); if (this.scene === 'match') { Settings.autoStep = this.step; saveAll(); } }
  },

  startAttract() {
    const map = pick(MAPS);
    const mode = chance(0.5) ? 'ffa' : 'tdm';
    this.game = new Game({ mode, mapId: map.id, bots: mode === 'tdm' ? 8 : 6, difficulty: 'hard', scoreLimit: 999, timeLimit: 1e9, attract: true, quality: effQuality() === 'low' ? 'low' : 'medium' });
    this.renderer.setGame(this.game);
    this.input.enabled = false;
    this.input.releaseAll();
    this.scene = 'menu'; this.paused = false; this.resultsShown = false;
    this.attractT = 80 + rand(0, 40);
    this.game.updateDirector(0);
    const t = this.game.dirTarget;
    if (t) this.aimCamera(this.game, 0, t.x, t.y, true);
    Sound.engineStop();
    this.applyAudio();
    if (this.gestured) Sound.musicPlay('menu');
  },

  startMatch(cfg) {
    this.lastCfg = Object.assign({}, cfg, { quality: effQuality() });
    this.userGesture();
    this.scene = 'match'; this.paused = false; this.resultsShown = false;
    this.game = createGame(this.lastCfg);
    this.game.input = this.input;
    this.renderer.setGame(this.game);
    const p = this.game.player;
    p.input.aim = p.turret;
    this.aimCamera(this.game, 0, p.x, p.y, true);
    this.input.releaseAll();
    this.input.enabled = true;
    this.input.layout();
    UI.dlg = null; UI.depOn = false; UI.hide(); this.settle = 2; this.slowN = this.fastN = this.fpsT = this.fpsN = 0;
    this.applyAudio();
    Sound.engineStart();
    Sound.musicPlay('battle');
  },

  pause() {
    if (this.scene !== 'match' || this.paused || this.resultsShown) return;
    if (this.game.state === 'ended') return;
    UI.dlg = null; UI.depOn = false;
    this.paused = true;
    this.input.enabled = false;
    this.input.releaseAll();
    Sound.engineUpdate(0, false);
    UI.showPause(this.game);
  },

  resume() {
    if (!this.paused) return;
    this.paused = false;
    UI.hide();
    this.input.releaseAll();
    this.input.enabled = true;
    this.last = 0;
  },

  restart() { if (this.lastCfg) this.startMatch(this.lastCfg); },

  quitToMenu(screen) {
    Sound.engineStop();
    this.startAttract();
    UI.show(screen || 'main');
  },

  finishMatch() {
    this.resultsShown = true;
    this.input.enabled = false;
    this.input.releaseAll();
    const g = this.game, p = g.player, r = g.result, s = p.stats;
    const lines = [];
    let xp = 20, record = false; lines.push('Battle 20');
    if (r.mode === 'survival') {
      if (r.cleared) { xp += r.cleared * 14; lines.push(`Waves ${r.cleared * 14}`); } if (r.kills) { const k = Math.round(r.kills * 0.7); xp += k; lines.push(`Machines ${k}`); } if (r.bosses) { xp += r.bosses * 25; lines.push(`Bosses ${r.bosses * 25}`); } if (r.found) { xp += r.found * 6; lines.push(`Landmarks ${r.found * 6}`); }
      record = r.wave > Profile.bestWave; Profile.bestWave = Math.max(Profile.bestWave, r.wave); Profile.survRuns++; Profile.machines += r.kills; Profile.bosses += r.bosses; Profile.cores += r.cores; if (r.win) Profile.evacs++;
    } else {
      if (s.kills) { xp += s.kills * 10; lines.push(`Kills ${s.kills * 10}`); }
      if (s.assists) { xp += s.assists * 4; lines.push(`Assists ${s.assists * 4}`); }
      if (r.mode === 'front') { const o = Math.min(150, Math.round((g.objScore || 0) / 12)); if (o) { xp += o; lines.push(`${(g.helpScore || 0) > (g.objScore || 0) / 2 ? 'Support' : 'Sectors'} ${o}`); } Profile.frontMatches++; if (r.win) Profile.frontWins++; Profile.captures += g.playerCaps || 0; }
      if (r.win) { const v = r.mode === 'front' ? 100 : 60; xp += v; lines.push(`Victory ${v}`); }
      else if (r.draw) { xp += 30; lines.push('Draw 30'); }
      else if (r.mode === 'ffa') { const place = r.standings.indexOf(p) + 1; if (place === 2) { xp += 35; lines.push('2nd place 35'); } else if (place === 3) { xp += 20; lines.push('3rd place 20'); } }
      if (s.best >= 5) { xp += 15; lines.push('Streak 15'); }
    }
    const mul = { easy: 0.75, normal: 1, hard: 1.25, insane: 1.5, adaptive: 1.15 }[g.cfg.difficulty] || 1;
    xp = Math.round(xp * mul);
    if (mul !== 1) lines.push(`×${mul} bot skill`);
    const before = Profile.xp;
    Profile.xp += xp; Profile.matches++;
    if (r.win && r.mode !== 'survival') Profile.wins++;
    if (r.mode !== 'survival') { Profile.kills += s.kills; Profile.deaths += s.deaths; } Profile.assists += s.assists;
    Profile.shots += s.shots; Profile.hits += s.hits; Profile.damage += s.damage;
    Profile.bestStreak = Math.max(Profile.bestStreak, s.best);
    Profile.playTime += g.time;
    Profile.classUse[p.clsId] = (Profile.classUse[p.clsId] || 0) + 1;
    saveAll();
    Sound.engineStop();
    UI.showResults(g, { before, after: Profile.xp, gained: xp, lines, record });
    Sound.musicPlay('menu');
  },

  onVisibility() {
    if (document.hidden) {
      if (this.scene === 'match' && !this.paused && !this.resultsShown) this.pause();
      Sound.suspend();
    } else {
      if (this.gestured) Sound.resume();
      this.last = 0;
    }
  },

  toggleFullscreen() {
    const d = document, el = d.documentElement;
    try {
      if (d.fullscreenElement || d.webkitFullscreenElement) {
        const ex = d.exitFullscreen || d.webkitExitFullscreen;
        if (ex) { const r = ex.call(d); if (r && r.catch) r.catch(() => {}); }
      } else {
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (!req) return;
        const r = req.call(el, { navigationUI: 'hide' });
        const lock = () => { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* unsupported */ } };
        if (r && r.then) r.then(lock).catch(() => {}); else lock();
      }
    } catch (e) { /* fullscreen not allowed here */ }
  },

  updateCamera(g, dt) {
    let tx, ty;
    const r = this.renderer;
    if (this.scene === 'menu') {
      const t = g.dirTarget;
      if (!t) return;
      tx = t.x; ty = t.y;
    } else {
      const p = g.player;
      if (p.alive) {
        tx = p.x + p.vx * 0.28; ty = p.y + p.vy * 0.28;
        const inp = this.input;
        if (inp.mode === 'mouse' && inp.mouseIn) {
          const wx = (inp.mx - r.w / 2) / r.cz + r.ccx, wy = (inp.my - r.h / 2) / r.cz + r.ccy;
          tx += clamp((wx - p.x) * 0.22, -150, 150); ty += clamp((wy - p.y) * 0.22, -110, 110);
        } else if (inp.aimActive || (inp.mode === 'pad' && inp.pad.rmag > 0.3)) {
          tx += Math.cos(p.turret) * 80; ty += Math.sin(p.turret) * 80;
        }
      } else {
        const k = p.killedBy;
        if (k && k !== p && k.alive && p.respawnT < 2.9) { tx = k.x; ty = k.y; } else { tx = p.x; ty = p.y; }
      }
    }
    this.aimCamera(g, dt, tx, ty, false);
  },
  // keeps the view inside the arena, with a small margin past the walls
  aimCamera(g, dt, tx, ty, snap) {
    const r = this.renderer, w = g.world, z = r.zoom * (g.zoomMul || 1);
    const hw = r.w / z / 2, hh = r.h / z / 2, m = 48;
    tx = w.pxW + 2 * m > hw * 2 ? clamp(tx, hw - m, w.pxW - hw + m) : w.pxW / 2;
    ty = w.pxH + 2 * m > hh * 2 ? clamp(ty, hh - m, w.pxH - hh + m) : w.pxH / 2;
    g.camera.update(dt, tx, ty, snap);
  },

  frame(ts) {
    requestAnimationFrame((t) => this.frame(t));
    const now = ts / 1000;
    let dt = this.last ? now - this.last : 1 / 60;
    this.last = now;
    if (dt > 0.25 || dt <= 0) dt = 1 / 60;
    this.trackFps(dt); // measured before the clamp, so very low rates are reported as they are
    dt = Math.min(dt, 0.05);
    const g = this.game;
    if (!g) return;
    try {
      if (this.scene === 'match' && !this.paused && !this.resultsShown) UI.sync(g);
      const halt = this.paused || (this.scene === 'match' && !!g.dialog);
      if (!halt) {
        this.input.apply(g, dt);
        const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) g.update(h);
        this.updateCamera(g, dt);
        if (this.scene === 'menu') {
          this.attractT -= dt;
          if (this.attractT <= 0 && (UI.cur === 'main' || UI.cur === null)) { this.startAttract(); return; }
        } else if (g.result && !this.resultsShown && g.endT > 3.2) {
          this.finishMatch();
        }
      }
      Sound.setListener(g.camera.x, g.camera.y);
      Sound.musicTick();
      if (this.scene === 'match' && g.player) {
        const p = g.player;
        Sound.engineUpdate(clamp(p.speedNow / p.cls.speed, 0, 1.3), p.alive && !halt && g.state === 'playing' && !this.resultsShown);
      }
      this.renderer.hudHidden = this.resultsShown;
      this.renderer.render(g, halt ? 0 : dt, this.input);
    } catch (err) {
      this.errors = (this.errors || 0) + 1;
      if (this.errors < 5) console.error(err);
    }
  },
};

function boot(hot) {
  let started = false;
  const go = () => { if (started) return; started = true; App.start(hot || {}); };
  try {
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('400 24px "Black Ops One"'),
        document.fonts.load('700 24px "Barlow Condensed"'),
        document.fonts.load('500 24px "Barlow Condensed"'),
      ]).then(go, go);
      setTimeout(go, 1500);
    } else go();
  } catch (e) { go(); }
}

window.__TT = { tiles: { WALL: T_WALL, BRICK: T_BRICK, WATER: T_WATER, LAVA: T_LAVA }, getTankSprites, drawTankPreview, drawLit, getStructSprite, STRUCTS, MACHINE_GEOM, makeBushSprites, makeTreeSprites, makeCrateSprite, makeBarrelSprite, WallSet, THEMES, getFireball, parseMap, World, mapById, SURVIVAL_MAP, FRONT_MAP, bakeGround, Renderer, makeCanvas, App, UI, Settings, Setup, Profile, MAPS, Game, createGame, SurvivalGame, FrontlineGame, MODULES, ARMORY, WAVES, buildWave, FlowField, BotBrain, DIFFICULTY, PERSONALITIES, CLASSES, ROLES, FRONT_IDS, FX, Sound };
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
