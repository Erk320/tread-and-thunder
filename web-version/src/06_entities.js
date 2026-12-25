// ============================================================
//  Tanks: classes, movement, weapons, abilities, damage
// ============================================================
const CLASSES = {
  scout: {
    id: 'scout', name: 'Scout', hp: 75, speed: 232, accel: 9, turn: 5.6, radius: 17,
    fireCd: 0.34, dmg: 13, bulletSpeed: 860, bulletR: 3.5, mass: 0.8, splash: 0,
    ability: 'dash', abilityName: 'Nitro dash', abilityCd: 5, shake: 0.05, sound: 'shoot_scout',
    desc: 'Fast and fragile. Dashes out of trouble.', stats: [2, 5, 3],
  },
  striker: {
    id: 'striker', name: 'Striker', hp: 100, speed: 188, accel: 8, turn: 4.4, radius: 20,
    fireCd: 0.52, dmg: 21, bulletSpeed: 760, bulletR: 4.5, mass: 1, splash: 0,
    ability: 'barrage', abilityName: 'Barrage', abilityCd: 8, shake: 0.08, sound: 'shoot_striker',
    desc: 'The all-rounder. Unleashes a five-shell fan.', stats: [3, 3.5, 3.5],
  },
  titan: {
    id: 'titan', name: 'Titan', hp: 150, speed: 148, accel: 6, turn: 3.2, radius: 24,
    fireCd: 0.85, dmg: 34, bulletSpeed: 680, bulletR: 6, mass: 1.6, splash: 46,
    ability: 'mine', abilityName: 'Mine layer', abilityCd: 6, shake: 0.14, sound: 'shoot_titan',
    desc: 'Heavy armor and splash shells. Drops proximity mines.', stats: [5, 2, 5],
  },
};
const CLASS_IDS = ['scout', 'striker', 'titan'];

// run-long multipliers; survival upgrades and sector perks replace this object
const NO_MODS = { dmg: 1, cd: 1, bs: 1, speed: 1, abil: 1, twin: 0, pierce: 0, crit: 0 };
let tankIdSeq = 1;
class Tank {
  constructor(o) {
    this.id = tankIdSeq++;
    this.name = o.name;
    this.isBot = !!o.isBot;
    this.isPlayer = !!o.isPlayer;
    this.team = o.team;
    this.color = o.color;
    this.clsId = o.cls;
    this.cls = CLASSES[o.cls];
    this.skin = o.skin || 'standard';
    this.sprites = getTankSprites(o.cls, this.color, this.skin);
    this.r = this.cls.radius;
    this.maxHp = this.cls.hp;
    this.hp = this.maxHp;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.angle = 0; this.turret = 0; this.angVel = 0;
    this.alive = false; this.respawnT = 0; this.spawnProt = 0;
    this.fireT = 0; this.abilityT = 0;
    this.pw = { speed: 0, rapid: 0, damage: 0, cloak: 0 };
    this.shield = 0; this.shieldT = 0;
    this.weapon = null; this.weaponT = 0;
    this.stats = { kills: 0, deaths: 0, assists: 0, damage: 0, score: 0, streak: 0, best: 0, shots: 0, hits: 0 };
    this.input = { mx: 0, my: 0, aim: 0, fire: false, ability: false };
    this.treadL = 0; this.treadR = 0; this.recoil = 0; this.hitFlash = 0;
    this.lastDamageT = -99; this.damageLog = [];
    this.revealT = 0; this.inBush = false; this.onIce = false; this.onLava = false;
    this.dashT = 0; this.dashDir = 0; this.slideT = 0;
    this.teleLock = -1; this.lastTile = -1;
    this.trackAcc = 0; this.fxAcc = 0; this.lavaSfx = 0;
    this.reverse = false;
    this.chat = null;
    this.brain = null;
    this.killedBy = null;
    this.multiT = 0; this.multi = 0;
    this.lastKiller = null;
    this.speedNow = 0;
    this.barrelHeat = 0; this.stunT = 0; this.slowT = 0; this.slowK = 1; this.aura = null; this.flying = false; this.scale = 1;
    this.regen = 0.04; this.regenDelay = 5; this.mods = NO_MODS; this.ghost = !!o.ghost; this.contactT = 0;
  }
  get maxSpeed() { return this.cls.speed * this.mods.speed * (this.pw.speed > 0 ? 1.4 : 1) * (this.slowT > 0 ? this.slowK : 1) * (this.roadK || 1); }
  isEnemy(o) { return o !== this && (this.team < 0 || o.team !== this.team); }
  cloaked() { return this.pw.cloak > 0 && this.revealT <= 0; }

  resetForSpawn(x, y, angle) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.angle = angle; this.turret = angle;
    this.hp = this.maxHp; this.alive = true;
    this.spawnProt = 2.5; this.fireT = 0.3; this.abilityT = Math.min(this.abilityT, 1.5);
    this.pw.speed = this.pw.rapid = this.pw.damage = this.pw.cloak = 0;
    this.shield = 0; this.shieldT = 0; this.weapon = null; this.weaponT = 0;
    this.dashT = 0; this.slideT = 0; this.stunT = 0; this.slowT = 0; this.markT = 0; this.lance = 0; this.healTgt = null; this.shieldBy = null; this.damageLog.length = 0; this.lastDamageT = -99;
    this.teleLock = -1; this.recoil = 0; this.hitFlash = 0; this.revealT = 0; this.reverse = false;
    this.input.fire = false; this.input.ability = false;
  }

  update(dt, game) {
    if (!this.alive) return;
    const world = game.world;
    const inp = this.input;
    this.fireT -= dt; this.abilityT -= dt; this.spawnProt -= dt; this.revealT -= dt;
    this.hitFlash -= dt; this.recoil = Math.max(0, this.recoil - dt * (this.recoil > 4 ? 60 : 26)); if (this.barrelHeat > 0) this.barrelHeat = Math.max(0, this.barrelHeat - dt * 0.42);
    if (this.chat) { this.chat.t -= dt; if (this.chat.t <= 0) this.chat = null; }
    const pw = this.pw;
    if (pw.speed > 0) pw.speed -= dt;
    if (pw.rapid > 0) pw.rapid -= dt;
    if (pw.damage > 0) pw.damage -= dt;
    if (pw.cloak > 0) pw.cloak -= dt;
    if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shield = 0; }
    if (this.weapon) { this.weaponT -= dt; if (this.weaponT <= 0) this.weapon = null; }
    if (this.multiT > 0) { this.multiT -= dt; if (this.multiT <= 0) this.multi = 0; }
    if (this.regen > 0 && game.time - this.lastDamageT > this.regenDelay && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * this.regen * dt);
    if (this.slowT > 0) this.slowT -= dt;
    if (this.stunT > 0) this.stunT -= dt;
    if (this.contactT > 0) this.contactT -= dt;

    const ti = world.indexAt(this.x, this.y);
    const tile = world.tiles[ti];
    this.onIce = tile === T_ICE; this.onLava = tile === T_LAVA; this.inBush = tile === T_BUSH;

    const frozen = game.state !== 'playing' || this.stunT > 0;
    const mx = frozen ? 0 : inp.mx, my = frozen ? 0 : inp.my;
    const mag = Math.min(1, Math.hypot(mx, my));
    const turnRate = this.cls.turn * (pw.speed > 0 ? 1.2 : 1) * (this.onIce ? 0.85 : 1);
    let throttle = 0;
    const prevAngle = this.angle;
    if (mag > 0.08 && this.dashT <= 0) {
      const desired = Math.atan2(my, mx);
      const diff = Math.abs(angDiff(this.angle, desired));
      if (!this.reverse && diff > 2.05) this.reverse = true;
      else if (this.reverse && diff < 1.05) this.reverse = false;
      const target = this.reverse ? angNorm(desired + Math.PI) : desired;
      this.angle = rotateToward(this.angle, target, turnRate * dt);
      const rem = Math.abs(angDiff(this.angle, target));
      const align = Math.cos(Math.min(rem, Math.PI / 2));
      throttle = mag * align * align * (this.reverse ? -0.82 : 1);
    } else if (mag <= 0.08) {
      this.reverse = false;
    }
    this.angVel = angDiff(prevAngle, this.angle) / Math.max(dt, 1e-4);

    let maxSp = this.maxSpeed;
    if (this.onLava) maxSp *= 0.85;
    let tvx = Math.cos(this.angle) * maxSp * throttle;
    let tvy = Math.sin(this.angle) * maxSp * throttle;
    let accel = this.cls.accel;
    if (this.onIce) accel = 1.15;
    if (this.slideT > 0) { this.slideT -= dt; accel = Math.min(accel, 1.4); }
    if (this.dashT > 0) {
      this.dashT -= dt;
      const ds = this.cls.dashSpeed || this.cls.speed * 3.3;
      tvx = Math.cos(this.dashDir) * ds; tvy = Math.sin(this.dashDir) * ds;
      accel = 30;
      this.angle = rotateToward(this.angle, this.dashDir, 12 * dt);
      FX.dash(this.x, this.y, this.dashDir);
      if (this.dashT <= 0) this.slideT = 0.18;
    }
    const k = 1 - Math.exp(-accel * dt);
    this.vx += (tvx - this.vx) * k;
    this.vy += (tvy - this.vy) * k;
    // boost pads
    if (tile === T_BOOST && !frozen) {
      const a = world.boostDir[ti];
      const along = this.vx * Math.cos(a) + this.vy * Math.sin(a);
      if (along < 560) { this.vx += Math.cos(a) * (560 - along) * 0.6; this.vy += Math.sin(a) * (560 - along) * 0.6; }
      this.slideT = 0.5;
      if (ti !== this.lastTile) { Sound.play('boost', this.x, this.y, 0.8); FX.boost(this.x, this.y, a); }
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (!this.flying) world.collideCircle(this, this.r);

    // teleporters
    const ti2 = world.indexAt(this.x, this.y);
    if (world.tiles[ti2] === T_TELE) {
      if (this.teleLock !== ti2 && world.teleLink[ti2] >= 0) {
        const dest = world.teleLink[ti2];
        FX.teleport(this.x, this.y);
        this.x = (dest % world.w) * TILE + TILE / 2;
        this.y = Math.floor(dest / world.w) * TILE + TILE / 2;
        this.teleLock = dest;
        FX.teleport(this.x, this.y);
        Sound.play('teleport', this.x, this.y);
        if (this.brain) this.brain.onTeleport();
      }
    } else this.teleLock = -1;
    this.lastTile = ti2;

    // treads + decals
    const ca = Math.cos(this.angle), sa = Math.sin(this.angle);
    const fwd = this.vx * ca + this.vy * sa;
    const halfW = this.sprites.g.W / 2;
    this.treadL += (fwd + this.angVel * halfW) * dt;
    this.treadR += (fwd - this.angVel * halfW) * dt;
    const sp = Math.hypot(this.vx, this.vy);
    this.speedNow = sp;
    this.trackAcc += (sp + Math.abs(this.angVel) * halfW * 0.3) * dt;
    if (this.trackAcc > 7 && this.sprites.g.tw) {
      this.trackAcc = 0;
      const off = halfW - this.sprites.g.tw / 2;
      FX.decals.push({ type: 'track', x: this.x - sa * off, y: this.y + ca * off, a: this.angle, w: this.sprites.g.tw });
      FX.decals.push({ type: 'track', x: this.x + sa * off, y: this.y - ca * off, a: this.angle, w: this.sprites.g.tw });
    }
    this.fxAcc -= dt;
    if (this.fxAcc <= 0) {
      this.fxAcc = 0.09;
      const rearX = this.x - ca * (this.sprites.g.L / 2), rearY = this.y - sa * (this.sprites.g.L / 2);
      if (sp > 40 && !this.cloaked() && this.sprites.g.tw) {
        if (chance(0.45)) FX.exhaust(rearX, rearY, this.angle + Math.PI, false);
        if (world.theme.id !== 'foundry' && sp > 90 && chance(0.6)) FX.treadDust(rearX + rand(-8, 8), rearY + rand(-8, 8), world.theme.dustColor);
      }
      if (this.hp < this.maxHp * 0.4 && !this.cloaked() && this.r > 13) FX.damagedSmoke(this.x, this.y, this.hp < this.maxHp * 0.2);
    }
    // lava
    if (this.onLava && !frozen && !this.flying) {
      this.takeDamage(24 * dt, null, game, 'lava');
      if (chance(0.5)) FX.lavaBurn(this.x, this.y);
      this.lavaSfx -= dt;
      if (this.lavaSfx <= 0) { this.lavaSfx = 0.4; Sound.play('sizzle', this.x, this.y, 0.6); }
    }
    if (!this.alive) return;

    // turret
    const tSpeed = (this.isPlayer ? (game.input && game.input.mode === 'mouse' ? 40 : 16) : this.brain ? this.brain.skill.turret : 6) * (this.cls.turretK || 1);
    this.turret = rotateToward(this.turret, inp.aim, tSpeed * dt);

    if (!frozen) {
      if (inp.fire && this.fireT <= 0) this.fire(game);
      if (inp.ability) { if (this.abilityT <= 0) this.useAbility(game); else if (this.isPlayer) Sound.play('denied'); }
    }
    inp.ability = false;
  }

  muzzle() {
    const a = this.turret, bl = this.sprites.g.bl + 2;
    let mx = this.x + Math.cos(a) * bl, my = this.y + Math.sin(a) * bl;
    return { x: mx, y: my, a };
  }

  fire(game) {
    if (this.cls.lob && game.lob) {
      this.fireT = this.reload = this.cls.fireCd * this.mods.cd * (this.pw.rapid > 0 ? 0.6 : 1); this.spawnProt = 0; this.revealT = 1.2; const m = this.muzzle();
      this.recoil = this.cls.recoil; this.vx -= Math.cos(m.a) * this.cls.kick; this.vy -= Math.sin(m.a) * this.cls.kick; this.stats.shots++; game.lob(this); FX.muzzle(m.x, m.y, m.a, this.cls.flash); Sound.play(this.cls.sound, this.x, this.y); if (this.isPlayer) game.camera.addTrauma(this.cls.shake); game.onShotFired(this); return;
    }
    const w = this.weapon;
    let cd = this.cls.fireCd;
    if (w === 'railgun') cd = Math.max(0.95, cd * 1.6);
    else if (w === 'homing') cd *= 1.15;
    if (this.pw.rapid > 0) cd *= 0.5;
    const M = this.mods;
    this.fireT = this.reload = cd * M.cd;
    this.spawnProt = 0;
    this.revealT = 1.2;
    const dmgMul = (this.pw.damage > 0 ? 1.75 : 1) * M.dmg;
    const m = this.muzzle();
    const hit = game.world.raycast(this.x, this.y, m.x, m.y, 0);
    if (hit) { m.x = lerp(this.x, m.x, Math.max(0, hit.t - 0.04)); m.y = lerp(this.y, m.y, Math.max(0, hit.t - 0.04)); }
    this.recoil = this.cls.recoil || (this.cls.id === 'titan' ? 11 : this.cls.id === 'scout' ? 6 : 8);
    this.barrelHeat = Math.min(1, (this.barrelHeat || 0) + this.cls.fireCd * 0.5);
    if (w !== 'railgun' && (this.isPlayer || chance(0.5))) FX.casing(this.x, this.y, this.turret);
    const kb = this.cls.id === 'titan' ? 38 : this.cls.kick !== undefined ? this.cls.kick : 16;
    this.vx -= Math.cos(m.a) * kb; this.vy -= Math.sin(m.a) * kb;
    this.stats.shots++;
    if (w === 'railgun') {
      game.fireRail(this, m.x, m.y, m.a, 62 * dmgMul);
      FX.muzzle(m.x, m.y, m.a, 1.1);
      Sound.play('rail', this.x, this.y);
    } else {
      const spread = w === 'triple' ? [-0.2, 0, 0.2] : [0], guns = this.sprites.g.guns;
      const offs = guns ? [guns[(this.gunIdx = ((this.gunIdx || 0) + 1) % guns.length)]] : M.twin ? [-6, 6] : [0];
      const each = this.cls.dmg * dmgMul * (w === 'triple' ? 0.8 : 1) * (M.twin && !guns ? 0.56 + M.twin * 0.1 : 1);
      for (const s of spread) for (const o of offs) {
        game.spawnBullet(this, m.x - Math.sin(m.a) * o, m.y + Math.cos(m.a) * o, m.a + s, { dmg: each, homing: w === 'homing', bounces: w === 'ricochet' ? 3 : 0 });
      }
      FX.muzzle(m.x, m.y, m.a, this.cls.flash || (this.cls.id === 'titan' ? 1.35 : this.cls.id === 'scout' ? 0.8 : 1));
      Sound.play(w === 'homing' ? 'missile' : this.cls.sound, this.x, this.y);
    }
    if (this.isPlayer) game.camera.addTrauma(this.cls.shake);
    game.onShotFired(this);
  }

  useAbility(game) {
    this.abilityT = this.abilityMax = this.cls.abilityCd * this.mods.abil;
    const ab = this.cls.ability;
    if (ab === 'dash') {
      const mag = Math.hypot(this.input.mx, this.input.my);
      this.dashDir = mag > 0.2 ? Math.atan2(this.input.my, this.input.mx) : this.angle;
      this.dashT = 0.28;
      Sound.play('dash', this.x, this.y);
      FX.ring(this.x, this.y, 10, 46, '#7fdcff', 0.35, 3);
    } else if (ab === 'barrage') {
      this.spawnProt = 0; this.revealT = 1.2;
      const dmgMul = (this.pw.damage > 0 ? 1.75 : 1) * this.mods.dmg;
      const m = this.muzzle();
      const hit = game.world.raycast(this.x, this.y, m.x, m.y, 0);
      if (hit) { m.x = lerp(this.x, m.x, Math.max(0, hit.t - 0.04)); m.y = lerp(this.y, m.y, Math.max(0, hit.t - 0.04)); }
      for (let i = -2; i <= 2; i++) {
        game.spawnBullet(this, m.x, m.y, m.a + i * 0.15, { dmg: this.cls.dmg * 0.8 * dmgMul, homing: this.weapon === 'homing', bounces: this.weapon === 'ricochet' ? 3 : 0 });
      }
      this.stats.shots += 5;
      this.recoil = 8;
      this.vx -= Math.cos(m.a) * 60; this.vy -= Math.sin(m.a) * 60;
      FX.muzzle(m.x, m.y, m.a, 1.5);
      Sound.play('barrage', this.x, this.y);
      if (this.isPlayer) game.camera.addTrauma(0.2);
      game.onShotFired(this);
    } else if (ab === 'mine') {
      const bx = this.x - Math.cos(this.angle) * (this.r + 10), by = this.y - Math.sin(this.angle) * (this.r + 10);
      game.addMine(this, bx, by);
      Sound.play('minedrop', this.x, this.y);
    } else if (game.roleAbility) game.roleAbility(this, ab);
  }

  takeDamage(amount, source, game, kind) {
    if (!this.alive || amount <= 0) return 0;
    if (this.spawnProt > 0 && kind !== 'lava') return 0;
    if (source && source !== this && !source.isEnemy(this)) return 0;
    let dmg = game.modDamage(this, amount, source, kind);
    if (dmg <= 0) return 0;
    if (this.shield > 0) {
      const ab = Math.min(this.shield, dmg);
      this.shield -= ab; dmg -= ab; if (game.onAbsorb) game.onAbsorb(this, ab);
      if (kind !== 'lava') { FX.shieldHit(this.x + rand(-10, 10), this.y + rand(-10, 10)); Sound.play('shield', this.x, this.y, 0.7); }
      if (this.shield <= 0) { this.shieldT = 0; this.shield = 0; }
      if (dmg <= 0) return 0;
    }
    this.hp -= dmg;
    this.lastDamageT = game.time;
    if (kind !== 'lava' && kind !== 'burn') this.hitFlash = 0.1;
    if (source && source !== this) {
      this.damageLog.push({ by: source, t: game.time, dmg });
      if (this.damageLog.length > 12) this.damageLog.shift();
      source.stats.damage += dmg;
    }
    if (this.brain) this.brain.onDamaged(source, dmg, kind);
    if (this.hp <= 0) {
      this.hp = 0;
      let killer = source;
      if (!killer || killer === this) {
        for (let i = this.damageLog.length - 1; i >= 0; i--) {
          const e = this.damageLog[i];
          if (game.time - e.t < 6 && e.by !== this && e.by.isEnemy(this)) { killer = e.by; break; }
        }
      }
      game.onTankKilled(this, killer && killer !== this ? killer : null, kind);
    }
    return dmg;
  }

  applyPowerup(type, game) {
    const P = POWERUPS[type];
    if (type === 'repair') { this.hp = Math.min(this.maxHp, this.hp + Math.max(55, this.maxHp * 0.45)); }
    else if (type === 'shield') { this.shield = Math.max(60, this.maxHp * 0.5); this.shieldT = P.dur; this.shieldBy = null; }
    else if (P.weapon) { this.weapon = type; this.weaponT = P.dur; }
    else { this.pw[type] = P.dur; }
    if (type === 'cloak') this.revealT = 0;
    Sound.play(type === 'repair' ? 'heal' : 'pickup', this.x, this.y);
    FX.pickup(this.x, this.y, P.color);
    FX.text(this.x, this.y - 30, P.name, P.color, 15, 1.2);
    if (this.brain) this.brain.onPickup(type);
  }

  say(text, dur = 2.4) { this.chat = { text, t: dur, max: dur }; }
}
