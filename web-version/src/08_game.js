// ============================================================
//  Game: match rules, spawning, projectiles, items, scoring
// ============================================================
function vibrate(p) {
  try { if (typeof Settings !== 'undefined' && Settings.vibration && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ }
}
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

class Game {
  constructor(cfg) {
    this.cfg = cfg;
    this.mode = cfg.mode;
    this.isTeam = cfg.mode !== 'ffa';
    this.attract = !!cfg.attract;
    const def = mapById(cfg.mapId);
    this.def = def;
    this.parsed = parseMap(def);
    this.world = new World(this.parsed);
    this.theme = this.world.theme;
    this.tanks = []; this.bullets = []; this.bulletPool = [];
    this.items = []; this.mines = []; this.scraps = []; this.wrecks = [];
    this.itemSpots = this.parsed.itemSpots.map((s) => ({ x: s.x, y: s.y, item: null, timer: rand(1, 4), last: null }));
    const q = cfg.quality === 'low' ? 0.5 : cfg.quality === 'medium' ? 0.75 : 1;
    this.ps = new Particles(Math.round(1100 * q));
    FX.init(this.ps, this.theme, q);
    this.camera = new Camera();
    this.time = 0;
    this.state = this.attract ? 'playing' : 'countdown';
    this.countdown = 3.6;
    this.lastBeep = 4;
    this.timeLeft = cfg.timeLimit;
    this.teamScore = [0, 0];
    this.feed = [];
    this.announcements = [];
    this.firstBlood = false;
    this.teamIntel = [new Map(), new Map()];
    this.targeting = new Map();
    this.adaptLevel = 0.38; this.adaptT = 14;
    this.chatCooldown = 0;
    this.endT = 0; this.result = null; this.timeScale = 1;
    this.player = null;
    this.hitMarker = 0;
    this.damageInd = [];
    this.visible = new Set();
    this.visT = 0;
    this.leader = null;
    this.warned60 = false;
    this.onEnd = null;
    this.dirTarget = null; this.dirT = 0;
    this.lamps = [];
    this.litGrid = null;
    this.input = null;
    if (this.theme.night) this.computeLights();
    this.spawnTanks();
  }

  // ---------- setup ----------
  computeLights() {
    const w = this.world, rng = mulberry32(hashStr(this.def.id + 'lamps'));
    const lamps = [];
    for (let ty = 1; ty < w.h - 1; ty++) for (let tx = 1; tx < w.w - 1; tx++) {
      if (w.tileAt(tx, ty) !== T_WALL) continue;
      let open = 0;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const t = w.tileAt(tx + dx, ty + dy); if (t === T_FLOOR || t === T_BUSH) open++; });
      if (!open || rng() > 0.35) continue;
      const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2 - WALL_H;
      if (lamps.some((l) => dist(l.x, l.y, x, y) < 6 * TILE)) continue;
      lamps.push({ x, y, r: 240, color: '#ffd59a' });
    }
    // border lamps for the arena edges
    for (let tx = 4; tx < w.w - 2; tx += 9) {
      [[tx, 0], [tx, w.h - 1]].forEach(([x, y]) => {
        const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2 - WALL_H;
        if (!lamps.some((l) => dist(l.x, l.y, px, py) < 4 * TILE)) lamps.push({ x: px, y: py, r: 230, color: '#ffd59a' });
      });
    }
    this.lamps = lamps;
    const lit = new Uint8Array(w.w * w.h);
    for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
      const cx = tx * TILE + TILE / 2, cy = ty * TILE + TILE / 2;
      let l = false;
      for (const lp of lamps) if (dist2(cx, cy, lp.x, lp.y) < (lp.r * 0.75) ** 2) { l = true; break; }
      if (!l) {
        for (let dy = -2; dy <= 2 && !l; dy++) for (let dx = -2; dx <= 2 && !l; dx++) if (w.tileAt(tx + dx, ty + dy) === T_LAVA) l = true;
      }
      lit[ty * w.w + tx] = l ? 1 : 0;
    }
    this.litGrid = lit;
  }

  skillFor(t) {
    const d = this.cfg.difficulty;
    if (d === 'adaptive') {
      if (this.isTeam && this.player && t.team === this.player.team) return skillAt(0.42);
      return skillAt(this.adaptLevel);
    }
    return DIFFICULTY[d] || DIFFICULTY.normal;
  }

  spawnTanks() {
    const cfg = this.cfg;
    const names = shuffle(BOT_NAMES);
    let colors = FFA_COLORS.slice();
    if (!this.attract) {
      const team = this.isTeam ? 0 : -1;
      const color = this.isTeam ? TEAM_COLORS[0] : cfg.playerColor;
      colors = colors.filter((c) => c !== color);
      this.player = new Tank({ name: cfg.playerName || 'You', isPlayer: true, team, color, cls: cfg.playerClass, skin: cfg.playerSkin });
      this.tanks.push(this.player);
    }
    colors = shuffle(colors);
    for (let i = 0; i < cfg.bots; i++) {
      let team = -1, color;
      if (this.isTeam) {
        const blue = this.tanks.filter((t) => t.team === 0).length, red = this.tanks.filter((t) => t.team === 1).length;
        team = blue < red ? 0 : 1;
        color = TEAM_COLORS[team];
      } else color = colors[i % colors.length];
      const r = Math.random();
      const cls = r < 0.38 ? 'striker' : r < 0.69 ? 'scout' : 'titan';
      const skin = chance(0.55) ? 'standard' : pick(['camo', 'tiger', 'digital', 'carbon']);
      const t = new Tank({ name: names[i % names.length], isBot: true, team, color, cls, skin });
      t.brain = new BotBrain(t, this, this.skillFor(t), PERSONALITIES[pick(PERS_IDS)]);
      this.tanks.push(t);
    }
    for (const t of this.tanks) this.spawnTank(t, true);
  }

  teamSpawns(team) { return team === 0 ? this.parsed.spawns.blue : this.parsed.spawns.red; }

  spawnTank(t, initial) {
    const pts = this.isTeam ? this.teamSpawns(t.team) : this.parsed.spawns.ffa;
    let best = pts[0], bs = -1e9;
    for (const p of pts) {
      let md = 3000, occ = false;
      for (const o of this.tanks) {
        if (o === t || !o.alive) continue;
        const d = dist(p.x, p.y, o.x, o.y);
        if (d < 70) occ = true;
        if (t.isEnemy(o)) md = Math.min(md, d);
      }
      const s = md + rand(0, 260) - (occ ? 5000 : 0);
      if (s > bs) { bs = s; best = p; }
    }
    const ang = Math.atan2(this.world.pxH / 2 - best.y, this.world.pxW / 2 - best.x);
    t.resetForSpawn(best.x, best.y, ang);
    if (t.brain) t.brain.reset();
    if (!initial) {
      FX.spawnBeam(t.x, t.y, t.color);
      Sound.play('respawn', t.x, t.y, 0.8);
    }
  }

  // ---------- main update ----------
  update(dt) {
    if (this.state === 'ended') this.endT += dt;
    dt *= this.timeScale;
    this.time += dt;
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.6);
      if (n < this.lastBeep && n >= 1 && n <= 3) { this.lastBeep = n; Sound.play('beep'); }
      if (this.countdown <= 0.6) { this.state = 'playing'; Sound.play('go'); this.announce('Fight!', '', '#ffd23a', 1.1); }
    } else if (this.state === 'playing' && !this.attract) {
      this.timeLeft -= dt;
      if (!this.warned60 && this.timeLeft <= 60 && this.cfg.timeLimit > 90) { this.warned60 = true; this.announce('1 minute left', '', '#ffd23a', 1.8); Sound.play('announce'); }
      if (this.timeLeft <= 10 && this.timeLeft > 0) {
        const s = Math.ceil(this.timeLeft);
        if (s !== this.lastTick) { this.lastTick = s; Sound.play('beep'); }
      }
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endMatch('time'); }
    }
    if (this.state === 'ended') {
      this.timeScale = Math.min(1, 0.25 + this.endT * 0.35);
    }
    for (const t of this.tanks) if (t.brain && t.alive) t.brain.update(dt);
    for (const t of this.tanks) {
      if (t.alive) t.update(dt, this);
      else if (this.state !== 'ended') { t.respawnT -= dt; if (t.respawnT <= 0) this.readyToRespawn(t); }
    }
    this.collideTanks();
    this.updateBullets(dt);
    this.updateMines(dt);
    this.updateItems(dt);
    this.updateProps(dt);
    this.updateScraps(dt);
    this.updateWrecks(dt);
    this.ps.update(dt);
    for (let i = FX.texts.length - 1; i >= 0; i--) { const tx = FX.texts[i]; tx.life -= dt; tx.y += tx.vy * dt; tx.vy *= 0.97; if (tx.life <= 0) FX.texts.splice(i, 1); }
    for (let i = this.feed.length - 1; i >= 0; i--) { this.feed[i].t -= dt; if (this.feed[i].t <= 0) this.feed.splice(i, 1); }
    if (this.announcements.length) { this.announcements[0].t -= dt; if (this.announcements[0].t <= 0) this.announcements.shift(); }
    for (let i = this.damageInd.length - 1; i >= 0; i--) { this.damageInd[i].t -= dt; if (this.damageInd[i].t <= 0) this.damageInd.splice(i, 1); }
    this.hitMarker = Math.max(0, this.hitMarker - dt);
    this.chatCooldown -= dt;
    this.visT -= dt;
    if (this.visT <= 0) { this.visT = 0.1; this.updateVisibility(); }
    this.updateAdaptive(dt);
    if (this.state !== 'countdown') this.modeUpdate(dt);
    if (this.attract) this.updateDirector(dt);
  }

  // ---------- hooks the big modes override ----------
  modeUpdate() {}
  readyToRespawn(t) { this.spawnTank(t); }
  modDamage(t, dmg) { return dmg; }
  onShellHit() {}
  canPickup(t) { return !t.ghost && !t.sprites.machine; }
  collect(t, it) { t.applyPowerup(it.type, this); }
  scoreKill(v, killer) { if (this.isTeam && killer && killer.team >= 0) this.teamScore[killer.team]++; }
  goalText() { return this.mode === 'ffa' ? `Free-for-all · first to ${this.cfg.scoreLimit} kills` : `Team deathmatch · first team to ${this.cfg.scoreLimit} kills`; }

  updateVisibility() {
    const p = this.player;
    this.visible.clear();
    if (!p || !p.alive) return;
    for (const o of this.tanks) {
      if (!o.alive || o.ghost || !p.isEnemy(o)) continue;
      const d = dist(p.x, p.y, o.x, o.y);
      if (d < 1150 && this.canSee(p, o, d) && this.world.los(p.x, p.y, o.x, o.y)) {
        this.visible.add(o);
        if (this.isTeam) this.radio(p.team, o, this.time);
      }
    }
  }

  updateAdaptive(dt) {
    if (this.mode === 'survival' || this.cfg.difficulty !== 'adaptive' || !this.player || this.state !== 'playing') return;
    this.adaptT -= dt;
    if (this.adaptT > 0) return;
    this.adaptT = 12;
    const ps = this.player.stats;
    const perf = ps.kills - ps.deaths * 0.9;
    const foes = this.tanks.filter((t) => t.isBot && t.isEnemy(this.player));
    const avg = foes.reduce((s, b) => s + b.stats.kills - b.stats.deaths * 0.9, 0) / Math.max(1, foes.length);
    const delta = perf - avg;
    if (delta > 1.5) this.adaptLevel += 0.07;
    else if (delta < -1.5) this.adaptLevel -= 0.07;
    this.adaptLevel = clamp(this.adaptLevel, 0.08, 1);
    for (const t of this.tanks) if (t.brain) t.brain.skill = this.skillFor(t);
  }

  updateDirector(dt) {
    this.dirT -= dt;
    if (!this.dirTarget || !this.dirTarget.alive || this.dirT <= 0) {
      const alive = this.tanks.filter((t) => t.alive);
      const busy = alive.filter((t) => t.brain && t.brain.state === 'ATTACK');
      this.dirTarget = pick(busy.length ? busy : alive) || null;
      this.dirT = rand(6, 10);
    }
  }

  // ---------- perception helpers ----------
  canSee(obs, o, d) {
    if (o.cloaked()) return d < 110;
    if (o.inBush && o.revealT <= 0 && d > 150) return false;
    if (this.theme.night && d > 560 && o.revealT <= 0 && !this.isLit(o.x, o.y)) return false;
    return true;
  }
  isLit(x, y) { return !this.litGrid || this.litGrid[this.world.indexAt(x, y)] === 1; }
  radio(team, enemy, now) { if (team >= 0) this.teamIntel[team].set(enemy.id, { tank: enemy, x: enemy.x, y: enemy.y, t: now }); }
  noteTarget(t, target) { this.targeting.set(t.id, target); }
  focusCount(team, enemy, exclude) {
    let n = 0;
    for (const t of this.tanks) if (t !== exclude && t.alive && t.team === team && this.targeting.get(t.id) === enemy) n++;
    return n;
  }
  teamCentroid(team, exclude) {
    let x = 0, y = 0, n = 0;
    for (const t of this.tanks) if (t !== exclude && t.alive && t.team === team) { x += t.x; y += t.y; n++; }
    return n ? { x: x / n, y: y / n } : null;
  }
  onShotFired(s) {
    for (const t of this.tanks) {
      if (!t.brain || !t.alive || t === s || !t.isEnemy(s)) continue;
      if (dist2(t.x, t.y, s.x, s.y) < 750 * 750) t.brain.hear(s, s.x, s.y);
    }
  }
  botSay(t, text) {
    if (this.chatCooldown > 0 || !t.alive) return;
    t.say(text);
    this.chatCooldown = 2.2;
  }

  // ---------- physics ----------
  collideTanks() {
    const T = this.tanks;
    for (let i = 0; i < T.length; i++) {
      const a = T[i];
      if (!a.alive || a.ghost) continue;
      for (let j = i + 1; j < T.length; j++) {
        const b = T[j];
        if (!b.alive || b.ghost) continue;
        const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), pen = rr - d, nx = dx / d, ny = dy / d;
        if (this.onTouch) { this.onTouch(a, b); if (!a.alive) break; if (!b.alive) continue; }
        const ma = a.cls.mass, mb = b.cls.mass, ta = mb / (ma + mb), tb = ma / (ma + mb);
        a.x -= nx * pen * ta; a.y -= ny * pen * ta;
        b.x += nx * pen * tb; b.y += ny * pen * tb;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const imp = -rv * 0.6;
          a.vx -= nx * imp * ta; a.vy -= ny * imp * ta;
          b.vx += nx * imp * tb; b.vy += ny * imp * tb;
        }
      }
    }
    for (const t of T) if (t.alive && !t.ghost) this.world.collideCircle(t, t.r);
  }

  spawnBullet(owner, x, y, a, o) {
    const b = this.bulletPool.pop() || {};
    const M = owner.mods;
    let sp = (o.speed || owner.cls.bulletSpeed) * M.bs;
    if (o.homing) sp *= 0.62;
    b.owner = owner; b.team = owner.team; b.x = x; b.y = y;
    b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
    b.dmg = o.dmg; b.r = o.r || owner.cls.bulletR;
    b.life = o.life || (o.homing ? 2.3 : owner.cls.bulletLife || 1.2);
    b.homing = !!o.homing; b.bounces = o.bounces || 0; b.splash = o.splash !== undefined ? o.splash : owner.cls.splash; b.pierce = o.frag ? 0 : M.pierce; b.hitIds = null; b.frag = !!o.frag;
    b.color = o.color ? o.color : o.homing ? '#d59cff' : b.bounces ? '#5ff7e0' : owner.pw.damage > 0 ? '#ff6fb5' : '#ffd27a';
    b.target = null; b.retarget = 0; b.age = 0; b.alive = true; b.rolled = null; b.trailT = 0; b.cls = owner.clsId;
    this.bullets.push(b);
    return b;
  }

  homingTarget(b) {
    let best = null, bs = 1e9;
    const ba = Math.atan2(b.vy, b.vx);
    for (const t of this.tanks) {
      if (!t.alive || t.ghost || !b.owner.isEnemy(t) || t.cloaked()) continue;
      const d = dist(b.x, b.y, t.x, t.y);
      if (d > 680) continue;
      const da = Math.abs(angDiff(ba, Math.atan2(t.y - b.y, t.x - b.x)));
      if (da > 1.4) continue;
      if (!this.world.los(b.x, b.y, t.x, t.y)) continue;
      const s = d + da * 200;
      if (s < bs) { bs = s; best = t; }
    }
    return best;
  }

  updateBullets(dt) {
    const B = this.bullets;
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      if (!b.alive) { B[i] = B[B.length - 1]; B.pop(); this.bulletPool.push(b); continue; }
      b.life -= dt; b.age += dt;
      if (b.life <= 0) {
        b.alive = false;
        this.ps.emit(P_SMOKE, b.x, b.y, { life: 0.4, size: 3, size2: 9, color: '#999', alpha: 0.4 });
        if (b.splash) this.splash(b, b.x, b.y, null);
        continue;
      }
      if (b.homing) {
        b.retarget -= dt;
        if (b.retarget <= 0) { b.target = this.homingTarget(b); b.retarget = 0.2; }
        const sp = Math.min(660, Math.hypot(b.vx, b.vy) + 520 * dt);
        let a = Math.atan2(b.vy, b.vx);
        if (b.target && b.target.alive && b.age > 0.1) a = rotateToward(a, Math.atan2(b.target.y - b.y, b.target.x - b.x), 3.6 * dt);
        b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
        b.trailT -= dt;
        if (b.trailT <= 0) { b.trailT = 0.025; this.ps.emit(P_SMOKE, b.x, b.y, { life: 0.5, size: 3, size2: 10, color: '#cfc6e0', alpha: 0.5, vx: rand(-10, 10), vy: rand(-10, 10) }); }
      }
      let nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      for (let iter = 0; iter < 3 && b.alive; iter++) {
        const dx = nx - b.x, dy = ny - b.y;
        let hitT = 1, hitTank = null, hitMine = null;
        const wall = this.world.raycast(b.x, b.y, nx, ny, 0);
        if (wall) hitT = wall.t;
        for (const t of this.tanks) {
          if (!t.alive || t.ghost || t === b.owner || !b.owner.isEnemy(t) || (b.hitIds && b.hitIds.includes(t.id))) continue;
          const tt = segCircleT(b.x, b.y, dx, dy, t.x, t.y, t.r + b.r);
          if (tt >= 0 && tt < hitT) { hitT = tt; hitTank = t; }
        }
        for (const m of this.mines) {
          if (!m.alive || m.owner === b.owner || !b.owner.isEnemy(m.owner)) continue;
          const tt = segCircleT(b.x, b.y, dx, dy, m.x, m.y, 10 + b.r);
          if (tt >= 0 && tt < hitT) { hitT = tt; hitMine = m; hitTank = null; }
        }
        const hx = b.x + dx * hitT, hy = b.y + dy * hitT;
        if (hitTank) { this.bulletHitTank(b, hitTank, hx, hy); if (b.alive) { b.x = hx; b.y = hy; continue; } break; }
        if (hitMine) { b.alive = false; this.detonateMine(hitMine, b.owner); break; }
        if (wall) {
          const canBounce = b.bounces > 0 && (!wall.prop || wall.prop.type === 'tree');
          if (canBounce) {
            b.bounces--;
            const vdot = b.vx * wall.nx + b.vy * wall.ny;
            if (wall.nx === 0 && wall.ny === 0) { b.vx = -b.vx; b.vy = -b.vy; }
            else { b.vx -= 2 * vdot * wall.nx; b.vy -= 2 * vdot * wall.ny; }
            b.x = hx + wall.nx * 1.5; b.y = hy + wall.ny * 1.5;
            const rem = 1 - hitT;
            nx = b.x + b.vx * dt * rem; ny = b.y + b.vy * dt * rem;
            b.rolled = null;
            FX.hit(b.x, b.y, wall.nx, wall.ny, b.color, 0.5);
            Sound.play('ricochet', b.x, b.y, 0.7);
            continue;
          }
          this.bulletHitWall(b, wall, hx, hy);
          break;
        }
        b.x = nx; b.y = ny;
        break;
      }
    }
    // shells can shoot each other down
    for (let i = 0; i < B.length; i++) {
      const a = B[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j];
        if (!b.alive || a.owner === b.owner || !a.owner.isEnemy(b.owner)) continue;
        const rr = a.r + b.r + 3;
        if (dist2(a.x, a.y, b.x, b.y) < rr * rr) {
          a.alive = false; b.alive = false;
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          FX.hit(mx, my, 0, -1, '#ffffff', 0.8);
          FX.ring(mx, my, 4, 26, '#ffffff', 0.25, 2);
          Sound.play('ricochet', mx, my, 0.8);
          break;
        }
      }
    }
  }

  bulletHitTank(b, t, x, y) {
    if (b.pierce > 0) { b.pierce--; (b.hitIds = b.hitIds || []).push(t.id); } else b.alive = false;
    const dealt = t.takeDamage(b.dmg, b.owner, this, b.homing ? 'missile' : 'shell');
    b.owner.stats.hits++;
    const sp = Math.hypot(b.vx, b.vy) || 1;
    t.vx += (b.vx / sp) * 70 / t.cls.mass; t.vy += (b.vy / sp) * 70 / t.cls.mass;
    FX.hit(x, y, -b.vx / sp, -b.vy / sp, b.color);
    Sound.play('hit', x, y);
    if (b.splash) this.splash(b, x, y, t);
    this.hitFeedback(b.owner, t, dealt, b.x, b.y);
    if (dealt > 0) this.onShellHit(b.owner, t, dealt, b);
  }

  hitFeedback(src, t, dealt, fromX, fromY) {
    if (dealt <= 0) return;
    if (src && src.isPlayer) {
      FX.text(t.x + rand(-10, 10), t.y - t.r - 10, String(Math.round(dealt)), this.player.pw.damage > 0 ? '#ff8fc8' : '#ffe066', 16, 0.8);
      Sound.play('hitmark');
      this.hitMarker = 0.16;
      vibrate(12);
    }
    if (t.isPlayer) {
      this.camera.addTrauma(0.25);
      const sx = src ? src.x : fromX, sy = src ? src.y : fromY;
      this.damageInd.push({ a: Math.atan2(sy - t.y, sx - t.x), t: 1 });
      vibrate(35);
    }
  }

  bulletHitWall(b, hit, x, y) {
    b.alive = false;
    if (hit.prop) {
      this.damageProp(hit.prop, b.dmg, b.owner);
      FX.hit(x, y, hit.nx, hit.ny, b.color, 0.6);
    } else {
      FX.wallHit(x, y, hit.nx, hit.ny);
      Sound.play('wall', x, y, 0.65);
      if (hit.tile === T_BRICK) this.world.damageBrick(hit.tx, hit.ty, b.dmg) && this.brickDestroyed(hit.tx, hit.ty);
      FX.decals.push({ type: 'pock', x: x + hit.nx * 4, y: y + hit.ny * 4, r: 5 });
    }
    if (b.splash) this.splash(b, x, y, null);
  }

  splash(b, x, y, exclude) {
    FX.ring(x, y, 6, b.splash, 'rgba(255,200,120,0.8)', 0.3, 3);
    this.ps.emit(P_FLASH, x, y, { size: 18, size2: 40, life: 0.18, color: '#ffb35a' }, 1, true);
    for (const t of this.tanks) {
      if (!t.alive || t.ghost || t === exclude || !b.owner.isEnemy(t)) continue;
      const d = dist(x, y, t.x, t.y);
      if (d > b.splash + t.r) continue;
      const f = 1 - Math.max(0, d - t.r) / b.splash;
      const dealt = t.takeDamage(b.dmg * 0.4 * f, b.owner, this, 'shell');
      this.hitFeedback(b.owner, t, dealt, x, y);
    }
  }

  brickDestroyed(tx, ty) {
    const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
    for (let i = 0; i < FX.n(16); i++) {
      const a = rand(TAU), sp = rand(80, 300);
      this.ps.emit(P_DEBRIS, x + rand(-20, 20), y + rand(-20, 20), { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(100, 300), life: rand(0.8, 1.4), size: rand(3, 6), color: pick([this.theme.brickTop, this.theme.brickSide]), vr: rand(-12, 12), drag: 2 });
    }
    for (let i = 0; i < 5; i++) this.ps.emit(P_DUST, x + rand(-20, 20), y + rand(-20, 20), { life: 1.1, size: 12, size2: 34, color: this.theme.dustColor, alpha: 0.6, vx: rand(-30, 30), vy: rand(-30, 30), drag: 2 });
    FX.decals.push({ type: 'rubble', x, y });
    Sound.play('crate', x, y);
  }

  fireRail(owner, x, y, a, dmg, col = '#7df9ff') {
    const L = 1400;
    const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
    const hit = this.world.raycast(x, y, ex, ey, 0);
    const hx = hit ? hit.x : ex, hy = hit ? hit.y : ey;
    let hitAny = false;
    for (const t of this.tanks) {
      if (!t.alive || t.ghost || t === owner || !owner.isEnemy(t)) continue;
      const r = pointSegDist2(t.x, t.y, x, y, hx, hy);
      if (r.d2 < (t.r + 6) ** 2) {
        const dealt = t.takeDamage(dmg, owner, this, 'rail');
        FX.hit(t.x, t.y, -Math.cos(a), -Math.sin(a), '#7df9ff', 1.2);
        t.vx += Math.cos(a) * 120 / t.cls.mass; t.vy += Math.sin(a) * 120 / t.cls.mass;
        this.hitFeedback(owner, t, dealt, x, y);
        if (dealt > 0) this.onShellHit(owner, t, dealt, null);
        hitAny = true;
      }
    }
    for (const m of this.mines) {
      if (m.alive && m.owner !== owner && owner.isEnemy(m.owner) && pointSegDist2(m.x, m.y, x, y, hx, hy).d2 < 200) this.detonateMine(m, owner);
    }
    if (hitAny) owner.stats.hits++;
    if (hit) {
      if (hit.prop) this.damageProp(hit.prop, dmg, owner);
      else { FX.wallHit(hx, hy, hit.nx, hit.ny); if (hit.tile === T_BRICK && this.world.damageBrick(hit.tx, hit.ty, dmg)) this.brickDestroyed(hit.tx, hit.ty); }
    }
    FX.rail(x, y, hx, hy, col);
  }

  // ---------- mines & explosions ----------
  addMine(owner, x, y) {
    const mine = this.mines.filter((m) => m.alive && m.owner === owner);
    if (mine.length >= 3) { mine[0].alive = false; FX.ring(mine[0].x, mine[0].y, 4, 20, '#999', 0.3, 2); }
    this.mines.push({ owner, x, y, arm: 0.9, alive: true, t: 0, spotted: false, beeped: false, sprite: makeMineSprite(owner.color) });
  }
  updateMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (!m.alive) { this.mines.splice(i, 1); continue; }
      m.t += dt; m.arm -= dt;
      if (m.arm > 0) continue;
      if (!m.beeped) { m.beeped = true; Sound.play('minebeep', m.x, m.y, 0.5); }
      for (const t of this.tanks) {
        if (!t.alive || !m.owner.isEnemy(t)) continue;
        const d = dist(m.x, m.y, t.x, t.y);
        if (d < 150) m.spotted = true;
        if (d < 30 + t.r) { this.detonateMine(m, m.owner); break; }
      }
    }
  }
  detonateMine(m, by) {
    if (!m.alive) return;
    m.alive = false;
    this.explode(m.x, m.y, 95, 58, m.owner, 'mine');
  }
  explode(x, y, radius, dmg, source, kind) {
    FX.explosion(x, y, radius / 80);
    Sound.play('explosion', x, y, 1, radius / 80);
    const p = this.player;
    if (p && p.alive) { const d = dist(x, y, p.x, p.y); if (d < 750) { this.camera.addTrauma(0.55 * (1 - d / 750)); if (d < 300) vibrate(30); } }
    else if (this.attract || (p && !p.alive)) { const d = dist(x, y, this.camera.x, this.camera.y); if (d < 600) this.camera.addTrauma(0.3 * (1 - d / 600)); }
    for (const t of this.tanks) {
      if (!t.alive || t.ghost) continue;
      const d = dist(x, y, t.x, t.y);
      if (d > radius + t.r) continue;
      const f = clamp(1 - Math.max(0, d - t.r) / radius, 0.3, 1);
      let can = !source || source === t || source.isEnemy(t);
      if ((kind === 'mine' || kind === 'strike' || kind === 'boom') && source === t) continue;
      if (can) {
        const dealt = t.takeDamage(dmg * f, source === t ? null : source, this, kind);
        this.hitFeedback(source === t ? null : source, t, dealt, x, y);
      }
      const k = (340 * f) / t.cls.mass;
      const nx = (t.x - x) / (d || 1), ny = (t.y - y) / (d || 1);
      t.vx += nx * k; t.vy += ny * k; t.slideT = Math.max(t.slideT, 0.2);
    }
    for (const pr of this.world.props) {
      if (!pr.alive) continue;
      const d = dist(x, y, pr.x, pr.y);
      if (d > radius + 18) continue;
      if (pr.type === 'barrel') { if (!(pr.fuse > 0)) { pr.fuse = 0.1 + rand(0, 0.14); pr.lastHitBy = source; } }
      else if (pr.type === 'crate') this.damageProp(pr, dmg * 1.5, source);
    }
    const tr = Math.ceil(radius / TILE);
    const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE);
    for (let ty = cy - tr; ty <= cy + tr; ty++) for (let tx = cx - tr; tx <= cx + tr; tx++) {
      if (this.world.tileAt(tx, ty) !== T_BRICK) continue;
      if (dist(x, y, tx * TILE + TILE / 2, ty * TILE + TILE / 2) < radius + 24 && this.world.damageBrick(tx, ty, dmg)) this.brickDestroyed(tx, ty);
    }
    for (const m of this.mines) if (m.alive && dist(x, y, m.x, m.y) < radius * 0.8) { m.alive = false; this.explode(m.x, m.y, 95, 58, m.owner, 'mine'); }
  }

  crateLoot(p) { if (chance(0.42)) this.dropItem(this.rollPowerup(null), p.x, p.y); }
  damageProp(p, dmg, by) {
    if (!p.alive || p.type === 'tree') return;
    p.lastHitBy = by || p.lastHitBy;
    p.hitFlash = 0.1;
    if (p.type === 'barrel') { if (!(p.fuse > 0)) p.fuse = 0.06; return; }
    p.hp -= dmg;
    if (p.hp <= 0) {
      this.world.setPropAlive(p, false);
      p.respawnT = 40;
      FX.crateBreak(p.x, p.y, this.theme);
      Sound.play('crate', p.x, p.y);
      this.crateLoot(p);
    } else Sound.play('wall', p.x, p.y, 0.4);
  }

  updateProps(dt) {
    for (const p of this.world.props) {
      if (p.alive) {
        if (p.hitFlash > 0) p.hitFlash -= dt;
        if (p.fuse > 0) {
          p.fuse -= dt;
          if (chance(0.6)) this.ps.emit(P_FIRE, p.x + rand(-8, 8), p.y + rand(-8, 8), { vy: -40, life: 0.3, size: 8, size2: 2, color: '#ff8a2a' });
          if (p.fuse <= 0) {
            p.fuse = 0;
            this.world.setPropAlive(p, false);
            p.respawnT = 35;
            this.explode(p.x, p.y, 128, 56, p.lastHitBy, 'barrel');
          }
        }
      } else if (p.type !== 'tree') {
        p.respawnT -= dt;
        if (p.respawnT <= 0) {
          let blocked = false;
          for (const t of this.tanks) if (t.alive && dist(t.x, t.y, p.x, p.y) < t.r + 40) { blocked = true; break; }
          if (blocked) { p.respawnT = 2; continue; }
          p.hp = p.maxHp; p.fuse = 0; p.lastHitBy = null;
          this.world.setPropAlive(p, true);
          FX.ring(p.x, p.y, 30, 6, '#ffffff', 0.4, 2);
        }
      }
    }
  }

  // ---------- items ----------
  rollPowerup(exclude) {
    let sum = 0;
    for (const k in POWERUP_WEIGHTS) if (k !== exclude) sum += POWERUP_WEIGHTS[k];
    let r = Math.random() * sum;
    for (const k in POWERUP_WEIGHTS) { if (k === exclude) continue; r -= POWERUP_WEIGHTS[k]; if (r <= 0) return k; }
    return 'repair';
  }
  dropItem(type, x, y) { this.items.push({ type, x, y, active: true, spot: null, t: 0, life: 15 }); }
  updateItems(dt) {
    for (const s of this.itemSpots) {
      if (s.item && s.item.active) continue;
      s.timer -= dt;
      if (s.timer <= 0) {
        const type = this.rollPowerup(s.last);
        s.last = type;
        const it = { type, x: s.x, y: s.y, active: true, spot: s, t: 0, life: Infinity };
        s.item = it;
        this.items.push(it);
        FX.ring(s.x, s.y, 4, 42, POWERUPS[type].color, 0.5, 3);
      }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.life !== Infinity) { it.life -= dt; if (it.life <= 0) { it.active = false; this.items.splice(i, 1); continue; } }
      for (const t of this.tanks) {
        if (!t.alive || !this.canPickup(t, it)) continue;
        if (dist2(t.x, t.y, it.x, it.y) < (t.r + 18) ** 2) {
          this.collect(t, it);
          it.active = false;
          this.items.splice(i, 1);
          if (it.spot) { it.spot.timer = rand(15, 22); it.spot.item = null; }
          if (t.isPlayer) vibrate(20);
          break;
        }
      }
    }
  }
  dropScrap(x, y) { this.scraps.push({ x: x + rand(-8, 8), y: y + rand(-8, 8), life: 14, active: true, t: 0 }); }
  updateScraps(dt) {
    for (let i = this.scraps.length - 1; i >= 0; i--) {
      const s = this.scraps[i];
      s.life -= dt; s.t += dt;
      let taken = false;
      if (s.t > 0.4) {
        for (const t of this.tanks) {
          if (t.alive && t.hp < t.maxHp && dist2(t.x, t.y, s.x, s.y) < (t.r + 16) ** 2) {
            t.hp = Math.min(t.maxHp, t.hp + 22);
            FX.pickup(s.x, s.y, '#3ddc84');
            FX.text(t.x, t.y - 30, '+22', '#3ddc84', 14);
            Sound.play('heal', s.x, s.y, 0.7);
            taken = true;
            break;
          }
        }
      }
      if (taken || s.life <= 0) { s.active = false; this.scraps.splice(i, 1); }
    }
  }
  updateWrecks(dt) {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i];
      w.life -= dt;
      w.smoke -= dt;
      if (w.life > 5 && w.smoke <= 0) { w.smoke = 0.15; FX.damagedSmoke(w.x, w.y, w.life > 8); }
      if (w.life <= 0) this.wrecks.splice(i, 1);
    }
  }

  // ---------- kills & scoring ----------
  frags(t) { return t.stats.kills - (t.stats.suicides || 0); }
  standings() {
    return this.tanks.slice().sort((a, b) => this.frags(b) - this.frags(a) || a.stats.deaths - b.stats.deaths || b.stats.damage - a.stats.damage);
  }

  onTankKilled(v, killer, kind) {
    if (!v.alive) return;
    v.alive = false;
    v.respawnT = this.attract ? 2.5 : 3.2;
    const prevStreak = v.stats.streak;
    v.stats.deaths++; v.stats.streak = 0;
    v.killedBy = killer;
    v.hp = 0;
    FX.tankDeath(v);
    Sound.play('explosion', v.x, v.y, 1.2, 1.4);
    this.wrecks.push({ x: v.x, y: v.y, a: v.angle, sprite: v.sprites.wreckHull, shadow: v.sprites.shadow, life: 11, smoke: 0 });
    if (this.wrecks.length > 14) this.wrecks.shift();
    this.dropScrap(v.x, v.y);
    const p = this.player;
    if (p && p !== v && p.alive) { const d = dist(p.x, p.y, v.x, v.y); if (d < 800) this.camera.addTrauma(0.5 * (1 - d / 800)); }
    if (v.isPlayer) { this.camera.addTrauma(0.7); Sound.play('death'); vibrate([60, 40, 140]); }
    if (killer && killer !== v) {
      const ks = killer.stats;
      ks.kills++; ks.streak++; ks.best = Math.max(ks.best, ks.streak); ks.score += 100;
      this.scoreKill(v, killer);
      killer.multi = killer.multiT > 0 ? killer.multi + 1 : 1;
      killer.multiT = 3.5;
      const assisted = new Set();
      for (const e of v.damageLog) {
        if (e.by !== killer && e.by !== v && this.time - e.t < 8 && e.by.isEnemy(v) && !assisted.has(e.by)) { assisted.add(e.by); e.by.stats.assists++; e.by.stats.score += 50; }
      }
      const revenge = killer.lastKiller === v;
      if (revenge) killer.lastKiller = null;
      v.lastKiller = killer;
      if (!this.firstBlood) { this.firstBlood = true; if (!this.attract) { this.announce('First blood', killer.name, '#ff5a4e', 1.6); Sound.play('announce'); } }
      if (killer.isPlayer) this.playerKillFeedback(killer, v, revenge, prevStreak);
      else if (!this.attract && !this.big && ks.streak === 5) this.announce(`${killer.name} is dominating`, '', killer.color, 1.6);
      if (killer.isBot && chance(0.32)) this.botSay(killer, revenge ? pick(BOT_LINES.revenge) : ks.streak >= 3 && chance(0.5) ? pick(BOT_LINES.streak) : pick(BOT_LINES.kill));
      if (assisted.has(this.player) && !killer.isPlayer) { FX.text(p.x, p.y - 36, 'Assist +50', '#9fd4ff', 13); }
    } else {
      v.stats.suicides = (v.stats.suicides || 0) + 1;
      v.stats.score -= 50;
      this.scoreKill(v, null);
    }
    this.feed.unshift({ killer, victim: v, kind, weapon: killer ? killer.weapon : null, t: 6 });
    if (this.feed.length > 5) this.feed.pop();
    this.checkLead();
    this.checkWin();
  }

  playerKillFeedback(k, v, revenge, prevStreak) {
    Sound.play('kill');
    this.camera.punch = 1;
    const ks = k.stats;
    const multi = ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Rampage'][Math.min(5, k.multi)];
    const streak = { 3: 'Killing spree', 5: 'Dominating', 7: 'Unstoppable', 10: 'Godlike', 15: 'Legendary' }[ks.streak];
    if (multi) { this.announce(multi, '', '#ffd23a', 1.6); Sound.play('announce'); }
    else if (streak) { this.announce(streak, `${ks.streak} kills in a row`, '#ff9a2e', 1.8); Sound.play('announce'); }
    else if (revenge) this.announce('Revenge', `on ${v.name}`, '#ff5a4e', 1.4);
    else if (prevStreak >= 3) this.announce('Shutdown', `ended ${v.name}'s streak`, '#4fb3ff', 1.5);
    else this.announce('Destroyed', v.name, '#ffffff', 1.0);
  }

  checkLead() {
    if (this.mode !== 'ffa' || !this.player || this.attract) return;
    const st = this.standings();
    const top = st[0];
    const sole = st.length < 2 || this.frags(st[0]) > this.frags(st[1]);
    const newLeader = sole ? top : null;
    if (newLeader !== this.leader) {
      if (newLeader === this.player) this.announce('You took the lead', '', '#3ddc84', 1.4);
      else if (this.leader === this.player) this.announce('Lost the lead', '', '#ff5a4e', 1.4);
      this.leader = newLeader;
    }
  }

  checkWin() {
    if (this.state === 'ended') return;
    const lim = this.cfg.scoreLimit;
    let done = false;
    if (this.mode === 'ffa') done = this.tanks.some((t) => this.frags(t) >= lim);
    else done = this.teamScore[0] >= lim || this.teamScore[1] >= lim;
    if (!done) return;
    if (this.attract) {
      this.teamScore = [0, 0];
      for (const t of this.tanks) { t.stats.kills = 0; t.stats.deaths = 0; t.stats.suicides = 0; t.stats.streak = 0; }
      return;
    }
    this.endMatch('score');
  }

  endMatch(reason) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.endT = 0;
    const st = this.standings();
    let win = false, draw = false, title = '';
    if (this.mode === 'ffa') {
      win = st[0] === this.player;
      const place = st.indexOf(this.player) + 1;
      title = win ? 'Victory' : place <= 3 ? `${['', '1st', '2nd', '3rd'][place]} place` : 'Defeat';
    } else {
      draw = this.teamScore[0] === this.teamScore[1];
      win = !draw && this.player && this.teamScore[this.player.team] > this.teamScore[1 - this.player.team];
      title = draw ? 'Draw' : win ? 'Victory' : 'Defeat';
    }
    const mvp = this.big ? st[0] : this.tanks.slice().sort((a, b) => b.stats.score + b.stats.damage * 0.5 - (a.stats.score + a.stats.damage * 0.5))[0];
    this.result = { reason, win, draw, title, standings: st, mvp, teamScore: this.teamScore.slice(), mode: this.mode, map: this.def.name, duration: this.time };
    this.announce(title, reason === 'time' ? "Time's up" : 'Kill limit reached', win ? '#ffd23a' : draw ? '#ffffff' : '#ff5a4e', 3.5);
    Sound.play(win ? 'victory' : 'defeat');
  }

  announce(text, sub = '', color = '#fff', dur = 1.6) {
    this.announcements.push({ text, sub, color, t: dur, max: dur });
    if (this.announcements.length > 3) this.announcements.splice(1, 1);
  }
}

function createGame(cfg) { return cfg.mode === 'survival' ? new SurvivalGame(cfg) : cfg.mode === 'front' ? new FrontlineGame(cfg) : new Game(cfg); }
