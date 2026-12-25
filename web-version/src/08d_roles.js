// ============================================================
//  Frontline roles: seven tanks, each with one trait and one tool nobody else has
// ============================================================
const roleTank = (id, name, o) => (CLASSES[id] = Object.assign({ id, name, accel: 8, turn: 4.4, radius: 20, bulletR: 4.5, mass: 1, splash: 0, shake: 0.08, sound: 'shoot_striker' }, o));
roleTank('guardian', 'Guardian', { hp: 120, speed: 192, fireCd: 0.5, dmg: 12, bulletSpeed: 760, ability: 'shieldwave', abilityName: 'Shield wave', abilityCd: 14, stats: [3.5, 3.5, 1.8], desc: 'Repairs the most damaged ally nearby while you drive and shoot. It cannot repair itself.' });
roleTank('sapper', 'Sapper', { hp: 135, speed: 180, accel: 7, turn: 4, radius: 21, fireCd: 0.56, dmg: 21, bulletSpeed: 720, bulletR: 5, mass: 1.2, ability: 'turret', abilityName: 'Gun turret', abilityCd: 16, stats: [3.8, 3, 3], desc: 'Builds a gun turret that guards ground after you move on.' });
roleTank('longbow', 'Longbow', { hp: 85, speed: 165, accel: 7, turn: 3.4, radius: 19, fireCd: 1.25, dmg: 46, bulletSpeed: 1250, bulletLife: 1, bulletR: 4, reach: 1180, sight: 1.3, turretK: 0.4, recoil: 12, kick: 40, flash: 1.3, sound: 'shoot_titan', shake: 0.14, ability: 'lance', abilityName: 'Lance shot', abilityCd: 9, stats: [2, 2.6, 4.5], desc: 'Hits hard from far beyond normal range. Slow to turn its gun, so keep enemies at a distance.' });
roleTank('howitzer', 'Howitzer', { hp: 90, speed: 155, accel: 6, turn: 3.4, radius: 21, fireCd: 1.9, dmg: 38, bulletSpeed: 760, lob: { min: 240, max: 1050, r: 108 }, reach: 1050, recoil: 13, kick: 50, flash: 1.5, sound: 'shoot_titan', shake: 0.16, mass: 1.2, ability: 'smoke', abilityName: 'Smoke screen', abilityCd: 16, stats: [2.2, 2.2, 3.4], desc: 'Lobs shells over walls at any enemy your side can see. Helpless up close.' });
CLASSES.turret = { id: 'turret', name: 'Gun turret', hp: 110, speed: 0, accel: 1, turn: 0, radius: 16, fireCd: 0.34, dmg: 10, bulletSpeed: 780, bulletLife: 0.56, bulletR: 3, mass: 40, splash: 0, ability: '', abilityName: '', abilityCd: 99, shake: 0, recoil: 4, kick: 0, flash: 0.6, sound: 'shoot_scout', desc: '', stats: [0, 0, 0] };

const FRONT_IDS = ['scout', 'striker', 'titan', 'guardian', 'sapper', 'longbow', 'howitzer'];
const ROLES = {
  scout:    { role: 'Recon',     trait: 'Spotter',      line: 'Marks every enemy it can see. Marks show on the map, and other tank types deal 15% more to them. Captures at half speed.', best: 'Strong against Longbow and Howitzer.' },
  striker:  { role: 'Assault',   trait: 'Point man',    line: 'Captures sectors faster than any other tank and is hardest to outnumber there.', best: 'Strong in close fights over a sector.' },
  titan:    { role: 'Heavy',     trait: 'Front armor',  line: 'Shells do 45% less to its front and 20% less elsewhere. Drives 50% faster while out of combat.', best: 'Strong against turrets. Weak to Lance shots and flanking.' },
  guardian: { role: 'Support',   trait: 'Repair beam',  line: 'Repairs the most damaged ally within reach, half as fast while they are under fire.', best: 'Makes Titans and tight groups much harder to kill. Weak to focused fire.' },
  sapper:   { role: 'Engineer',  trait: 'Dug in',       line: 'While you are in one of your sectors, enemies take it half as fast.', best: 'The turret stops flankers. Weak to Howitzers.' },
  longbow:  { role: 'Sniper',    trait: 'Long gun',     line: 'Reaches a third further than other tanks. Lance shots go through tanks and ignore front armor.', best: 'Strong against Titans. Weak to Scouts.' },
  howitzer: { role: 'Artillery', trait: 'Indirect fire', line: 'Shells fly over walls and slow whatever they hit for a moment.', best: 'Strong against turrets and tight groups. Weak to anything that gets close.' },
};
const ABIL_TEXT = { dash: 'A burst of speed.', barrage: 'Five shells in a fan.', mine: 'A mine behind you.', shieldwave: 'Shields every ally around you for 7 seconds.', turret: 'Guards the ground for 45 seconds.', lance: 'Charges, then shoots through everything in line.', smoke: 'Nobody can see through it for 8 seconds.' };
const ROLE_TIP = { scout: 'Every enemy you see is marked for your side', striker: 'You count extra when capturing sectors', titan: 'Keep your front to the enemy', guardian: 'Stay close to allies. Repairs are automatic', sapper: 'Put your turret where they will come from', longbow: 'Keep your distance and lead your shots', howitzer: 'Aim at marked enemies, even behind walls' };
// one Guardian per squad, one specialist of each kind per side
const SQUAD_PLAN = { 8: [['striker', 'guardian', 'titan', 'scout'], ['guardian', 'sapper', 'longbow', 'howitzer']], 12: [['striker', 'guardian', 'titan', 'scout'], ['striker', 'guardian', 'sapper', 'longbow'], ['titan', 'guardian', 'scout', 'howitzer']] };
const HEAL = { range: 250, rate: 15, busy: 0.5 }, WAVE = { r: 240, amount: 36, time: 7 }, MARK = { r: 640, t: 2.5, dmg: 1.15 }, FRONT_ARC = 1.1, FRONT_CUT = 0.55, SIDE_CUT = 0.8, ROAD = 1.5, LANCE = { charge: 0.55, dmg: 68 }, SMOKE = { r: 185, t: 8 }, TURRET_LIFE = 45;

class TurretBrain {
  constructor(t, g, life) { this.t = t; this.game = g; this.skill = { turret: 8 }; this.life = life; this.tT = 0; this.state = 'ATTACK'; }
  reset() {} hear() {} onDamaged() {} onPickup() {} onTeleport() {}
  update(dt) {
    const t = this.t, g = this.game; t.input.fire = false; this.life -= dt; if (this.life <= 0) { t.alive = false; t.respawnT = 1e9; FX.ring(t.x, t.y, 6, 40, '#c9992a', 0.4, 3); return; }
    this.tT -= dt; if (this.tT <= 0 || !this.tg || !this.tg.alive) { this.tT = 0.25; let b = null, bd = 430; for (const o of g.tanks) { if (!o.alive || o.ghost || !t.isEnemy(o)) continue; const d = dist(t.x, t.y, o.x, o.y); if (d < bd && g.canSee(t, o, d) && g.world.los(t.x, t.y, o.x, o.y)) { bd = d; b = o; } } if (b && b !== this.tg) this.lock = 0.35; this.tg = b; if (b) g.radio(t.team, b, g.time); }
    if (!this.tg) { t.input.aim = t.turret + 0.4 * dt; return; }
    this.lock -= dt; const o = this.tg, ti = dist(t.x, t.y, o.x, o.y) / t.cls.bulletSpeed; t.input.aim = Math.atan2(o.y + o.vy * ti * 0.7 - t.y, o.x + o.vx * ti * 0.7 - t.x); t.input.fire = this.lock <= 0 && Math.abs(angDiff(t.turret, t.input.aim)) < 0.12;
  }
}

class RoleRules {
  initRoles() { this.smokes = []; this.lobs = []; this.markTick = 0; this.lobId = 0; this.holdPts = {}; }
  foes(t) { return this.tanks.filter((o) => o.alive && !o.ghost && t.isEnemy(o)); }

  // ---------- who drives what ----------
  planFor(team, sq, slot) {
    const plan = SQUAD_PLAN[this.size][sq.i].slice(), p = this.player;
    if (p && sq.members.includes(p)) { const k = plan.indexOf(p.clsId); if (k > 0) plan[k] = plan[0]; }
    return plan[slot];
  }
  pickRole(t) {
    const want = {}, have = {}, team = t.team, sq = t.squad; for (const s of SQUAD_PLAN[this.size]) for (const id of s) want[id] = (want[id] || 0) + 1;
    for (const o of this.tanks) if (o.squad && o.team === team && o !== t) have[o.clsId] = (have[o.clsId] || 0) + 1;
    if (!sq.members.some((o) => o !== t && o.clsId === 'guardian') && (have.guardian || 0) < want.guardian) return 'guardian';
    const own = this.own || [0, 0], foe = {}; for (const o of this.tanks) if (o.team !== team && o.alive) foe[o.clsId] = (foe[o.clsId] || 0) + 1;
    let best = t.clsId, bs = -1e9; for (const id of FRONT_IDS) {
      let s = (want[id] || 0) - (have[id] || 0) + rand(0, 0.5); if (id === 'guardian') s -= 0.9;
      if (id === 'sapper' && own[team] >= 3) s += 0.4; if ((id === 'striker' || id === 'titan') && own[team] < own[1 - team]) s += 0.4;
      if (id === 'howitzer' && (foe.turret || 0) >= 2) s += 0.4; if (id === 'longbow' && (foe.titan || 0) >= 3) s += 0.4; if (id === 'scout' && (foe.longbow || 0) + (foe.howitzer || 0) >= 3) s += 0.4; if (id === t.clsId) s += 0.25;
      if (s > bs) { bs = s; best = id; }
    }
    return best;
  }
  // what the player's squad is short of, shown on the deploy screen
  squadNeeds(cls) { const sq = this.mySquad(); if (!sq) return ''; const mates = sq.members.filter((m) => m !== this.player); return cls !== 'guardian' && !mates.some((m) => m.clsId === 'guardian') ? 'Your squad has no Guardian.' : ''; }

  // ---------- abilities ----------
  roleAbility(t, ab) {
    if (ab === 'shieldwave') {
      let n = 0; for (const o of this.tanks) if (o.alive && !o.ghost && o.team === t.team && dist(o.x, o.y, t.x, t.y) < WAVE.r) { const v = o === t ? WAVE.amount * 0.6 : WAVE.amount; if (o.shield <= v) { o.shield = v; o.shieldT = WAVE.time; o.shieldBy = t; } if (o !== t && !o.turretOf) { n++; if (o.isPlayer) FX.text(o.x, o.y - 34, `Shield from ${t.name}`, '#8fd8ff', 14, 1.2); } }
      if (n) this.award(t, 10 * n, 'Shield wave'); FX.ring(t.x, t.y, 20, WAVE.r, '#7fd0ff', 0.55, 9); FX.ring(t.x, t.y, 10, WAVE.r * 0.7, '#ffffff', 0.4, 3); Sound.play('charge', t.x, t.y, 0.9);
    } else if (ab === 'turret') {
      for (const o of this.tanks) if (o.turretOf === t && o.alive) { o.alive = false; o.respawnT = 1e9; FX.ring(o.x, o.y, 6, 40, '#c9992a', 0.4, 3); }
      const w = this.world; let x = t.x + Math.cos(t.turret) * 46, y = t.y + Math.sin(t.turret) * 46; if (!w.walkable(w.indexAt(x, y)) || !w.los(t.x, t.y, x, y)) { x = t.x - Math.cos(t.angle) * 40; y = t.y - Math.sin(t.angle) * 40; if (!w.walkable(w.indexAt(x, y)) || !w.los(t.x, t.y, x, y)) { x = t.x + 1; y = t.y; } }
      const g = new Tank({ name: t.isPlayer ? 'Your turret' : `${t.name}'s turret`, isBot: true, team: t.team, color: TEAM_COLORS[t.team], cls: 'turret' }); g.turretOf = t; g.regen = 0; g.mods = Object.assign({}, NO_MODS); g.brain = new TurretBrain(g, this, TURRET_LIFE); g.resetForSpawn(x, y, t.turret); g.spawnProt = 0; this.tanks.push(g); FX.ring(x, y, 4, 44, '#e0ab2e', 0.4, 4); Sound.play('minedrop', x, y); t.turretRef = g;
    } else if (ab === 'lance') { t.lance = LANCE.charge; t.fireT = Math.max(t.fireT, LANCE.charge + 0.35); t.spawnProt = 0; t.revealT = 1.2; Sound.play('charge', t.x, t.y, 0.8); }
    else if (ab === 'smoke') {
      const q = t.smokeAt || this.lobPoint(t); t.smokeAt = null; const d = dist(t.x, t.y, q.x, q.y); this.lobs.push({ id: ++this.lobId, x0: t.x, y0: t.y, x1: q.x, y1: q.y, t: 0, T: 0.6 + d / 1700, src: t, team: t.team, smoke: true, r: SMOKE.r, h: 50 + d * 0.22 }); Sound.play('barrage', t.x, t.y, 0.6); FX.muzzle(t.x, t.y, t.turret, 1); t.recoil = 9;
    }
  }
  fireLance(t) {
    const m = t.muzzle(), hit = this.world.raycast(t.x, t.y, m.x, m.y, 0); if (hit) { m.x = lerp(t.x, m.x, Math.max(0, hit.t - 0.04)); m.y = lerp(t.y, m.y, Math.max(0, hit.t - 0.04)); }
    this.fireRail(t, m.x, m.y, m.a, LANCE.dmg * (t.pw.damage > 0 ? 1.75 : 1), t.team ? '#ff9a6a' : '#7df9ff'); FX.muzzle(m.x, m.y, m.a, 1.4); Sound.play('rail', t.x, t.y); t.stats.shots++; t.recoil = 13; t.vx -= Math.cos(m.a) * 70; t.vy -= Math.sin(m.a) * 70; if (t.isPlayer) this.camera.addTrauma(0.25); this.onShotFired(t);
  }

  // ---------- indirect fire ----------
  knows(team, o) { if (o.markT > 0) return true; const f = this.teamIntel[team].get(o.id); return !!f && this.time - f.t < 0.7; }
  lobPoint(t, skill) {
    const L = t.cls.lob, inp = this.input;
    if (t.isPlayer && inp && inp.mode === 'mouse' && inp.wx !== undefined) { const d = clamp(dist(t.x, t.y, inp.wx, inp.wy), L.min, L.max), a = Math.atan2(inp.wy - t.y, inp.wx - t.x); return { x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d }; }
    let best = null, bs = -1e9; const F = this.foes(t), a0 = t.isPlayer ? t.input.aim : 0;
    for (const o of F) {
      const d = dist(t.x, t.y, o.x, o.y); if (d < L.min || d > L.max || o.spawnProt > 0.5 || !this.knows(t.team, o)) continue; let s;
      if (t.isPlayer) { const df = Math.abs(angDiff(a0, Math.atan2(o.y - t.y, o.x - t.x))); if (df > 0.45) continue; s = -df * 900 - d * 0.15; }
      else { s = 100 + (o.turretOf ? 45 : 0) - d * 0.03 - Math.hypot(o.vx, o.vy) * 0.18; for (const q of F) if (q !== o && dist2(q.x, q.y, o.x, o.y) < 130 * 130) s += 40; }
      if (s > bs) { bs = s; best = o; }
    }
    if (best) { const d = dist(t.x, t.y, best.x, best.y), T = 0.7 + d / 1500, k = skill ? skill.lead * 0.85 : 0.8, e = skill ? skill.aimErr * d * 0.45 : 0; return { x: best.x + best.vx * T * k + rand(-e, e), y: best.y + best.vy * T * k + rand(-e, e), o: best }; }
    if (!t.isPlayer) return null; const d = 560; return { x: t.x + Math.cos(a0) * d, y: t.y + Math.sin(a0) * d };
  }
  lob(t) {
    const q = (t.isPlayer ? null : t.lobAim) || this.lobPoint(t); t.lobAim = null; if (!q) return; const d = dist(t.x, t.y, q.x, q.y), m = t.muzzle(), rapid = t.weapon === 'triple' ? 3 : 1;
    for (let i = 0; i < rapid; i++) { const a = rand(TAU), o = i ? 80 : 0; this.lobs.push({ id: ++this.lobId, x0: m.x, y0: m.y, x1: q.x + Math.cos(a) * o, y1: q.y + Math.sin(a) * o, t: 0, T: 0.7 + d / 1500 + i * 0.16, src: t, team: t.team, r: t.cls.lob.r, dmg: t.cls.dmg * (t.pw.damage > 0 ? 1.75 : 1), h: 60 + d * 0.26 }); }
  }
  landLob(L) {
    if (L.smoke) { this.smokes.push({ x: L.x1, y: L.y1, r: L.r, t: SMOKE.t, max: SMOKE.t, team: L.team, seed: rand(100) }); Sound.play('sizzle', L.x1, L.y1, 0.7); FX.ring(L.x1, L.y1, 20, L.r, '#e9e5d6', 0.5, 5); return; }
    let n = 0; for (const o of this.tanks) if (o.alive && !o.ghost && !o.turretOf && L.src.isEnemy(o) && dist(o.x, o.y, L.x1, L.y1) < L.r + o.r && o.spawnProt <= 0) { o.slowT = Math.max(o.slowT, 2); o.slowK = 0.6; o.slowBy = L.src; n++; }
    if (n) L.src.stats.hits++; if (n > 1) this.award(L.src, 8 * n, 'Suppression'); this.explode(L.x1, L.y1, L.r, L.dmg, L.src, 'strike');
  }

  // ---------- rules hooks ----------
  modDamage(t, dmg, src, kind) {
    if (src && t.markT > 0 && src.clsId !== 'scout') dmg *= MARK.dmg;
    if (t.clsId === 'titan' && src && (kind === 'shell' || kind === 'missile')) { const a = Math.atan2(src.y - t.y, src.x - t.x); if (Math.abs(angDiff(t.angle, a)) < FRONT_ARC) { dmg *= FRONT_CUT; if (chance(0.5)) FX.hit(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r, Math.cos(a), Math.sin(a), '#e8e2cf', 0.5); } else dmg *= SIDE_CUT; }
    return dmg;
  }
  onShellHit(o, t, dealt) { if (o.turretOf) { o.turretOf.stats.damage += dealt; if (o.turretOf.isPlayer) FX.text(t.x, t.y - 26, String(Math.round(dealt)), '#e0ab2e', 12, 0.6); } }
  onAbsorb(t, v) { const s = t.shieldBy; if (!s) return; s.stats.shielded = (s.stats.shielded || 0) + v; if (s === t) return; s.shAcc = (s.shAcc || 0) + v; if (s.shAcc >= 25) { s.shAcc -= 25; this.award(s, 20, 'Shielding'); } }
  canPickup(t, it) { return super.canPickup(t, it) && !(t.cls.lob && it && POWERUPS[it.type].weapon && it.type !== 'triple'); }
  canSee(obs, o, d) {
    if (this.smokes.length && d > 110) for (const s of this.smokes) if (pointSegDist2(s.x, s.y, obs.x, obs.y, o.x, o.y).d2 < (s.r * 0.8) ** 2) return false;
    return super.canSee(obs, o, d);
  }
  standings() { return super.standings().filter((t) => t.squad).sort((a, b) => b.stats.score - a.stats.score); } // by points, so repairs and spotting count
  // returns true when the loss was only a turret
  roleKill(v, killer) {
    if (v.turretOf) { v.alive = false; v.respawnT = 1e9; FX.explosion(v.x, v.y, 0.8); Sound.play('explosion', v.x, v.y, 0.8, 0.8); if (killer) this.award(killer.turretOf || killer, 40, 'Turret destroyed'); if (v.turretOf.isPlayer) this.zoneNote('Turret lost', '', '#ff8a7a'); return true; }
    for (const e of v.damageLog) if (e.by.turretOf) e.by = e.by.turretOf;
    if (killer && killer.team !== v.team) {
      if (v.markT > 0 && v.markBy && v.markBy !== killer && v.markBy.team === killer.team) { v.markBy.stats.spots = (v.markBy.stats.spots || 0) + 1; this.award(v.markBy, 30, 'Spotting'); }
      const h = killer.healedBy; if (h && h !== killer && this.time - killer.healedT < 4) this.award(h, 25, 'Repair assist');
      if (v.slowT > 0 && v.slowBy && v.slowBy !== killer) this.award(v.slowBy, 25, 'Suppression');
    }
    v.markT = 0; v.lance = 0; return false;
  }

  // ---------- every frame ----------
  updateRoles(dt) {
    const now = this.time; if (this.player && this.player.alive) { const id = this.player.clsId; this.tipSeen = this.tipSeen || {}; if (!this.tipSeen[id]) { this.tipSeen[id] = true; this.squadMsg = { text: ROLE_TIP[id], t: 5 }; } } if (this.tanks.some((t) => t.turretOf && !t.alive)) this.tanks = this.tanks.filter((t) => !t.turretOf || t.alive);
    const p = this.player, want = p && p.alive && p.cls.reach ? 0.86 : 1; this.camZoom = (this.camZoom || 1) + (want - (this.camZoom || 1)) * Math.min(1, dt * 2.5);
    this.markTick -= dt; const tick = this.markTick <= 0; if (tick) this.markTick = 0.12;
    for (const t of this.tanks) {
      if (t.markT > 0) { t.markT -= dt; if (tick && t.alive) this.radio(1 - t.team, t, now); } t.marked = !!p && t.markT > 0 && t.team !== p.team && dist(t.x, t.y, p.x, p.y) < 1100; if (!t.alive) { t.healTgt = null; continue; }
      if (t.clsId === 'scout' && tick) for (const o of this.tanks) { if (!o.alive || o.ghost || o.team === t.team) continue; const d = dist(t.x, t.y, o.x, o.y); if (d < MARK.r && this.canSee(t, o, d) && this.world.los(t.x, t.y, o.x, o.y)) { if (!(o.markT > 0) && t.isPlayer) FX.ring(o.x, o.y, 40, 22, '#ffd23a', 0.35, 3); o.markT = MARK.t; o.markBy = t; } }
      if (t.lance > 0) { t.lance -= dt; if (t.lance <= 0) { t.lance = 0; this.fireLance(t); } }
      if (t.clsId === 'guardian') this.repairBeam(t, dt, now);
      const road = t.clsId === 'titan' && t.revealT < -1 && now - t.lastDamageT > 2.5 ? ROAD : 1; t.roadK = (t.roadK || 1) + clamp(road - (t.roadK || 1), -dt * 2, dt * 0.5);
    }
    for (let i = this.lobs.length - 1; i >= 0; i--) { const L = this.lobs[i]; L.t += dt; if (L.t >= L.T) { this.lobs.splice(i, 1); this.landLob(L); } }
    for (let i = this.smokes.length - 1; i >= 0; i--) if ((this.smokes[i].t -= dt) <= 0) this.smokes.splice(i, 1);
  }
  healOk(t, o) { return o.alive && !o.ghost && o !== t && o.team === t.team && o.hp < o.maxHp && dist2(t.x, t.y, o.x, o.y) < HEAL.range * HEAL.range && this.world.los(t.x, t.y, o.x, o.y); }
  repairBeam(t, dt, now) {
    t.healCk = (t.healCk || 0) - dt; let o = t.healTgt; if (o && (!o.alive || o.hp >= o.maxHp)) o = null;
    if (t.healCk <= 0) { t.healCk = 0.2; if (o && !this.healOk(t, o)) o = null; if (!o) { let bs = 1e9; for (const q of this.tanks) { if (q.team !== t.team || !this.healOk(t, q) || (q.healedBy && q.healedBy !== t && now - q.healedT < 0.25)) continue; const s = q.hp / q.maxHp + (q.turretOf ? 0.5 : 0); if (s < bs) { bs = s; o = q; } } } }
    if (o && o.healedBy !== t && now - (o.healedT || -9) < 0.1) o = null; // one beam per tank, first come first served
    t.healTgt = o; if (!o) return; const v = Math.min(o.maxHp - o.hp, HEAL.rate * (now - o.lastDamageT < 1.6 ? HEAL.busy : 1) * dt); o.hp += v; o.healedBy = t; o.healedT = now; t.stats.heal = (t.stats.heal || 0) + v;
    t.healAcc = (t.healAcc || 0) + v; if (t.healAcc >= 30) { t.healAcc -= 30; this.award(t, 25, 'Repairs'); if (t.isPlayer) FX.text(o.x, o.y - 30, '+30', GO_GREEN, 14, 0.9); }
    if (o.isPlayer) { o.hpTxt = (o.hpTxt || 0) + v; if (o.hpTxt >= 15) { o.hpTxt = 0; FX.text(o.x, o.y - 30, '+15', GO_GREEN, 14, 0.8); } }
  }

  // ---------- bots ----------
  targetBias(t, o) { let k = o.turretOf ? 0.6 : o.clsId === 'guardian' ? 1.2 : 1; if (t.clsId === 'scout' && (o.clsId === 'longbow' || o.clsId === 'howitzer')) k *= 1.4; else if (t.clsId === 'longbow' && o.clsId === 'titan') k *= 1.35; else if (t.clsId === 'guardian') k *= 0.6; return k; }
  holdSpot(z, team, D) {
    const key = `${z.i}_${team}_${D}`; if (this.holdPts[key]) return this.holdPts[key]; const w = this.world, b = this.teamSpawns(team)[0], a0 = Math.atan2(b.y - z.y, b.x - z.x); let best = { x: z.x, y: z.y }, bs = -1e9;
    for (let i = -4; i <= 4; i++) for (const k of [0.8, 1, 1.15]) { const a = a0 + i * 0.24, x = z.x + Math.cos(a) * D * k, y = z.y + Math.sin(a) * D * k; if (!w.walkable(w.indexAt(x, y))) continue; const s = (w.los(x, y, z.x, z.y) ? 3 : 0) - Math.abs(i) * 0.4 - Math.abs(k - 1); if (s > bs) { bs = s; best = { x, y }; } }
    return (this.holdPts[key] = best);
  }
  roleGoal(b, opts, bestM) {
    const t = b.t, id = t.clsId, zo = opts.find((o) => o.type === 'zone');
    if (t.cls.reach && zo && this.rule === 'zones') { const z = zo.zone, foes = z.n[1 - t.team], h0 = (t.cls.lob ? z.owner === t.team || foes > 0 : z.owner === t.team ? foes === 0 : foes > z.n[t.team] + 1); if (!h0) return; const h = this.holdSpot(zo.zone, t.team, t.cls.lob ? 520 : 460); zo.hold = h; zo.x = h.x; zo.y = h.y; zo.score = Math.min(zo.score, 74); }
    else if (id === 'sapper' && zo && zo.zone.owner === t.team && dist(t.x, t.y, zo.zone.x, zo.zone.y) < zo.zone.r) zo.score = Math.max(zo.score, 80);
    if (id !== 'guardian') return;
    let best = null, bs = 26; for (const o of this.tanks) {
      if (o === t || !o.alive || o.team !== t.team || o.turretOf || o.clsId === 'guardian' && o.hp > o.maxHp * 0.5) continue; const d = dist(t.x, t.y, o.x, o.y); if (d > 1000) continue;
      let s = (1 - o.hp / o.maxHp) * 120 + (this.time - o.lastDamageT < 3 ? 26 : 0) + (o.squad === t.squad ? 22 : 0) + (o.isPlayer ? 14 : 0) + (o.clsId === 'titan' ? 14 : o.clsId === 'striker' ? 6 : 0) - d * 0.055 - (o === b.ward ? -12 : 0);
      for (const q of this.tanks) if (q !== t && q.clsId === 'guardian' && q.alive && q.brain && q.team === t.team && q.brain.ward === o) s -= 45; if (s > bs) { bs = s; best = o; }
    }
    b.ward = best; if (best) opts.push({ type: 'support', score: 68 + bs * 0.75, ally: best, x: best.x, y: best.y });
  }
  supportMove(b, goal, dt) {
    const t = b.t, o = goal.ally; if (!o.alive) { b.thinkT = 0; return [0, 0]; } let foe = null, bd = 900; for (const m of b.mem.values()) if (m.tank.alive) { const d = dist(o.x, o.y, m.x, m.y); if (d < bd) { bd = d; foe = m; } }
    const a = foe ? Math.atan2(o.y - foe.y, o.x - foe.x) : o.angle + Math.PI, w = this.world; let x = o.x + Math.cos(a) * 105, y = o.y + Math.sin(a) * 105; if (!w.walkable(w.indexAt(x, y)) || !w.los(o.x, o.y, x, y)) { x = o.x; y = o.y; }
    const mv = b.moveTo(x, y, dt, 42); if (mv[0] || mv[1] || !foe) return mv; return [Math.cos(this.time * 1.7 + t.id) * 0.4, Math.sin(this.time * 1.3 + t.id * 2) * 0.4];
  }
  botAbility(b, m) {
    const t = b.t, ab = t.cls.ability, z = t.squad && t.squad.zone, zones = this.rule === 'zones';
    if (ab === 'shieldwave') { let n = 0; for (const o of this.tanks) if (o.alive && o.team === t.team && !o.ghost && !o.turretOf && dist(o.x, o.y, t.x, t.y) < WAVE.r && this.time - o.lastDamageT < 1.8 && o.shield < 20) n += o.hp < o.maxHp * 0.5 ? 1.5 : 1; return n >= 1.5; }
    if (ab === 'turret') { const cur = t.turretRef; if (cur && cur.alive && dist(cur.x, cur.y, t.x, t.y) < 520 && cur.brain.life > 12) return false; if (zones) return !!z && dist(t.x, t.y, z.x, z.y) < z.r * 0.95 && (z.owner === t.team || !!m); return !!m && dist(t.x, t.y, m.x, m.y) < 520; }
    if (ab === 'lance') { if (!m || !m.visible) return false; const d = dist(t.x, t.y, m.x, m.y); return d > 220 && d < 1150 && Math.abs(angDiff(t.turret, t.input.aim)) < 0.05 && (m.tank.clsId === 'titan' || m.tank.hp <= LANCE.dmg || chance(0.35)); }
    if (ab === 'smoke') {
      if (!zones) return false; let best = null, bs = 1; for (const q of this.zones) { const d = dist(t.x, t.y, q.x, q.y), near = this.tanks.filter((o) => o.alive && o.team === t.team && o !== t && dist(o.x, o.y, q.x, q.y) < 420).length; if (d < 240 || d > 1150 || q.owner === t.team || near < 2) continue; if (near > bs) { bs = near; best = q; } }
      if (!best || this.smokes.some((s) => dist(s.x, s.y, best.x, best.y) < 260)) return false; const e = this.teamSpawns(1 - t.team)[0], a = Math.atan2(e.y - best.y, e.x - best.x); t.smokeAt = { x: best.x + Math.cos(a) * 170, y: best.y + Math.sin(a) * 170 }; return true;
    }
    return false;
  }

  // ---------- drawing ----------
  drawRoleFloor(ctx, R) {
    const p = this.player;
    for (const L of this.lobs) if (R.inView(L.x1, L.y1, L.r)) { if (L.smoke) { ctx.globalAlpha = 0.5; ctx.strokeStyle = '#efe9d8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.x1, L.y1, L.r * 0.5, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; } else SurvivalGame.prototype.tell.call(this, ctx, L.x1, L.y1, L.r * 0.9, L.t / L.T, L.team ? '#ff4a32' : '#5aa2ff'); }
    if (!p || !p.alive || this.state === 'ended') return;
    if (p.clsId === 'guardian') { ctx.globalAlpha = 0.28; ctx.strokeStyle = GO_GREEN; ctx.lineWidth = 2; ctx.setLineDash([10, 12]); ctx.lineDashOffset = -this.time * 12; ctx.beginPath(); ctx.arc(p.x, p.y, HEAL.range, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    if (p.clsId === 'titan') { ctx.globalAlpha = 0.42; ctx.strokeStyle = '#efe3c2'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 17, p.angle - FRONT_ARC, p.angle + FRONT_ARC); ctx.stroke(); ctx.lineCap = 'butt'; ctx.globalAlpha = 1; }
  }
  drawRoleAir(ctx, R) {
    const now = this.time, p = this.player;
    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (t.healTgt && t.healTgt.alive && (R.inView(t.x, t.y, 60) || R.inView(t.healTgt.x, t.healTgt.y, 60))) {
        const o = t.healTgt, dx = o.x - t.x, dy = o.y - t.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, path = (amp) => { ctx.beginPath(); for (let i = 0; i <= 10; i++) { const k = i / 10, w = Math.sin(k * 9 - now * 13) * Math.sin(k * Math.PI) * amp; ctx.lineTo(t.x + dx * k + nx * w, t.y + dy * k + ny * w); } ctx.stroke(); };
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.globalAlpha = 0.3; ctx.strokeStyle = '#38d070'; ctx.lineWidth = 9; path(5); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#a9ffc6'; ctx.lineWidth = 2.4; path(5); ctx.globalAlpha = 0.5; const r = o.r * 1.7; ctx.drawImage(getGlow('#38d070'), o.x - r, o.y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
        ctx.fillStyle = '#d9ffe4'; for (let i = 0; i < 3; i++) { const k = (now * 0.9 + i / 3 + t.id * 0.13) % 1, x = t.x + dx * k, y = t.y + dy * k - 3; ctx.fillRect(x - 4, y - 1.2, 8, 2.4); ctx.fillRect(x - 1.2, y - 4, 2.4, 8); }
      }
      if (t.lance > 0) { const m = t.muzzle(), L = 1300, h = this.world.raycast(m.x, m.y, m.x + Math.cos(m.a) * L, m.y + Math.sin(m.a) * L, 0), k = 1 - t.lance / LANCE.charge; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.6 * k; ctx.strokeStyle = t.team ? '#ff7a4a' : '#5fe0ff'; ctx.lineWidth = 1.5 + 2.5 * k; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(h ? h.x : m.x + Math.cos(m.a) * L, h ? h.y : m.y + Math.sin(m.a) * L); ctx.stroke(); const r = 8 + 20 * k; ctx.drawImage(getGlow(ctx.strokeStyle), m.x - r, m.y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
      if (t.markT > 0 && R.inView(t.x, t.y, 60) && (!p || t.team !== p.team || t === p) && R.tankAlpha(t, this) > 0.2) { const r = t.r + 13, k = 0.6 + 0.25 * Math.sin(now * 6); ctx.globalAlpha = k * Math.min(1, t.markT * 2); ctx.strokeStyle = t === p ? '#ff6b5e' : '#ffd23a'; ctx.lineWidth = 2.6; ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4 + now * 0.5; ctx.moveTo(t.x + Math.cos(a - 0.3) * r, t.y + Math.sin(a - 0.3) * r); ctx.arc(t.x, t.y, r, a - 0.3, a + 0.3); } ctx.stroke(); ctx.globalAlpha = 1; }
    }
    for (const s of this.smokes) {
      if (!R.inView(s.x, s.y, s.r + 90)) continue; const a = Math.min(1, (s.max - s.t) * 2.2, s.t * 0.8), n = R.q ? 15 : 9, own = p && p.alive && dist(p.x, p.y, s.x, s.y) < s.r + 30 ? 0.5 : 0.93;
      for (let i = 0; i < n; i++) { const q = i ? Math.sqrt(i / n) : 0, g = i * 2.4 + s.seed, x = s.x + Math.cos(g) * s.r * 0.72 * q + Math.sin(now * 0.5 + i) * 8, y = s.y + Math.sin(g) * s.r * 0.72 * q + Math.cos(now * 0.4 + i * 2) * 7, r = (86 + (i * 37) % 34) * (0.55 + 0.45 * Math.min(1, (s.max - s.t) * 1.4)); ctx.globalAlpha = a * own * 0.8; ctx.save(); ctx.translate(x, y); ctx.rotate(g + now * 0.06 * (i & 1 ? 1 : -1)); ctx.drawImage(getSmoke(i % 3 ? '#d6d2c6' : '#b7b3a8', i % 3), -r, -r, r * 2, r * 2); ctx.restore(); } ctx.globalAlpha = 1;
    }
    for (const L of this.lobs) { const k = L.t / L.T, x = lerp(L.x0, L.x1, k), y = lerp(L.y0, L.y1, k), h = 4 * k * (1 - k) * L.h; if (!R.inView(x, y, 60 + h)) continue; ctx.fillStyle = 'rgba(8,6,20,0.32)'; ctx.beginPath(); ctx.ellipse(x + h * 0.25, y + h * 0.2, 7, 5, 0, 0, TAU); ctx.fill(); const s = 1 + h / 130; ctx.save(); ctx.translate(x, y - h); ctx.rotate(Math.atan2(L.y1 - L.y0 - (4 - 8 * k) * L.h, L.x1 - L.x0)); ctx.scale(s, s); ctx.fillStyle = L.smoke ? '#d9d5c8' : '#3b3a34'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = L.team ? '#ff7a5a' : '#7ab4ff'; ctx.fillRect(-4, -3.6, 3, 7.2); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(-1, -2.6, 6, 1.4); ctx.restore(); if (chance(0.6)) this.ps.emit(P_SMOKE, x, y - h, { life: 0.5, size: 3, size2: 9, color: '#bdb8aa', alpha: 0.4 }); }
    const inp = this.input; if (p && p.alive && p.cls.lob && this.state === 'playing' && inp && (inp.mode !== 'touch' || inp.aimActive)) {
      const q = this.lobPoint(p), r = p.cls.lob.r * 0.9, d = dist(p.x, p.y, q.x, q.y), rdy = p.fireT <= 0; ctx.globalAlpha = rdy ? 0.95 : 0.5; ctx.strokeStyle = q.o ? '#ffd23a' : '#efe3c2'; ctx.lineWidth = 2.4; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -now * 26; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 - d * 0.3, q.x, q.y); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.moveTo(q.x - 9, q.y); ctx.lineTo(q.x + 9, q.y); ctx.moveTo(q.x, q.y - 9); ctx.lineTo(q.x, q.y + 9); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
}
// FrontlineGame sits on Game; slip the role rules in between so super calls still work
Object.setPrototypeOf(RoleRules.prototype, Game.prototype);
Object.setPrototypeOf(FrontlineGame.prototype, RoleRules.prototype);
