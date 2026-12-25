// ============================================================
//  Frontline: 8v8 / 12v12 on Kestrel Crossing, sectors or deathmatch
// ============================================================
const FRONT_TEAMS = ['Blue', 'Red'];
const SQUAD_NAMES = [['Kestrel', 'Badger', 'Lynx'], ['Jackal', 'Viper', 'Condor']];
const ZONE_PERK = { A: 'Fuel depot: your side drives 6% faster', B: 'Armory: your side deploys with a shield', C: 'Radar: enemies show on the map every few seconds', D: 'Armory: your side deploys with a shield', E: 'Fuel depot: your side drives 6% faster' };
const SQUAD_COL = '#9be87a';

class FrontlineGame extends Game {
  teamSpawns(team) { return team === 0 ? this.parsed.spawns.red : this.parsed.spawns.blue; }

  spawnTanks() {
    const cfg = this.cfg, n = cfg.size === 12 ? 12 : 8, names = shuffle(BOT_NAMES), T = TILE;
    this.isTeam = true; this.big = true; this.rule = cfg.rule === 'tdm' ? 'tdm' : 'zones'; this.zoomMul = 0.86; this.size = n;
    this.tickets = [cfg.tickets, cfg.tickets]; this.bleedT = 0; this.cmdT = 0; this.dropT = 26; this.artyT = 60; this.radarT = [3, 3]; this.strikes = []; this.planes = []; this.drops = []; this.awards = []; this.warned = {}; this.dep = null; this.speedK = [1, 1]; this.initRoles();
    this.zones = FRONT_MAP.zones.map((z, i) => ({ i, id: z.id, name: z.n, x: z.x * T, y: z.y * T, r: 190, owner: i < 2 ? 0 : i > 2 ? 1 : -1, prog: i < 2 ? 1 : i > 2 ? -1 : 0, n: [0, 0], wave: rand(9), flash: 0 }));
    this.arty = [0, 1].map((team) => { const a = new Tank({ name: 'Artillery', isBot: true, team, color: TEAM_COLORS[team], cls: 'sentry', ghost: true }); a.alive = false; return a; });
    this.squads = [[], []];
    for (let team = 0; team < 2; team++) for (let s = 0; s < n / 4; s++) this.squads[team].push({ name: SQUAD_NAMES[team][s], team, i: s, members: [], zone: null, order: null, orderT: 0 });
    let k = 0; for (let i = 0; i < n * 2; i++) {
      const team = i % 2, isP = i === 0 && !this.attract, sq = this.squads[team][Math.floor(Math.floor(i / 2) / 4)];
      const t = isP ? new Tank({ name: cfg.playerName || 'You', isPlayer: true, team, color: TEAM_COLORS[0], cls: cfg.playerClass, skin: cfg.playerSkin }) : new Tank({ name: names[k++ % names.length], isBot: true, team, color: TEAM_COLORS[team], cls: this.planFor(team, sq, sq.members.length), skin: chance(0.6) ? 'standard' : pick(['camo', 'tiger', 'digital', 'carbon']) });
      if (isP) this.player = t; else t.brain = new BotBrain(t, this, this.skillFor(t), PERSONALITIES[pick(PERS_IDS)]);
      t.squad = sq; sq.members.push(t); t.mods = Object.assign({}, NO_MODS); this.tanks.push(t);
    }
    for (let team = 0; team < 2; team++) { const pts = shuffle(this.teamSpawns(team)); this.tanks.filter((t) => t.team === team).forEach((t, i) => t.resetForSpawn(pts[i % pts.length].x, pts[i % pts.length].y, team ? Math.PI : 0)); }
    for (const t of this.tanks) if (t.brain) t.brain.reset();
    this.command();
  }
  goalText() { return this.rule === 'zones' ? 'Frontline · hold more sectors than they do and drain their tickets' : `Frontline deathmatch · first side to ${this.cfg.scoreLimit} kills`; }
  mySquad() { return this.player ? this.player.squad : null; }

  // ---------- commander: each side hands out sectors every few seconds ----------
  command() {
    for (let team = 0; team < 2; team++) {
      const used = {}, own = this.zones.filter((z) => z.owner === team).length;
      for (const sq of shuffle(this.squads[team])) {
        const al = sq.members.filter((m) => m.alive); if (!al.length && sq.zone) { used[sq.zone.i] = (used[sq.zone.i] || 0) + 1; continue; }
        const cx = al.length ? al.reduce((s, m) => s + m.x, 0) / al.length : this.teamSpawns(team)[0].x, cy = al.length ? al.reduce((s, m) => s + m.y, 0) / al.length : this.teamSpawns(team)[0].y;
        if (sq.order && sq.orderT > 0) { sq.zone = sq.order; used[sq.zone.i] = (used[sq.zone.i] || 0) + 1; continue; }
        let best = null, bs = -1e9; const p = this.player, mine = p && sq === p.squad;
        for (const z of this.zones) {
          const d = dist(cx, cy, z.x, z.y), foe = z.n[1 - team]; let s;
          if (this.rule === 'tdm') s = 1 - d / 3200 + (z.i === 2 ? 0.25 : 0) + rand(0, 0.35);
          else if (z.owner !== team) s = 1.05 + (z.owner < 0 ? 0.25 : 0) + (z.i === 2 ? 0.2 : 0) + (own < 3 ? 0.15 : 0) - d / 2600 - Math.max(0, foe - 3) * 0.08;
          else s = foe ? 1.25 - d / 2300 : own > 3 ? 0.42 - d / 4000 : 0.1 - d / 4000;
          if (sq.zone === z) s += 0.28; s -= (used[z.i] || 0) * 0.55; if (mine && p.alive && dist(p.x, p.y, z.x, z.y) < 620) s += 0.5;
          if (s > bs) { bs = s; best = z; }
        }
        sq.zone = best; used[best.i] = (used[best.i] || 0) + 1;
      }
    }
  }
  orderSquad(i) {
    const z = this.zones[i], sq = this.mySquad(); if (!z || !sq || this.rule !== 'zones' || this.state === 'ended') return; const off = sq.order === z && sq.orderT > 0;
    sq.order = off ? null : z; sq.orderT = off ? 0 : 60; if (!off) sq.zone = z; Sound.play('click'); const m = sq.members.find((o) => o.alive && o.isBot); if (m) { this.chatCooldown = 0; this.botSay(m, off ? 'Standing by.' : pick([`Moving to ${z.id}!`, `${z.id}, on it.`, `Roger, ${z.name.toLowerCase()}.`])); }
    for (const o of sq.members) if (o.brain) o.brain.thinkT = 0; this.squadMsg = { text: off ? `${sq.name} squad is free to roam` : `${sq.name} squad: ${z.owner === 0 ? 'defend' : 'take'} ${z.id}`, t: 2.4 };
  }
  zoneGoal(b, opts, bestM) {
    const t = b.t, z = t.squad && t.squad.zone; if (!z) return; const d = dist(t.x, t.y, z.x, z.y), inside = d < z.r * 0.9, zones = this.rule === 'zones', need = zones && (z.owner !== t.team || Math.abs(z.prog) < 0.99 || z.n[1 - t.team] > 0);
    opts.push({ type: 'zone', score: need ? (inside ? 124 : 74) : inside ? 30 : zones ? 60 : 44, zone: z, x: z.x, y: z.y });
    if (bestM && zones) for (const o of opts) if (o.type === 'attack' && dist(t.x, t.y, bestM.x, bestM.y) > 480 && dist(bestM.x, bestM.y, z.x, z.y) > z.r + 240) o.score *= 0.5;
    if (b.goal && b.goal.type === 'zone') for (const o of opts) if (o.type === 'item' && dist(t.x, t.y, o.x, o.y) > 420) o.score *= 0.45;
    this.roleGoal(b, opts, bestM);
  }
  teamCentroid(team, ex) { const m = ex && ex.squad ? ex.squad.members.filter((t) => t.alive && t !== ex) : []; return m.length ? { x: m.reduce((s, t) => s + t.x, 0) / m.length, y: m.reduce((s, t) => s + t.y, 0) / m.length } : null; }

  // ---------- spawning ----------
  canDeploy(z, team) { return z.owner === team && z.n[1 - team] === 0; }
  zoneSpot(z, team) { const w = this.world; let best = null, bs = -1e9; for (let k = 0; k < 18; k++) { const a = rand(TAU), r = rand(90, z.r + 120), x = z.x + Math.cos(a) * r, y = z.y + Math.sin(a) * r; if (!w.walkable(w.indexAt(x, y))) continue; let md = 1600; for (const o of this.tanks) if (o.alive) { const d = dist(x, y, o.x, o.y); if (o.team !== team) md = Math.min(md, d); else if (d < 64) md -= 900; } const s = md + (team ? x - z.x : z.x - x) * 1.5; if (s > bs) { bs = s; best = { x, y }; } } return best; }
  spawnTank(t, initial, zone) {
    let pt = zone ? this.zoneSpot(zone, t.team) : null;
    if (!pt) { let bs = -1e9; for (const p of this.teamSpawns(t.team)) { let s = rand(0, 200); for (const o of this.tanks) if (o !== t && o.alive) { const d = dist(p.x, p.y, o.x, o.y); if (d < 70) s -= 5000; else if (t.isEnemy(o)) s += Math.min(900, d); } if (s > bs) { bs = s; pt = p; } } }
    t.resetForSpawn(pt.x, pt.y, t.team ? Math.PI : 0); if (t.brain) t.brain.reset();
    const arm = this.rule === 'zones' ? [1, 3].filter((i) => this.zones[i].owner === t.team).length : 0; if (arm) { t.shield = 25 * arm; t.shieldT = 25; }
    FX.spawnBeam(t.x, t.y, t.color); Sound.play('respawn', t.x, t.y, 0.8);
  }
  readyToRespawn(t) {
    if (t.isPlayer) { const d = this.dep; if (!d) { this.spawnTank(t); return; } if (!d.go && d.t < 12) return; if (d.cls !== t.clsId) this.setClass(t, d.cls); const z = d.sel >= 0 ? this.zones[d.sel] : null; this.spawnTank(t, false, z && this.rule === 'zones' && this.canDeploy(z, t.team) ? z : null); this.dep = null; this.input && this.input.releaseAll && this.input.releaseAll(); return; }
    let z = null; const sq = t.squad; if (this.rule === 'zones' && sq.zone) { let bd = dist(this.teamSpawns(t.team)[0].x, this.teamSpawns(t.team)[0].y, sq.zone.x, sq.zone.y) * 0.8; for (const q of this.zones) if (this.canDeploy(q, t.team)) { const d = dist(q.x, q.y, sq.zone.x, sq.zone.y); if (d < bd && chance(0.72)) { bd = d; z = q; } } }
    if (!this.cfg.fixedClasses && (chance(0.3) || !t.squad.members.some((o) => o.clsId === 'guardian'))) { const id = this.pickRole(t); if (id !== t.clsId) this.setClass(t, id); }
    this.spawnTank(t, false, z);
  }
  setClass(t, id) { t.clsId = id; t.cls = CLASSES[id]; t.sprites = getTankSprites(id, t.color, t.skin); t.r = t.cls.radius; t.maxHp = t.cls.hp; t.abilityT = 0; }

  // ---------- scoring ----------
  award(t, n, label) { t.stats.score += n; if (t.isPlayer) { this.objScore = (this.objScore || 0) + n; if (/^(Repairs|Shield|Spotting|Suppression)/.test(label)) this.helpScore = (this.helpScore || 0) + n; if (label.startsWith('Captured')) this.playerCaps = (this.playerCaps || 0) + 1; const a = this.awards.find((q) => q.label === label && q.t > 1.4); if (a) { a.n += n; a.t = 2.6; } else this.awards.unshift({ n, label, t: 2.6 }); if (this.awards.length > 4) this.awards.pop(); } }
  scoreKill(v, killer) {
    if (killer) { this.teamScore[killer.team]++; if (killer.isPlayer) this.awards.unshift({ n: 100, label: v.name, t: 2.6 }); }
    if (this.rule !== 'zones') return; this.tickets[v.team] = Math.max(0, this.tickets[v.team] - 1);
    if (killer && killer.team >= 0) for (const z of this.zones) if (dist(v.x, v.y, z.x, z.y) < z.r + 60) { this.award(killer, 40, z.owner === killer.team ? `Defended ${z.id}` : `Assault on ${z.id}`); break; }
  }
  onTankKilled(v, killer, kind) { if (!v.alive || this.roleKill(v, killer)) return; killer = killer && killer.turretOf || killer; super.onTankKilled(v, killer, kind); v.respawnT = v.isPlayer ? 3.6 : rand(5.5, 7.5); if (v.isPlayer && !this.attract) { const z = this.rule === 'zones' ? this.zones.filter((q) => this.canDeploy(q, 0)).sort((a, b) => dist(a.x, a.y, v.x, v.y) - dist(b.x, b.y, v.x, v.y))[0] : null; this.dep = { sel: z ? z.i : -1, cls: v.clsId, go: false, t: 0 }; } if (this.feed.length > 4) this.feed.pop(); }
  checkLead() {}
  checkWin() { if (this.state === 'ended') return; if (this.rule === 'zones') { if (this.tickets[0] <= 0 || this.tickets[1] <= 0) this.endMatch('tickets'); } else super.checkWin(); }
  endMatch(reason) {
    if (this.state === 'ended') return; this.tanks = this.tanks.filter((t) => !t.turretOf); const kills = this.teamScore.slice(); if (this.rule === 'zones') this.teamScore = this.tickets.map((t) => Math.ceil(t));
    super.endMatch(reason); this.dep = null; Object.assign(this.result, { rule: this.rule, kills, size: this.size }); const a = this.announcements[this.announcements.length - 1]; if (a && this.rule === 'zones') a.sub = reason === 'time' ? "Time's up" : this.result.win ? 'Red is out of tickets' : 'Blue is out of tickets';
  }

  // ---------- strikes, drops, sectors ----------
  barrage(team, z) { for (let i = 0; i < 12; i++) { const a = rand(TAU), r = Math.sqrt(Math.random()) * (z.r + 40), t = 2.2 + i * 0.26 + rand(0, 0.12); this.strikes.push({ x: z.x + Math.cos(a) * r, y: z.y + Math.sin(a) * r, r: 92, dmg: 46, t, max: 1.7, src: this.arty[team], col: team === 0 ? '#5aa2ff' : '#ff4a32' }); } Sound.play('siren', z.x, z.y, 0.9); }
  modeUpdate(dt) {
    for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; s.t -= dt; if (!s.w && s.t < 0.9) { s.w = true; Sound.play('whistle', s.x, s.y, 0.5); } if (s.t <= 0) { this.strikes.splice(i, 1); this.explode(s.x, s.y, s.r, s.dmg, s.src, 'strike'); } }
    for (let i = this.planes.length - 1; i >= 0; i--) { const q = this.planes[i]; q.t += dt; q.x += Math.cos(q.a) * q.v * dt; q.y += Math.sin(q.a) * q.v * dt; if (q.t > 4) this.planes.splice(i, 1); }
    for (let i = this.drops.length - 1; i >= 0; i--) { const c = this.drops[i]; c.fall -= dt; if (c.fall <= 0) { this.drops.splice(i, 1); FX.crateBreak(c.x, c.y, this.theme); FX.ring(c.x, c.y, 10, 90, '#ffd23a', 0.5, 5); Sound.play('crate', c.x, c.y); for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.6; this.items.push({ type: k ? pick(['damage', 'rapid', 'railgun', 'homing', 'triple', 'speed']) : 'repair', x: c.x + Math.cos(a) * 44, y: c.y + Math.sin(a) * 44, active: true, spot: null, t: 0, life: 26 }); } } }
    for (let i = this.awards.length - 1; i >= 0; i--) if ((this.awards[i].t -= dt) <= 0) this.awards.splice(i, 1);
    if (this.squadMsg && (this.squadMsg.t -= dt) <= 0) this.squadMsg = null; if (this.dep) this.dep.t += dt;
    if (this.state !== 'playing') return;
    this.updateRoles(dt); if (this.state !== 'playing') return;
    this.cmdT -= dt; if (this.cmdT <= 0) { this.cmdT = 2.6; this.command(); } for (const s of this.squads) for (const q of s) if (q.orderT > 0) q.orderT -= dt;
    this.dropT -= dt; if (this.dropT <= 0) { this.dropT = 46; for (let k = 0; k < 40; k++) { const w = this.world, x = w.pxW / 2 + rand(-900, 900), y = rand(300, w.pxH - 300); if (w.walkable(w.indexAt(x, y)) && !this.zones.some((z) => dist(z.x, z.y, x, y) < 260)) { this.drops.push({ x, y, fall: 5, on: true }); const a = chance(0.5) ? 0 : Math.PI; this.planes.push({ x: x - Math.cos(a) * 1700, y, a, t: 0, v: 900 }); if (!this.attract) { this.toast = { text: 'Supply drop inbound', x, y, t: 5 }; } Sound.play('plane', x, y, 0.8); break; } } }
    if (this.toast && (this.toast.t -= dt) <= 0) this.toast = null;
    if (this.rule === 'zones') this.updateZones(dt); else this.updateRadar(dt);
  }
  updateRadar() {}
  updateZones(dt) {
    const own = [0, 0], p = this.player;
    for (const z of this.zones) {
      z.n = [0, 0]; const inz = [[], []], w = [0, 0]; let dug = false; for (const t of this.tanks) if (t.alive && !t.ghost && !t.turretOf && dist(t.x, t.y, z.x, z.y) < z.r) { z.n[t.team]++; w[t.team] += t.clsId === 'striker' ? 1.25 : t.clsId === 'scout' ? 0.5 : 1; inz[t.team].push(t); if (t.clsId === 'sapper' && t.team === z.owner) dug = true; } z.dug = dug;
      const net = w[0] - w[1], both = z.n[0] && z.n[1]; z.contested = !!both; z.moving = 0; if (z.flash > 0) z.flash -= dt;
      if (net !== 0) { const rate = (Math.sign(net) * (Math.abs(net) < 1 ? Math.abs(net) : 1 + 0.45 * (Math.min(3, Math.abs(net)) - 1)) * (both ? 0.4 : 1) * (dug && net > 0 !== (z.owner === 0) ? 0.5 : 1)) / 6.5, team = net > 0 ? 0 : 1, sgn = team === 0 ? 1 : -1; if (z.prog * sgn < 1) { z.moving = sgn; z.prog = clamp(z.prog + rate * dt, -1, 1); } }
      else if (!both) { const home = z.owner === 0 ? 1 : z.owner === 1 ? -1 : 0; z.prog += clamp(home - z.prog, -0.09 * dt, 0.09 * dt); }
      if (z.owner >= 0 && z.prog * (z.owner === 0 ? 1 : -1) <= 0) { const was = z.owner; z.owner = -1; z.flash = 1; for (const t of inz[1 - was]) this.award(t, 50, `Neutralized ${z.id}`); if (p && was === 0) { this.zoneNote(`Lost ${z.id}`, z.name, '#ff8a7a'); Sound.play('lost'); } }
      if (z.owner < 0 && Math.abs(z.prog) >= 1) { z.owner = z.prog > 0 ? 0 : 1; z.flash = 1; for (const t of inz[z.owner]) this.award(t, 150, `Captured ${z.id}`); FX.ring(z.x, z.y, 30, z.r * 1.3, TEAM_COLORS[z.owner], 0.8, 10); if (p) { this.zoneNote(z.owner === 0 ? `${z.id} is ours` : `Red took ${z.id}`, z.owner === 0 ? ZONE_PERK[z.id] : z.name, z.owner === 0 ? '#8fc0ff' : '#ff8a7a'); Sound.play(z.owner === 0 ? 'capture' : 'lost'); } for (const s of this.squads[z.owner]) if (s.order === z) { s.order = null; s.orderT = 0; } this.cmdT = 0; }
      if (z.owner >= 0) own[z.owner]++;
      if (z.i === 2 && z.owner >= 0) for (const t of inz[z.owner]) if (this.time - t.lastDamageT > 2) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.06 * dt);
    }
    this.own = own; for (const t of this.tanks) t.mods.speed = 1 + 0.06 * [0, 4].filter((i) => this.zones[i].owner === t.team).length;
    // radar sweep for whoever holds the town
    const c = this.zones[2]; if (c.owner >= 0) { this.radarT[c.owner] -= dt; if (this.radarT[c.owner] <= 0) { this.radarT[c.owner] = 5; for (const t of this.tanks) if (t.alive && t.team !== c.owner && !t.cloaked()) this.teamIntel[c.owner].set(t.id, { tank: t, x: t.x, y: t.y, t: this.time, ping: true }); this.radarPing = c.owner === 0 ? 1.6 : 0; } } if (this.radarPing > 0) this.radarPing -= dt;
    // the side holding fewer sectors bleeds tickets
    const lead = own[0] - own[1]; this.bleed = lead === 0 ? -1 : lead > 0 ? 1 : 0;
    if (lead !== 0) { this.bleedT += dt; const every = [0, 3.4, 2.2, 1.5, 1.1, 0.6][Math.min(5, Math.abs(lead))]; if (this.bleedT >= every) { this.bleedT = 0; this.tickets[this.bleed] = Math.max(0, this.tickets[this.bleed] - 1); this.checkWin(); if (this.state === 'ended') return; } }
    for (const f of [0.5, 0.25, 0.1]) for (let team = 0; team < 2; team++) { const k = team + '_' + f; if (!this.warned[k] && this.tickets[team] <= this.cfg.tickets * f) { this.warned[k] = true; if (p) { this.zoneNote(`${FRONT_TEAMS[team]}: ${Math.round(this.tickets[team])} tickets left`, team === 0 ? (f < 0.2 ? 'Take sectors now' : 'Hold more sectors to stop the drain') : 'Keep the pressure on', team === 0 ? '#ff8a7a' : '#ffd23a'); Sound.play('announce'); } } }
    // trailing side gets artillery support
    this.artyT -= dt; if (this.artyT <= 0) { this.artyT = 38; const gap = (this.tickets[0] - this.tickets[1]) / this.cfg.tickets, team = gap < -0.12 ? 0 : gap > 0.12 ? 1 : -1; if (team >= 0) { const z = this.zones.filter((q) => q.owner === 1 - team && q.n[1 - team] >= q.n[team]).sort((a, b) => b.n[1 - team] - a.n[1 - team] + rand(-0.5, 0.5))[0]; if (z) { this.barrage(team, z); if (p) this.zoneNote(team === 0 ? `Our artillery on ${z.id}` : `Enemy artillery on ${z.id}`, team === 0 ? 'Move in when it lifts' : 'Clear out', team === 0 ? '#8fc0ff' : '#ff8a7a'); } } }
  }
  zoneNote(text, sub, color) { this.announcements = this.announcements.filter((a) => !a.note || a.t > 1); this.announcements.push({ text, sub, color, t: 2, max: 2, note: true }); if (this.announcements.length > 3) this.announcements.splice(1, 1); }

  // ---------- drawing ----------
  drawFloor(ctx, R) {
    const t = this.time;
    if (this.rule === 'zones') for (const z of this.zones) {
      if (!R.inView(z.x, z.y, z.r + 20)) continue; const col = z.owner < 0 ? '#f3e6c0' : TEAM_COLORS[z.owner];
      ctx.globalAlpha = 0.07 + (z.flash > 0 ? 0.25 * z.flash : 0) + (z.contested ? 0.05 + 0.04 * Math.sin(t * 9) : 0); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.75; ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.setLineDash([26, 16]); ctx.lineDashOffset = -t * (z.moving ? 40 : 8); ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (Math.abs(z.prog) < 1) { const c2 = z.prog >= 0 ? TEAM_COLORS[0] : TEAM_COLORS[1]; ctx.globalAlpha = 0.85; ctx.strokeStyle = c2; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(z.x, z.y, z.r - 10, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(z.prog)); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    for (const s of this.strikes) if (s.t < s.max && R.inView(s.x, s.y, s.r)) SurvivalGame.prototype.tell.call(this, ctx, s.x, s.y, s.r, 1 - s.t / s.max, s.col);
    this.drawRoleFloor(ctx, R);
  }
  drawAir(ctx, R) {
    this.drawRoleAir(ctx, R); const t = this.time;
    if (this.rule === 'zones') for (const z of this.zones) {
      if (!R.inView(z.x, z.y, 140)) continue; const x = z.x, y = z.y, up = z.owner < 0 ? 0.25 + 0.5 * Math.abs(z.prog) : 0.4 + 0.6 * Math.abs(z.prog), col = z.owner < 0 ? (Math.abs(z.prog) < 0.04 ? '#e9dcb8' : TEAM_COLORS[z.prog > 0 ? 0 : 1]) : TEAM_COLORS[z.owner];
      ctx.fillStyle = 'rgba(10,8,20,0.35)'; ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x + 78, y + 44); ctx.lineTo(x + 81, y + 41); ctx.lineTo(x + 3, y - 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y + 2, 18, 11, 0, 0, TAU); ctx.fillStyle = '#4c4638'; ctx.fill(); ctx.beginPath(); ctx.ellipse(x, y - 2, 16, 10, 0, 0, TAU); ctx.fillStyle = '#8a8168'; ctx.fill();
      const pg = ctx.createLinearGradient(x - 3, 0, x + 3, 0); pg.addColorStop(0, '#f1ead6'); pg.addColorStop(1, '#6d675a'); ctx.fillStyle = pg; ctx.fillRect(x - 2.6, y - 112, 5.2, 110); ctx.fillStyle = '#e8c35a'; ctx.beginPath(); ctx.arc(x, y - 114, 4.4, 0, TAU); ctx.fill();
      const fy = y - 14 - 96 * up, W = 58, Hh = 36; for (let i = 0; i < 14; i++) { const k0 = i / 14, k1 = (i + 1) / 14, w0 = Math.sin(t * 5 + z.wave - k0 * 5) * 5 * k0, w1 = Math.sin(t * 5 + z.wave - k1 * 5) * 5 * k1; ctx.fillStyle = shade(col, clamp((w1 - w0) * 0.28, -0.32, 0.32)); ctx.beginPath(); ctx.moveTo(x + 2 + W * k0, fy + w0); ctx.lineTo(x + 2.8 + W * k1, fy + w1); ctx.lineTo(x + 2.8 + W * k1, fy + w1 + Hh); ctx.lineTo(x + 2 + W * k0, fy + w0 + Hh); ctx.fill(); }
      ctx.save(); ctx.translate(x + 31, fy + 27 + Math.sin(t * 5 + z.wave - 2.5) * 2.5); ctx.font = `26px ${FONT_D}`; ctx.textAlign = 'center'; ctx.fillStyle = z.owner < 0 && Math.abs(z.prog) < 0.04 ? '#4a4433' : 'rgba(255,255,255,0.95)'; ctx.fillText(z.id, 0, 0); ctx.restore();
    }
    for (const c of this.drops) drawChute(ctx, R, c); for (const q of this.planes) drawPlane(ctx, q.x, q.y, q.a);
  }
}
