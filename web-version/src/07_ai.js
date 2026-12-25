// ============================================================
//  Bot AI — perception, utility decisions, navigation, combat
// ============================================================
const DIFFICULTY = {
  easy:   { id: 'easy',   name: 'Recruit', react: 0.7,  aimErr: 0.17,  lead: 0.15, turret: 3.2, think: 0.45, dodge: 0.08, vision: 0.82, abil: 0.25, fireTol: 0.22, pickup: 0.6,  cover: 0.15, bank: 0,   strafe: 0.4,  playerBias: 0.85 },
  normal: { id: 'normal', name: 'Veteran', react: 0.42, aimErr: 0.09,  lead: 0.55, turret: 4.6, think: 0.3,  dodge: 0.3,  vision: 0.92, abil: 0.6,  fireTol: 0.14, pickup: 0.85, cover: 0.45, bank: 0,   strafe: 0.7,  playerBias: 1 },
  hard:   { id: 'hard',   name: 'Elite',   react: 0.24, aimErr: 0.045, lead: 0.88, turret: 6.5, think: 0.2,  dodge: 0.6,  vision: 1.0,  abil: 0.85, fireTol: 0.09, pickup: 1.0,  cover: 0.75, bank: 0.6, strafe: 0.9,  playerBias: 1 },
  insane: { id: 'insane', name: 'Legend',  react: 0.12, aimErr: 0.018, lead: 1.0,  turret: 9.5, think: 0.13, dodge: 0.88, vision: 1.08, abil: 1.0,  fireTol: 0.06, pickup: 1.1,  cover: 1.0,  bank: 1.0, strafe: 1.0,  playerBias: 1 },
};
const DIFF_ORDER = ['easy', 'normal', 'hard', 'insane'];
function skillAt(level) {
  // level 0..1 interpolates across the four presets
  const f = clamp(level, 0, 1) * 3;
  const i = Math.min(2, Math.floor(f)), k = f - i;
  const a = DIFFICULTY[DIFF_ORDER[i]], b = DIFFICULTY[DIFF_ORDER[i + 1]];
  const out = { id: 'adaptive', name: 'Adaptive' };
  for (const key in a) if (typeof a[key] === 'number') out[key] = lerp(a[key], b[key], k);
  return out;
}

const PERSONALITIES = {
  aggressive: { id: 'aggressive', name: 'Aggressive', aggro: 1.35, caution: 0.65, range: 0.78, greed: 0.85, team: 0.8 },
  tactician:  { id: 'tactician',  name: 'Tactician',  aggro: 1.0,  caution: 1.15, range: 1.0,  greed: 1.0,  team: 1.35 },
  sniper:     { id: 'sniper',     name: 'Sniper',     aggro: 0.9,  caution: 1.1,  range: 1.4,  greed: 0.9,  team: 1.0 },
  scavenger:  { id: 'scavenger',  name: 'Scavenger',  aggro: 0.85, caution: 1.0,  range: 1.0,  greed: 1.55, team: 0.9 },
};
const PERS_IDS = Object.keys(PERSONALITIES);

const BOT_NAMES = ['Ironclad', 'Rustbucket', 'Viper', 'Havoc', 'Bulldozer', 'Sgt. Boom', 'Tread Lightly', 'Kaboom', 'Blitz', 'Rhino', 'Maverick', 'Wolfhound', 'Cobra', 'Nova', 'Scrapper', 'Echo', 'Ghost', 'Titanium', 'Gearhead', 'Shellshock', 'Boomer', 'Turbo', 'Mortar Mike', 'Crankshaft', 'Dozer', 'Pistonhead', 'Warthog', 'Flak Jack'];
const BOT_LINES = {
  kill: ['Gotcha!', 'Boom!', 'Too slow!', 'Scrap metal!', 'Next!', 'Ka-blam!', 'Outplayed.', 'Nice try', "Who's next?", 'Clean hit'],
  death: ['Argh!', 'Lucky shot!', "I'll be back", 'Not again...', 'Ouch!', 'Medic!', 'Rematch!'],
  revenge: ['Payback!', 'Remember me?', 'Revenge!'],
  streak: ['On fire!', 'Unstoppable!', 'Who can stop me?'],
  pickup: { shield: 'Shields up!', speed: 'Nitro!', railgun: 'Charging rail...', homing: 'Locking on!', damage: 'Overcharged!', triple: 'Triple trouble', cloak: 'Now you see me...', rapid: 'Bullet hose!', ricochet: 'Bank shots!' },
};

class BotBrain {
  constructor(tank, game, skill, pers) {
    this.t = tank;
    this.game = game;
    this.skill = skill;
    this.pers = pers;
    this.mem = new Map();
    this.goal = null;
    this.state = 'ROAM';
    this.path = null; this.pathIdx = 0; this.pathGoal = { x: -9999, y: -9999 }; this.pathT = 0; this.pathVer = -1;
    this.thinkT = rand(0, 0.3);
    this.perceiveT = rand(0, 0.12);
    this.target = null;
    this.aimPhase = rand(TAU); this.aimSeed = rand(100);
    this.dodgeT = 0; this.dodgeX = 0; this.dodgeY = 0;
    this.strafeDir = chance(0.5) ? 1 : -1; this.strafeT = rand(0.8, 2);
    this.stuckCheck = 0.6; this.lastX = 0; this.lastY = 0; this.stuckCount = 0; this.unstickT = 0; this.unstickDir = 0;
    this.coverPt = null; this.coverUntil = 0; this.coverMode = false;
    this.investigate = null;
    this.retreatPt = null; this.roamPt = null;
    this.bank = null; this.bankCheck = 0;
    this.lastAttacker = null; this.lastAttackT = -99;
    this.abilCheck = 0;
    this.dangerIdx = [];
    this.danger = null;
    this.barrelPlan = null;
    this.aimTarget = null;
  }

  reset() {
    this.mem.clear(); this.goal = null; this.path = null; this.target = null; this.retreatPt = null;
    this.roamPt = null; this.investigate = null; this.coverPt = null; this.bank = null; this.dodgeT = 0; this.unstickT = 0;
    this.lastX = this.t.x; this.lastY = this.t.y;
    this.thinkT = rand(0.05, 0.25);
  }

  visionRange() { return 860 * this.skill.vision * (this.t.cls.sight || 1); }
  avoidLava() { return true; }

  update(dt) {
    if (!this.t.alive) return;
    this.perceiveT -= dt;
    if (this.perceiveT <= 0) { this.perceiveT = 0.1 + rand(0, 0.05); this.perceive(); }
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = this.skill.think * rand(0.8, 1.2); this.decide(); }
    this.act(dt);
  }

  // ---------------- perception ----------------
  perceive() {
    const t = this.t, g = this.game, now = g.time;
    const vis = this.visionRange();
    for (const o of g.tanks) {
      if (o === t || !t.isEnemy(o) || o.ghost) continue;
      if (!o.alive) { this.mem.delete(o.id); continue; }
      const d = dist(t.x, t.y, o.x, o.y);
      let see = d < vis && g.canSee(t, o, d) && g.world.los(t.x, t.y, o.x, o.y);
      let m = this.mem.get(o.id);
      if (see) {
        if (!m) { m = { tank: o, firstSeen: now, visible: false, seen: now, x: o.x, y: o.y, vx: 0, vy: 0 }; this.mem.set(o.id, m); }
        if (!m.visible) m.firstSeen = now;
        m.x = o.x; m.y = o.y; m.vx = o.vx; m.vy = o.vy; m.seen = now; m.visible = true; m.radio = false;
        if (g.isTeam) g.radio(t.team, o, now);
      } else if (m) {
        m.visible = false;
        if (now - m.seen > 7) this.mem.delete(o.id);
      }
    }
    if (g.isTeam) {
      for (const [id, info] of g.teamIntel[t.team]) {
        if (!info.tank.alive || now - info.t > 2.5) continue;
        let m = this.mem.get(id);
        if (!m) { m = { tank: info.tank, firstSeen: now, visible: false, seen: info.t - 0.3, x: info.x, y: info.y, vx: 0, vy: 0, radio: true }; this.mem.set(id, m); }
        else if (!m.visible && info.t > m.seen) { m.x = info.x; m.y = info.y; m.seen = info.t; m.radio = true; }
      }
    }
    if (this.dodgeT <= 0 && this.skill.dodge > 0) this.scanThreats();
  }

  scanThreats() {
    const t = this.t, g = this.game;
    let best = null, bestT = 1;
    for (const b of g.bullets) {
      if (!b.alive || b.owner === t || !b.owner.isEnemy(t)) continue;
      const rx = t.x - b.x, ry = t.y - b.y;
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 < 1) continue;
      const tc = (rx * b.vx + ry * b.vy) / v2;
      if (tc < 0 || tc > 0.7) continue;
      const cx = b.x + b.vx * tc - t.x, cy = b.y + b.vy * tc - t.y;
      if (cx * cx + cy * cy > (t.r + b.r + 10) ** 2) continue;
      if (tc < bestT) { bestT = tc; best = { b, cx, cy }; }
    }
    if (!best) return;
    const b = best.b;
    if (!b.rolled) b.rolled = [];
    if (b.rolled.includes(t.id)) return;
    b.rolled.push(t.id);
    if (!chance(this.skill.dodge)) return;
    const vl = Math.hypot(b.vx, b.vy);
    let px = -b.vy / vl, py = b.vx / vl;
    if (px * best.cx + py * best.cy > 0) { px = -px; py = -py; }
    if (!g.world.walkLine(t.x, t.y, t.x + px * 60, t.y + py * 60, t.r * 0.8)) { px = -px; py = -py; }
    this.dodgeX = px; this.dodgeY = py; this.dodgeT = 0.3;
    if (t.cls.ability === 'dash' && t.abilityT <= 0 && bestT < 0.4 && chance(this.skill.abil * 0.7)) {
      t.input.mx = px; t.input.my = py; t.input.ability = true;
    }
  }

  hear(src, x, y) {
    const m = this.mem.get(src.id);
    if (m && m.visible) return;
    if (!this.investigate || this.game.time - this.investigate.t > 2) this.investigate = { x: x + rand(-50, 50), y: y + rand(-50, 50), t: this.game.time };
    if (m && !m.visible) { m.x = x; m.y = y; m.seen = Math.max(m.seen, this.game.time - 1.5); }
  }

  onDamaged(src) {
    if (!src || src === this.t || !src.alive) return;
    const now = this.game.time;
    this.lastAttacker = src; this.lastAttackT = now;
    let m = this.mem.get(src.id);
    if (!m) { m = { tank: src, firstSeen: now - this.skill.react * 0.4, visible: false, seen: now, x: src.x, y: src.y, vx: 0, vy: 0 }; this.mem.set(src.id, m); }
    if (!m.visible) { m.x = src.x + rand(-50, 50); m.y = src.y + rand(-50, 50); m.seen = now; }
    this.thinkT = Math.min(this.thinkT, 0.06);
  }
  onPickup(type) {
    const line = BOT_LINES.pickup[type];
    if (line && chance(0.22)) this.game.botSay(this.t, line);
  }
  onTeleport() {
    if (this.path && this.path[this.pathIdx] && this.path[this.pathIdx].tp) this.pathIdx++;
    else this.path = null;
  }

  // ---------------- decisions ----------------
  itemValue(type) {
    const t = this.t, hpR = t.hp / t.maxHp;
    if (t.cls.lob && POWERUPS[type] && POWERUPS[type].weapon && type !== 'triple') return 0;
    switch (type) {
      case 'repair': return hpR > 0.95 ? 0 : (1 - hpR) * 2.4 + 0.1;
      case 'scrap': return hpR > 0.97 ? 0 : (1 - hpR) * 1.4;
      case 'shield': return t.shield > 20 ? 0.15 : 0.95 + (1 - hpR) * 0.4;
      case 'speed': return t.pw.speed > 2 ? 0.1 : 0.55;
      case 'rapid': return t.pw.rapid > 2 ? 0.15 : 0.9;
      case 'damage': return t.pw.damage > 2 ? 0.15 : 1.0;
      case 'cloak': return t.pw.cloak > 2 ? 0.1 : 0.65;
      default: return t.weapon ? 0.3 : 1.0;
    }
  }

  decide() {
    const t = this.t, g = this.game, now = g.time;
    const hpR = t.hp / t.maxHp;
    const opts = [];
    let bestM = null, bestS = 0, threats = 0;
    for (const m of this.mem.values()) {
      const o = m.tank;
      if (!o.alive) continue;
      const age = now - m.seen;
      if (age > 5) continue;
      const d = dist(t.x, t.y, m.x, m.y);
      if (m.visible && d < 700) threats++;
      let s = 100 * this.pers.aggro;
      s *= m.visible ? 1 : clamp(0.65 - age * 0.1, 0.15, 0.6);
      s *= clamp(1.25 - d / 1200, 0.25, 1.15);
      s *= 1 + (1 - o.hp / o.maxHp) * 0.7;
      if (o === this.lastAttacker && now - this.lastAttackT < 4) s *= 1.45;
      if (o === this.target) s *= 1.2;
      if (o.isPlayer) s *= this.skill.playerBias;
      if (g.isTeam) s *= 1 + 0.22 * g.focusCount(t.team, o, t);
      if (hpR < 0.3) s *= 0.6;
      if (g.targetBias) s *= g.targetBias(t, o);
      if (s > bestS) { bestS = s; bestM = m; }
    }
    if (bestM) opts.push({ type: 'attack', score: bestS, mem: bestM });

    const consider = (it, type) => {
      const v = this.itemValue(type);
      if (v <= 0.05) return;
      const d = dist(t.x, t.y, it.x, it.y);
      if (d > 1500) return;
      let s = 85 * this.pers.greed * this.skill.pickup * v * clamp(1.3 - d / 1100, 0.15, 1.3);
      for (const m of this.mem.values()) { if (m.visible && dist(m.x, m.y, it.x, it.y) < d * 0.7) { s *= 0.6; break; } }
      opts.push({ type: 'item', score: s, item: it, x: it.x, y: it.y });
    };
    for (const it of g.items) if (it.active) consider(it, it.type);
    for (const sc of g.scraps) consider(sc, 'scrap');

    if (hpR < 0.38 * this.pers.caution && threats > 0) {
      opts.push({ type: 'retreat', score: 130 * this.pers.caution * (1 - hpR) + threats * 10 });
    }
    if (this.investigate && now - this.investigate.t < 6) opts.push({ type: 'investigate', score: 38, x: this.investigate.x, y: this.investigate.y });
    if (g.isTeam) {
      const c = g.teamCentroid(t.team, t);
      if (c && dist(t.x, t.y, c.x, c.y) > 650) opts.push({ type: 'regroup', score: 30 * this.pers.team, x: c.x, y: c.y });
    }
    if (g.zoneGoal) g.zoneGoal(this, opts, bestM);
    opts.push({ type: 'roam', score: 18 });

    let best = null, bestEff = -1;
    for (const o of opts) {
      let s = o.score;
      if (this.goal && o.type === this.goal.type && (o.type !== 'item' || o.item === this.goal.item)) s *= 1.18;
      if (s > bestEff) { bestEff = s; best = o; }
    }
    this.setGoal(best);
  }

  setGoal(o) {
    const g = this.game;
    const changed = !this.goal || this.goal.type !== o.type;
    this.goal = o;
    this.state = { attack: 'ATTACK', item: 'COLLECT', retreat: 'RETREAT', investigate: 'INVESTIGATE', regroup: 'REGROUP', roam: 'ROAM', zone: 'SECTOR', support: 'SUPPORT' }[o.type];
    if (o.type === 'attack') { if (this.target !== o.mem.tank) { this.target = o.mem.tank; } }
    else this.target = null;
    if (o.type === 'retreat' && (changed || !this.retreatPt)) this.retreatPt = this.pickRetreatPoint();
    if (o.type === 'roam' && (!this.roamPt || dist(this.t.x, this.t.y, this.roamPt.x, this.roamPt.y) < 80)) this.roamPt = this.pickRoamPoint();
    if (o.type === 'investigate' && dist(this.t.x, this.t.y, o.x, o.y) < 80) this.investigate = null;
    g.noteTarget(this.t, this.target);
  }

  pickRoamPoint() {
    const g = this.game, t = this.t;
    const cands = [];
    g.itemSpots.forEach((s) => cands.push({ x: s.x, y: s.y, w: s.item && s.item.active ? 3 : 1.5 }));
    for (let i = 0; i < 4; i++) { const p = g.world.randomOpenPoint(); cands.push({ x: p.x, y: p.y, w: 1 }); }
    cands.push({ x: g.world.pxW / 2, y: g.world.pxH / 2, w: 1.2 });
    const valid = cands.filter((c) => dist(c.x, c.y, t.x, t.y) > 300);
    const list = valid.length ? valid : cands;
    let sum = 0; list.forEach((c) => (sum += c.w));
    let r = Math.random() * sum;
    for (const c of list) { r -= c.w; if (r <= 0) return c; }
    return list[0];
  }

  pickRetreatPoint() {
    const g = this.game, t = this.t;
    const threats = [];
    for (const m of this.mem.values()) if (m.visible || g.time - m.seen < 2) threats.push(m);
    const cands = [];
    for (const s of g.itemSpots) if (s.item && s.item.active && (s.item.type === 'repair' || s.item.type === 'shield')) cands.push({ x: s.x, y: s.y, bonus: 450 });
    for (const sc of g.scraps) cands.push({ x: sc.x, y: sc.y, bonus: 250 });
    if (g.isTeam) {
      for (const a of g.tanks) if (a !== t && a.alive && a.team === t.team) cands.push({ x: a.x, y: a.y, bonus: 220 });
      for (const sp of g.teamSpawns(t.team)) cands.push({ x: sp.x, y: sp.y, bonus: 120 });
    }
    for (let i = 0; i < 6; i++) { const p = g.world.randomOpenPoint(); cands.push({ x: p.x, y: p.y, bonus: 0 }); }
    let best = null, bs = -1e9;
    for (const c of cands) {
      let md = 2000;
      for (const m of threats) md = Math.min(md, dist(c.x, c.y, m.x, m.y));
      let s = md + c.bonus - dist(t.x, t.y, c.x, c.y) * 0.6;
      if (threats[0] && !g.world.los(threats[0].x, threats[0].y, c.x, c.y)) s += 200;
      if (s > bs) { bs = s; best = c; }
    }
    return best || g.world.randomOpenPoint();
  }

  preferredRange() {
    const t = this.t;
    let r = ({ scout: 280, striker: 370, titan: 330, guardian: 380, sapper: 310, longbow: 740, howitzer: 640 }[t.clsId] || 340) * this.pers.range;
    if (t.weapon === 'railgun') r = 600;
    else if (t.weapon === 'triple') r = Math.min(r, 270);
    else if (t.weapon === 'homing') r = Math.max(r, 420);
    return clamp(r, 180, t.cls.reach ? 820 : 650);
  }

  // ---------------- navigation ----------------
  dangerGrid() {
    const g = this.game, w = g.world, t = this.t;
    if (!this.danger) this.danger = new Float32Array(w.w * w.h);
    for (const i of this.dangerIdx) this.danger[i] = 0;
    this.dangerIdx.length = 0;
    for (const mn of g.mines) {
      if (!mn.alive || mn.owner === t || !mn.owner.isEnemy(t)) continue;
      if (dist(mn.x, mn.y, t.x, t.y) > 600 && !mn.spotted) continue;
      const cx = Math.floor(mn.x / TILE), cy = Math.floor(mn.y / TILE);
      for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
        if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
        const i = y * w.w + x;
        this.danger[i] += x === cx && y === cy ? 12 : 5;
        this.dangerIdx.push(i);
      }
    }
    return this.danger;
  }

  moveTo(x, y, dt, arriveR = 24) {
    const t = this.t, w = this.game.world;
    const d = dist(t.x, t.y, x, y);
    if (d < arriveR) { this.path = null; return [0, 0]; }
    if (d < 230 && w.walkLine(t.x, t.y, x, y, t.r * 0.9)) { this.path = null; return [(x - t.x) / d, (y - t.y) / d]; }
    this.pathT -= dt;
    const moved = dist2(x, y, this.pathGoal.x, this.pathGoal.y) > 70 * 70;
    if (!this.path || moved || this.pathT <= 0 || this.pathVer !== w.version) {
      this.path = w.findPath(t.x, t.y, x, y, { avoidLava: true, danger: this.dangerGrid() });
      this.pathIdx = 0; this.pathGoal.x = x; this.pathGoal.y = y;
      this.pathT = 1.1 + rand(0, 0.6); this.pathVer = w.version;
      if (!this.path) return [(x - t.x) / d, (y - t.y) / d];
    }
    return this.followPath();
  }

  followPath() {
    const t = this.t, w = this.game.world, p = this.path;
    while (this.pathIdx < p.length) {
      const n = p[this.pathIdx];
      if (dist(t.x, t.y, n.x, n.y) < (n.tp ? 12 : 26)) { if (n.tp) break; this.pathIdx++; continue; }
      break;
    }
    if (this.pathIdx >= p.length) { this.path = null; return [0, 0]; }
    let look = 0;
    while (look < 3 && this.pathIdx + 1 < p.length && !p[this.pathIdx].tp) {
      const nn = p[this.pathIdx + 1];
      if (w.walkLine(t.x, t.y, nn.x, nn.y, t.r * 0.95)) { this.pathIdx++; look++; } else break;
    }
    const n = p[this.pathIdx];
    const dx = n.x - t.x, dy = n.y - t.y, dd = Math.hypot(dx, dy) || 1;
    return [dx / dd, dy / dd];
  }

  findCover(threat) {
    const t = this.t, w = this.game.world;
    const cx = Math.floor(t.x / TILE), cy = Math.floor(t.y / TILE);
    let best = null, bs = -1e9;
    for (let y = cy - 4; y <= cy + 4; y++) {
      for (let x = cx - 4; x <= cx + 4; x++) {
        if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) continue;
        const i = y * w.w + x;
        if (!w.walkable(i) || w.tiles[i] === T_LAVA || w.tiles[i] === T_TELE) continue;
        const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2;
        const dt = dist(threat.x, threat.y, px, py);
        if (dt < 180) continue;
        if (w.los(threat.x, threat.y, px, py)) continue;
        const s = -dist(t.x, t.y, px, py) - (dt < 260 ? 150 : 0) + w.extraCost[i] * 40;
        if (s > bs) { bs = s; best = { x: px, y: py }; }
      }
    }
    return best;
  }

  // ---------------- per-frame behaviour ----------------
  act(dt) {
    const t = this.t, g = this.game, inp = t.input;
    const shoot = this.pickShootTarget();
    let mv = [0, 0];
    const goal = this.goal;
    if (this.unstickT > 0) {
      this.unstickT -= dt;
      mv = [Math.cos(this.unstickDir), Math.sin(this.unstickDir)];
    } else if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      mv = [this.dodgeX, this.dodgeY];
    } else if (goal) {
      switch (goal.type) {
        case 'attack': mv = this.combatMove(goal.mem, dt); break;
        case 'item':
          if (!goal.item.active) { this.thinkT = 0; mv = [0, 0]; }
          else mv = this.moveTo(goal.x, goal.y, dt, 8);
          break;
        case 'investigate': mv = this.moveTo(goal.x, goal.y, dt, 60); if (mv[0] === 0 && mv[1] === 0) { this.investigate = null; this.thinkT = 0; } break;
        case 'zone': mv = goal.hold ? this.moveTo(goal.x, goal.y, dt, 70) : this.zoneMove(goal, dt); break;
        case 'support': mv = g.supportMove(this, goal, dt); break;
        case 'regroup': mv = this.moveTo(goal.x, goal.y, dt, 140); break;
        case 'retreat':
          if (!this.retreatPt) this.retreatPt = this.pickRetreatPoint();
          mv = this.moveTo(this.retreatPt.x, this.retreatPt.y, dt, 40);
          if (mv[0] === 0 && mv[1] === 0) this.retreatPt = this.pickRetreatPoint();
          break;
        default:
          if (!this.roamPt || dist(t.x, t.y, this.roamPt.x, this.roamPt.y) < 70) this.roamPt = this.pickRoamPoint();
          mv = this.moveTo(this.roamPt.x, this.roamPt.y, dt, 50);
      }
    }
    let mvx = mv[0], mvy = mv[1];
    // separation from other tanks
    for (const o of g.tanks) {
      if (o === t || !o.alive) continue;
      const dx = t.x - o.x, dy = t.y - o.y;
      const rr = t.r + o.r + 20;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 1) { const d = Math.sqrt(d2), f = (rr - d) / rr; mvx += (dx / d) * f * 1.3; mvy += (dy / d) * f * 1.3; }
    }
    // step out from under incoming lobbed shells
    if (g.lobs) for (const L of g.lobs) {
      if (L.team === t.team || L.smoke || (t.id * 31 + L.id * 17) % 100 > this.skill.dodge * 100) continue;
      const dx = t.x - L.x1, dy = t.y - L.y1, d = Math.hypot(dx, dy) || 1; if (d < L.r + t.r) { mvx += (dx / d) * 1.6; mvy += (dy / d) * 1.6; }
    }
    // avoid spotted enemy mines
    for (const mn of g.mines) {
      if (!mn.alive || mn.owner === t || !mn.owner.isEnemy(t)) continue;
      const dx = t.x - mn.x, dy = t.y - mn.y, d = Math.hypot(dx, dy);
      if (d < 110 && (d < 150 || mn.spotted)) { const f = (110 - d) / 110; mvx += (dx / (d || 1)) * f * 2; mvy += (dy / (d || 1)) * f * 2; }
    }
    const mag = Math.hypot(mvx, mvy);
    if (mag > 1) { mvx /= mag; mvy /= mag; }
    inp.mx = mvx; inp.my = mvy;
    this.checkStuck(dt, Math.min(1, mag));
    this.aimAndFire(shoot, dt);
    this.useAbilities(shoot, dt);
  }

  // head for the assigned sector, then keep moving inside it instead of parking
  zoneMove(goal, dt) {
    const t = this.t, z = goal.zone;
    if (!this.zonePt || this.zonePt.z !== z || dist(t.x, t.y, this.zonePt.x, this.zonePt.y) < 46 || (this.zonePtT -= dt) <= 0) {
      const w = this.game.world; this.zonePtT = rand(3.5, 6);
      for (let k = 0; k < 8; k++) { const a = rand(TAU), r = Math.sqrt(Math.random()) * z.r * 0.72, x = z.x + Math.cos(a) * r, y = z.y + Math.sin(a) * r; if (w.walkable(w.indexAt(x, y))) { this.zonePt = { x, y, z }; break; } }
      if (!this.zonePt || this.zonePt.z !== z) this.zonePt = { x: z.x, y: z.y, z };
    }
    const mv = this.moveTo(this.zonePt.x, this.zonePt.y, dt, 30), inside = dist(t.x, t.y, z.x, z.y) < z.r * 0.8;
    return inside ? [mv[0] * 0.7, mv[1] * 0.7] : mv;
  }

  combatMove(m, dt) {
    const t = this.t, g = this.game, w = g.world, now = g.time;
    if (!m.tank.alive) { this.thinkT = 0; return [0, 0]; }
    const d = dist(t.x, t.y, m.x, m.y);
    if (!m.visible && !t.cls.lob) {
      if (d < 70) { m.seen -= 3; this.thinkT = 0; return [0, 0]; }
      return this.moveTo(m.x, m.y, dt, 50);
    }
    const hpR = t.hp / t.maxHp;
    const wantCover = this.skill.cover > 0 && (hpR < 0.45 || (t.fireT > 0.45 && t.clsId === 'titan'));
    if (wantCover) {
      if (now > this.coverUntil) {
        this.coverMode = chance(this.skill.cover);
        this.coverPt = this.coverMode ? this.findCover(m) : null;
        this.coverUntil = now + 1.4;
      }
      if (this.coverMode && this.coverPt) {
        const r = this.moveTo(this.coverPt.x, this.coverPt.y, dt, 16);
        this.state = 'COVER';
        return r;
      }
    }
    this.state = 'ATTACK';
    const pref = this.preferredRange();
    if (d > pref + 130) return this.moveTo(m.x, m.y, dt, pref);
    const ux = (m.x - t.x) / (d || 1), uy = (m.y - t.y) / (d || 1);
    let mvx = 0, mvy = 0;
    if (d < pref - 110) { mvx = -ux * 0.9; mvy = -uy * 0.9; }
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeDir *= -1; this.strafeT = rand(0.9, 2.4); }
    let sx = -uy * this.strafeDir, sy = ux * this.strafeDir;
    if (!w.walkLine(t.x, t.y, t.x + sx * 70, t.y + sy * 70, t.r * 0.9)) {
      this.strafeDir *= -1; sx = -sx; sy = -sy; this.strafeT = rand(0.8, 1.8);
    }
    mvx += sx * this.skill.strafe; mvy += sy * this.skill.strafe;
    return [mvx, mvy];
  }

  checkStuck(dt, wantMag) {
    const t = this.t;
    this.stuckCheck -= dt;
    if (this.stuckCheck > 0) return;
    this.stuckCheck = 0.55;
    const moved = dist(t.x, t.y, this.lastX, this.lastY);
    this.lastX = t.x; this.lastY = t.y;
    if (wantMag > 0.45 && moved < 12 && this.unstickT <= 0 && this.dodgeT <= 0 && this.game.state === 'playing') {
      if (++this.stuckCount >= 2) {
        this.unstickT = 0.45 + rand(0, 0.3);
        this.unstickDir = t.angle + Math.PI + rand(-0.9, 0.9);
        this.path = null; this.stuckCount = 0;
        this.strafeDir *= -1;
      }
    } else this.stuckCount = 0;
  }

  pickShootTarget() {
    const t = this.t;
    let best = null, bs = -1e9;
    for (const m of this.mem.values()) {
      if (!m.visible || !m.tank.alive) continue;
      const d = dist(t.x, t.y, m.x, m.y);
      if (d > (t.cls.reach || 950)) continue;
      const s = 1000 - d + (m.tank === this.target ? 320 : 0) + (1 - m.tank.hp / m.tank.maxHp) * 220;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }

  // exploit explosive barrels next to visible enemies
  findBarrelShot() {
    if (this.skill.bank <= 0) return null;
    const t = this.t, g = this.game, w = g.world;
    for (const p of w.props) {
      if (!p.alive || p.type !== 'barrel') continue;
      const db = dist(t.x, t.y, p.x, p.y);
      if (db > 720 || db < 170) continue;
      let victim = false;
      for (const m of this.mem.values()) {
        if (m.visible && m.tank.alive && dist(m.x, m.y, p.x, p.y) < 95) { victim = true; break; }
      }
      if (!victim) continue;
      const hit = w.raycast(t.x, t.y, p.x, p.y, 0);
      if (hit && hit.prop === p) return p;
    }
    return null;
  }

  // ricochet bank-shot search: simulate bouncing rays toward a hidden target
  findBankShot(m) {
    const t = this.t, w = this.game.world;
    let bestA = null;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU + rand(-0.03, 0.03);
      let x = t.x, y = t.y, dx = Math.cos(a), dy = Math.sin(a), left = 950;
      for (let b = 0; b <= 2 && left > 0; b++) {
        const ex = x + dx * left, ey = y + dy * left;
        const hit = w.raycast(x, y, ex, ey, 0);
        const sx = hit ? hit.x : ex, sy = hit ? hit.y : ey;
        if (b > 0) {
          const r = pointSegDist2(m.x, m.y, x, y, sx, sy);
          if (r.d2 < (m.tank.r + 4) ** 2) { bestA = a; break; }
        }
        if (!hit || hit.prop) break;
        const seg = Math.hypot(sx - x, sy - y);
        left -= seg;
        if (hit.nx !== 0) dx = -dx;
        if (hit.ny !== 0) dy = -dy;
        x = sx + hit.nx * 1.5; y = sy + hit.ny * 1.5;
      }
      if (bestA !== null) break;
    }
    return bestA;
  }

  aimAndFire(m, dt) {
    const t = this.t, inp = t.input, g = this.game, w = g.world, now = g.time;
    this.aimPhase += dt * (0.9 + this.skill.aimErr * 6);
    this.aimTarget = null;
    if (t.cls.lob && g.lobPoint) {
      inp.fire = false; if (t.fireT < 0.4) { this.lobT = (this.lobT || 0) - dt; if (this.lobT <= 0) { this.lobT = 0.2; this.lobQ = g.lobPoint(t, this.skill); } } else this.lobQ = null;
      const q = this.lobQ; if (q) { this.aimTarget = q.o; inp.aim = Math.atan2(q.y - t.y, q.x - t.x); if (Math.abs(angDiff(t.turret, inp.aim)) < 0.12) { t.lobAim = q; inp.fire = true; } } else if (Math.hypot(inp.mx, inp.my) > 0.2) inp.aim = Math.atan2(inp.my, inp.mx);
      return;
    }
    // opportunistic barrel detonation
    const barrel = this.findBarrelShot();
    if (barrel) {
      const a = Math.atan2(barrel.y - t.y, barrel.x - t.x);
      inp.aim = a;
      inp.fire = Math.abs(angDiff(t.turret, a)) < 0.06;
      this.aimTarget = barrel;
      this.state = 'BARREL';
      return;
    }
    if (!m) {
      inp.fire = false;
      // ricochet bank shots at a recently seen hidden enemy
      if (t.weapon === 'ricochet' && this.skill.bank > 0 && this.target) {
        const tm = this.mem.get(this.target.id);
        if (tm && now - tm.seen < 2.5 && dist(t.x, t.y, tm.x, tm.y) < 750) {
          this.bankCheck -= dt;
          if (this.bankCheck <= 0) { this.bankCheck = 0.45; this.bank = chance(this.skill.bank) ? this.findBankShot(tm) : null; }
          if (this.bank !== null) {
            inp.aim = this.bank;
            inp.fire = Math.abs(angDiff(t.turret, this.bank)) < 0.05;
            this.state = 'BANK SHOT';
            return;
          }
        }
      }
      if (this.goal && this.goal.type === 'attack') inp.aim = Math.atan2(this.goal.mem.y - t.y, this.goal.mem.x - t.x);
      else if (Math.hypot(inp.mx, inp.my) > 0.2) inp.aim = Math.atan2(inp.my, inp.mx);
      return;
    }
    const o = m.tank;
    this.aimTarget = o;
    const rail = t.weapon === 'railgun';
    const mz = t.muzzle();
    let ax = o.x, ay = o.y;
    if (!rail) {
      const bs = t.weapon === 'homing' ? t.cls.bulletSpeed * 0.8 : t.cls.bulletSpeed;
      const tt = interceptTime(o.x - mz.x, o.y - mz.y, o.vx, o.vy, bs);
      if (tt > 0) { ax = o.x + o.vx * tt * this.skill.lead; ay = o.y + o.vy * tt * this.skill.lead; }
    }
    const d = dist(t.x, t.y, ax, ay);
    const wobble = Math.sin(this.aimPhase) * 0.7 + Math.sin(this.aimPhase * 2.3 + this.aimSeed) * 0.5;
    const err = this.skill.aimErr * (0.6 + Math.min(1, Math.hypot(o.vx, o.vy) / 200)) * wobble;
    const aim = Math.atan2(ay - t.y, ax - t.x) + err;
    inp.aim = aim;
    const reacted = now - m.firstSeen >= this.skill.react;
    const aligned = Math.abs(angDiff(t.turret, aim)) < this.skill.fireTol * (d < 220 ? 2.2 : 1) + 0.02;
    const inRange = d < (rail ? 1300 : t.cls.reach ? t.cls.reach * 0.96 : 920);
    let clear = true;
    if (aligned && inRange) {
      const L = Math.min(d, t.cls.reach || 900);
      const hit = w.raycast(mz.x, mz.y, mz.x + Math.cos(t.turret) * L, mz.y + Math.sin(t.turret) * L, 0);
      if (hit) {
        clear = false;
        if (hit.prop && hit.prop.type === 'barrel' && dist(hit.prop.x, hit.prop.y, o.x, o.y) < 110 && dist(hit.prop.x, hit.prop.y, t.x, t.y) > 150) clear = true;
        else if (hit.prop && hit.prop.type === 'crate') clear = this.pers.aggro > 1 || chance(0.3);
        else if (hit.tile === T_BRICK && this.pers.aggro > 1) clear = true;
      }
    }
    inp.fire = reacted && aligned && inRange && clear;
  }

  useAbilities(m, dt) {
    const t = this.t, inp = t.input, g = this.game;
    if (t.abilityT > 0 || this.skill.abil <= 0) return;
    this.abilCheck -= dt;
    if (this.abilCheck > 0) return;
    this.abilCheck = 0.3;
    if (!chance(this.skill.abil)) return;
    const hpR = t.hp / t.maxHp;
    const ab = t.cls.ability;
    if (g.botAbility && g.botAbility(this, m)) { inp.ability = true; return; }
    if (ab === 'barrage') {
      if (m && m.visible && dist(t.x, t.y, m.x, m.y) < 470 && Math.abs(angDiff(t.turret, inp.aim)) < 0.14) inp.ability = true;
    } else if (ab === 'dash') {
      if (this.goal && this.goal.type === 'retreat' && hpR < 0.4 && (inp.mx || inp.my)) inp.ability = true;
      else if (m && m.visible && m.tank.hp / m.tank.maxHp < 0.3 && dist(t.x, t.y, m.x, m.y) > 380) {
        const a = Math.atan2(m.y - t.y, m.x - t.x);
        if (g.world.walkLine(t.x, t.y, t.x + Math.cos(a) * 180, t.y + Math.sin(a) * 180, t.r)) { inp.mx = Math.cos(a); inp.my = Math.sin(a); inp.ability = true; }
      } else if (this.goal && this.goal.type === 'item' && dist(t.x, t.y, this.goal.x, this.goal.y) > 260 && this.path === null) inp.ability = true;
    } else if (ab === 'mine') {
      if (m && m.visible && dist(t.x, t.y, m.x, m.y) < 320) inp.ability = true;
      else if (!m && this.goal && this.goal.type === 'item' && dist(t.x, t.y, this.goal.x, this.goal.y) < 90 && chance(0.4)) inp.ability = true;
    }
  }
}
