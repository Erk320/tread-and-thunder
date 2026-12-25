// ============================================================
//  Input: floating twin sticks, mouse + keyboard, gamepad
// ============================================================
class Input {
  constructor(canvas, renderer) {
    this.canvas = canvas;
    this.r = renderer;
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.mode = coarse || ('ontouchstart' in window && !window.matchMedia('(pointer: fine)').matches) ? 'touch' : 'mouse';
    this.move = this.newStick();
    this.aim = this.newStick();
    this.stickR = 56;
    this.fireThreshold = 0.35;
    this.keys = new Set();
    this.mx = 0; this.my = 0; this.mouseIn = false; this.mouseDown = false;
    this.abilityQueued = false;
    this.showScores = false; this.scoreToggle = false;
    this.tapPending = false; this.tapShot = 0; this.tapAngle = 0;
    this.aimActive = false;
    this.enabled = false;
    this.onPause = null; this.onMute = null;
    this.pad = { lx: 0, ly: 0, rx: 0, ry: 0, rmag: 0, fire: false, prev: [] };
    this.abilityBtn = { x: 0, y: 0, r: 30 };
    this.bind();
  }
  newStick() { return { active: false, id: null, bx: 0, by: 0, hx: 0, hy: 0, sx: 0, sy: 0, dx: 0, dy: 0, mag: 0, t0: 0, moved: 0 }; }

  layout() {
    const r = this.r, W = r.w, H = r.h, S = r.safe, u = r.u;
    const R = (this.stickR = Math.round(clamp(Math.min(W, H) * 0.14, 46, 74)));
    const left = { x: S.l + R + 34 * u, y: H - S.b - R - 34 * u };
    const right = { x: W - S.r - R - 34 * u, y: H - S.b - R - 34 * u };
    const mv = Settings.leftHanded ? right : left, am = Settings.leftHanded ? left : right;
    this.move.hx = mv.x; this.move.hy = mv.y;
    this.aim.hx = am.x; this.aim.hy = am.y;
    const ar = Math.round(30 * u);
    const side = Settings.leftHanded ? 1 : -1;
    this.abilityBtn = { x: am.x + side * (R + ar + 22 * u) * 0.92, y: am.y - R * 0.95 - ar * 0.4, r: ar };
    if (this.abilityBtn.y - ar < S.t + 60) this.abilityBtn.y = S.t + 60 + ar;
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e), { passive: false });
    window.addEventListener('pointermove', (e) => this.onMove(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.mouseIn = false; });
    c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.mouseIn = true; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('touchstart', (e) => { if (this.enabled) e.preventDefault(); }, { passive: false });
    c.addEventListener('touchmove', (e) => { if (this.enabled) e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.releaseAll());
  }

  releaseAll() {
    this.keys.clear();
    this.mouseDown = false;
    for (const st of [this.move, this.aim]) { st.active = false; st.id = null; st.dx = st.dy = st.mag = 0; }
    this.showScores = false;
  }

  inRect(x, y, rc) { return rc && x >= rc.x && x <= rc.x + rc.w && y >= rc.y && y <= rc.y + rc.h; }

  pos(e) {
    const rc = this.canvas.getBoundingClientRect();
    return [e.clientX - rc.left, e.clientY - rc.top];
  }

  onDown(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const [x, y] = this.pos(e);
    const hud = this.r.hud;
    if (e.pointerType === 'mouse') {
      this.mode = 'mouse';
      this.mx = x; this.my = y; this.mouseIn = true;
      if (this.inRect(x, y, hud.pause)) { if (this.onPause) this.onPause(); return; }
      if (e.button === 0 && this.tapHud(x, y)) return;
      if (e.button === 0) this.mouseDown = true;
      else if (e.button === 2) this.abilityQueued = true;
      return;
    }
    if (this.mode !== 'touch') { this.mode = 'touch'; this.layout(); }
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (this.inRect(x, y, hud.pause)) { if (this.onPause) this.onPause(); return; }
    if (this.tapHud(x, y)) { vibrate(10); return; }
    if (this.inRect(x, y, hud.score)) { this.scoreToggle = !this.scoreToggle; return; }
    const ab = this.abilityBtn;
    if (dist(x, y, ab.x, ab.y) < ab.r + 8) { this.abilityQueued = true; vibrate(12); return; }
    this.scoreToggle = false;
    const W = this.r.w;
    const leftSide = x < W / 2;
    const moveSide = Settings.leftHanded ? !leftSide : leftSide;
    const st = moveSide ? this.move : this.aim;
    if (st.active) return;
    const R = this.stickR, S = this.r.safe, H = this.r.h;
    st.active = true; st.id = e.pointerId; st.t0 = performance.now();
    st.sx = x; st.sy = y; st.moved = 0;
    st.bx = clamp(x, R + 8 + S.l, W - R - 8 - S.r);
    st.by = clamp(y, R + 8 + S.t, H - R - 8 - S.b);
    this.updStick(st, x, y);
  }

  tapHud(x, y) { for (const t of this.r.hud.taps || []) if (this.inRect(x, y, t)) { t.fn(); return true; } return false; }
  // number keys and d-pad: gear slots in Survival, squad orders on the Frontline
  slotKey(i) { const g = App.game; if (!g) return; if (g.useSlot) g.useSlot(i); else if (g.orderSquad) g.orderSquad(i); }

  updStick(st, x, y) {
    const R = this.stickR;
    st.moved = Math.max(st.moved, Math.hypot(x - st.sx, y - st.sy));
    let dx = x - st.bx, dy = y - st.by;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      const k = (d - R) / d;
      st.bx += dx * k; st.by += dy * k;
      dx = x - st.bx; dy = y - st.by;
    }
    st.dx = dx / R; st.dy = dy / R;
    st.mag = Math.min(1, Math.hypot(st.dx, st.dy));
  }

  onMove(e) {
    const [x, y] = this.pos(e);
    if (e.pointerType === 'mouse') {
      this.mx = x; this.my = y;
      if (this.enabled && this.mode !== 'mouse' && (Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) this.mode = 'mouse';
      return;
    }
    for (const st of [this.move, this.aim]) {
      if (st.active && st.id === e.pointerId) { if (this.enabled) e.preventDefault(); this.updStick(st, x, y); }
    }
  }

  onUp(e, cancel) {
    if (e.pointerType === 'mouse') { if (e.button === 0 || cancel) this.mouseDown = false; return; }
    for (const st of [this.move, this.aim]) {
      if (st.active && st.id === e.pointerId) {
        if (st === this.aim && !cancel) {
          const dur = performance.now() - st.t0;
          if (dur < 230 && st.moved < 16) this.tapPending = true;
        }
        st.active = false; st.id = null; st.dx = st.dy = st.mag = 0;
      }
    }
  }

  onKey(e, down) {
    const code = e.code;
    const gameKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ'];
    if (this.enabled && gameKeys.includes(code)) e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.keys.add(code);
      if (!this.enabled) return;
      if (code !== 'Escape' && this.mode === 'touch' && !code.startsWith('Audio')) this.mode = 'mouse';
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE' || code === 'KeyQ') this.abilityQueued = true;
      if (code === 'Escape' || code === 'KeyP') { if (this.onPause) this.onPause(); }
      if (code === 'KeyM') { if (this.onMute) this.onMute(); }
      if (/^Digit[1-5]$/.test(code)) this.slotKey(+code[5] - 1);
      if (App.game && App.game.useSlot) { if (code === 'KeyN' && App.game.phase === 'rest') App.game.startWave(); if (code === 'KeyB') App.game.openShop(); }
    } else {
      this.keys.delete(code);
    }
  }

  pollPad() {
    let pads = null;
    try { pads = navigator.getGamepads ? navigator.getGamepads() : null; } catch (e) { pads = null; }
    const P = this.pad;
    P.lx = P.ly = P.rx = P.ry = P.rmag = 0; P.fire = false;
    if (!pads) return;
    let gp = null;
    for (const g of pads) if (g && g.connected) { gp = g; break; }
    if (!gp) return;
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
    const ax = gp.axes;
    P.lx = dz(ax[0] || 0); P.ly = dz(ax[1] || 0);
    P.rx = dz(ax[2] || 0); P.ry = dz(ax[3] || 0);
    P.rmag = Math.min(1, Math.hypot(P.rx, P.ry));
    const btn = (i) => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
    P.fire = btn(7) || P.rmag > 0.6;
    const pressed = gp.buttons.map((b, i) => btn(i));
    const edge = (i) => pressed[i] && !P.prev[i];
    if (this.enabled) {
      if (edge(4) || edge(5) || edge(0) || edge(6) || edge(1)) this.abilityQueued = true;
      if (edge(9) && this.onPause) this.onPause();
      [12, 15, 13, 14].forEach((b, i) => { if (edge(b)) this.slotKey(i); });
      if (edge(3) && App.game && App.game.useSlot) { if (App.game.nearDepot()) App.game.openShop(); else if (App.game.phase === 'rest') App.game.startWave(); }
    }
    this.padScores = !!pressed[8];
    const any = Math.hypot(P.lx, P.ly) > 0.2 || P.rmag > 0.2 || pressed.some((v) => v);
    if (any && this.enabled && this.mode !== 'pad') this.mode = 'pad';
    P.prev = pressed;
    this.padButtons = pressed;
  }

  nearestTarget(game, p, range) {
    let best = null, bd = range;
    for (const t of game.tanks) {
      if (!t.alive || !p.isEnemy(t) || !game.visible.has(t)) continue;
      const d = dist(p.x, p.y, t.x, t.y);
      if (d < bd && game.world.los(p.x, p.y, t.x, t.y)) { bd = d; best = t; }
    }
    return best;
  }

  leadAngle(p, t) {
    const sp = p.weapon === 'railgun' ? 1e5 : p.cls.bulletSpeed * p.mods.bs;
    let ti = interceptTime(t.x - p.x, t.y - p.y, t.vx, t.vy, sp);
    if (ti < 0) ti = dist(p.x, p.y, t.x, t.y) / sp;
    return Math.atan2(t.y + t.vy * ti * 0.85 - p.y, t.x + t.vx * ti * 0.85 - p.x);
  }

  assist(game, p, a, cone) {
    if (!Settings.aimAssist) return a;
    let best = null, bs = 1e9;
    for (const t of game.tanks) {
      if (!t.alive || !p.isEnemy(t) || !game.visible.has(t)) continue;
      const d = dist(p.x, p.y, t.x, t.y);
      if (d > (p.cls.reach || 780) || d < 1) continue;
      const ta = Math.atan2(t.y - p.y, t.x - p.x);
      const df = Math.abs(angDiff(a, ta));
      const tol = cone + Math.atan2(t.r * 1.2, d);
      if (df < tol && df < bs) { bs = df; best = t; }
    }
    if (!best) return a;
    const ta = this.leadAngle(p, best);
    return angNorm(a + angDiff(a, ta) * 0.7);
  }

  apply(game, dt) {
    this.pollPad();
    this.showScores = this.keys.has('Tab') || this.padScores || this.scoreToggle;
    const p = game.player;
    this.aimActive = false;
    if (!p) return;
    const inp = p.input;
    if (!this.enabled || !p.alive || game.state === 'ended') {
      inp.mx = inp.my = 0; inp.fire = false; this.tapShot = 0; this.tapPending = false; this.abilityQueued = false;
      return;
    }
    let mx = 0, my = 0, fire = false, aim = inp.aim;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
    if (mx || my) { const m = Math.hypot(mx, my); mx /= m; my /= m; }
    if (this.mode === 'touch') {
      if (this.move.active) { mx = this.move.dx; my = this.move.dy; const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; } }
      if (this.aim.active && this.aim.mag > 0.2) {
        aim = this.assist(game, p, Math.atan2(this.aim.dy, this.aim.dx), 0.2);
        this.aimActive = true;
        fire = this.aim.mag > this.fireThreshold;
      }
    } else if (this.mode === 'mouse') {
      const wx = (this.mx - this.r.w / 2) / this.r.cz + this.r.ccx;
      const wy = (this.my - this.r.h / 2) / this.r.cz + this.r.ccy;
      aim = Math.atan2(wy - p.y, wx - p.x); this.wx = wx; this.wy = wy;
      fire = this.mouseDown || k.has('KeyF') || k.has('Enter');
    } else if (this.mode === 'pad') {
      const P = this.pad;
      if (Math.hypot(P.lx, P.ly) > 0) { mx = P.lx; my = P.ly; const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; } }
      if (P.rmag > 0.3) aim = this.assist(game, p, Math.atan2(P.ry, P.rx), 0.18);
      fire = P.fire;
    }
    if (this.tapPending) {
      this.tapPending = false;
      let t = this.nearestTarget(game, p, p.cls.reach || 820); if (p.cls.lob && game.knows) { t = null; let bd = p.cls.lob.max; for (const o of game.tanks) { const d = dist(p.x, p.y, o.x, o.y); if (o.alive && p.isEnemy(o) && d < bd && d > p.cls.lob.min && game.knows(p.team, o)) { bd = d; t = o; } } }
      this.tapShot = p.cls.turretK ? 0.9 : 0.45;
      this.tapAngle = t && p.cls.lob ? Math.atan2(t.y - p.y, t.x - p.x) : t ? this.leadAngle(p, t) : p.turret;
    }
    if (this.tapShot > 0) {
      this.tapShot -= dt;
      if (!this.aimActive) {
        aim = this.tapAngle;
        if (Math.abs(angDiff(p.turret, aim)) < 0.12) { fire = true; this.tapShot = Math.min(this.tapShot, 0.04); }
      }
    }
    inp.mx = mx; inp.my = my; inp.aim = aim; inp.fire = fire;
    if (this.abilityQueued) { inp.ability = true; this.abilityQueued = false; }
  }
}
