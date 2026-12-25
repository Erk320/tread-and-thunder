// ============================================================
//  Survival: Blackout Valley. Waves, director, modules, gear
// ============================================================
const mob = (id, name, o) => Object.assign({ id, name, accel: 7, turn: 4.6, fireCd: 1, dmg: 6, bulletSpeed: 560, bulletR: 3.2, bulletLife: 1.2, mass: 1, splash: 0, shake: 0, sound: 'shoot_scout', recoil: 4, flash: 0.6, kick: 4, contact: 0, scrap: 2, cost: 2, abilityCd: 9 }, o);
Object.assign(CLASSES, {
  skitter:  mob('skitter', 'Skitter', { hp: 18, speed: 200, turn: 10, radius: 12, mass: 0.35, dmg: 15, scrap: 1, cost: 1, tip: 'Runs at you and blows up. Shoot it before it lands.' }),
  raider:   mob('raider', 'Raider', { hp: 44, speed: 150, radius: 17, fireCd: 0.15, dmg: 5, mass: 0.8, scrap: 3, cost: 2, tip: 'Fast gun buggy. Fires bursts, then has to reload.' }),
  lancer:   mob('lancer', 'Lancer', { hp: 40, speed: 108, radius: 17, dmg: 27, mass: 0.8, scrap: 5, cost: 4, tip: 'Rail sniper. Break its line of sight when the laser locks.' }),
  brute:    mob('brute', 'Brute', { hp: 165, speed: 92, turn: 2.3, radius: 26, dmg: 22, mass: 3, contact: 20, dashSpeed: 470, scrap: 8, cost: 6, front: 0.24, sound: 'shoot_titan', tip: 'Armored front. Dodge the charge and hit it from behind.' }),
  mortar:   mob('mortar', 'Mortar', { hp: 62, speed: 80, turn: 3, radius: 21, dmg: 22, mass: 1.6, recoil: 8, scrap: 6, cost: 5, sound: 'shoot_titan', tip: 'Shells the red circles. Keep moving, then hunt it down.' }),
  mender:   mob('mender', 'Mender', { hp: 54, speed: 124, radius: 17, mass: 0.8, scrap: 7, cost: 5, tip: 'Repairs machines around it. Take it out first.' }),
  carrier:  mob('carrier', 'Carrier', { hp: 250, speed: 64, turn: 1.8, radius: 32, mass: 5, contact: 14, fireCd: 0.18, dmg: 5, scrap: 16, cost: 11, tip: 'Hatches Skitters until you crack it open.' }),
  jugg:     mob('jugg', 'Juggernaut', { hp: 1150, speed: 92, turn: 1.7, radius: 46, mass: 30, contact: 30, dashSpeed: 560, dmg: 17, bulletSpeed: 430, bulletR: 7, recoil: 16, flash: 2, front: 0.6, scrap: 70, boss: true, sound: 'shoot_titan', tip: 'Lure its charge into a wall and it stalls.' }),
  overseer: mob('overseer', 'Overseer', { hp: 1700, speed: 84, turn: 3, radius: 42, mass: 30, contact: 22, dmg: 10, bulletSpeed: 300, bulletR: 6, bulletLife: 2.6, recoil: 6, flash: 0.8, scrap: 100, boss: true, tip: 'Weave through the spiral and hit it between volleys.' }),
  goliath:  mob('goliath', 'Goliath', { hp: 2700, speed: 72, turn: 1.4, radius: 52, mass: 50, contact: 34, dashSpeed: 520, dmg: 22, bulletSpeed: 460, bulletR: 8, splash: 60, recoil: 18, flash: 2.4, front: 0.65, scrap: 150, boss: true, sound: 'shoot_titan', tip: 'Every weapon the machines have, on one hull.' }),
  sentry:   mob('sentry', 'Sentry', { hp: 90, speed: 0, radius: 16, mass: 40, fireCd: 0.19, dmg: 7.5, bulletSpeed: 780, bulletLife: 0.6 }),
  drone:    mob('drone', 'Drone', { hp: 1, speed: 330, turn: 8, accel: 5, radius: 11, mass: 0.1, fireCd: 0.34, dmg: 7, bulletSpeed: 780, bulletLife: 0.6 }),
});
const MOB_EYE = { skitter: '#ff5a2a', raider: '#ff5a2a', lancer: '#ff5ad0', brute: '#ff5a2a', mortar: '#ffb02a', mender: '#5df08a', carrier: '#ff5a2a', jugg: '#ff3a2a', overseer: '#ff3a2a', goliath: '#ff3a2a' };

// Hand-written opening: each wave adds one idea, then mixes it with the old ones
const WAVES = [
  { n: 'First contact', g: [['skitter', 7]] },
  { n: 'Gun buggies', g: [['skitter', 6], ['raider', 3]] },
  { n: 'Raiding party', g: [['raider', 5], ['skitter', 8]] },
  { n: 'Long guns', g: [['raider', 4], ['lancer', 2], ['skitter', 7]] },
  { n: 'Juggernaut', g: [['jugg', 1], ['skitter', 8], ['raider', 3]] },
  { n: 'Shield wall', g: [['brute', 2], ['raider', 5], ['skitter', 8]] },
  { n: 'Incoming', g: [['mortar', 2], ['raider', 6], ['lancer', 2], ['skitter', 8]] },
  { n: 'Field medics', g: [['mender', 2], ['brute', 3], ['raider', 6], ['lancer', 2]] },
  { n: 'The hive', g: [['carrier', 2], ['mortar', 2], ['raider', 6], ['lancer', 3]] },
  { n: 'Overseer', g: [['overseer', 1], ['skitter', 12], ['raider', 5]] },
];
const WAVE_THEMES = [
  { n: 'Swarm', w: { skitter: 6, raider: 2, carrier: 1.2 } }, { n: 'Armor column', w: { brute: 4, mender: 1.4, raider: 2 } },
  { n: 'Artillery night', w: { mortar: 3, lancer: 3, raider: 2, brute: 1 } }, { n: 'Combined arms', w: { skitter: 2, raider: 3, lancer: 2, brute: 2, mortar: 1.6, mender: 1.2, carrier: 0.7 } },
];
const BOSS_ORDER = ['jugg', 'overseer', 'goliath'];
function buildWave(n) {
  if (n <= WAVES.length) return WAVES[n - 1];
  const rng = mulberry32(n * 7717 + ((Math.random() * 1e6) | 0)), boss = n % 5 === 0, th = WAVE_THEMES[(rng() * WAVE_THEMES.length) | 0];
  let budget = (36 + (n - 10) * 7) * (boss ? 0.6 : 1), sum = 0; const cnt = {}; for (const k in th.w) sum += th.w[k];
  while (budget > 0) { let r = rng() * sum, id = 'raider'; for (const k in th.w) { r -= th.w[k]; if (r <= 0) { id = k; break; } } cnt[id] = (cnt[id] || 0) + (id === 'skitter' ? 3 : 1); budget -= CLASSES[id].cost * (id === 'skitter' ? 3 : 1); }
  const g = Object.keys(cnt).map((k) => [k, cnt[k]]), b = BOSS_ORDER[(n / 5 - 1) % 3 | 0];
  if (boss) g.unshift([b, n >= 25 ? 2 : 1]);
  return { n: boss ? CLASSES[b].name : th.n, g };
}

// ---------- modules: permanent for the run ----------
const RARITY = { common: { n: 'Common', c: '#c9c2a8', w: 60 }, rare: { n: 'Rare', c: '#5fb0ff', w: 30 }, epic: { n: 'Epic', c: '#ffb03a', w: 10 } };
const MODULES = {
  heavy:   { n: 'Heavy shells', r: 'common', max: 5, d: () => '+18% shell damage', i: 'M3 8.500h10q6 1 8 3.500q-2 2.500-8 3.500H3z M8 8.500v7' },
  auto:    { n: 'Autoloader', r: 'common', max: 5, d: () => '12% faster reload', i: 'M19 8a8 8 0 1 0 1 6 M20 3v5h-5' },
  velocity:{ n: 'Long barrel', r: 'common', max: 3, d: () => '+20% shell speed and range, +6% damage', i: 'M3 8h8 M3 12h15 M3 16h8 M14 7l6 5-6 5' },
  crit:    { n: 'Weak-spot optics', r: 'common', max: 3, d: (l) => `${l * 10}% of hits deal triple damage`, i: 'M12 5a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M12 2v5 M12 17v5 M2 12h5 M17 12h5' },
  cryo:    { n: 'Cryo shells', r: 'common', max: 3, d: (l) => `Hits slow machines by ${20 + l * 10}% for 2 s`, i: 'M12 3v18 M4.200 7.500l15.600 9 M19.800 7.500l-15.600 9 M9.500 4.500L12 7l2.500-2.500 M9.500 19.500L12 17l2.500 2.500' },
  plate:   { n: 'Armor plating', r: 'common', max: 5, d: () => '+25 maximum armor, filled right away', i: 'M5 4h14v8q0 6-7 9q-7-3-7-9z M5 10h14 M12 4v17' },
  mech:    { n: 'Field mechanic', r: 'common', max: 3, d: () => 'Armor repairs itself faster and sooner', i: 'M15 4a5 5 0 0 0-5 6.500L4 16.500 7.500 20l6-6A5 5 0 0 0 20 9l-3.500 2.500L13 8z' },
  turbo:   { n: 'Turbocharger', r: 'common', max: 4, d: () => '+10% driving speed', i: 'M4 18a9 9 0 1 1 16 0 M12 15l5-6 M8 18h8' },
  over:    { n: 'Overclock', r: 'common', max: 3, d: () => 'Tank ability recharges 18% faster', i: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16 M12 8v4l3 2' },
  magnet:  { n: 'Scrap magnet', r: 'common', max: 3, d: () => '+70% pickup range, +12% scrap', i: 'M5 4v8a7 7 0 0 0 14 0V4h-5v8a2 2 0 0 1-4 0V4z M5 8h5 M14 8h5' },
  twin:    { n: 'Twin barrels', r: 'rare', max: 2, d: (l) => `Fire two shells side by side at ${56 + l * 10}% damage each`, i: 'M4 7h12l4 1.500-4 1.500H4z M4 14h12l4 1.500-4 1.500H4z' },
  pierce:  { n: 'Tungsten core', r: 'rare', max: 3, d: (l) => `Shells pass through ${l} machine${l > 1 ? 's' : ''}`, i: 'M2 12h19 M17 7l5 5-5 5 M8 5v14 M12 5v14' },
  frag:    { n: 'Shrapnel', r: 'rare', max: 3, d: (l) => `Destroyed machines burst into ${3 + l * 2} fragments`, i: 'M12 9V3 M12 15v6 M9 12H3 M15 12h6 M9.500 9.500L5 5 M14.500 14.500L19 19 M14.500 9.500L19 5 M9.500 14.500L5 19' },
  fire:    { n: 'Incendiary', r: 'rare', max: 3, d: (l) => `Hits burn for ${(4 + l * 4)} damage a second`, i: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2.500-6.500C10 9 10.500 11 11 12c1.500-2 1.800-5 1-9z' },
  arc:     { n: 'Arc coil', r: 'rare', max: 3, d: (l) => `Hits jump to ${l + 1} nearby machines`, i: 'M13 2L5 13h6l-2 9 9-12h-6z' },
  react:   { n: 'Reactive armor', r: 'rare', max: 3, d: () => 'Being hit sets off a blast around you (5 s recharge)', i: 'M4 5v14 M8 5v14 M12 8l8-4 M12 12h8 M12 16l8 4' },
  ram:     { n: 'Ram plate', r: 'rare', max: 2, d: () => 'Driving into machines hurts them, and them less you', i: 'M4 5v14l6-3V8z M10 9h7l4 3-4 3h-7' },
  cargo:   { n: 'Cargo rack', r: 'rare', max: 1, d: () => 'One more gear slot, and stacks hold one more', i: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8' },
  barrier: { n: 'Barrier', r: 'epic', max: 3, d: (l) => `A ${l * 22}-point shield that recharges after 5 s`, i: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18 M12 7.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9' },
  drone:   { n: 'Escort drone', r: 'epic', max: 2, d: () => 'A drone that flies with you and shoots', i: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M9.500 9.500L6 6 M14.500 9.500L18 6 M9.500 14.500L6 18 M14.500 14.500L18 18 M3 6h6 M15 6h6 M3 18h6 M15 18h6' },
  wind:    { n: 'Second wind', r: 'epic', max: 2, d: () => 'Once: survive a fatal hit with 60% armor', i: 'M12 20C4 14 3 10 5 7s6-2 7 1c1-3 5-4 7-1s1 7-7 13z' },
};
const MAX_MODULES = 8;
const SYNERGIES = [
  { id: 'firestorm', n: 'Firestorm', need: ['fire', 'frag'], d: 'Burning machines explode when destroyed' },
  { id: 'shatter', n: 'Shatter', need: ['cryo', 'pierce'], d: 'Slowed machines take 35% more damage' },
  { id: 'conduct', n: 'Conductor', need: ['arc', 'cryo'], d: 'Arcs jump to two more machines' },
  { id: 'aegis', n: 'Aegis', need: ['barrier', 'react'], d: 'A broken barrier releases a shockwave' },
  { id: 'wreckball', n: 'Wrecking ball', need: ['ram', 'turbo'], d: 'Ramming hits twice as hard' },
];

// ---------- armory: permanent for every run, bought with cores ----------
const ARMORY = {
  hull:    { n: 'Hull reinforcement', d: '+6% armor', max: 5, cost: [4, 7, 11, 16, 22] },
  gun:     { n: 'Gun works', d: '+5% damage', max: 5, cost: [4, 7, 11, 16, 22] },
  engine:  { n: 'Engine tuning', d: '+4% speed', max: 3, cost: [5, 9, 14] },
  pockets: { n: 'Field kit', d: 'Start with more gear', max: 3, cost: [4, 9, 16], lv: ['a repair kit', 'a repair kit and an airstrike', 'a repair kit, an airstrike and a sentry gun'] },
  funds:   { n: 'War chest', d: '+30 starting scrap', max: 4, cost: [3, 6, 10, 15] },
  luck:    { n: 'Quartermaster', d: 'Rare modules show up more often', max: 3, cost: [8, 14, 22] },
  reroll:  { n: 'Second opinion', d: '+1 free reroll per run', max: 3, cost: [5, 9, 14] },
  scav:    { n: 'Scavenger', d: 'Caches hold 20% more', max: 3, cost: [4, 8, 13] },
  reserve: { n: 'Reserve crew', d: 'Survive one fatal hit per run', max: 1, cost: [40] },
};
const SHOP = [['repair', 16], ['shield', 20], ['mines', 18], ['emp', 28], ['sentry', 34], ['airstrike', 42], ['homing', 24], ['railgun', 28]];
const LOOT = { repair: 24, shield: 10, speed: 5, triple: 7, rapid: 8, homing: 8, ricochet: 5, damage: 8, railgun: 6, airstrike: 9, sentry: 9, emp: 8, mines: 8 };
const rollLoot = () => { let s = 0; for (const k in LOOT) s += LOOT[k]; let r = Math.random() * s; for (const k in LOOT) { r -= LOOT[k]; if (r <= 0) return k; } return 'repair'; };

// ---------- one shared path map for the whole horde ----------
class FlowField {
  constructor(w, big) {
    this.w = w; this.big = big; const N = w.w * w.h; this.d = new Float32Array(N).fill(1e9); this.heap = new MinHeap(N * 9 + 64); this.done = new Uint8Array(N); this.ok = null;
    if (big) { const st = (x, y) => { const t = w.tileAt(x, y); return t === T_WALL || t === T_WATER; }; this.ok = new Uint8Array(N); for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) this.ok[y * w.w + x] = st(x, y) || st(x + 1, y) || st(x - 1, y) || st(x, y + 1) || st(x, y - 1) ? 0 : 1; }
  }
  pass(i) { return this.big ? this.ok[i] === 1 : this.w.walkable(i); }
  build(x, y) {
    const W = this.w, w = W.w, h = W.h, d = this.d, H = this.heap; d.fill(1e9); this.done.fill(0); H.clear(d);
    const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE);
    for (let r = 0; r <= 3 && H.size === 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (this.pass(q) && d[q] > 1e8) { d[q] = Math.hypot(i, j); H.push(q); } }
    while (H.size) {
      const c = H.pop(); if (this.done[c]) continue; this.done[c] = 1; const x0 = c % w, y0 = (c / w) | 0;
      for (let k = 0; k < 8; k++) {
        const X = x0 + DX8[k], Y = y0 + DY8[k]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const n = Y * w + X; if (this.done[n] || !this.pass(n)) continue;
        if (k > 3 && (!this.pass(y0 * w + X) || !this.pass(Y * w + x0))) continue;
        const nd = d[c] + (k > 3 ? 1.414 : 1) + (this.big ? 0 : W.extraCost[n] * 0.7); if (nd < d[n]) { d[n] = nd; H.push(n); }
      }
    }
  }
  at(x, y) { return this.d[this.w.indexAt(x, y)]; }
  dir(x, y) {
    const W = this.w, w = W.w; let i = W.indexAt(x, y), bx = 0, by = 0;
    for (let step = 0; step < 2; step++) {
      const x0 = i % w, y0 = (i / w) | 0; let b = this.d[i], bi = -1;
      for (let k = 0; k < 8; k++) { const X = x0 + DX8[k], Y = y0 + DY8[k]; if (X < 0 || Y < 0 || X >= w || Y >= W.h) continue; const n = Y * w + X; if (this.d[n] >= b) continue; if (k > 3 && (!this.pass(y0 * w + X) || !this.pass(Y * w + x0))) continue; b = this.d[n]; bi = n; }
      if (bi < 0) break;
      const tx = (bi % w) * TILE + 32 - x, ty = ((bi / w) | 0) * TILE + 32 - y, l = Math.hypot(tx, ty) || 1, k = step ? 0.6 : 1; bx += (tx / l) * k; by += (ty / l) * k; i = bi;
    }
    const l = Math.hypot(bx, by); return l > 0.01 ? [bx / l, by / l] : [0, 0];
  }
}

// ---------- machine minds: one simple, readable behaviour each ----------
class MobBrain {
  constructor(t, g) { this.t = t; this.game = g; this.skill = { turret: t.cls.boss ? 2.6 : 5 }; this.state = 'ROAM'; this.tT = 0; this.tg = null; this.los = false; this.cd = rand(0.8, 1.8); this.ph = 0; this.phT = 0; this.sd = chance(0.5) ? 1 : -1; this.sT = rand(1, 3); this.burst = 0; this.stuck = 0; this.lx = t.x; this.ly = t.y; this.sc = 0.6; this.move = 0; this.un = 0; }
  reset() {} hear() {} onDamaged() {} onPickup() {} onTeleport() {}
  update(dt) {
    const t = this.t, g = this.game, inp = t.input; inp.fire = false; inp.mx = inp.my = 0;
    if (t.stunT > 0) { t.laser = null; return; }
    this.tT -= dt; if (this.tT <= 0) { this.tT = 0.2 + rand(0, 0.1); this.tg = g.mobTarget(t); this.los = !!this.tg && g.world.los(t.x, t.y, this.tg.x, this.tg.y); }
    const tg = this.tg; if (!tg || !tg.alive) return;
    const dx = tg.x - t.x, dy = tg.y - t.y, d = Math.hypot(dx, dy) || 1, k = this.cd > 0 ? (this.cd -= dt) : 0; void k;
    this.ux = dx / d; this.uy = dy / d; this.sT -= dt; if (this.sT <= 0) { this.sT = rand(1.2, 3); this.sd = -this.sd; }
    inp.aim = Math.atan2(dy, dx);
    let mv = this[t.clsId](tg, d, dt) || [0, 0];
    // keep a little space between hulls so packs do not turn into one blob
    let sx = 0, sy = 0; for (const o of g.mobs) { if (o === t) continue; const ox = t.x - o.x, oy = t.y - o.y, rr = t.r + o.r + 14, q = ox * ox + oy * oy; if (q < rr * rr && q > 0.5) { const l = Math.sqrt(q), f = (rr - l) / rr; sx += (ox / l) * f; sy += (oy / l) * f; } }
    let mx = mv[0] + sx * 1.1, my = mv[1] + sy * 1.1; const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    this.sc -= dt; if (this.sc <= 0) { this.sc = 0.7; if (Math.hypot(mv[0], mv[1]) > 0.5 && dist(t.x, t.y, this.lx, this.ly) < 8 && t.dashT <= 0) this.un = 0.45; this.lx = t.x; this.ly = t.y; this.ua = rand(TAU); }
    if (this.un > 0) { this.un -= dt; mx = Math.cos(this.ua); my = Math.sin(this.ua); }
    inp.mx = mx; inp.my = my;
  }
  go(d) { const t = this.t, g = this.game; if (d < 300 && this.los && g.world.walkLine(t.x, t.y, this.tg.x, this.tg.y, t.r * 0.9)) return [this.ux, this.uy]; if (this.tg !== g.player && d < 420) return [this.ux, this.uy]; const f = (t.r > 24 ? g.flowBig : g.flow); return f.at(t.x, t.y) > 1e8 ? g.flow.dir(t.x, t.y) : f.dir(t.x, t.y); }
  hold(d, near, far) { if (d > far || !this.los) return this.go(d); const s = [-this.uy * this.sd, this.ux * this.sd]; if (d < near) return [-this.ux * 0.9 + s[0] * 0.5, -this.uy * 0.9 + s[1] * 0.5]; return [s[0] * 0.75, s[1] * 0.75]; }
  skitter(tg, d) { const t = this.t, w = Math.sin(this.game.time * 7 + t.id) * 0.45, v = this.go(d); if (d < tg.r + t.r + 8) { this.game.blowSkitter(t); return v; } return d > 110 ? [v[0] - v[1] * w, v[1] + v[0] * w] : v; }
  raider(tg, d) { const t = this.t; if (this.burst > 0) { if (t.fireT <= 0) { t.input.aim += rand(-0.07, 0.07); t.input.fire = true; this.burst--; if (!this.burst) this.cd = rand(1.2, 2); } } else if (this.cd <= 0 && this.los && d < 460) this.burst = this.t.elite ? 5 : 3; return this.hold(d, 200, 330); }
  lancer(tg, d, dt) {
    const t = this.t, g = this.game;
    if (this.ph === 1) {
      this.phT -= dt; const lock = this.phT < 0.32; if (!lock) { this.aimA = t.turret; if (!this.los) { this.ph = 0; t.laser = null; this.cd = 0.8; return this.go(d); } } else t.input.aim = this.aimA;
      t.laser = { a: this.aimA, k: 1 - this.phT / 1.25, lock };
      if (this.phT <= 0) { const m = t.muzzle(); g.fireRail(t, m.x, m.y, this.aimA, t.cls.dmg * t.mods.dmg, '#ff5ad0'); FX.muzzle(m.x, m.y, this.aimA, 1); Sound.play('rail', t.x, t.y, 0.8); t.recoil = 9; t.laser = null; this.ph = 0; this.cd = rand(2.2, 3.4); }
      return [0, 0];
    }
    if (this.cd <= 0 && this.los && d < 720) { this.ph = 1; this.phT = 1.25; this.aimA = t.turret; Sound.play('charge', t.x, t.y, 0.6); }
    return this.hold(d, 330, 600);
  }
  brute(tg, d, dt) { return this.charger(tg, d, dt, 330, 0.75, 0.6) || this.go(d); }
  charger(tg, d, dt, range, wind, dur) {
    const t = this.t;
    if (this.ph === 1) { this.phT -= dt; if (this.phT > 0.25) this.aimA = Math.atan2(tg.y - t.y, tg.x - t.x); t.input.aim = this.aimA; t.angle = rotateToward(t.angle, this.aimA, 4 * dt); t.chargeTell = { a: this.aimA, k: 1 - this.phT / wind, len: t.cls.dashSpeed * dur }; if (chance(0.5)) FX.exhaust(t.x - Math.cos(t.angle) * t.r, t.y - Math.sin(t.angle) * t.r, t.angle + Math.PI, true); if (this.phT <= 0) { this.ph = 2; this.phT = dur; t.dashDir = this.aimA; t.dashT = dur; t.chargeTell = null; Sound.play('dash', t.x, t.y, 0.8); } return [0, 0]; }
    if (this.ph === 2) { this.phT -= dt; const sp = Math.hypot(t.vx, t.vy); if (this.phT < dur - 0.2 && sp < t.cls.dashSpeed * 0.3) { t.dashT = 0; t.stunT = t.cls.boss ? 1.6 : 1.1; this.game.camera.addTrauma(0.25); FX.ring(t.x, t.y, 10, 90, '#ffe2a0', 0.4, 5); Sound.play('wall', t.x, t.y, 1); this.ph = 0; this.cd = 2.6; } else if (this.phT <= 0) { this.ph = 0; this.cd = rand(2.4, 3.8); } return [Math.cos(t.dashDir), Math.sin(t.dashDir)]; }
    if (this.cd <= 0 && this.los && d < range && d > 90) { this.ph = 1; this.phT = wind; this.aimA = t.input.aim; Sound.play('rev', t.x, t.y, 0.8); return [0, 0]; }
    return null;
  }
  mortar(tg, d) { const t = this.t, g = this.game; if (this.cd <= 0 && d < 760 && d > 150) { this.cd = rand(2.6, 3.6); const a = rand(TAU), e = rand(0, 46); g.lob(t, tg.x + tg.vx * 0.9 + Math.cos(a) * e, tg.y + tg.vy * 0.9 + Math.sin(a) * e, 68, t.cls.dmg * t.mods.dmg, 1.45); t.recoil = 9; } return d > 560 ? this.go(d) : d < 330 ? [-this.ux * 0.8, -this.uy * 0.8] : [0, 0]; }
  mender(tg, d, dt) {
    const t = this.t, g = this.game; let best = null, bs = 1e9; t.heals = [];
    for (const o of g.mobs) { if (o === t || o.clsId === 'mender' || o.clsId === 'skitter') continue; const q = dist(t.x, t.y, o.x, o.y); if (q < 190 && o.hp < o.maxHp && t.heals.length < 3) { t.heals.push(o); o.hp = Math.min(o.maxHp, o.hp + (o.cls.boss ? 14 : 9 + o.maxHp * 0.03) * dt); } if (q < bs) { bs = q; best = o; } }
    if (d < 260) return [-this.ux, -this.uy]; if (best && bs > 110) { const l = bs || 1, x = (best.x - t.x) / l, y = (best.y - t.y) / l; return g.world.walkLine(t.x, t.y, best.x, best.y, t.r) ? [x, y] : this.go(d); } return best ? [0, 0] : this.hold(d, 300, 420);
  }
  carrier(tg, d) { const t = this.t, g = this.game; if (this.cd <= 0 && d < 1000) { this.cd = 6.4; const n = g.mobs.length < g.cap + 6 ? 3 : 0; for (let i = 0; i < n; i++) { const a = t.angle + Math.PI + rand(-0.9, 0.9), m = g.spawnMob('skitter', t.x + Math.cos(a) * 50, t.y + Math.sin(a) * 50, { minion: true }); m.vx = Math.cos(a) * 260; m.vy = Math.sin(a) * 260; } if (n) { FX.ring(t.x, t.y, 16, 60, '#ff8a3a', 0.4, 4); Sound.play('minedrop', t.x, t.y); } } if (this.los && d < 420 && t.fireT <= 0 && Math.sin(g.time * 1.7 + t.id) > 0.2) t.input.fire = true; return this.go(d); }

  // bosses cycle through telegraphed attacks and speed up at half health
  enraged() { return this.t.hp < this.t.maxHp * 0.5; }
  volley(n, spread, base, o) { const t = this.t, g = this.game, m = t.muzzle(); for (let i = 0; i < n; i++) g.spawnBullet(t, m.x, m.y, base + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), Object.assign({ dmg: t.cls.dmg * t.mods.dmg, color: '#ff7a4a' }, o)); FX.muzzle(m.x, m.y, base, t.cls.flash); Sound.play(t.cls.sound, t.x, t.y); t.recoil = t.cls.recoil; }
  rockets(n) { const g = this.game, t = this.t, p = this.tg; for (let i = 0; i < n; i++) { const a = rand(TAU), e = i ? rand(40, 210) : 0; g.lob(t, p.x + p.vx * 0.8 + Math.cos(a) * e, p.y + p.vy * 0.8 + Math.sin(a) * e, 72, 20 * t.mods.dmg, 1.35 + i * 0.13); } }
  summon(id, n) { const g = this.game, t = this.t; if (g.mobs.length > g.cap + 6) return; for (let i = 0; i < n; i++) { const a = rand(TAU); g.spawnMob(id, t.x + Math.cos(a) * (t.r + 34), t.y + Math.sin(a) * (t.r + 34), { minion: true }); } FX.ring(t.x, t.y, 20, 120, '#ff5a3a', 0.6, 6); Sound.play('siren', t.x, t.y, 0.5); }
  jugg(tg, d, dt) {
    const rage = this.enraged(), c = this.charger(tg, d, dt, 620, rage ? 0.7 : 0.95, 0.85); if (c) return c;
    if (this.shots > 0) { this.shT -= dt; if (this.shT <= 0) { this.shT = 0.42; this.shots--; this.volley(rage ? 5 : 3, rage ? 0.7 : 0.44, this.t.turret); } return [this.ux * 0.3, this.uy * 0.3]; }
    this.move -= dt; if (this.move <= 0 && this.los) { this.move = rage ? 2.6 : 3.6; this.seq = ((this.seq || 0) + 1) % 3; if (this.seq === 0) this.rockets(rage ? 8 : 5); else if (this.seq === 1) { this.shots = 3; this.shT = 0.3; } else if (rage) this.summon('skitter', 4); }
    return this.go(d);
  }
  overseer(tg, d, dt) {
    const t = this.t, g = this.game, rage = this.enraged();
    if (this.ph === 3) { this.phT -= dt; this.shT -= dt; this.spin = (this.spin || 0) + dt * (rage ? 1.5 : 1.1) * this.sd; if (this.shT <= 0) { this.shT = 0.13; const arms = rage ? 5 : 4; for (let i = 0; i < arms; i++) { const a = this.spin + (i / arms) * TAU; g.spawnBullet(t, t.x + Math.cos(a) * 40, t.y + Math.sin(a) * 40, a, { dmg: t.cls.dmg * t.mods.dmg, color: '#ff6a5a', life: 2.4 }); } Sound.play('shoot_scout', t.x, t.y, 0.3); } if (this.phT <= 0) { this.ph = 0; this.move = 2.2; } return [0, 0]; }
    if (this.ph === 1) { this.phT -= dt; const lock = this.phT < 0.4; if (!lock) this.aimA = t.turret; else t.input.aim = this.aimA; t.laser = { a: this.aimA, k: 1 - this.phT / 1.3, lock, fan: rage ? 0.34 : 0.22 }; if (this.phT <= 0) { for (const o of [-1, 0, 1]) { const a = this.aimA + o * (rage ? 0.34 : 0.22); g.fireRail(t, t.x + Math.cos(a) * 46, t.y + Math.sin(a) * 46, a, 24 * t.mods.dmg, '#ff5a4a'); } Sound.play('rail', t.x, t.y); t.laser = null; t.recoil = 8; this.ph = 0; this.move = 1.8; } return [0, 0]; }
    this.move -= dt; if (this.move <= 0 && d < 640) { this.seq = ((this.seq || 0) + 1) % 4; if (this.seq === 1) { this.ph = 3; this.phT = rage ? 4 : 3; this.shT = 0.5; Sound.play('charge', t.x, t.y); } else if (this.seq === 2 && this.los) { this.ph = 1; this.phT = 1.3; this.aimA = t.turret; Sound.play('charge', t.x, t.y, 0.8); } else if (this.seq === 3) { this.summon(rage ? 'raider' : 'skitter', rage ? 3 : 4); this.move = 2.6; } else { this.volley(rage ? 11 : 7, 1.5, t.turret, { speed: 340 }); this.move = 1.5; } }
    return this.hold(d, 210, 380);
  }
  goliath(tg, d, dt) {
    const rage = this.enraged(), t = this.t, g = this.game, c = this.charger(tg, d, dt, 560, 1, 0.8); if (c) return c;
    if (this.shots > 0) { this.shT -= dt; if (this.shT <= 0) { this.shT = rage ? 0.26 : 0.36; this.shots--; const k = this.shots % 2 ? 17 : -17, m = t.muzzle(), a = t.turret + rand(-0.05, 0.05); g.spawnBullet(t, m.x - Math.sin(a) * k, m.y + Math.cos(a) * k, a, { dmg: t.cls.dmg * t.mods.dmg, color: '#ff8a3a' }); FX.muzzle(m.x - Math.sin(a) * k, m.y + Math.cos(a) * k, a, 2); Sound.play('shoot_titan', t.x, t.y); t.recoil = 14; } return [this.ux * 0.25, this.uy * 0.25]; }
    this.move -= dt; if (this.move <= 0) { this.move = rage ? 2.3 : 3.2; this.seq = ((this.seq || 0) + 1) % 4; if (this.seq === 0) { this.shots = rage ? 10 : 6; this.shT = 0.2; } else if (this.seq === 1) { for (let i = 1; i <= 7; i++) g.lob(t, t.x + this.ux * i * 95, t.y + this.uy * i * 95, 78, 24 * t.mods.dmg, 0.9 + i * 0.12); } else if (this.seq === 2) { const n = rage ? 22 : 16, o = rand(TAU); for (let i = 0; i < n; i++) { const a = o + (i / n) * TAU; g.spawnBullet(t, t.x + Math.cos(a) * 56, t.y + Math.sin(a) * 56, a, { dmg: 12 * t.mods.dmg, speed: 270, splash: 0, r: 6, life: 2.4, color: '#ff6a5a' }); } FX.ring(t.x, t.y, 30, 130, '#ff8a4a', 0.5, 7); Sound.play('barrage', t.x, t.y); } else this.summon(rage ? 'brute' : 'raider', rage ? 1 : 3); }
    return this.go(d);
  }
}
class SentryBrain {
  constructor(t, g, life) { this.t = t; this.game = g; this.skill = { turret: 9 }; this.life = life; this.tT = 0; this.state = 'ATTACK'; }
  reset() {} hear() {} onDamaged() {} onPickup() {} onTeleport() {}
  update(dt) {
    const t = this.t, g = this.game; t.input.fire = false; this.life -= dt; if (this.life <= 0) { t.alive = false; FX.ring(t.x, t.y, 6, 40, '#a9bf6a', 0.4, 3); return; }
    this.tT -= dt; if (this.tT <= 0 || !this.tg || !this.tg.alive) { this.tT = 0.25; this.tg = g.nearestMob(t.x, t.y, 440, true); }
    if (!this.tg) { t.input.aim = t.turret + 0.4 * dt; return; }
    const o = this.tg, ti = dist(t.x, t.y, o.x, o.y) / t.cls.bulletSpeed; t.input.aim = Math.atan2(o.y + o.vy * ti - t.y, o.x + o.vx * ti - t.x); t.input.fire = Math.abs(angDiff(t.turret, t.input.aim)) < 0.12;
  }
}
class DroneBrain {
  constructor(t, g, k) { this.t = t; this.game = g; this.k = k; this.skill = { turret: 12 }; this.tT = 0; this.state = 'ATTACK'; }
  reset() {} hear() {} onDamaged() {} onPickup() {} onTeleport() {}
  update(dt) {
    const t = this.t, g = this.game, p = g.player, a = g.time * 0.9 + this.k * Math.PI, tx = p.x + Math.cos(a) * 74, ty = p.y + Math.sin(a) * 74, dx = tx - t.x, dy = ty - t.y, d = Math.hypot(dx, dy) || 1, s = Math.min(1, d / 60);
    if (d > 900) { t.x = p.x; t.y = p.y; } t.input.mx = (dx / d) * s; t.input.my = (dy / d) * s; t.input.fire = false;
    this.tT -= dt; if (this.tT <= 0 || !this.tg || !this.tg.alive) { this.tT = 0.3; this.tg = g.nearestMob(t.x, t.y, 400, true); }
    if (!this.tg) { t.input.aim = p.turret; return; } const o = this.tg; t.input.aim = Math.atan2(o.y - t.y, o.x - t.x); t.input.fire = p.alive && Math.abs(angDiff(t.turret, t.input.aim)) < 0.14;
  }
}

const DIFF_SURV = { easy: { hp: 0.8, dmg: 0.62, scrap: 1.15 }, normal: { hp: 1, dmg: 0.9, scrap: 1 }, hard: { hp: 1.18, dmg: 1.2, scrap: 1 }, insane: { hp: 1.4, dmg: 1.5, scrap: 0.95 }, adaptive: { hp: 1, dmg: 0.95, scrap: 1 } };

class SurvivalGame extends Game {
  // called by the base constructor once the world exists
  spawnTanks() {
    const cfg = this.cfg, w = this.world, S = SURVIVAL_MAP, T = TILE;
    this.isTeam = true; this.D = DIFF_SURV[cfg.difficulty] || DIFF_SURV.normal; this.armory = cfg.armory || {};
    this.mobs = []; this.cap = cfg.quality === 'low' ? 18 : 26; this.queue = []; this.wave = 0; this.waveInfo = null; this.phase = 'rest'; this.restT = 32; this.restMax = 32; this.waveT = 0;
    this.dir = 'build'; this.dirTm = 0; this.spawnT = 0; this.intensity = 0; this.warnings = []; this.boss = null; this.bossGhost = 1;
    this.scrap = 20 + 30 * (this.armory.funds || 0); this.scrapEarned = 0; this.cores = 0; this.kills = 0; this.combo = 0; this.comboT = 0; this.elitesDown = 0; this.bossesDown = 0;
    this.levels = {}; this.lastNew = null; this.rerolls = this.armory.reroll || 0; this.lives = this.armory.reserve || 0; this.slotsN = 4; this.stack = 3; this.slots = [null, null, null, null];
    this.barrier = 0; this.barrierMax = 0; this.barrierT = 0; this.reactT = 0; this.arcT = 0; this.syn = {};
    this.strikes = []; this.planes = []; this.arcs = []; this.burnT = 0; this.dialog = null; this.dialogQ = []; this.seen = {}; this.darkness = 0.18; this.nightK = 0.18; this.tipQ = [];
    this.depot = { x: S.depot.x * T, y: S.depot.y * T, sx: 32.5 * T, sy: 26 * T };
    this.pois = S.pois.map((p) => ({ id: p.id, name: p.name, x: p.x * T, y: p.y * T, st: this.world.structs.find((s) => s.type === ({ power: 'windmill', repair: 'repairbay' }[p.id] || p.id)), prog: 0, need: p.id === 'vault' ? 3 : 3.2, on: false, found: false }));
    this.poi = (id) => this.pois.find((p) => p.id === id);
    for (const p of this.pois) if (p.st) { p.st.active = false; p.st.cells = 0; p.st.aim = undefined; p.st.recoil = 0; }
    this.cells = shuffle(S.cells).slice(0, 4).map(([x, y]) => ({ x: x * T, y: y * T, taken: false })); this.cellsHeld = 0; this.batT = 6;
    this.caches = S.caches.map(([x, y]) => ({ x: x * T, y: y * T, on: false, back: 0, t: rand(9), fall: 0 })); shuffle(this.caches).slice(0, 10).forEach((c) => { c.on = true; });
    this.fog = new Uint8Array(w.w * w.h); this.fogC = makeCanvas(w.w, w.h); const fg = this.fogC.getContext('2d'); fg.fillStyle = '#17170f'; fg.fillRect(0, 0, w.w, w.h); this.fogT = 0;
    this.flow = new FlowField(w, false); this.flowBig = new FlowField(w, true); this.flowT = 0;
    const p = (this.player = new Tank({ name: cfg.playerName || 'You', isPlayer: true, team: 0, color: cfg.playerColor, cls: cfg.playerClass, skin: cfg.playerSkin }));
    this.tanks.push(p); this.recalc(true); p.resetForSpawn(this.depot.sx, this.depot.sy + 40, Math.PI / 2);
    const kit = this.armory.pockets || 0; if (kit > 0) this.addItem('repair', 1, true); if (kit > 1) this.addItem('airstrike', 1, true); if (kit > 2) this.addItem('sentry', 1, true);
    this.reveal(p.x, p.y, 8); this.timeLeft = Infinity;
  }
  goalText() { return 'Survival · scout the valley before the machines arrive'; }

  computeLights() {
    const lamps = [], T = TILE;
    for (const s of this.world.structs) { const d = STRUCTS[s.type]; for (const g of d.glow || []) lamps.push({ x: s.tx * T + g.x, y: s.ty * T + g.y - 24, r: g.r, color: g.color, bare: true, a: 0.8 }); }
    for (const r of SURVIVAL_MAP.roads) { let acc = 180; for (let i = 1; i < r.pts.length; i++) { const [x0, y0] = r.pts[i - 1], [x1, y1] = r.pts[i], L = Math.hypot(x1 - x0, y1 - y0) * T; for (let d = 0; d < L; d += 20) { acc += 20; if (acc < 430) continue; const k = d / L, nx = -(y1 - y0) / (L / T), ny = (x1 - x0) / (L / T), sd = lamps.length & 1 ? 1 : -1, x = lerp(x0, x1, k) * T + nx * sd * (r.w / 2 + 14), y = lerp(y0, y1, k) * T + ny * sd * (r.w / 2 + 14); const ti = this.world.indexAt(x, y); if (!this.world.walkable(ti)) continue; acc = 0; lamps.push({ x, y: y - 14, r: 230, color: '#ffd59a', off: true, road: true }); } } }
    this.lamps = lamps; this.relight();
  }
  relight() { const w = this.world, lit = (this.litGrid = new Uint8Array(w.w * w.h)); for (const l of this.lamps) { if (l.off) continue; const r = Math.ceil(l.r / TILE), cx = Math.floor(l.x / TILE), cy = Math.floor((l.y + 24) / TILE); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && cx + i >= 0 && cy + j >= 0 && cx + i < w.w && cy + j < w.h) lit[(cy + j) * w.w + cx + i] = 1; } }

  // ---------- modules ----------
  lv(id) { return this.levels[id] || 0; }
  recalc(full) {
    const p = this.player, A = this.armory, L = (id) => this.lv(id);
    p.mods = Object.assign({}, NO_MODS, { dmg: (1 + 0.18 * L('heavy') + 0.06 * L('velocity')) * (1 + 0.05 * (A.gun || 0)), cd: Math.pow(0.88, L('auto')), bs: 1 + 0.2 * L('velocity'), speed: (1 + 0.1 * L('turbo')) * (1 + 0.04 * (A.engine || 0)), abil: Math.pow(0.82, L('over')), twin: L('twin'), pierce: L('pierce'), crit: 0.1 * L('crit') });
    const mh = Math.round(p.cls.hp * (1 + 0.06 * (A.hull || 0)) + 25 * L('plate')), gain = mh - p.maxHp; p.maxHp = mh; p.hp = full ? mh : Math.min(mh, p.hp + Math.max(0, gain));
    p.regen = 0.02 + 0.014 * L('mech'); p.regenDelay = 6 - L('mech'); this.barrierMax = 22 * L('barrier');
    this.magnet = 95 * (1 + 0.7 * L('magnet')); this.stack = 3 + L('cargo'); while (this.slots.length < this.slotsN + L('cargo')) this.slots.push(null);
    this.syn = {}; for (const s of SYNERGIES) if (s.need.every((k) => L(k) > 0)) this.syn[s.id] = true;
    const have = this.tanks.filter((t) => t.clsId === 'drone').length; for (let i = have; i < L('drone'); i++) { const d = new Tank({ name: 'Drone', isBot: true, team: 0, color: p.color, cls: 'drone', ghost: true }); d.brain = new DroneBrain(d, this, i); d.flying = true; d.regen = 0; d.resetForSpawn(p.x, p.y - 60, 0); d.spawnProt = 0; this.tanks.push(d); }
  }
  rollChoices(minRarity) {
    const owned = Object.keys(this.levels).filter((k) => this.levels[k] > 0), full = owned.length >= MAX_MODULES, luck = 1 + 0.35 * (this.armory.luck || 0) + this.wave * 0.02, out = [];
    let pool = Object.keys(MODULES).filter((k) => this.lv(k) < MODULES[k].max && (!full || this.lv(k) > 0)); if (minRarity) { const p2 = pool.filter((k) => MODULES[k].r === 'epic' || (minRarity === 'rare' && MODULES[k].r === 'rare')); if (p2.length >= 2) pool = p2; }
    while (out.length < 3 && pool.length) {
      let sum = 0; const wt = pool.map((k) => { const m = MODULES[k]; let v = RARITY[m.r].w / (m.r === 'common' ? 10 : m.r === 'rare' ? 8 : 3) * (m.r === 'common' ? 1 : luck); if (this.lv(k)) v *= 1.5; for (const s of SYNERGIES) if (!this.lv(k) && s.need.includes(k) && s.need.some((q) => q !== k && this.lv(q))) v *= 1.6; sum += v; return v; });
      let r = Math.random() * sum, i = 0; while (i < pool.length - 1 && (r -= wt[i]) > 0) i++; out.push(pool[i]); pool.splice(i, 1);
    }
    return out;
  }
  queueDialog(d, delay = 0) { this.dialogQ.push(Object.assign({ delay }, d)); }
  openDraft(title, sub, rarity) { this.queueDialog({ type: 'draft', title, sub, rarity }, 0.9); }
  chooseModule(id) { const l = (this.levels[id] = this.lv(id) + 1), before = Object.keys(this.syn); if (id === 'wind') this.lives++; this.recalc(); Sound.play('upgrade'); FX.pickup(this.player.x, this.player.y, RARITY[MODULES[id].r].c); this.dialog = null; for (const s of SYNERGIES) if (this.syn[s.id] && !before.includes(s.id)) { this.announce(s.n, s.d, '#ffb03a', 2.6); Sound.play('announce'); } void l; }
  rerollCost() { return this.rerolls > 0 ? 0 : 15 + (this.dialog && this.dialog.rr ? this.dialog.rr * 15 : 0); }
  reroll() { const c = this.rerollCost(); if (c > this.scrap || !this.dialog) return false; if (c === 0) this.rerolls--; else { this.scrap -= c; this.dialog.rr = (this.dialog.rr || 0) + 1; } this.dialog.choices = this.rollChoices(this.dialog.rarity); return true; }
  skipDraft() { this.addScrap(25); this.dialog = null; }
  draftPrice() { return 60 + 30 * (this.bought || 0); }
  buy(id) {
    const e = SHOP.find((s) => s[0] === id); let c = id === 'module' ? this.draftPrice() : id === 'fix' ? this.fixPrice() : e ? e[1] : 1e9; if (c > this.scrap || c <= 0) return false;
    if (id === 'module') { this.scrap -= c; this.bought = (this.bought || 0) + 1; this.dialog = null; this.queueDialog({ type: 'draft', title: 'Workshop module', sub: 'Fitted while you wait.', back: 'shop' }, 0); }
    else if (id === 'fix') { this.scrap -= c; this.player.hp = this.player.maxHp; } else { if (!this.addItem(id, 1)) return false; this.scrap -= c; }
    Sound.play('buy'); return true;
  }
  fixPrice() { const p = this.player; return Math.ceil((p.maxHp - p.hp) * 0.22); }
  autoDialog() { const d = this.dialog; if (!d) return; if (d.type === 'draft') this.chooseModule(pick(d.choices)); else if (d.type === 'evac') { this.dialog = null; } else this.dialog = null; }
  nearDepot() { const p = this.player; return p.alive && dist(p.x, p.y, this.depot.sx, this.depot.sy) < 175; }
  openShop() { if (!this.dialog && this.nearDepot() && this.state === 'playing') { this.dialog = { type: 'shop' }; } }

  // ---------- gear ----------
  addItem(type, n = 1, quiet) {
    for (let k = 0; k < n; k++) { let s = this.slots.find((q) => q && q.type === type && q.n < this.stack); if (s) { s.n++; s.flash = 1; } else { const i = this.slots.findIndex((q) => !q); if (i < 0) { if (!quiet) { this.addScrap(8); FX.text(this.player.x, this.player.y - 34, 'Slots full: +8 scrap', '#e8c35a', 13, 1.4); } return false; } this.slots[i] = { type, n: 1, flash: 1 }; } }
    return true;
  }
  useSlot(i) {
    const s = this.slots[i], p = this.player; if (!s || !p.alive || this.state !== 'playing' || this.dialog) return; const t = s.type;
    if (t === 'repair' && p.hp >= p.maxHp - 1) { FX.text(p.x, p.y - 34, 'Armor is full', '#efe3c2', 13, 1); Sound.play('denied'); return; }
    if (t === 'airstrike') this.callStrike(); else if (t === 'sentry') this.placeSentry(p.x - Math.cos(p.angle) * 44, p.y - Math.sin(p.angle) * 44, 45);
    else if (t === 'emp') { for (const m of this.mobs) if (dist(m.x, m.y, p.x, p.y) < 430) { m.stunT = m.cls.boss ? 1.4 : 3.5; m.takeDamage(12, p, this, 'emp'); } FX.ring(p.x, p.y, 20, 430, '#8ad8ff', 0.7, 14); FX.ring(p.x, p.y, 10, 300, '#ffffff', 0.5, 6); Sound.play('emp'); this.camera.addTrauma(0.3); }
    else if (t === 'mines') { for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; this.mines.push({ owner: p, x: p.x + Math.cos(a) * 74, y: p.y + Math.sin(a) * 74, arm: 0.6, alive: true, t: 0, spotted: false, beeped: false, sprite: makeMineSprite(p.color) }); } Sound.play('minedrop'); }
    else p.applyPowerup(t, this);
    if (--s.n <= 0) this.slots[i] = null; vibrate(15);
  }
  placeSentry(x, y, life) { const w = this.world; if (!w.walkable(w.indexAt(x, y))) { x = this.player.x; y = this.player.y; } const t = new Tank({ name: 'Sentry', isBot: true, team: 0, color: '#8aa05a', cls: 'sentry' }); t.maxHp = t.hp = 90 + this.wave * 8; t.mods = Object.assign({}, NO_MODS, { dmg: 1 + this.wave * 0.07 }); t.regen = 0; t.brain = new SentryBrain(t, this, life); t.resetForSpawn(x, y, 0); t.spawnProt = 0.4; this.tanks.push(t); FX.spawnBeam(x, y, '#a9bf6a'); Sound.play('minedrop', x, y); return t; }
  callStrike() {
    const p = this.player; let best = null, bs = 0; for (const m of this.mobs) { const d = dist(m.x, m.y, p.x, p.y); if (d > 760) continue; let s = 0; for (const o of this.mobs) if (dist(o.x, o.y, m.x, m.y) < 170) s += o.cls.boss ? 6 : o.cls.cost; if (s > bs) { bs = s; best = m; } }
    const cx = best ? best.x + best.vx * 0.8 : p.x + Math.cos(p.turret) * 300, cy = best ? best.y + best.vy * 0.8 : p.y + Math.sin(p.turret) * 300, a = Math.atan2(cy - p.y, cx - p.x) + Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let i = -3; i <= 3; i++) for (const k of i % 2 ? [-1] : [1]) this.strikes.push({ x: cx + ca * i * 78 - sa * k * 26, y: cy + sa * i * 78 + ca * k * 26, r: 105, dmg: 70 + this.wave * 6, t: 1.15 + (i + 3) * 0.09, max: 1.15 + (i + 3) * 0.09, src: p, col: '#ffd23a' });
    this.planes.push({ x: cx - ca * 1500, y: cy - sa * 1500, a, t: 0, v: 1250 }); Sound.play('plane'); Sound.play('whistle');
  }
  lob(src, x, y, r, dmg, t) { x = clamp(x, 40, this.world.pxW - 40); y = clamp(y, 40, this.world.pxH - 40); this.strikes.push({ x, y, r, dmg, t, max: t, src, col: '#ff4a32', fx: src.x, fy: src.y }); if (t < 1.6) Sound.play('missile', src.x, src.y, 0.6); }
  addScrap(n) { this.scrap += n; this.scrapEarned += Math.max(0, n); this.scrapPop = 1; }

  // ---------- horde ----------
  nearestMob(x, y, range, los) { let b = null, bd = range; for (const m of this.mobs) { const d = dist(x, y, m.x, m.y); if (d < bd && m.alive && (!los || this.world.los(x, y, m.x, m.y))) { bd = d; b = m; } } return b; }
  mobTarget(t) { const p = this.player; let b = p.alive ? p : null, bd = b ? dist(t.x, t.y, p.x, p.y) : 1e9; for (const o of this.tanks) if (o.clsId === 'sentry' && o.alive) { const d = dist(t.x, t.y, o.x, o.y); if (d < 380 && d < bd * 0.6) { bd = d; b = o; } } return b; }
  spawnMob(id, x, y, o = {}) {
    const c = CLASSES[id], w = this.wave, t = new Tank({ name: c.name, isBot: true, team: 1, color: MOB_EYE[id], cls: id });
    const nw = this.world.nearestWalkable(this.world.indexAt(x, y), 5), ti = this.world.indexAt(x, y); if (!this.world.walkable(ti) && nw >= 0) { x = (nw % this.world.w) * TILE + 32; y = ((nw / this.world.w) | 0) * TILE + 32; }
    let hp = c.hp * (1 + 0.085 * (w - 1) + (w > 10 ? (w - 10) * 0.05 : 0)) * this.D.hp; if (c.boss) hp = c.hp * this.D.hp * (1 + Math.max(0, Math.floor(w / 5) - 1 - BOSS_ORDER.indexOf(id)) * 0.55);
    t.mods = Object.assign({}, NO_MODS, { dmg: this.D.dmg * (1 + 0.035 * (w - 1)), speed: 1 + Math.min(0.25, w * 0.01) }); t.regen = 0;
    if (!c.boss && !o.minion && w >= 8 && id !== 'skitter' && chance(Math.min(0.4, 0.1 + (w - 8) * 0.025))) { t.elite = pick(['swift', 'armored', 'volatile']); t.aura = { swift: '#4fd8ff', armored: '#ffd23a', volatile: '#ff5a1e' }[t.elite]; t.scale = 1.12; if (t.elite === 'swift') t.mods.speed *= 1.4; if (t.elite === 'armored') hp *= 1.9; t.name = `${t.elite[0].toUpperCase()}${t.elite.slice(1)} ${c.name}`; }
    t.maxHp = hp; t.brain = new MobBrain(t, this); t.resetForSpawn(x, y, Math.atan2(this.player.y - y, this.player.x - x)); t.spawnProt = 0; t.minion = o.minion; this.tanks.push(t); this.mobs.push(t);
    if (c.boss) { this.boss = t; this.bossGhost = 1; this.announce(c.name, c.tip, '#ff5a4e', 3.4); Sound.play('siren'); this.camera.addTrauma(0.5); }
    else if (!this.seen[id]) { this.seen[id] = true; this.tipQ.push({ n: c.name, d: c.tip, id, t: 7 }); }
    return t;
  }
  startWave() {
    this.quietT = 0;
    if (this.phase === 'wave') return; const early = this.restT; if (early > 4 && this.wave > 0) { const b = Math.round(early * 0.8); this.addScrap(b); FX.text(this.player.x, this.player.y - 40, `Early start +${b} scrap`, '#e8c35a', 14, 1.6); }
    this.wave++; this.phase = 'wave'; this.waveT = 0; const W = (this.waveInfo = buildWave(this.wave)), Q = [];
    for (const [id, n] of W.g) { if (CLASSES[id].boss) { for (let i = 0; i < n; i++) Q.push({ ids: [id], boss: true }); continue; } const size = id === 'skitter' ? 4 : id === 'raider' ? 2 : 1; for (let left = n; left > 0; left -= size) Q.push({ ids: Array(Math.min(size, left)).fill(id) }); }
    const bosses = Q.filter((q) => q.boss), rest = shuffle(Q.filter((q) => !q.boss)); this.queue = rest; if (bosses.length) this.queue.splice(Math.min(1, rest.length), 0, ...bosses);
    this.total = this.queue.reduce((s, q) => s + q.ids.length, 0); this.dir = 'build'; this.spawnT = 0.4; this.intensity *= 0.4;
    this.announce(`Wave ${this.wave}`, W.n, '#ff7a4a', 2.4); Sound.play('wave');
    for (const c of this.caches) if (!c.on && c.back <= this.wave) { c.on = true; }
    if (this.poi('mast').on) this.supplyDrop(); if (this.poi('power').on) this.depotGuns();
  }
  depotGuns() { for (const t of this.tanks) if (t.post) { t.alive = false; } for (const k of [-1, 1]) { const s = this.placeSentry(this.depot.sx + k * 150, this.depot.sy + 6, 1e9); s.post = true; } }
  supplyDrop() { for (let k = 0; k < 60; k++) { const q = this.world.randomOpenPoint(), d = dist(q.x, q.y, this.player.x, this.player.y); if (d > 420 && d < 1100) { this.caches.push({ x: q.x, y: q.y, on: true, supply: true, fall: 3.2, t: 0, back: 1e9 }); return; } } }
  pickGate() { const p = this.player, G = SURVIVAL_MAP.gates.map((g) => ({ g, x: g.x * TILE, y: g.y * TILE })).map((q) => Object.assign(q, { d: dist(q.x, q.y, p.x, p.y) })).filter((q) => q.d > 680).sort((a, b) => a.d - b.d); return G[Math.min(G.length - 1, (Math.random() * 3) | 0)]; }
  spawnGroup() { const q = this.queue.shift(); if (!q) return; const G = this.pickGate(); this.warnings.push({ x: G.x, y: G.y, t: 1.9, max: 1.9, ids: q.ids, name: G.g.n, boss: q.boss }); if (q.boss) Sound.play('siren'); }

  // Build, peak, fade, relax: spawns follow how hard-pressed the player is, not a stopwatch
  // A machine the player cannot see that stops getting closer re-enters through a nearby gate, so a wave can never stall.
  regroup(dt) {
    const p = this.player; this.quietT = (this.quietT || 0) + dt; if (!p.alive) return;
    for (const m of this.mobs) {
      if (!m.alive) continue; const d = dist(m.x, m.y, p.x, p.y);
      if (d < 620 || m.nearD === undefined || d < m.nearD - 60) { m.nearD = d; m.farT = 0; } else m.farT += dt;
      if (m.farT > 18 || (this.quietT > 28 && d > 430 && !this.world.los(m.x, m.y, p.x, p.y))) { const G = this.pickGate(); if (!G) return; m.x = G.x; m.y = G.y; m.vx = m.vy = 0; m.nearD = dist(m.x, m.y, p.x, p.y); m.farT = 0; this.quietT = 10; this.regrouped = (this.regrouped || 0) + 1; return; }
    }
  }
  direct(dt) {
    this.regroup(dt);
    const p = this.player, near = this.mobs.reduce((n, m) => n + (dist(m.x, m.y, p.x, p.y) < 380 ? (m.cls.boss ? 3 : 1) : 0), 0);
    this.intensity = clamp(this.intensity + near * 0.018 * dt - (near ? 0.03 : 0.11) * dt, 0, 1.2); this.dirTm -= dt; this.spawnT -= dt;
    if (this.dir === 'build') { if (this.intensity > 0.82) { this.dir = 'peak'; this.dirTm = 4; } else if (this.spawnT <= 0 && this.queue.length && this.mobs.length + this.warnings.reduce((s, w) => s + w.ids.length, 0) < Math.min(this.cap, 9 + this.wave * 1.7)) { this.spawnGroup(); this.spawnT = Math.max(1.3, 4.4 - this.wave * 0.16) * (1 + this.intensity * 0.8); if (this.mobs.length < 3) this.spawnT *= 0.45; } }
    else if (this.dir === 'peak') { if (this.dirTm <= 0) { this.dir = 'fade'; this.dirTm = 9; } }
    else if (this.dir === 'fade') { if (this.intensity < 0.4 || this.mobs.length < 3 || this.dirTm <= 0) { this.dir = 'relax'; this.dirTm = 4.5; } }
    else if (this.dirTm <= 0) this.dir = 'build';
  }
  onTouch(a, b) {
    const m = a.team === 1 ? a : b, o = m === a ? b : a; if (m.team !== 1 || o.team !== 0) return;
    if (m.clsId === 'skitter') { this.blowSkitter(m); return; }
    if (o.isPlayer && this.lv('ram') && m.contactT <= 0.35) { const sp = Math.hypot(o.vx - m.vx, o.vy - m.vy); if (sp > 90) { m.contactT = 0.8; const d = sp * 0.11 * this.lv('ram') * (this.syn.wreckball ? 2 : 1) * o.mods.dmg; m.takeDamage(d, o, this, 'ram'); this.hitFeedback(o, m, d, o.x, o.y); FX.hit((a.x + b.x) / 2, (a.y + b.y) / 2, 0, -1, '#ffd27a', 1); Sound.play('hit', o.x, o.y); return; } }
    if (m.cls.contact && m.contactT <= 0 && m.stunT <= 0) { m.contactT = 0.8; const d = o.takeDamage(m.cls.contact * m.mods.dmg * (m.dashT > 0 ? 1.5 : 0.7) * (1 - 0.35 * (o.isPlayer ? this.lv('ram') : 0)), m, this, 'ram'); if (d > 0) { this.hitFeedback(m, o, d, m.x, m.y); Sound.play('hit', o.x, o.y); } }
  }
  blowSkitter(t) { if (!t.alive) return; t.alive = false; this.mobs.splice(this.mobs.indexOf(t), 1); this.explode(t.x, t.y, 62, t.cls.dmg * t.mods.dmg, t, 'boom'); }

  modDamage(t, dmg, src, kind) {
    if (t.isPlayer || (src && src.isPlayer)) this.quietT = 0;
    if (t.isPlayer) {
      if (src && this.lv('react') && this.reactT <= 0 && kind !== 'burn') { this.reactT = 5; this.blast(130, (26 + 22 * this.lv('react')) * t.mods.dmg, '#ffb347'); }
      if (this.barrier > 0) { const a = Math.min(this.barrier, dmg); this.barrier -= a; dmg -= a; FX.shieldHit(t.x + rand(-12, 12), t.y + rand(-12, 12)); Sound.play('shield', t.x, t.y, 0.7); if (this.barrier <= 0 && this.syn.aegis) this.blast(190, 60 * t.mods.dmg, '#7fd8ff'); } this.barrierT = 5;
      this.intensity = Math.min(1.2, this.intensity + (dmg / t.maxHp) * 1.2); return dmg;
    }
    if (t.team !== 1 || !src) return dmg;
    if (t.cls.front && t.stunT <= 0 && kind !== 'burn' && kind !== 'emp' && kind !== 'arc') { const a = Math.atan2(src.y - t.y, src.x - t.x); if (Math.abs(angDiff(t.angle, a)) < 0.95) { dmg *= t.cls.front; if (chance(0.5)) FX.hit(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r, Math.cos(a), Math.sin(a), '#ffffff', 0.5); t.deflT = 0.4; } }
    if (t.slowT > 0 && this.syn.shatter) dmg *= 1.35;
    if (src.isPlayer && src.mods.crit && kind !== 'burn' && kind !== 'arc' && chance(src.mods.crit)) { dmg *= 3; FX.text(t.x, t.y - t.r - 26, 'Weak spot!', '#ffb03a', 15, 0.9); }
    return dmg;
  }
  blast(r, dmg, col) { const p = this.player; FX.ring(p.x, p.y, 16, r, col, 0.4, 10); this.ps.emit(P_FLASH, p.x, p.y, { size: 50, size2: r, life: 0.18, color: col }, 1, true); Sound.play('explosion', p.x, p.y, 0.6, 0.7); for (const m of this.mobs.slice()) { const d = dist(m.x, m.y, p.x, p.y); if (d < r + m.r) { const a = Math.atan2(m.y - p.y, m.x - p.x); m.vx += Math.cos(a) * 340 / m.cls.mass; m.vy += Math.sin(a) * 340 / m.cls.mass; m.takeDamage(dmg, p, this, 'blast'); } } }
  onShellHit(src, t, dealt) {
    if (!src.isPlayer || t.team !== 1) return; const L = (k) => this.lv(k);
    if (L('fire')) t.burn = { d: (4 + 4 * L('fire')) * Math.sqrt(src.mods.dmg), t: 3 };
    if (L('cryo')) { t.slowT = 2; t.slowK = 1 - (0.2 + 0.1 * L('cryo')) * (t.cls.boss ? 0.4 : 1); }
    if (L('arc') && this.arcT <= 0) { this.arcT = 0.22; let from = t; const hit = [t], n = L('arc') + 1 + (this.syn.conduct ? 2 : 0), pts = [[t.x, t.y]]; for (let i = 0; i < n; i++) { let b = null, bd = 190; for (const m of this.mobs) if (m.alive && !hit.includes(m)) { const d = dist(from.x, from.y, m.x, m.y); if (d < bd) { bd = d; b = m; } } if (!b) break; hit.push(b); pts.push([b.x, b.y]); from = b; } if (pts.length > 1) { this.arcs.push({ pts, t: 0.18 }); Sound.play('arc', t.x, t.y, 0.7); for (const m of hit.slice(1)) m.takeDamage(Math.max(4, dealt * 0.4), src, this, 'arc'); } }
  }

  onTankKilled(v, killer, kind) {
    if (!v.alive) return;
    if (v.isPlayer) {
      if (this.lives > 0) { this.lives--; if (this.lv('wind') > 0) { /* spent */ } v.hp = v.maxHp * 0.6; v.spawnProt = 2.6; this.blast(260, 90, '#ffd23a'); this.announce('Second wind', this.lives ? `${this.lives} more in reserve` : 'That was the last one', '#ffd23a', 2.2); Sound.play('respawn'); this.intensity = 0.5; return; }
      super.onTankKilled(v, killer, kind); v.respawnT = 1e9; this.endRun(false, killer); return;
    }
    v.alive = false; v.laser = null;
    if (v.team === 0) { FX.explosion(v.x, v.y, 0.6); Sound.play('explosion', v.x, v.y, 0.6, 0.6); return; }
    const i = this.mobs.indexOf(v); if (i >= 0) this.mobs.splice(i, 1); const c = v.cls, p = this.player;
    this.kills++; p.stats.kills++; p.stats.score += c.cost * 10 || 200; this.combo++; this.comboT = 2.6; if (this.combo % 10 === 0) { const b = 4 + this.combo / 5; this.addScrap(Math.round(b)); FX.text(p.x, p.y - 48, `${this.combo} chain +${Math.round(b)}`, '#ffd23a', 17, 1.4); Sound.play('kill'); }
    FX.tankDeath(v); Sound.play('explosion', v.x, v.y, c.boss ? 1.4 : 0.7, c.boss ? 2 : clamp(v.r / 22, 0.5, 1.2)); if (dist(v.x, v.y, p.x, p.y) < 500) this.camera.addTrauma(c.boss ? 0.9 : 0.05 + v.r * 0.004);
    if (v.r > 15) { this.wrecks.push({ x: v.x, y: v.y, a: v.angle, sprite: v.sprites.wreckHull, shadow: v.sprites.shadow, life: c.boss ? 40 : 9, smoke: 0 }); if (this.wrecks.length > 16) this.wrecks.shift(); }
    if (!v.minion || chance(0.3)) this.dropMetal(v.x, v.y, c.scrap * (v.elite ? 2.2 : 1) * (1 + 0.12 * this.lv('magnet')) * this.D.scrap, v.r);
    if (v.elite) this.elitesDown++;
    if (!v.minion && !c.boss && chance(v.elite ? 0.3 : c.cost > 3 ? 0.1 : 0.035)) this.dropItem(rollLoot(), v.x, v.y);
    if (v.elite === 'volatile') this.strikes.push({ x: v.x, y: v.y, r: 105, dmg: 24 * v.mods.dmg, t: 0.8, max: 0.8, src: v, col: '#ff4a32' });
    if (this.lv('frag') && kind !== 'frag' && this.bullets.length < 150) { const n = 3 + 2 * this.lv('frag'), o = rand(TAU); for (let k = 0; k < n; k++) { const b = this.spawnBullet(p, v.x, v.y, o + (k / n) * TAU, { dmg: 7 + p.cls.dmg * 0.3 * p.mods.dmg, speed: 520, life: 0.32, r: 3, splash: 0, frag: true, color: '#ffc27a' }); b.hitIds = [v.id]; } }
    if (this.syn.firestorm && v.burn && v.burn.t > 0) { FX.explosion(v.x, v.y, 0.8, { air: true }); for (const m of this.mobs.slice()) if (dist(m.x, m.y, v.x, v.y) < 110 + m.r) m.takeDamage(24 * p.mods.dmg, p, this, 'blast'); }
    if (c.boss) { this.bossesDown++; const n = this.mobs.find((m) => m.cls.boss); this.boss = n || null; const core = 4 + Math.floor(this.wave / 5) * 2; this.cores += core; this.timeScale = 0.35; this.slowmo = 0.9; this.camera.punch = 1; for (let k = 0; k < 3; k++) this.dropItem(rollLoot(), v.x + rand(-70, 70), v.y + rand(-70, 70)); this.announce(`${c.name} destroyed`, `+${core} cores`, '#ffd23a', 2.6); Sound.play('victory'); for (const m of this.mobs.slice()) if (m.minion) m.takeDamage(1e5, p, this, 'blast'); }
  }
  dropMetal(x, y, val, r) { let v = Math.max(1, Math.round(val)); const big = Math.floor(v / 5), parts = []; for (let i = 0; i < Math.min(16, big); i++) parts.push(Math.ceil((v - (v % 5)) / Math.min(16, big))); for (let i = 0; i < v % 5; i++) parts.push(1); for (const n of parts) { const a = rand(TAU), s = rand(30, 90 + r * 2); this.scraps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 40, active: true, t: 0, kind: 'metal', n, big: n > 1 }); } if (this.scraps.length > 140) { const s = this.scraps.shift(); this.addScrap(s.n || 1); } }
  dropScrap() {}
  updateScraps(dt) {
    const p = this.player, all = this.phase === 'rest' && this.wave > 0; for (let i = this.scraps.length - 1; i >= 0; i--) {
      const s = this.scraps[i]; s.t += dt; s.life -= dt; const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy) || 1;
      if (p.alive && s.t > 0.35 && (d < this.magnet || all || s.pull)) { s.pull = true; const v = 260 + s.t * 260; s.vx = (dx / d) * v; s.vy = (dy / d) * v; } else { const k = Math.exp(-4 * dt); s.vx *= k; s.vy *= k; }
      s.x += s.vx * dt; s.y += s.vy * dt; if (p.alive && s.t > 0.3 && d < p.r + 16) { this.addScrap(s.n); Sound.play('coin', s.x, s.y, 0.6); this.scraps.splice(i, 1); } else if (s.life <= 0) this.scraps.splice(i, 1);
    }
  }
  canPickup(t) { return t.isPlayer; }
  collect(t, it) { if (this.addItem(it.type, 1)) { FX.pickup(it.x, it.y, POWERUPS[it.type].color); FX.text(t.x, t.y - 34, POWERUPS[it.type].name, POWERUPS[it.type].color, 15, 1.3); Sound.play('pickup'); } }
  crateLoot(p) { if (chance(0.28)) this.dropItem(rollLoot(), p.x, p.y); else this.dropMetal(p.x, p.y, 4, 10); }
  readyToRespawn(t) { t.respawnT = 1e9; }
  checkWin() {} checkLead() {} updateAdaptive() {}

  // ---------- exploration ----------
  reveal(x, y, r) { const w = this.world, cx = Math.floor(x / TILE), cy = Math.floor(y / TILE), g = this.fogC.getContext('2d'); let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = cx + i, Y = cy + j; if (i * i + j * j > r * r || X < 0 || Y < 0 || X >= w.w || Y >= w.h) continue; const q = Y * w.w + X; if (!this.fog[q]) { this.fog[q] = 1; g.clearRect(X, Y, 1, 1); n++; } } return n; }
  seenAt(x, y) { return this.fog[this.world.indexAt(x, y)] === 1; }
  activate(q) {
    q.on = true; if (q.st) q.st.active = true; Sound.play('upgrade'); Sound.play('capture'); FX.ring(q.x, q.y, 20, 160, '#ffd23a', 0.8, 8); this.camera.addTrauma(0.25); const say = (s) => this.announce(q.name, s, '#ffd23a', 3.2);
    if (q.id === 'mast') { say('Machines now show on the map, and supplies drop every wave'); this.reveal(this.player.x, this.player.y, 90); }
    else if (q.id === 'power') { say('Road lamps are lit and the depot guns are online'); for (const l of this.lamps) l.off = false; this.relight(); this.depotGuns(); }
    else if (q.id === 'battery') say('The howitzer fires on crowds near you');
    else if (q.id === 'repair') say('Park here to repair at any time');
    else if (q.id === 'bomber') { say('Two airstrikes and a prototype module'); this.addItem('airstrike', 2); this.openDraft('Bomber wreck', 'Something in the bomb bay still works.', 'epic'); }
    else if (q.id === 'vault') { say('Sealed since before the war'); this.addScrap(140); this.cores += 5; this.openDraft('Vault opened', '140 scrap, 5 cores and a prototype module.', 'epic'); this.queueDialog({ type: 'draft', title: 'Vault opened', sub: 'There is a second crate.', rarity: 'rare' }, 0.5); }
  }
  explore(dt) {
    const p = this.player; if (!p.alive) return; this.fogT -= dt; if (this.fogT <= 0) { this.fogT = 0.2; this.reveal(p.x, p.y, 7); }
    this.near = null;
    for (const q of this.pois) {
      const d = dist(p.x, p.y, q.x, q.y); if (!q.found && d < 430) { q.found = true; this.addScrap(12); this.announce(q.name, { mast: 'Get it transmitting to spot machines and call supplies', power: 'Start it to light the valley', battery: 'Its howitzer still turns', repair: 'Reopen it for free repairs', bomber: 'There may be something worth salvaging', vault: 'It needs three power cells from around the valley' }[q.id], '#efe3c2', 3); Sound.play('announce'); }
      if (q.id === 'repair' && q.on && d < 130) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.1 * dt); if (chance(dt * 6) && p.hp < p.maxHp) this.ps.emit(P_GLOW, p.x + rand(-20, 20), p.y + rand(-20, 20), { vy: -40, life: 0.7, size: 5, size2: 1, color: '#3ddc84' }); }
      if (q.on) continue; const can = q.id !== 'vault' || this.cellsHeld >= 3;
      if (d < 84) { this.near = q; if (can) { q.prog += dt / q.need; if (chance(dt * 9)) this.ps.emit(P_SPARK, q.x + rand(-30, 30), q.y + rand(-20, 20), { vx: rand(-80, 80), vy: rand(-120, -20), life: 0.3, size: 1.6, color: '#ffe9a8' }); if (q.prog >= 1) this.activate(q); } } else q.prog = Math.max(0, q.prog - dt * 0.4);
    }
    for (const c of this.cells) if (!c.taken && dist(p.x, p.y, c.x, c.y) < p.r + 26) { c.taken = true; this.cellsHeld++; const v = this.poi('vault'); if (v.st) v.st.cells = Math.min(3, this.cellsHeld); FX.pickup(c.x, c.y, '#4fe0ff'); Sound.play('upgrade'); if (this.cellsHeld <= 3) this.announce('Power cell', this.cellsHeld >= 3 ? 'That is enough to open the vault' : `${this.cellsHeld} of 3 for the vault`, '#4fe0ff', 2.4); else this.addScrap(40); }
    for (const c of this.caches) { if (!c.on) continue; if (c.fall > 0) { c.fall -= dt; if (c.fall <= 0) { FX.ring(c.x, c.y, 10, 60, '#ffffff', 0.4, 4); Sound.play('wall', c.x, c.y); } continue; } if (dist(p.x, p.y, c.x, c.y) < p.r + 26) { c.on = false; c.back = this.wave + 3; const k = (c.supply ? 1.8 : 1) * (1 + 0.2 * (this.armory.scav || 0)); this.dropMetal(c.x, c.y, (10 + this.wave * 1.2) * k, 20); this.dropItem(rollLoot(), c.x + 34, c.y); if (c.supply) this.dropItem(rollLoot(), c.x - 34, c.y); FX.crateBreak(c.x, c.y, this.theme); FX.pickup(c.x, c.y, '#e8c35a'); Sound.play('crate', c.x, c.y); } }
    for (let i = this.caches.length - 1; i >= 0; i--) if (this.caches[i].supply && !this.caches[i].on) this.caches.splice(i, 1);
    if (this.phase === 'rest' && this.nearDepot()) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.07 * dt);
    const b = this.poi('battery'); if (b.on && b.st) { this.batT -= dt; let best = null, bs = 0; for (const m of this.mobs) if (dist(m.x, m.y, p.x, p.y) < 700) { let s = 0; for (const o of this.mobs) if (dist(o.x, o.y, m.x, m.y) < 130) s += o.cls.cost || 8; if (s > bs) { bs = s; best = m; } } if (best) { const gx = (b.st.tx + 1) * TILE, gy = (b.st.ty + 1) * TILE; b.st.aim = rotateToward(b.st.aim || 0, Math.atan2(best.y - gy, best.x - gx), 1.4 * dt); if (this.batT <= 0) { this.batT = 7.5; b.st.recoil = 16; this.strikes.push({ x: best.x + best.vx * 1.1, y: best.y + best.vy * 1.1, r: 120, dmg: 60 + this.wave * 7, t: 1.3, max: 1.3, src: p, col: '#ffd23a', fx: gx, fy: gy }); Sound.play('shoot_titan', gx, gy, 1.2); Sound.play('whistle', best.x, best.y, 0.6); } } }
  }

  smash(t) { const w = this.world, r = t.r + 8, x0 = Math.floor((t.x - r) / TILE), x1 = Math.floor((t.x + r) / TILE), y0 = Math.floor((t.y - r) / TILE), y1 = Math.floor((t.y + r) / TILE); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) continue; const i = y * w.w + x; if (w.tiles[i] === T_BRICK && w.damageBrick(x, y, 1e4)) this.brickDestroyed(x, y); const pi = w.propGrid[i]; if (pi >= 0) { const p = w.props[pi]; if (dist(p.x, p.y, t.x, t.y) > r + 20) continue; if (p.type === 'tree') { w.setPropAlive(p, false); FX.crateBreak(p.x, p.y, { crate: '#5b4327', crateLight: this.theme.tree[1], dustColor: this.theme.dustColor }); Sound.play('crate', p.x, p.y); } else if (p.type === 'crate') this.damageProp(p, 1e4, t); else if (!(p.fuse > 0)) p.fuse = 0.05; } } }

  modeUpdate(dt) {
    const p = this.player; if (this.slowmo > 0) { this.slowmo -= dt / Math.max(0.2, this.timeScale); if (this.slowmo <= 0) this.timeScale = 1; }
    for (let i = this.tanks.length - 1; i >= 0; i--) { const t = this.tanks[i]; if (!t.alive && t !== p) this.tanks.splice(i, 1); }
    this.reactT -= dt; this.arcT -= dt; if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; } if (this.scrapPop > 0) this.scrapPop -= dt * 4; for (const s of this.slots) if (s && s.flash > 0) s.flash -= dt * 2;
    if (this.tipQ.length) { this.tipQ[0].t -= dt; if (this.tipQ[0].t <= 0) this.tipQ.shift(); }
    if (this.barrierMax) { this.barrierT -= dt; if (this.barrierT <= 0) this.barrier = Math.min(this.barrierMax, this.barrier + this.barrierMax * 0.5 * dt); }
    this.nightK = this.phase === 'wave' ? 0.7 : this.wave === 0 ? lerp(0.5, 0.12, clamp(this.restT / this.restMax, 0, 1)) : 0.3; this.darkness += clamp(this.nightK - this.darkness, -0.09 * dt, 0.09 * dt);
    // strikes, planes, burns
    for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; s.t -= dt; if (s.t <= 0) { this.strikes.splice(i, 1); this.explode(s.x, s.y, s.r, s.dmg, s.src, 'strike'); } }
    for (let i = this.planes.length - 1; i >= 0; i--) { const q = this.planes[i]; q.t += dt; q.x += Math.cos(q.a) * q.v * dt; q.y += Math.sin(q.a) * q.v * dt; if (q.t > 2.8) this.planes.splice(i, 1); }
    for (let i = this.arcs.length - 1; i >= 0; i--) if ((this.arcs[i].t -= dt) <= 0) this.arcs.splice(i, 1);
    this.burnT -= dt; if (this.burnT <= 0) { this.burnT = 0.4; for (const m of this.mobs.slice()) if (m.burn && m.burn.t > 0) { m.burn.t -= 0.4; FX.lavaBurn(m.x, m.y); m.takeDamage(m.burn.d * 0.4, p, this, 'burn'); } }
    if (this.state !== 'playing') return;
    this.explore(dt);
    this.flowT -= dt; if (this.flowT <= 0 && this.mobs.length) { this.flowT = 0.32; this.flow.build(p.x, p.y); if (this.mobs.some((m) => m.r > 24)) this.flowBig.build(p.x, p.y); }
    for (const m of this.mobs) if (m.r > 40) this.smash(m);
    for (let i = this.warnings.length - 1; i >= 0; i--) { const w = this.warnings[i]; w.t -= dt; if (w.t <= 0) { this.warnings.splice(i, 1); w.ids.forEach((id, k) => { const a = rand(TAU), r = k ? 34 : 0; this.spawnMob(id, w.x + Math.cos(a) * r, w.y + Math.sin(a) * r); }); } }
    if (this.phase === 'rest') { if (!this.dialogQ.length) this.restT -= dt; if (this.restT <= 3 && this.restT > 0 && Math.ceil(this.restT) !== this.lastTick) { this.lastTick = Math.ceil(this.restT); Sound.play('beep'); } if (this.restT <= 0) this.startWave(); }
    else {
      this.waveT += dt; this.direct(dt);
      if (!this.queue.length && !this.mobs.length && !this.warnings.length) this.waveClear();
      else if (!this.queue.length && this.mobs.length <= 3) for (const m of this.mobs) m.marked = true;
    }
    if (this.dialogQ.length && !this.dialog && p.alive) { const d = this.dialogQ[0]; d.delay -= dt; if (d.delay <= 0) { this.dialogQ.shift(); if (d.type === 'draft') d.choices = this.rollChoices(d.rarity); if (d.type !== 'draft' || d.choices.length) this.dialog = d; } }
  }
  waveClear() {
    this.phase = 'rest'; this.restT = this.restMax = 24; this.boss = null; const bonus = 12 + this.wave * 2; this.addScrap(bonus); this.cores += 1 + (this.wave > 10 ? 1 : 0); this.player.stats.score += this.wave * 50;
    this.announce(`Wave ${this.wave} cleared`, `+${bonus} scrap`, '#7ee08a', 2.2); Sound.play('clear'); vibrate([20, 30, 20]);
    const bossW = this.wave % 5 === 0; if (bossW) this.queueDialog({ type: 'evac' }, 1.6);
    this.openDraft(`Wave ${this.wave} cleared`, 'Fit one module. It stays for the rest of the run.', bossW ? 'rare' : null);
  }
  evacuate() { this.dialog = null; this.endRun(true); }
  endRun(evac, killer) {
    if (this.state === 'ended') return; this.state = 'ended'; this.endT = 0; this.dialogQ = []; const mult = { easy: 0.75, normal: 1, hard: 1.3, insane: 1.6, adaptive: 1.1 }[this.cfg.difficulty] || 1;
    const cleared = this.phase === 'wave' ? this.wave - 1 : this.wave; let cores = Math.round((this.cores + Math.floor(cleared * 0.8)) * mult * (evac ? 1.5 : 1));
    this.result = { reason: evac ? 'evac' : 'destroyed', win: evac, draw: false, title: evac ? 'Evacuated' : 'Overrun', mode: 'survival', map: this.def.name, duration: this.time, wave: this.wave, cleared, kills: this.kills, scrap: this.scrapEarned, cores, bosses: this.bossesDown, found: this.pois.filter((q) => q.on).length, levels: Object.assign({}, this.levels), killer: killer ? killer.name : null, standings: [this.player] };
    this.announce(this.result.title, evac ? `Out with ${cores} cores` : `You reached wave ${this.wave}`, evac ? '#ffd23a' : '#ff5a4e', 3.4); Sound.play(evac ? 'victory' : 'defeat');
  }

  // ---------- drawing ----------
  tell(ctx, x, y, r, k, col) { ctx.globalAlpha = 0.16 + k * 0.22; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * k, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -this.time * 40; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  drawFloor(ctx, R) {
    const t = this.time;
    for (const s of this.strikes) if (R.inView(s.x, s.y, s.r)) this.tell(ctx, s.x, s.y, s.r, 1 - s.t / s.max, s.col);
    for (const q of this.pois) { if (!R.inView(q.x, q.y, 120)) continue; const col = q.on ? '#7ee08a' : '#ffd23a'; ctx.globalAlpha = q.on ? 0.35 : 0.6 + 0.2 * Math.sin(t * 3); ctx.strokeStyle = col; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { const a = i * 1.571 + t * 0.25; ctx.beginPath(); ctx.arc(q.x, q.y, 56, a, a + 1.1); ctx.stroke(); } if (!q.on && q.prog > 0) { ctx.globalAlpha = 0.95; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(q.x, q.y, 46, -Math.PI / 2, -Math.PI / 2 + TAU * q.prog); ctx.stroke(); } if (q.id === 'repair' && q.on) { ctx.globalAlpha = 0.12; ctx.fillStyle = '#3ddc84'; ctx.beginPath(); ctx.arc(q.x, q.y, 130, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
    for (const w of this.warnings) if (R.inView(w.x, w.y, 200)) { const k = 1 - w.t / w.max; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4 + 0.5 * k; const r = 60 + 90 * k; ctx.drawImage(getGlow('#ff3a1e'), w.x - r, w.y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    for (const c of this.caches) { if (!c.on || !R.inView(c.x, c.y, 400)) continue; if (c.fall > 0) continue; ctx.globalAlpha = 0.5; ctx.drawImage(R.treeShadow, c.x - 20, c.y - 8, 56, 38); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34 + 0.16 * Math.sin(t * 3 + c.x); ctx.drawImage(getGlow('#ffc24a'), c.x - 46, c.y - 46, 92, 92); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(cacheSprite(), c.x - 24, c.y - 20, 48, 40); }
    if (!this.cellSpr) this.cellSpr = sculptStatic(30, 40, 3, (s) => { s.tube(0, -13, 26, 7, '#59656b', 0.6, 'y'); s.box(-8, -16, 16, 6, 1.4, '#c9a24a', 0.7, 1.6, 0.3).box(-8, 10, 16, 6, 1.4, '#c9a24a', 0.7, 1.6, 0.3); s.paint((c) => { c.fillStyle = '#7ff0ff'; c.fillRect(-3.4, -8, 6.8, 16); c.fillStyle = '#e8ffff'; c.fillRect(-2, -8, 2.4, 16); }); }, { wear: 0.4 });
    for (const c of this.cells) if (!c.taken && R.inView(c.x, c.y, 80)) { const b = Math.sin(t * 2.4) * 3; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7; ctx.drawImage(getGlow('#3fd8ff'), c.x - 50, c.y - 50 + b, 100, 100); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(this.cellSpr, c.x - 15, c.y - 20 + b, 30, 40); }
    for (const m of this.mobs) {
      if (m.chargeTell && R.inView(m.x, m.y, 500)) { const c = m.chargeTell; ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(c.a); const gr = ctx.createLinearGradient(0, 0, c.len, 0); gr.addColorStop(0, `rgba(255,70,40,${0.2 + 0.35 * c.k})`); gr.addColorStop(1, 'rgba(255,70,40,0)'); ctx.fillStyle = gr; ctx.fillRect(0, -m.r, c.len, m.r * 2); ctx.fillStyle = 'rgba(255,190,120,0.7)'; for (let i = 0; i < 4; i++) { const x = ((t * 1.6 + i / 4) % 1) * c.len * 0.85 + 20; ctx.beginPath(); ctx.moveTo(x, -m.r * 0.5); ctx.lineTo(x + 14, 0); ctx.lineTo(x, m.r * 0.5); ctx.lineTo(x + 5, 0); ctx.fill(); } ctx.restore(); }
      if (m.heals) for (const o of m.heals) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#5df08a'; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 12); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.quadraticCurveTo((m.x + o.x) / 2, (m.y + o.y) / 2 - 24, o.x, o.y); ctx.stroke(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    }
  }
  drawAir(ctx, R) {
    const t = this.time;
    for (const s of this.strikes) if (s.fx !== undefined) { const k = 1 - s.t / s.max, x = lerp(s.fx, s.x, k), y = lerp(s.fy, s.y, k) - Math.sin(k * Math.PI) * 220; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(getGlow('#ffb03a'), x - 14, y - 14, 28, 28); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#2a2622'; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill(); if (chance(0.5)) this.ps.emit(P_SMOKE, x, y, { life: 0.5, size: 4, size2: 12, color: '#b8aea0', alpha: 0.4 }); }
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.mobs) if (m.laser) { const L = m.laser, n = L.fan ? [-1, 0, 1] : [0]; for (const o of n) { const a = L.a + o * (L.fan || 0), x0 = m.x + Math.cos(a) * m.r, y0 = m.y + Math.sin(a) * m.r, h = this.world.raycast(x0, y0, x0 + Math.cos(a) * 1300, y0 + Math.sin(a) * 1300, 0), x1 = h ? h.x : x0 + Math.cos(a) * 1300, y1 = h ? h.y : y0 + Math.sin(a) * 1300; ctx.strokeStyle = m.color; ctx.globalAlpha = L.lock ? (Math.sin(t * 60) > 0 ? 1 : 0.4) : 0.25 + 0.5 * L.k; ctx.lineWidth = L.lock ? 3.4 : 1 + L.k * 1.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.drawImage(getGlow(m.color), x1 - 12, y1 - 12, 24, 24); } }
    for (const a of this.arcs) { ctx.globalAlpha = Math.min(1, a.t * 9); for (const [w, c] of [[6, '#3f8fff'], [2, '#e8f6ff']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 1; i < a.pts.length; i++) { const [x0, y0] = a.pts[i - 1], [x1, y1] = a.pts[i]; ctx.moveTo(x0, y0); for (let k = 1; k < 6; k++) ctx.lineTo(lerp(x0, x1, k / 6) + rand(-11, 11), lerp(y0, y1, k / 6) + rand(-11, 11)); ctx.lineTo(x1, y1); } ctx.stroke(); } }
    if (this.barrier > 0 && this.player.alive) { const p = this.player, r = p.r * 1.7; ctx.globalAlpha = 0.25 + 0.5 * this.barrier / this.barrierMax; ctx.drawImage(R.shield, p.x - r, p.y - r, r * 2, r * 2); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (const c of this.caches) if (c.on && c.fall > 0) drawChute(ctx, R, c);
    for (const q of this.planes) drawPlane(ctx, q.x, q.y, q.a);
  }
  drawLights(light) { for (const s of this.strikes) light(s.x, s.y, s.r * 1.4, 0.5); for (const c of this.caches) if (c.on) light(c.x, c.y, 80, 0.7); for (const c of this.cells) if (!c.taken) light(c.x, c.y, 110, 0.85); for (const q of this.pois) light(q.x, q.y, q.on ? 260 : 130, q.on ? 0.9 : 0.55); for (const w of this.warnings) light(w.x, w.y, 180, 0.8); for (const m of this.mobs) if (m.laser) for (let i = 0; i < 6; i++) light(m.x + Math.cos(m.laser.a) * i * 90, m.y + Math.sin(m.laser.a) * i * 90, 70, 0.4); }
}

let planeSpr = null, cacheSpr = null;
function cacheSprite() { return cacheSpr || (cacheSpr = sculptStatic(48, 40, 3, (s) => { s.box(-19, -13, 38, 27, 2.4, '#59633f', 0.5, 3, 0.36); s.box(-19, -13, 38, 11, 2, '#6b7650', 0.7, 2, 0.26); for (const x of [-12, 9]) s.box(x, -15, 4, 31, 0.6, '#3c4230', 0.8, 1, 0.24); s.box(-4, -4, 8, 5, 1, '#c9a24a', 0.9, 1.2, 0.26); s.paint((c) => { c.fillStyle = 'rgba(240,226,180,0.7)'; c.fillRect(-6, 5, 13, 1.6); c.fillRect(-6, 8, 9, 1.6); }); }, { wear: 0.8, dirt: 0.3 })); }
function drawChute(ctx, R, c) { if (!R.inView(c.x, c.y, 700)) return; const y = c.y - c.fall * 130, s = 1 + c.fall * 0.2; ctx.globalAlpha = 0.5; ctx.drawImage(R.treeShadow, c.x - 30 + c.fall * 20, c.y - 20 + c.fall * 16, 60, 46); ctx.globalAlpha = 1; ctx.save(); ctx.translate(c.x, y); ctx.scale(s, s); ctx.drawImage(cacheSprite(), -24, -20, 48, 40); ctx.strokeStyle = 'rgba(240,232,210,0.6)'; ctx.lineWidth = 1; for (const k of [-34, -12, 12, 34]) { ctx.beginPath(); ctx.moveTo(k * 0.4, -14); ctx.lineTo(k, -58); ctx.stroke(); } for (let i = 0; i < 6; i++) { ctx.fillStyle = i & 1 ? '#efe6cf' : '#c4472e'; ctx.beginPath(); ctx.moveTo(0, -92); ctx.ellipse(0, -62, 46, 32, 0, Math.PI + (i / 6) * Math.PI, Math.PI + ((i + 1) / 6) * Math.PI); ctx.closePath(); ctx.fill(); } ctx.restore(); }
function drawPlane(ctx, x, y, a) {
  if (!planeSpr) planeSpr = new Sculpt(150, 170, 2);
  if (!planeSpr.ready) { const s = planeSpr; s.ready = true; s.poly(mirrorY([[18, -8], [6, -76], [-10, -78], [-16, -8]]), '#6f7a5c', 0.5, 3, 0.3); s.poly(mirrorY([[-50, -5], [-56, -28], [-66, -28], [-66, -4]]), '#66714f', 0.5, 2, 0.3); s.tube(-66, 0, 118, 11, '#7c8767', 0.6, 'x', { r: 9 }); s.disc(30, 0, 6, '#2c3a44', 0.9, 2, 0.3); for (const k of [-1, 1]) for (const q of [28, 52]) { s.tube(2, k * q, 26, 5, '#59634a', 0.7, 'x', { r: 3 }); s.paint((c) => { c.fillStyle = 'rgba(230,235,240,0.35)'; c.fillRect(29, k * q - 12, 2.4, 24); }); } s.paint((c) => { for (const k of [-1, 1]) { c.fillStyle = '#efe6cf'; c.beginPath(); c.arc(-4, k * 64, 7, 0, TAU); c.fill(); c.fillStyle = '#c4472e'; c.beginPath(); c.arc(-4, k * 64, 3.4, 0, TAU); c.fill(); } }); s.bake({ wear: 0.4, dirt: 0.2 }); }
  ctx.save(); ctx.translate(x + 120, y + 130); ctx.rotate(a); ctx.globalAlpha = 0.3; ctx.fillStyle = '#0a0814'; ctx.fillRect(-60, -6, 116, 12); ctx.fillRect(-14, -76, 28, 152); ctx.restore();
  ctx.save(); ctx.globalAlpha = 1; ctx.translate(x, y); ctx.scale(1.5, 1.5); ctx.rotate(a); drawLit(ctx, planeSpr, a); ctx.restore();
}
