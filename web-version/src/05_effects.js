// ============================================================
//  Particles, decals, floating text, camera shake
// ============================================================
const P_SPARK = 0, P_SMOKE = 1, P_FIRE = 2, P_GLOW = 3, P_DEBRIS = 4, P_RING = 5, P_DUST = 6, P_SHARD = 7, P_EMBER = 8, P_TURRET = 9, P_BEAM = 10, P_FLASH = 11, P_SNOWPUFF = 12, P_BOOM = 13, P_CASING = 14;
const ADDITIVE = new Set([P_SPARK, P_FIRE, P_GLOW, P_EMBER, P_BEAM, P_FLASH]);

class Particles {
  constructor(cap) {
    this.cap = cap;
    this.low = [];
    this.high = [];
    this.free = [];
  }
  get count() { return this.low.length + this.high.length; }
  emit(type, x, y, o, layer = 1, force = false) {
    if (!force && this.count >= this.cap) return null;
    const p = this.free.pop() || {};
    p.type = type; p.x = x; p.y = y;
    p.vx = o.vx || 0; p.vy = o.vy || 0;
    p.life = p.max = o.life || 0.5;
    p.size = o.size || 4; p.size2 = o.size2 !== undefined ? o.size2 : p.size;
    p.color = o.color || '#ffffff';
    p.alpha = o.alpha !== undefined ? o.alpha : 1;
    p.rot = o.rot || 0; p.vr = o.vr || 0;
    p.drag = o.drag !== undefined ? o.drag : 0;
    p.x2 = o.x2 || 0; p.y2 = o.y2 || 0;
    p.sprite = o.sprite || null;
    p.z = o.z || 0; p.vz = o.vz || 0;
    p.w = o.w || 0;
    (layer === 0 ? this.low : this.high).push(p);
    return p;
  }
  update(dt) {
    for (const arr of [this.low, this.high]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        const p = arr[i];
        p.life -= dt;
        if (p.life <= 0) {
          if (p.type === P_TURRET && p.onLand) { p.onLand(p); p.onLand = null; }
          arr[i] = arr[arr.length - 1]; arr.pop(); this.free.push(p);
          continue;
        }
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vr *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.type === P_TURRET || p.type === P_DEBRIS || p.type === P_CASING || p.type === P_SHARD) {
          p.vz -= 900 * dt; p.z += p.vz * dt;
          if (p.z < 0) { p.z = 0; p.vz = -p.vz * 0.35; p.vx *= 0.6; p.vy *= 0.6; p.vr *= 0.5; }
        }
        if (p.type === P_EMBER) { p.vx += Math.sin((p.life + p.x) * 3) * 12 * dt; }
      }
    }
  }
  clear() { this.free.push(...this.low, ...this.high); this.low.length = 0; this.high.length = 0; }
  draw(ctx, layer, view) {
    const arr = layer === 0 ? this.low : this.high;
    if (!arr.length) return;
    const x0 = view.x0 - 80, y0 = view.y0 - 80, x1 = view.x1 + 80, y1 = view.y1 + 80;
    // normal blended first
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (ADDITIVE.has(p.type)) continue;
      if (p.type !== P_BEAM && (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1)) continue;
      drawParticle(ctx, p);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (!ADDITIVE.has(p.type)) continue;
      if (p.type !== P_BEAM && (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1)) continue;
      drawParticle(ctx, p);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

function drawParticle(ctx, p) {
  const t = 1 - p.life / p.max; // 0 -> 1
  const a = p.alpha;
  switch (p.type) {
    case P_SPARK: {
      ctx.globalAlpha = a * (1 - t);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * (1 - t * 0.5);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.stroke();
      break;
    }
    case P_GLOW:
    case P_FLASH:
    case P_FIRE:
    case P_EMBER: {
      const s = lerp(p.size, p.size2, t);
      ctx.globalAlpha = a * (p.type === P_FIRE ? (1 - t) * (1 - t) : 1 - t);
      const g = getGlow(p.color);
      ctx.drawImage(g, p.x - s, p.y - s, s * 2, s * 2);
      break;
    }
    case P_SMOKE:
    case P_DUST:
    case P_SNOWPUFF: {
      const s = lerp(p.size, p.size2, easeOutCubic(t));
      ctx.globalAlpha = a * (1 - t) * (t < 0.1 ? t * 10 : 1);
      if (p.w === undefined || p.w === 0) p.w = 1 + ((p.max * 997) | 0) % 3;
      ctx.drawImage(getSmoke(p.color, p.w - 1), p.x - s, p.y - s, s * 2, s * 2);
      break;
    }
    case P_DEBRIS:
    case P_SHARD: {
      ctx.globalAlpha = a * Math.min(1, p.life / 0.4);
      ctx.save();
      ctx.translate(p.x, p.y - p.z * 0.5);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.type === P_SHARD) {
        ctx.beginPath(); ctx.moveTo(-p.size, -p.size * 0.4); ctx.lineTo(p.size, 0); ctx.lineTo(-p.size * 0.6, p.size * 0.5); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      }
      ctx.restore();
      break;
    }
    case P_BOOM: {
      const s = p.size * (1 + t * 0.18), f = Math.min(FB_FRAMES - 1, (t * FB_FRAMES) | 0);
      ctx.globalAlpha = a;
      ctx.save(); ctx.translate(p.x, p.y - t * p.size * 0.16); ctx.rotate(p.rot);
      ctx.drawImage(getFireball(p.w, f), -s, -s, s * 2, s * 2); ctx.restore();
      break;
    }
    case P_CASING: {
      ctx.globalAlpha = Math.min(1, p.life / 0.2); ctx.save(); ctx.translate(p.x, p.y - p.z * 0.5); ctx.rotate(p.rot);
      ctx.fillStyle = '#c79b3e'; ctx.fillRect(-2.8, -1.2, 5.6, 2.4); ctx.fillStyle = '#f7dc92'; ctx.fillRect(-2.8, -1.2, 5.6, 0.9); ctx.restore();
      break;
    }
    case P_RING: {
      const r = lerp(p.size, p.size2, easeOutCubic(t));
      ctx.globalAlpha = a * (1 - t);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(0.5, p.w * (1 - t));
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
      break;
    }
    case P_TURRET: {
      const sp = p.sprite;
      const sc = 1 + p.z / 220;
      ctx.globalAlpha = 0.35 * Math.min(1, p.life / 0.5);
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 6, sp.uw * 0.35, sp.uh * 0.3, p.rot, 0, TAU); ctx.fill();
      ctx.globalAlpha = Math.min(1, p.life / 0.5);
      ctx.save();
      ctx.translate(p.x, p.y - p.z * 0.6);
      ctx.rotate(p.rot);
      ctx.scale(sc, sc);
      ctx.drawImage(sp, -sp.uw / 2, -sp.uh / 2, sp.uw, sp.uh);
      ctx.restore();
      break;
    }
    case P_BEAM: {
      const k = 1 - t;
      ctx.globalAlpha = a * k;
      ctx.strokeStyle = p.color;
      ctx.lineCap = 'round';
      ctx.lineWidth = p.size * (0.4 + k);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = p.size * 0.35 * k;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      ctx.lineCap = 'butt';
      break;
    }
    default: break;
  }
}

// ---------- effect recipes ----------
const FX = {
  ps: null,
  decals: [],
  texts: [],
  q: 1,
  theme: null,
  init(ps, theme, quality) { this.ps = ps; this.decals = []; this.texts = []; this.theme = theme; this.q = quality; },
  n(k) { return Math.max(1, Math.round(k * this.q)); },

  muzzle(x, y, a, size = 1) {
    const ps = this.ps;
    ps.emit(P_FLASH, x, y, { size: 20 * size, size2: 34 * size, life: 0.09, color: '#ffd27a' }, 1, true);
    for (let i = 1; i <= 3; i++) ps.emit(P_FLASH, x + Math.cos(a) * i * 7 * size, y + Math.sin(a) * i * 7 * size, { size: (11 - i * 2.2) * size, size2: (15 - i * 2.4) * size, life: 0.08 + i * 0.01, color: '#ffb04a' }, 1, true);
    for (const k of [-1, 1]) ps.emit(P_FLASH, x + Math.cos(a + k * 1.5) * 7 * size, y + Math.sin(a + k * 1.5) * 7 * size, { size: 6 * size, size2: 9 * size, life: 0.07, color: '#ff9a3a' });
    for (let i = 0; i < this.n(5); i++) {
      const aa = a + rand(-0.35, 0.35), sp = rand(200, 520) * size;
      ps.emit(P_SPARK, x, y, { vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rand(0.06, 0.14), size: 1.6, color: '#ffe39a', drag: 6 });
    }
    for (let i = 0; i < this.n(2); i++) {
      const aa = a + rand(-0.5, 0.5);
      ps.emit(P_SMOKE, x + Math.cos(a) * 6, y + Math.sin(a) * 6, { vx: Math.cos(aa) * rand(30, 70), vy: Math.sin(aa) * rand(30, 70), life: rand(0.5, 0.9), size: 6 * size, size2: 18 * size, color: '#b9b4aa', alpha: 0.55, drag: 2 });
    }
  },
  casing(x, y, a) {
    const s = a + Math.PI / 2 + rand(-0.4, 0.4), sp = rand(60, 120);
    const p = this.ps.emit(P_CASING, x, y, { vx: Math.cos(s) * sp, vy: Math.sin(s) * sp, vz: rand(140, 220), z: 10, life: 0.7, vr: rand(-16, 16), rot: a, drag: 1.5 }, 1);
    if (p) this.decals.length < 200 && setTimeout(() => FX.decals.push({ type: 'casing', x: x + Math.cos(s) * sp * 0.42, y: y + Math.sin(s) * sp * 0.42, a: rand(TAU) }), 520);
  },
  hit(x, y, nx, ny, color = '#ffcf6b', scale = 1) {
    const ps = this.ps;
    ps.emit(P_FLASH, x, y, { size: 10 * scale, size2: 22 * scale, life: 0.12, color }, 1, true);
    const base = Math.atan2(ny, nx);
    for (let i = 0; i < this.n(9 * scale); i++) {
      const a = base + rand(-1.2, 1.2), sp = rand(120, 420);
      ps.emit(P_SPARK, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.12, 0.3), size: rand(1, 2), color: chance(0.5) ? '#fff1b8' : color, drag: 5 });
    }
    ps.emit(P_SMOKE, x, y, { vx: nx * 30, vy: ny * 30, life: 0.7, size: 6, size2: 16, color: '#6e6a64', alpha: 0.5, drag: 2 });
  },
  wallHit(x, y, nx, ny) {
    const ps = this.ps;
    const dust = this.theme ? this.theme.dustColor : '#cccccc';
    ps.emit(P_FLASH, x, y, { size: 8, size2: 16, life: 0.08, color: '#ffd9a0' }, 1, true);
    const base = Math.atan2(ny, nx);
    for (let i = 0; i < this.n(6); i++) {
      const a = base + rand(-1.1, 1.1), sp = rand(80, 300);
      ps.emit(P_SPARK, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.08, 0.2), size: 1.3, color: '#ffe0a0', drag: 6 });
    }
    for (let i = 0; i < this.n(3); i++) {
      const a = base + rand(-0.9, 0.9), sp = rand(20, 80);
      ps.emit(P_DUST, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.5, 0.9), size: 5, size2: 14, color: dust, alpha: 0.6, drag: 3 });
    }
    for (let i = 0; i < this.n(3); i++) {
      const a = base + rand(-1.2, 1.2), sp = rand(60, 200);
      ps.emit(P_DEBRIS, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(80, 200), life: rand(0.5, 0.9), size: rand(1.5, 3), color: this.theme ? this.theme.wallLo : '#777', vr: rand(-10, 10), drag: 2 });
    }
  },
  explosion(x, y, scale = 1, opts = {}) {
    const ps = this.ps;
    ps.emit(P_FLASH, x, y, { size: 60 * scale, size2: 130 * scale, life: 0.2, color: '#ffe2a0' }, 1, true);
    ps.emit(P_GLOW, x, y, { size: 96 * scale, size2: 50 * scale, life: 0.55, color: '#ff8a2a', alpha: 0.7 }, 1, true);
    ps.emit(P_RING, x, y, { size: 12 * scale, size2: 112 * scale, life: 0.42, color: '#fff2d0', w: 7 * scale, alpha: 0.75 }, 1, true);
    ps.emit(P_RING, x, y, { size: 30 * scale, size2: 150 * scale, life: 0.7, color: this.theme ? this.theme.dustColor : '#ccc', w: 14 * scale, alpha: 0.16 }, 0, true);
    ps.emit(P_BOOM, x, y, { size: 62 * scale, life: 0.72 + scale * 0.12, w: randInt(0, 1), rot: rand(TAU) }, 1, true);
    for (let i = 0; i < this.n(3 * scale); i++) { const a = rand(TAU), d = rand(16, 34) * scale; ps.emit(P_BOOM, x + Math.cos(a) * d, y + Math.sin(a) * d, { vx: Math.cos(a) * 34, vy: Math.sin(a) * 34, size: rand(24, 40) * scale, life: rand(0.45, 0.8), w: randInt(0, 1), rot: rand(TAU), drag: 2 }, 1, i < 1); }
    for (let i = 0; i < this.n(20 * scale); i++) {
      const a = rand(TAU), sp = rand(200, 720) * scale;
      ps.emit(P_SPARK, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.55), size: rand(1.2, 2.8), color: pick(['#ffe9a8', '#ffb347', '#ffffff']), drag: 3.5 });
    }
    for (let i = 0; i < this.n(8 * scale); i++) {
      const a = rand(TAU), sp = rand(15, 80) * scale;
      ps.emit(P_SMOKE, x + rand(-10, 10) * scale, y + rand(-10, 10) * scale, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 14, life: rand(1.2, 2.4), size: rand(14, 24) * scale, size2: rand(42, 70) * scale, color: pick(['#4a4540', '#67605a', '#35312e']), alpha: 0.66, drag: 1.4 });
    }
    for (let i = 0; i < this.n(9 * scale); i++) {
      const a = rand(TAU), sp = rand(120, 400) * scale;
      ps.emit(P_DEBRIS, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(150, 460), life: rand(0.8, 1.6), size: rand(2, 5), color: opts.debris || '#2c2b2a', vr: rand(-14, 14), drag: 1.5 });
    }
    for (let i = 0; i < this.n(6 * scale); i++) { const a = rand(TAU), sp = rand(20, 90) * scale; ps.emit(P_EMBER, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24, life: rand(0.9, 1.9), size: rand(2, 3.6), size2: 0.6, color: '#ff9a3a', drag: 1.2 }); }
    if (!opts.air) this.decals.push({ type: 'scorch', x, y, r: 34 * scale });
  },
  tankDeath(t) {
    this.explosion(t.x, t.y, clamp(t.r / 15, 0.7, 3), { debris: shade(t.color, -0.4), air: t.flying });
    if (t.flying || !t.sprites.turret) return;
    const s = t.sprites;
    const p = this.ps.emit(P_TURRET, t.x, t.y, { vx: rand(-140, 140), vy: rand(-140, 140), vz: rand(380, 520), life: 2.6, vr: rand(-9, 9), sprite: s.wreckTurret, rot: t.turret, drag: 0.9 }, 1, true);
    if (p) p.onLand = (pp) => { this.ps.emit(P_DUST, pp.x, pp.y, { size: 10, size2: 26, life: 0.8, color: this.theme ? this.theme.dustColor : '#999', alpha: 0.6 }); };
  },
  crateBreak(x, y, th) {
    const ps = this.ps;
    for (let i = 0; i < this.n(14); i++) {
      const a = rand(TAU), sp = rand(80, 320);
      ps.emit(P_SHARD, x + rand(-12, 12), y + rand(-12, 12), { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(100, 300), life: rand(0.8, 1.6), size: rand(3, 6), color: chance(0.5) ? th.crate : th.crateLight, vr: rand(-15, 15), drag: 2.2 });
    }
    for (let i = 0; i < this.n(4); i++) ps.emit(P_DUST, x, y, { vx: rand(-40, 40), vy: rand(-40, 40), life: 0.9, size: 10, size2: 28, color: th.dustColor, alpha: 0.5, drag: 2 });
  },
  pickup(x, y, color) {
    const ps = this.ps;
    ps.emit(P_RING, x, y, { size: 8, size2: 60, life: 0.45, color, w: 4 }, 1, true);
    ps.emit(P_FLASH, x, y, { size: 20, size2: 50, life: 0.25, color }, 1, true);
    for (let i = 0; i < this.n(14); i++) {
      const a = rand(TAU), sp = rand(60, 220);
      ps.emit(P_GLOW, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.3, 0.6), size: rand(3, 6), size2: 1, color, drag: 3 });
    }
  },
  exhaust(x, y, a, dark) {
    this.ps.emit(P_SMOKE, x, y, { vx: Math.cos(a) * 25 + rand(-8, 8), vy: Math.sin(a) * 25 + rand(-8, 8), life: rand(0.5, 0.9), size: 3, size2: 11, color: dark ? '#222' : '#8a8680', alpha: dark ? 0.6 : 0.35, drag: 1.5 });
  },
  treadDust(x, y, color) {
    this.ps.emit(P_DUST, x, y, { vx: rand(-14, 14), vy: rand(-14, 14), life: rand(0.5, 0.8), size: 4, size2: 13, color, alpha: 0.45, drag: 2 }, 0);
  },
  damagedSmoke(x, y, heavy) {
    this.ps.emit(P_SMOKE, x + rand(-6, 6), y + rand(-6, 6), { vx: rand(-10, 10), vy: rand(-30, -12), life: rand(0.9, 1.6), size: 5, size2: heavy ? 22 : 15, color: heavy ? '#1e1c1b' : '#4a4643', alpha: heavy ? 0.75 : 0.5, drag: 1 });
    if (heavy && chance(0.5)) this.ps.emit(P_FIRE, x + rand(-5, 5), y + rand(-5, 5), { vx: rand(-10, 10), vy: rand(-25, -8), life: rand(0.2, 0.4), size: rand(5, 8), size2: 2, color: '#ff8a2a' });
  },
  ring(x, y, r0, r1, color, life = 0.4, w = 3) { this.ps.emit(P_RING, x, y, { size: r0, size2: r1, life, color, w }, 1, true); },
  text(x, y, str, color = '#fff', size = 14, life = 0.9) { this.texts.push({ x, y, str, color, size, life, max: life, vy: -38 }); },
  rail(x0, y0, x1, y1, color) {
    const ps = this.ps;
    ps.emit(P_BEAM, x0, y0, { x2: x1, y2: y1, life: 0.38, size: 7, color }, 1, true);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = this.n(Math.min(30, len / 25));
    for (let i = 0; i < n; i++) {
      const k = Math.random();
      const px = lerp(x0, x1, k), py = lerp(y0, y1, k);
      ps.emit(P_GLOW, px, py, { vx: rand(-30, 30), vy: rand(-30, 30), life: rand(0.3, 0.6), size: rand(3, 6), size2: 1, color, drag: 2 });
    }
  },
  spawnBeam(x, y, color) {
    const ps = this.ps;
    ps.emit(P_RING, x, y, { size: 50, size2: 6, life: 0.5, color, w: 3 }, 1, true);
    ps.emit(P_RING, x, y, { size: 6, size2: 70, life: 0.6, color: '#ffffff', w: 2 }, 1, true);
    ps.emit(P_FLASH, x, y, { size: 30, size2: 70, life: 0.4, color }, 1, true);
    for (let i = 0; i < this.n(16); i++) {
      const a = rand(TAU), r = rand(10, 40);
      ps.emit(P_GLOW, x + Math.cos(a) * r, y + Math.sin(a) * r, { vx: -Math.cos(a) * 60, vy: -Math.sin(a) * 60 - 40, life: rand(0.4, 0.8), size: rand(2, 5), size2: 1, color });
    }
  },
  teleport(x, y) {
    this.ring(x, y, 4, 64, '#5cf6dc', 0.45, 4);
    this.ps.emit(P_FLASH, x, y, { size: 26, size2: 60, life: 0.3, color: '#5cf6dc' }, 1, true);
    for (let i = 0; i < this.n(18); i++) {
      const a = rand(TAU), sp = rand(80, 260);
      this.ps.emit(P_GLOW, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.3, 0.6), size: rand(2, 5), size2: 1, color: '#9ffcec', drag: 3 });
    }
  },
  shieldHit(x, y) {
    this.ps.emit(P_FLASH, x, y, { size: 12, size2: 26, life: 0.15, color: '#8fd3ff' }, 1, true);
    for (let i = 0; i < this.n(6); i++) {
      const a = rand(TAU), sp = rand(60, 180);
      this.ps.emit(P_SPARK, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.1, 0.25), size: 1.4, color: '#bfe8ff', drag: 4 });
    }
  },
  lavaBurn(x, y) {
    this.ps.emit(P_FIRE, x + rand(-14, 14), y + rand(-14, 14), { vx: rand(-15, 15), vy: rand(-50, -20), life: rand(0.3, 0.6), size: rand(6, 11), size2: 2, color: pick(['#ff7a1a', '#ffb03a']) });
  },
  dash(x, y, a) {
    for (let i = 0; i < this.n(3); i++) {
      this.ps.emit(P_FIRE, x + rand(-6, 6), y + rand(-6, 6), { vx: Math.cos(a + Math.PI) * rand(60, 160), vy: Math.sin(a + Math.PI) * rand(60, 160), life: rand(0.2, 0.35), size: rand(6, 11), size2: 2, color: pick(['#5cc8ff', '#ffffff', '#7fdcff']) });
    }
  },
  boost(x, y, a) {
    for (let i = 0; i < this.n(8); i++) {
      const aa = a + Math.PI + rand(-0.5, 0.5), sp = rand(100, 260);
      this.ps.emit(P_SPARK, x, y, { vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: rand(0.15, 0.3), size: 1.6, color: '#ffe27a', drag: 3 });
    }
  },
};

// ---------- camera with trauma-based shake ----------
class Camera {
  constructor() { this.x = 0; this.y = 0; this.zoom = 1; this.trauma = 0; this.sx = 0; this.sy = 0; this.t = 0; this.punch = 0; }
  addTrauma(v) { this.trauma = Math.min(1, this.trauma + v); }
  update(dt, tx, ty, snap) {
    if (snap) { this.x = tx; this.y = ty; }
    else {
      const k = 1 - Math.exp(-5.5 * dt);
      this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
    }
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    const s = this.trauma * this.trauma * 16;
    this.sx = s * (Math.sin(this.t * 53.1) * 0.6 + Math.sin(this.t * 31.7) * 0.4);
    this.sy = s * (Math.cos(this.t * 47.3) * 0.6 + Math.sin(this.t * 27.9) * 0.4);
    this.punch = Math.max(0, this.punch - dt * 3);
  }
}
