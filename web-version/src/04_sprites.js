// ============================================================
//  Procedural sprites (all art is drawn in code)
// ============================================================
const SS = 2;            // sprite pixels per world unit
const WALL_H = 24;       // fake height of walls (2.5D)

function spr(w, h, fn, centered = true) {
  const c = makeCanvas(w * SS, h * SS);
  const ctx = c.getContext('2d');
  ctx.scale(SS, SS);
  if (centered) ctx.translate(w / 2, h / 2);
  fn(ctx);
  c.uw = w; c.uh = h;
  return c;
}

const TEAM_COLORS = ['#3b7ff0', '#e5463a'];
const TEAM_NAMES = ['Blue', 'Red'];
const FFA_COLORS = ['#3b7ff0', '#e5463a', '#3fb95a', '#f0c02e', '#9a5ff0', '#f08a2b', '#27c3d2', '#ec5fa6', '#8fcf48', '#e6e6e6', '#a8743f', '#239b8c'];

const TANK_GEOM = {
  scout:   { L: 40, W: 32, tw: 8,  tr: 9.5, bl: 27, bw: 4.2, brake: 5.8, brakeL: 4.5 },
  striker: { L: 46, W: 38, tw: 9,  tr: 12,  bl: 31, bw: 5.6, brake: 8.2, brakeL: 6 },
  titan:   { L: 54, W: 46, tw: 11, tr: 15,  bl: 34, bw: 8.2, brake: 11.6, brakeL: 7.5 },
};

const SKINS = [
  { id: 'standard', name: 'Factory', level: 1 },
  { id: 'camo', name: 'Camo', level: 2 },
  { id: 'tiger', name: 'Tiger', level: 4 },
  { id: 'digital', name: 'Digital', level: 6 },
  { id: 'carbon', name: 'Carbon', level: 8 },
  { id: 'gold', name: 'Gold', level: 12 },
];

function applySkin(ctx, skin, color, w, h, seed) {
  const rng = mulberry32(seed);
  if (skin === 'camo') {
    const cols = [shade(color, -0.32), shade(color, 0.18), shade(mix(color, '#5b5a3c', 0.5), -0.1)];
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = cols[i % 3];
      ctx.beginPath();
      ctx.ellipse((rng() - 0.5) * w, (rng() - 0.5) * h, 3 + rng() * 6, 2 + rng() * 4, rng() * 3, 0, TAU);
      ctx.fill();
    }
  } else if (skin === 'tiger') {
    ctx.strokeStyle = shade(color, -0.62);
    ctx.lineCap = 'round';
    for (let x = -w / 2; x < w / 2; x += 5.5) {
      ctx.lineWidth = 1.4 + rng() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x + rng() * 2, -h / 2);
      ctx.quadraticCurveTo(x + 3 * (rng() - 0.5) * 3, 0, x + rng() * 3, -h / 2 + h * (0.35 + rng() * 0.3));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + rng() * 2, h / 2);
      ctx.quadraticCurveTo(x + 3 * (rng() - 0.5) * 3, 0, x + rng() * 3, h / 2 - h * (0.35 + rng() * 0.3));
      ctx.stroke();
    }
  } else if (skin === 'digital') {
    const cols = [shade(color, -0.35), shade(color, -0.15), shade(color, 0.2)];
    const s = 2.6;
    for (let y = -h / 2; y < h / 2; y += s) for (let x = -w / 2; x < w / 2; x += s) {
      if (rng() < 0.42) { ctx.fillStyle = cols[(rng() * 3) | 0]; ctx.fillRect(x, y, s, s); }
    }
  } else if (skin === 'carbon') {
    ctx.fillStyle = 'rgba(18,18,22,0.72)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 0.5;
    for (let x = -w; x < w; x += 2.5) { ctx.beginPath(); ctx.moveTo(x, -h / 2); ctx.lineTo(x + h, h / 2); ctx.stroke(); }
    ctx.fillStyle = color;
    ctx.fillRect(-w / 2, -1.6, w, 3.2);
  } else if (skin === 'gold') {
    const gr = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    gr.addColorStop(0, '#fff1a8'); gr.addColorStop(0.35, '#e8b830'); gr.addColorStop(0.65, '#b07d12'); gr.addColorStop(1, '#f6d56a');
    ctx.fillStyle = gr;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(-w / 2, -1.8, w, 3.6);
  }
}

// ---------- tanks ----------
const mirrorY = (pts) => pts.concat(pts.slice().reverse().map(([x, y]) => [x, -y]));
const KHAKI = '#8d8059', KHAKI_D = '#6d6344', STEEL = '#77786f', STEEL_D = '#4b4c48', RUBBER = '#2a2b2d';

function skinOver(s, skin, color, w, h, seed) {
  s.paint((c) => { c.globalCompositeOperation = 'source-atop'; applySkin(c, skin, color, w, h, seed); });
}
function towCable(s, x0, x1, y) {
  s.paint((c) => { c.strokeStyle = '#3a3832'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + 1.6, x1, y); c.stroke(); c.strokeStyle = '#8f8b7c'; c.lineWidth = 0.5; c.setLineDash([0.9, 0.9]); c.stroke(); });
  s.relief((c) => { c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + 1.6, x1, y); c.stroke(); });
}
function lampPair(s, x, y, r = 1.5) {
  for (const k of [-1, 1]) {
    s.disc(x, y * k, r + 0.7, '#2c2c2b', 0.62, 0.6, 0.15);
    s.paint((c) => { const g = c.createRadialGradient(x, y * k, 0, x, y * k, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#fff0b8'); g.addColorStop(1, '#c9b06a'); c.fillStyle = g; c.beginPath(); c.arc(x, y * k, r, 0, TAU); c.fill(); });
  }
}
function tailLights(s, x, y) { for (const k of [-1, 1]) s.paint((c) => { c.fillStyle = '#ff3b2e'; c.fillRect(x, y * k - 1.1, 1.4, 2.2); }); }
function hatch(s, x, y, r, color, z) {
  s.disc(x, y, r + 0.8, shade(color, -0.3), z, 0.8, 0.12);
  s.disc(x, y, r, shade(color, -0.05), z + 0.1, 0.9, 0.12);
  s.groove([[x - r * 0.5, y], [x + r * 0.5, y]], 0.8, 0.25, 0.4);
  s.rivets([[x - r * 0.95, y - r * 0.5], [x - r * 0.95, y + r * 0.5]], 0.6);
}

const HULLS = {
  scout(s, g, col, skin, seed) {
    const body = mirrorY([[-19, -9], [-17, -11.4], [5, -11.8], [14, -8.4], [19.4, -3.2]]);
    s.box(-16, -g.W / 2 + 4.4, 24, 3.6, 1.4, shade(col, -0.22), 0.5, 1, 0.2).box(-16, g.W / 2 - 8, 24, 3.6, 1.4, shade(col, -0.22), 0.5, 1, 0.2);
    s.poly(body, col, 0.62, 2.2, 0.32);
    s.poly(mirrorY([[5, -9.8], [13, -6.9], [18, -2.4]]), shade(col, 0.07), 0.62, 1, 0.12, { slope: [4, 0, 19, 0, 0.7, 0.36] });
    skinOver(s, skin, col, 44, 32, seed);
    s.groove([[4.4, -10.6], [4.4, 10.6]], 0.8, 0.3).groove([[-6, -10.8], [-6, 10.8]], 0.7, 0.3).groove([[9, -5], [15, 0], [9, 5]], 0.6, 0.18, 0.2);
    s.fan(-12, -4.6, 3.6).fan(-12, 4.6, 3.6);
    s.box(-15, -g.W / 2 + 2.2, 8, 4, 0.8, KHAKI, 0.68, 1, 0.2).box(-5.5, g.W / 2 - 6.4, 9, 4, 1.8, KHAKI_D, 0.66, 1.6, 0.3);
    s.groove([[-3, g.W / 2 - 6.2], [-3, g.W / 2 - 2.6]], 0.6, 0.2).groove([[1, g.W / 2 - 6.2], [1, g.W / 2 - 2.6]], 0.6, 0.2);
    lampPair(s, 14.4, 6.6, 1.5); tailLights(s, -19, 7);
    s.rivets([[2, -10], [2, 10], [-4, -10], [-4, 10], [16, -3], [16, 3]], 0.55);
    s.tube(-20.6, -2.6, 3.4, 1.1, STEEL_D, 0.6, 'x').tube(-20.6, 2.6, 3.4, 1.1, STEEL_D, 0.6, 'x');
  },
  striker(s, g, col, skin, seed) {
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box(-20 + i * 9.6, k < 0 ? -g.W / 2 + 5 : g.W / 2 - 9, 9, 4, 0.8, shade(col, i % 2 ? -0.16 : -0.22), 0.52, 1, 0.22);
    s.poly(mirrorY([[-22, -10.5], [-20, -13], [12, -13.4], [19, -9.6], [22.2, -5]]), col, 0.64, 2.4, 0.34);
    s.poly(mirrorY([[10, -11.4], [17.6, -8.2], [21, -4.2]]), shade(col, 0.08), 0.64, 1, 0.1, { slope: [9, 0, 22, 0, 0.72, 0.34] });
    skinOver(s, skin, col, 52, 42, seed);
    s.groove([[9.4, -12.2], [9.4, 12.2]], 0.9, 0.35).groove([[-7.5, -12.4], [-7.5, 12.4]], 0.8, 0.3);
    s.grille(-20.4, -8.6, 10.6, 7, 1.7).grille(-20.4, 1.6, 10.6, 7, 1.7);
    s.box(-20.6, -0.9, 11, 1.8, 0.4, shade(col, -0.1), 0.7, 0.6, 0.1);
    // spare track links on the glacis
    for (let i = -2; i <= 2; i++) s.box(12.6, i * 3.1 - 1.35, 4, 2.7, 0.5, '#5b5a55', 0.66, 0.7, 0.18);
    s.box(-4, -13, 9, 3.4, 0.7, KHAKI, 0.78, 1, 0.2).box(-1, 9.8, 7.5, 3.2, 0.7, STEEL_D, 0.76, 0.8, 0.2);
    towCable(s, -6, 8, 8.6);
    lampPair(s, 17.4, 8, 1.6); tailLights(s, -22, 9);
    s.rivets([[7, -11.6], [7, 11.6], [-5.8, -11.6], [-5.8, 11.6], [-12, 0], [-17, 0], [19, -5], [19, 5]], 0.6);
    s.tube(-24, -9.4, 4, 1.3, STEEL_D, 0.62, 'x').tube(-24, 9.4, 4, 1.3, STEEL_D, 0.62, 'x');
  },
  titan(s, g, col, skin, seed) {
    for (const k of [-1, 1]) for (let i = 0; i < 5; i++) s.box(-24.5 + i * 9.8, k < 0 ? -g.W / 2 + 5 : g.W / 2 - 10.6, 9.2, 5.6, 0.9, shade(col, i % 2 ? -0.14 : -0.22), 0.6, 1.2, 0.28);
    s.poly(mirrorY([[-26.4, -12.6], [-24.4, -15.6], [18, -16], [25.6, -11], [26.6, -7]]), col, 0.66, 2.6, 0.36);
    s.poly(mirrorY([[15, -14], [23.6, -9.6], [25, -5.8]]), shade(col, 0.05), 0.66, 1, 0.1, { slope: [14, 0, 27, 0, 0.74, 0.4] });
    skinOver(s, skin, col, 60, 50, seed);
    // reactive armour bricks on the nose
    for (let i = -3; i <= 3; i++) { s.box(15.6, i * 3.7 - 1.65, 3.6, 3.3, 0.5, shade(col, -0.12), 0.8, 0.9, 0.22); if (Math.abs(i) < 3) s.box(20, i * 3.7 - 1.65, 3.4, 3.3, 0.5, shade(col, -0.18), 0.68, 0.9, 0.22); }
    s.groove([[13.6, -14.6], [13.6, 14.6]], 1, 0.35).groove([[-10, -14.8], [-10, 14.8]], 0.9, 0.3);
    s.grille(-25, -11.6, 13.6, 6.4, 1.8).grille(-25, 5.2, 13.6, 6.4, 1.8).fan(-18.2, 0, 4.4);
    s.box(-7, -15.4, 12, 4, 0.8, KHAKI, 0.84, 1.1, 0.24).box(-7, 11.4, 5.6, 4, 0.8, STEEL_D, 0.82, 0.9, 0.22).tube(0.5, 13.4, 9, 2, KHAKI_D, 0.86, 'x', { r: 1.2 });
    s.groove([[-3, -15], [-3, -11.8]], 0.6, 0.2).groove([[1, -15], [1, -11.8]], 0.6, 0.2);
    lampPair(s, 22.6, 11.2, 1.8); tailLights(s, -26.6, 11);
    s.rivets([[11, -13.6], [11, 13.6], [-8, 9], [-8, -9], [-8, 0], [8, -13.6], [8, 13.6]], 0.75);
    for (const k of [-1, 1]) s.tube(-28.6, k * 13, 6, 1.8, STEEL_D, 0.7, 'x').disc(-28.4, k * 13, 1.2, '#0c0c0c', 0.4, 0.3, 0.1);
  },
};
const TURRETS = {
  scout(s, g, col, skin, seed) {
    s.poly(mirrorY([[-11, -4.4], [-7.4, -8.6], [3, -8.6], [9.4, -3.6]]), col, 0.72, 2.4, 0.34);
    s.poly(mirrorY([[2, -7], [8.4, -2.6]]), shade(col, 0.08), 0.72, 0.6, 0.1, { slope: [1, 0, 10, 0, 0.82, 0.5] });
    skinOver(s, skin, shade(col, 0.04), 30, 24, seed + 7);
    s.box(6.6, -2.8, 4.4, 5.6, 1, shade(col, -0.3), 0.66, 1.2, 0.3);
    hatch(s, -4, 2.4, 2.7, col, 0.84);
    s.box(-1.4, -6, 3.6, 2.2, 0.5, '#23262a', 0.92, 0.7, 0.2).paint((c) => { c.fillStyle = '#7fc7e8'; c.fillRect(1.2, -5.6, 0.8, 1.4); });
    s.tube(-11.6, -3, 1.8, 2.8, KHAKI_D, 0.7, 'y', { r: 0.8 });
    s.rivets([[1, 6.4], [-7, -5.6], [4.8, 4]], 0.5);
    s.paint((c) => { c.strokeStyle = '#141414'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-6.6, -5.6); c.lineTo(-15.4, -7.4); c.stroke(); c.fillStyle = '#ff5a4a'; c.beginPath(); c.arc(-15.4, -7.4, 0.8, 0, TAU); c.fill(); });
  },
  striker(s, g, col, skin, seed) {
    s.poly(mirrorY([[-15.4, -6], [-13, -8.4], [-7, -11.2], [4.6, -11.2], [11.8, -5.2]]), col, 0.74, 2.7, 0.36);
    s.poly(mirrorY([[3.6, -9.4], [10.6, -4]]), shade(col, 0.08), 0.74, 0.6, 0.1, { slope: [2, 0, 12.4, 0, 0.86, 0.5] });
    skinOver(s, skin, shade(col, 0.04), 36, 30, seed + 7);
    s.groove([[-8.4, -10.2], [-8.4, 10.2]], 0.8, 0.28);
    // stowage basket
    s.box(-17.6, -6.6, 4.4, 13.2, 0.9, STEEL_D, 0.6, 0.7, 0.2);
    s.tube(-15.6, -5.8, 5.4, 1.7, KHAKI, 0.78, 'y', { r: 1 }).tube(-15.6, 0.4, 5.4, 1.7, KHAKI_D, 0.76, 'y', { r: 1 });
    s.box(8.4, -4, 5.4, 8, 1.2, shade(col, -0.3), 0.7, 1.4, 0.34);
    hatch(s, -4.4, 4, 3.5, col, 0.86); hatch(s, -4.8, -4.6, 2.7, col, 0.84);
    s.box(1.6, -8, 4, 2.6, 0.5, '#23262a', 0.94, 0.7, 0.22).paint((c) => { c.fillStyle = '#7fc7e8'; c.fillRect(4.6, -7.5, 0.9, 1.6); });
    s.box(1.2, 6.4, 4.4, 1.8, 0.4, '#3b3c39', 0.9, 0.5, 0.2);
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) s.disc(-1.6 + i * 2.2, k * 10.4, 0.95, '#38393a', 0.86, 0.4, 0.12);
    s.rivets([[2, 8.6], [-11, -7.2], [-11, 7.2], [7, 5], [7, -5]], 0.6);
    s.paint((c) => { c.strokeStyle = '#141414'; c.lineWidth = 0.65; c.beginPath(); c.moveTo(-9.6, -7); c.lineTo(-20.6, -10); c.stroke(); c.fillStyle = '#ff5a4a'; c.beginPath(); c.arc(-20.6, -10, 0.9, 0, TAU); c.fill(); });
  },
  titan(s, g, col, skin, seed) {
    s.poly(mirrorY([[-19, -9], [-16.4, -12.6], [-4, -14.2], [7.4, -13.2], [14.6, -7]]), col, 0.76, 3, 0.38);
    s.poly(mirrorY([[6, -11.4], [13.2, -5.8]]), shade(col, 0.07), 0.76, 0.6, 0.1, { slope: [4, 0, 15, 0, 0.88, 0.54] });
    skinOver(s, skin, shade(col, 0.04), 46, 38, seed + 7);
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box(-13 + i * 4.8, k * 12 - 1.7, 4.3, 3.4, 0.5, shade(col, i % 2 ? -0.1 : -0.18), 0.88, 0.9, 0.24);
    s.box(-20.4, -8.4, 4.2, 16.8, 0.8, STEEL_D, 0.62, 0.7, 0.2);
    s.tube(-18.4, -7.6, 7, 1.8, KHAKI, 0.82, 'y', { r: 1 }).box(-20, 0.4, 3.6, 3.6, 0.5, KHAKI_D, 0.8, 0.8, 0.2).box(-20, 4.4, 3.6, 3.2, 0.5, '#5b6650', 0.78, 0.8, 0.2);
    s.box(10.4, -5.4, 7, 10.8, 1.4, shade(col, -0.3), 0.74, 1.8, 0.4);
    hatch(s, -5.4, 4.6, 4.3, col, 0.88); hatch(s, -6.4, -5.2, 3.3, col, 0.86);
    // roof machine gun
    s.disc(1, -5.4, 2.4, '#33342f', 0.94, 0.7, 0.18).tube(1.4, -5.4, 9, 0.8, '#1f2020', 1, 'x');
    s.box(3.6, 3.6, 4.6, 3, 0.5, '#23262a', 0.96, 0.8, 0.22).paint((c) => { c.fillStyle = '#7fc7e8'; c.fillRect(7, 4.2, 1, 1.8); });
    s.rivets([[2, 9.4], [2, -9.4], [-14, -9.4], [-14, 9.4], [8.4, 7], [8.4, -7]], 0.7);
    s.paint((c) => { c.strokeStyle = '#141414'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-13, 9.6); c.lineTo(-25, 13); c.stroke(); c.fillStyle = '#ff5a4a'; c.beginPath(); c.arc(-25, 13, 1, 0, TAU); c.fill(); });
  },
};
function sculptBarrel(g, col, opts = {}) {
  const w = g.bl + 6, s = new Sculpt(w, g.brake + 5, 3), x0 = -w / 2 + 2;
  const base = opts.metal || shade(mix(col, '#5d5f5c', 0.45), -0.18);
  s.tube(x0, 0, g.bl - g.brakeL + 1, g.bw / 2, base, 0.7, 'x', { drop: 0.5 });
  s.tube(x0, 0, g.bl * 0.3, g.bw / 2 + 0.8, shade(base, -0.12), 0.8, 'x', { drop: 0.5 });
  s.tube(x0 + g.bl * 0.52, 0, g.bl * 0.13, g.bw / 2 + 0.7, shade(base, 0.08), 0.8, 'x', { drop: 0.5 });
  s.tube(x0 + g.bl - g.brakeL, 0, g.brakeL, g.brake / 2, '#3a3b3a', 0.86, 'x', { drop: 0.55 });
  s.groove([[x0 + g.bl - g.brakeL * 0.62, -g.brake / 2 + 0.6], [x0 + g.bl - g.brakeL * 0.62, g.brake / 2 - 0.6]], 1.1, 0.5, 0.7);
  if (g.brakeL > 5) s.groove([[x0 + g.bl - g.brakeL * 0.28, -g.brake / 2 + 0.6], [x0 + g.bl - g.brakeL * 0.28, g.brake / 2 - 0.6]], 1, 0.5, 0.7);
  s.paint((c) => { c.fillStyle = '#060606'; c.fillRect(x0 + g.bl - 0.9, -g.bw * 0.3, 1.2, g.bw * 0.6); });
  s.bake({ wear: 0.4, gloss: 0.55, rough: 0.015, relief: 4 });
  s.x0 = -x0;
  return s;
}
const treadCache = {};
function getTreads(L, tw, tone = '#5c5d5e') {
  const key = L + '_' + tw + tone;
  if (treadCache[key]) return treadCache[key];
  const out = [];
  for (let f = 0; f < 4; f++) {
    const s = new Sculpt(L + 4, tw + 3, 3);
    const p = (c) => rrect(c, -L / 2, -tw / 2, L, tw, tw * 0.36);
    s.plate(p, '#1d1e20', 0.34, 1.2, 0.2);
    for (const c of [s.a, s.h]) { c.save(); p(c); c.clip(); }
    const seg = 4.2;
    for (let x = -L / 2 - seg + (f / 4) * seg; x < L / 2 + seg; x += seg) s.box(x, -tw / 2 + 0.2, 2.9, tw - 0.4, 0.5, tone, 0.62, 0.7, 0.26, { line: 0 }).box(x + 0.7, -tw * 0.17, 1.6, tw * 0.34, 0.3, shade(tone, 0.12), 0.74, 0.4, 0.15, { line: 0 });
    for (const c of [s.a, s.h]) c.restore();
    s.paint((c) => { c.globalCompositeOperation = 'source-atop'; const g = c.createLinearGradient(-L / 2, 0, L / 2, 0); g.addColorStop(0, 'rgba(0,0,0,0.7)'); g.addColorStop(0.16, 'rgba(0,0,0,0)'); g.addColorStop(0.84, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)'); c.fillStyle = g; c.fillRect(-L / 2, -tw, L, tw * 2); });
    s.bake({ wear: 0.9, dirt: 0.55, dirtColor: '#6e5b3e', rough: 0.05, gloss: 0.25 });
    out.push(s);
  }
  return (treadCache[key] = out);
}
function softShadow(L, W, r = 6) {
  return spr(L + 26, W + 26, (c) => {
    for (let i = 5; i >= -1; i--) { c.fillStyle = 'rgba(8,6,20,0.082)'; rrect(c, -L / 2 - i, -W / 2 - i, L + i * 2, W + i * 2, r + i); c.fill(); }
  });
}
function charSculpt(s) {
  s.paint((c) => {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(24,20,17,0.8)'; c.fillRect(-100, -100, 200, 200);
    const rng = mulberry32(s.pw * 31 + s.ph);
    for (let i = 0; i < 26; i++) { c.fillStyle = rng() < 0.4 ? 'rgba(150,72,30,0.4)' : 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse((rng() - 0.5) * s.uw, (rng() - 0.5) * s.uh, 1 + rng() * 5, 1 + rng() * 3, rng() * 3, 0, TAU); c.fill(); }
  });
}
const tankSpriteCache = new Map();
function getTankSprites(cls, color, skin) {
  const key = cls + color + skin;
  if (tankSpriteCache.has(key)) return tankSpriteCache.get(key);
  let s;
  if (TANK_GEOM[cls]) {
    if (skin !== 'gold') color = mix(color, '#6f6a5a', 0.13);
    const g = TANK_GEOM[cls], seed = hashStr(cls + skin), bake = { seed: seed & 15, wear: skin === 'gold' ? 0.1 : 0.55, dirt: 0.12, gloss: skin === 'gold' ? 1.1 : skin === 'carbon' ? 0.7 : 0.4 };
    const hull = new Sculpt(g.L + 16, g.W + 8); HULLS[cls](hull, g, color, skin, seed); hull.bake(bake);
    const bodyR = g.tr * 1.75 + 5;
    const turret = new Sculpt(bodyR * 2, bodyR * 2); TURRETS[cls](turret, g, color, skin, seed); turret.bake(bake);
    s = { g, hull, turret, treads: getTreads(g.L, g.tw), barrel: sculptBarrel(g, color), shadow: softShadow(g.L, g.W), tShadow: softShadow(g.tr * 2.1, g.tr * 1.7, g.tr) };
    Object.defineProperty(s, 'wreckHull', { get() {
      if (!this._wh) {
        const w = new Sculpt(g.L + 16, g.W + 8, 2);
        w.box(-g.L / 2, -g.W / 2, g.L, g.tw, 3, '#2a2a2a', 0.4, 1.4, 0.3).box(-g.L / 2 + 3, g.W / 2 - g.tw, g.L - 8, g.tw, 3, '#2a2a2a', 0.36, 1.4, 0.3);
        HULLS[cls](w, g, color, skin, seed); charSculpt(w);
        w.disc(0, 0, g.tr * 0.72, '#070605', 0.2, 1.6, 0.18);
        this._wh = w.bake({ wear: 0.25, rough: 0.12, gloss: 0.15 });
      } return this._wh; } });
    Object.defineProperty(s, 'wreckTurret', { get() {
      if (!this._wt) {
        const w = new Sculpt(bodyR * 2 + g.bl, bodyR * 2, 2);
        for (const c of [w.a, w.h]) c.translate(-g.bl / 2, 0);
        w.tube(0, 0, g.bl, g.bw / 2, '#333', 0.6, 'x'); TURRETS[cls](w, g, color, skin, seed); charSculpt(w);
        this._wt = w.bake({ wear: 0.25, rough: 0.12, gloss: 0.15 }).render(0);
      } return this._wt; } });
  } else s = buildMachineSprites(cls, color);
  tankSpriteCache.set(key, s);
  return s;
}

// Draw a whole tank (used for menu previews)
function drawTankPreview(ctx, cls, color, skin, x, y, scale, angle = -Math.PI / 2, turretAngle = angle) {
  const s = getTankSprites(cls, color, skin), g = s.g;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.save(); ctx.translate(4.5, 5.2); ctx.rotate(angle); ctx.drawImage(s.shadow, -s.shadow.uw / 2, -s.shadow.uh / 2, s.shadow.uw, s.shadow.uh); ctx.restore();
  ctx.rotate(angle);
  if (s.treads) { drawLit(ctx, s.treads[0], angle, 0, -g.W / 2 + g.tw / 2); drawLit(ctx, s.treads[0], angle, 0, g.W / 2 - g.tw / 2); }
  drawLit(ctx, s.hull, angle);
  ctx.save(); ctx.rotate(-angle); ctx.translate(3, 3.4); ctx.rotate(turretAngle); ctx.globalAlpha = 0.8; ctx.drawImage(s.tShadow, -s.tShadow.uw / 2, -s.tShadow.uh / 2, s.tShadow.uw, s.tShadow.uh); ctx.restore();
  ctx.rotate(turretAngle - angle);
  drawBarrels(ctx, s, turretAngle, 0);
  if (s.turret) drawLit(ctx, s.turret, turretAngle);
  ctx.restore();
}
function drawBarrels(ctx, s, ang, recoil) {
  const b = s.barrel; if (!b) return;
  const off = b.x0;
  if (s.g.guns) for (const y of s.g.guns) drawLit(ctx, b, ang, off - recoil, y);
  else drawLit(ctx, b, ang, off - recoil, 0);
}
// ---------- power-up icons ----------
const POWERUPS = {
  repair:   { name: 'Repair kit',  color: '#3ddc84', dur: 0,  desc: 'Restores 55 armor instantly.' },
  shield:   { name: 'Shield',      color: '#4fb3ff', dur: 15, desc: 'Absorbs 60 damage.' },
  speed:    { name: 'Nitro',       color: '#ffd23a', dur: 10, desc: '+40% speed and faster turning.' },
  triple:   { name: 'Triple shot', color: '#ff9a2e', dur: 12, weapon: true, desc: 'Fires a spread of three shells.' },
  rapid:    { name: 'Rapid fire',  color: '#ff5a4e', dur: 10, desc: 'Doubles your rate of fire.' },
  homing:   { name: 'Homing',      color: '#c77dff', dur: 11, weapon: true, desc: 'Missiles that hunt the nearest enemy.' },
  ricochet: { name: 'Ricochet',    color: '#3ef0d8', dur: 14, weapon: true, desc: 'Shells bounce off walls three times.' },
  damage:   { name: 'Overcharge',  color: '#ff4fa3', dur: 10, desc: '+75% damage on every shot.' },
  cloak:    { name: 'Cloak',       color: '#c9d3e3', dur: 9,  desc: 'Invisible unless close or firing.' },
  railgun:  { name: 'Railgun',     color: '#7df9ff', dur: 10, weapon: true, desc: 'Instant piercing beam.' },
};
// survival-only gear: stored in the quick slots and used on demand
Object.assign(POWERUPS, {
  airstrike: { name: 'Airstrike',    color: '#ff7a3a', dur: 0, gear: true, desc: 'A bombing run on the thickest crowd near you.' },
  sentry:    { name: 'Sentry gun',   color: '#a9bf6a', dur: 0, gear: true, desc: 'Drops an automatic turret for 45 seconds.' },
  emp:       { name: 'EMP burst',    color: '#8ad8ff', dur: 0, gear: true, desc: 'Stuns every machine nearby for 3.5 seconds.' },
  mines:     { name: 'Mine cluster', color: '#d8a03a', dur: 0, gear: true, desc: 'Scatters six proximity mines around you.' },
});
const POWERUP_WEIGHTS = { repair: 17, shield: 12, speed: 9, triple: 10, rapid: 10, homing: 9, ricochet: 8, damage: 9, cloak: 6, railgun: 7 };

function drawIconGlyph(c, type, s) {
  c.save();
  c.fillStyle = '#fff';
  c.strokeStyle = '#fff';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const u = s / 20;
  switch (type) {
    case 'repair':
    case 'scrap': {
      c.lineWidth = 4.2 * u;
      c.beginPath(); c.moveTo(-6 * u, 0); c.lineTo(6 * u, 0); c.moveTo(0, -6 * u); c.lineTo(0, 6 * u); c.stroke();
      break;
    }
    case 'airstrike': {
      c.beginPath(); c.moveTo(0, -8 * u); c.lineTo(1.8 * u, -3 * u); c.lineTo(8.4 * u, 1.6 * u); c.lineTo(8.4 * u, 3.6 * u); c.lineTo(1.6 * u, 1.8 * u); c.lineTo(1.2 * u, 5.2 * u); c.lineTo(3.6 * u, 7.4 * u); c.lineTo(-3.6 * u, 7.4 * u); c.lineTo(-1.2 * u, 5.2 * u); c.lineTo(-1.6 * u, 1.8 * u); c.lineTo(-8.4 * u, 3.6 * u); c.lineTo(-8.4 * u, 1.6 * u); c.lineTo(-1.8 * u, -3 * u); c.closePath(); c.fill();
      break;
    }
    case 'sentry': {
      c.lineWidth = 2.2 * u; c.fillRect(-4 * u, -5 * u, 6 * u, 5.4 * u); c.fillRect(1 * u, -3.8 * u, 7.4 * u, 2.4 * u);
      c.beginPath(); c.moveTo(-1 * u, 0); c.lineTo(-5.6 * u, 7 * u); c.moveTo(-1 * u, 0); c.lineTo(3.6 * u, 7 * u); c.moveTo(-1 * u, 0); c.lineTo(-1 * u, 6 * u); c.stroke();
      break;
    }
    case 'emp': {
      c.lineWidth = 2 * u; c.beginPath(); c.arc(0, 0, 7.4 * u, 0.4, 2.7); c.stroke(); c.beginPath(); c.arc(0, 0, 7.4 * u, 3.55, 5.85); c.stroke();
      c.beginPath(); c.moveTo(1.4 * u, -5 * u); c.lineTo(-3.4 * u, 0.8 * u); c.lineTo(-0.4 * u, 0.8 * u); c.lineTo(-1.4 * u, 5 * u); c.lineTo(3.4 * u, -1 * u); c.lineTo(0.4 * u, -1 * u); c.closePath(); c.fill();
      break;
    }
    case 'mines': {
      for (const [x, y] of [[0, -4.4], [-5, 4], [5, 4]]) { c.beginPath(); c.arc(x * u, y * u, 3 * u, 0, TAU); c.fill(); c.lineWidth = 1.3 * u; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; c.beginPath(); c.moveTo((x + Math.cos(a) * 3) * u, (y + Math.sin(a) * 3) * u); c.lineTo((x + Math.cos(a) * 4.4) * u, (y + Math.sin(a) * 4.4) * u); c.stroke(); } }
      break;
    }
    case 'shield': {
      c.beginPath();
      c.moveTo(0, -7.5 * u); c.lineTo(6.5 * u, -5 * u); c.quadraticCurveTo(6.5 * u, 4 * u, 0, 8 * u);
      c.quadraticCurveTo(-6.5 * u, 4 * u, -6.5 * u, -5 * u); c.closePath(); c.fill();
      break;
    }
    case 'speed': {
      c.beginPath();
      c.moveTo(1.5 * u, -8 * u); c.lineTo(-5 * u, 1 * u); c.lineTo(-0.5 * u, 1 * u); c.lineTo(-2 * u, 8 * u);
      c.lineTo(5 * u, -1.5 * u); c.lineTo(0.5 * u, -1.5 * u); c.closePath(); c.fill();
      break;
    }
    case 'triple': {
      c.lineWidth = 2.2 * u;
      [-0.55, 0, 0.55].forEach((a) => {
        const ex = Math.sin(a) * 8 * u, ey = -Math.cos(a) * 8 * u;
        c.beginPath(); c.moveTo(0, 6 * u); c.lineTo(ex, ey); c.stroke();
        c.beginPath(); c.arc(ex, ey, 1.9 * u, 0, TAU); c.fill();
      });
      break;
    }
    case 'rapid': {
      c.lineWidth = 2.6 * u;
      [-4, 1.5].forEach((ox) => { c.beginPath(); c.moveTo(ox * u - 2.5 * u, -6 * u); c.lineTo(ox * u + 3.5 * u, 0); c.lineTo(ox * u - 2.5 * u, 6 * u); c.stroke(); });
      break;
    }
    case 'homing': {
      c.lineWidth = 2 * u;
      c.beginPath(); c.arc(0, 0, 6 * u, 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(0, -9 * u); c.lineTo(0, -3 * u); c.moveTo(0, 9 * u); c.lineTo(0, 3 * u); c.moveTo(-9 * u, 0); c.lineTo(-3 * u, 0); c.moveTo(9 * u, 0); c.lineTo(3 * u, 0); c.stroke();
      c.beginPath(); c.arc(0, 0, 1.6 * u, 0, TAU); c.fill();
      break;
    }
    case 'ricochet': {
      c.lineWidth = 2.2 * u;
      c.beginPath(); c.moveTo(-7 * u, -6 * u); c.lineTo(-2 * u, 5 * u); c.lineTo(3 * u, -4 * u); c.lineTo(7 * u, 3 * u); c.stroke();
      c.beginPath(); c.moveTo(7 * u, 3 * u); c.lineTo(3.4 * u, 2.5 * u); c.moveTo(7 * u, 3 * u); c.lineTo(7.6 * u, -0.6 * u); c.stroke();
      break;
    }
    case 'damage': {
      c.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU - Math.PI / 2;
        const r = (i % 2 ? 3.6 : 8.2) * u;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath(); c.fill();
      break;
    }
    case 'cloak': {
      c.lineWidth = 2 * u;
      c.beginPath(); c.moveTo(-8 * u, 0); c.quadraticCurveTo(0, -8 * u, 8 * u, 0); c.quadraticCurveTo(0, 8 * u, -8 * u, 0); c.stroke();
      c.beginPath(); c.arc(0, 0, 2.6 * u, 0, TAU); c.fill();
      c.lineWidth = 2.2 * u;
      c.beginPath(); c.moveTo(-7 * u, 7 * u); c.lineTo(7 * u, -7 * u); c.stroke();
      break;
    }
    case 'railgun': {
      c.lineWidth = 2.2 * u;
      c.beginPath(); c.moveTo(-9 * u, 0); c.lineTo(9 * u, 0); c.stroke();
      c.lineWidth = 1.5 * u;
      [-5, 0, 5].forEach((x) => { c.beginPath(); c.ellipse(x * u, 0, 1.7 * u, 5 * u, 0, 0, TAU); c.stroke(); });
      break;
    }
    default: break;
  }
  c.restore();
}

function drawItemBadge(c, type, r) {
  const col = type === 'scrap' ? '#3ddc84' : POWERUPS[type].color;
  const gr = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  gr.addColorStop(0, shade(col, 0.35));
  gr.addColorStop(0.7, col);
  gr.addColorStop(1, shade(col, -0.35));
  c.fillStyle = gr;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.lineWidth = r * 0.12;
  c.strokeStyle = shade(col, -0.6);
  c.stroke();
  c.lineWidth = r * 0.06;
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.beginPath(); c.arc(0, 0, r * 0.82, Math.PI * 1.05, Math.PI * 1.7); c.stroke();
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.35)';
  c.shadowOffsetY = r * 0.05;
  drawIconGlyph(c, type, r * 1.2);
  c.restore();
}

const itemSpriteCache = {};
function getItemSprite(type) {
  if (!itemSpriteCache[type]) itemSpriteCache[type] = spr(40, 40, (c) => drawItemBadge(c, type, 17));
  return itemSpriteCache[type];
}

// ---------- glows / smoke ----------
const glowCache = {};
function getGlow(color) {
  if (glowCache[color]) return glowCache[color];
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  const [r, g, b] = hexToRgb(color);
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.25, `rgba(${r},${g},${b},0.6)`);
  gr.addColorStop(0.6, `rgba(${r},${g},${b},0.16)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  glowCache[color] = c;
  return c;
}
const smokeCache = {};
let SMOKE_MASKS = null;
// soft lit smoke puffs: noise-eroded discs with a sunlit shoulder
function smokeMasks() {
  if (SMOKE_MASKS) return SMOKE_MASKS;
  ensureNoise();
  SMOKE_MASKS = [];
  for (let v = 0; v < 3; v++) {
    const N = 80, a = new Float32Array(N * N), l = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (x - 40) / 40, dy = (y - 40) / 40, r = Math.hypot(dx, dy);
      const n = noiseAt(NOISE_A, x * 1.5 + v * 71, y * 1.5 + v * 37) * 0.75 + noiseAt(NOISE_B, x * 3 + v * 19, y * 3) * 0.35;
      const d = clamp((1 - r) * 1.5 - (n - 0.3) * 1.15, 0, 1);
      a[y * N + x] = d * d * (3 - 2 * d) * 0.82; l[y * N + x] = clamp(0.86 - (dx * 0.5 + dy * 0.56) * 0.5 + (n - 0.5) * 0.6, 0.45, 1.35);
    }
    SMOKE_MASKS.push({ N, a, l });
  }
  return SMOKE_MASKS;
}
function getSmoke(color, v = 0) {
  const key = color + v;
  if (smokeCache[key]) return smokeCache[key];
  const M = smokeMasks()[v % 3], c = makeCanvas(M.N, M.N), x = c.getContext('2d'), im = x.createImageData(M.N, M.N), D = im.data;
  const [r, g, b] = hexToRgb(color);
  for (let i = 0; i < M.a.length; i++) { const l = M.l[i]; D[i * 4] = r * l; D[i * 4 + 1] = g * l; D[i * 4 + 2] = b * l; D[i * 4 + 3] = M.a[i] * 255; }
  x.putImageData(im, 0, 0);
  smokeCache[key] = c;
  return c;
}
// fireball flipbook: turbulent density cooled from white-hot to soot
let FIREBALL = null;
const FB_FRAMES = 16, FB_SIZE = 112;
function getFireball(v, f) {
  if (!FIREBALL) FIREBALL = [new Array(FB_FRAMES).fill(null), new Array(FB_FRAMES).fill(null)];
  const set = FIREBALL[v & 1];
  if (set[f]) return set[f];
  ensureNoise();
  const N = FB_SIZE, c = makeCanvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), D = im.data, t = f / (FB_FRAMES - 1), h = N / 2;
  const R = 0.34 + 0.62 * (1 - Math.pow(1 - t, 3)), heat = 1.5 * Math.pow(1 - t, 1.5), sh = v * 91 + 13;
  const ramp = (k) => k > 0.85 ? [255, 252, 226] : k > 0.6 ? lerpRgb([255, 196, 74], [255, 252, 226], (k - 0.6) * 4, []) : k > 0.34 ? lerpRgb([238, 92, 20], [255, 196, 74], (k - 0.34) / 0.26, []) : k > 0.12 ? lerpRgb([74, 32, 20], [238, 92, 20], (k - 0.12) / 0.22, []) : lerpRgb([44, 38, 34], [74, 32, 20], k / 0.12, []);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x - h) / h, dy = (y - h) / h, r = Math.hypot(dx, dy);
    if (r > 1) continue;
    const s = 1 - t * 0.35;
    const n = noiseAt(NOISE_A, (dx * s) * 62 + sh + 128, (dy * s) * 62 + t * 26 + 128) * 0.62 + noiseAt(NOISE_B, dx * s * 118 + sh * 2 + 128, dy * s * 118 - t * 34 + 128) * 0.46;
    const den = clamp((R - r) * 3.4 + (n - 0.52) * 2.5, 0, 1);
    if (den <= 0) continue;
    const k = clamp(heat * (1 - r / (R + 0.05) * 0.62) + (n - 0.5) * 1.5 * (0.35 + t * 0.5) - t * 0.12, 0, 1), rgb = ramp(k);
    const li = k < 0.34 ? 1.08 - (dx * 0.42 + dy * 0.5) * 0.7 : 1, i = (y * N + x) * 4;
    D[i] = rgb[0] * li; D[i + 1] = rgb[1] * li; D[i + 2] = rgb[2] * li; D[i + 3] = 255 * den * (t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1) * (k < 0.3 ? 0.86 : 1);
  }
  g.putImageData(im, 0, 0);
  return (set[f] = c);
}
// ---------- wall surface textures (tileable over 4x4 tiles) ----------
function masonry(size, bw, bh, seed, gap = 3, jitter = 0.35) {
  const rng = mulberry32(seed), rows = size / bh, cols = size / bw;
  const lift = new Float32Array(rows * cols), tint = new Float32Array(rows * cols), off = [];
  for (let i = 0; i < lift.length; i++) { lift[i] = rng() * jitter; tint[i] = rng(); }
  for (let r = 0; r < rows; r++) off.push(r % 2 ? bw / 2 : 0);
  const H = new Float32Array(size * size), id = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const r = Math.floor(y / bh), dy = Math.min(y - r * bh, (r + 1) * bh - 1 - y);
    for (let x = 0; x < size; x++) {
      const xx = (x + off[r]) % size, c = Math.floor(xx / bw), dx = Math.min(xx - c * bw, (c + 1) * bw - 1 - xx);
      const d = Math.min(dx, dy), q = r * cols + c, k = clamp(d / gap, 0, 1);
      H[y * size + x] = k * (2 - k) * (0.65 + lift[q]); id[y * size + x] = tint[q];
    }
  }
  return { H, id };
}
const WALL_TEX = {
  sandstone(S, c) {
    const m = masonry(S, 64, 32, 11, 5, 0.3), n = tileFbm(S, 16, 4, 12, 0.6);
    for (let i = 0; i < n.length; i++) m.H[i] = m.H[i] * 0.8 + n[i] * 0.55;
    const a = hexToRgb(shade(c, -0.18)), b = hexToRgb(shade(c, 0.12));
    return litTexture(S, m.H, (i, h, o) => { lerpRgb(a, b, clamp(m.id[i] * 0.6 + n[i] * 0.6 - 0.1, 0, 1), o); if (h < 0.5) lerpRgb(o, [70, 44, 20], (0.5 - h) * 1.1, o); }, { bump: 5 });
  },
  mudbrick(S, c) {
    const m = masonry(S, 32, 16, 21, 3, 0.35), n = tileFbm(S, 32, 3, 22, 0.6);
    for (let i = 0; i < n.length; i++) m.H[i] = m.H[i] * 0.8 + n[i] * 0.4;
    const a = hexToRgb(shade(c, -0.24)), b = hexToRgb(shade(c, 0.14));
    return litTexture(S, m.H, (i, h, o) => { lerpRgb(a, b, m.id[i], o); if (h < 0.45) lerpRgb(o, [58, 38, 26], (0.45 - h) * 1.5, o); }, { bump: 5 });
  },
  snowrock(S, c) {
    const n = tileFbm(S, 6, 5, 31, 0.5), f = tileFbm(S, 32, 3, 32, 0.6), H = new Float32Array(S * S);
    for (let i = 0; i < H.length; i++) H[i] = n[i] * 2.4 + f[i] * 0.16;
    const a = hexToRgb(shade(c, -0.12)), b = hexToRgb('#ffffff'), rk = hexToRgb('#6d7c8c');
    return litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(n[i] * 1.4 - 0.2, 0, 1), o); const r = clamp((0.36 - n[i]) * 9, 0, 0.8); if (r > 0) lerpRgb(o, rk, r, o); }, { bump: 9, amb: 0.7, dif: 0.52 });
  },
  iceblock(S, c) {
    const m = masonry(S, 64, 64, 41, 6, 0.2), w = tileWorley(S, 14, 42);
    for (let i = 0; i < m.H.length; i++) m.H[i] = m.H[i] * 0.9 + Math.min(0.12, w.f2[i] - w.f1[i]) * 1.2;
    const a = hexToRgb(shade(c, -0.22)), b = hexToRgb(shade(c, 0.35));
    return litTexture(S, m.H, (i, h, o) => { lerpRgb(a, b, clamp(m.id[i] * 0.5 + w.id[i] * 0.4, 0, 1), o); }, { bump: 6, gloss: 0.9 });
  },
  steel(S, c) {
    const m = masonry(S, 128, 128, 51, 4, 0.16), n = tileFbm(S, 8, 5, 52, 0.55), H = m.H;
    for (let i = 0; i < H.length; i++) {
      const x = i % S, y = (i / S) | 0, lx = x & 127, ly = y & 127;
      const cx = Math.min(lx, 127 - lx), cy = Math.min(ly, 127 - ly);
      const rv = Math.hypot(cx - 13, cy - 13); if (rv < 4) H[i] += 0.35 * (1 - rv / 4);
      const r2 = Math.hypot(cx - 13, (Math.abs(ly - 64))); if (r2 < 4) H[i] += 0.35 * (1 - r2 / 4);
      if (lx > 34 && lx < 94 && ly > 38 && ly < 90 && ((x >> 7) + (y >> 7)) % 3 === 0) H[i] += ((ly % 10) < 5 ? 0.22 : -0.12);
      H[i] += n[i] * 0.1;
    }
    const a = hexToRgb(shade(c, -0.2)), b = hexToRgb(shade(c, 0.1)), ru = hexToRgb('#7a4a2a');
    return litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(m.id[i] * 0.5 + n[i] * 0.5, 0, 1), o); const r = clamp((n[i] - 0.6) * 6, 0, 0.7); if (r > 0) lerpRgb(o, ru, r, o); }, { bump: 6, gloss: 0.5 });
  },
  rustplate(S, c) {
    const n = tileFbm(S, 8, 5, 61, 0.6), H = new Float32Array(S * S);
    for (let i = 0; i < H.length; i++) { const x = i % S, y = (i / S) | 0; H[i] = 0.5 + 0.34 * Math.sin((x / S) * TAU * 32) + n[i] * 0.25 - ((y & 127) < 3 ? 0.5 : 0); }
    const a = hexToRgb(shade(c, -0.3)), b = hexToRgb(shade(c, 0.12));
    return litTexture(S, H, (i, h, o) => lerpRgb(a, b, clamp(n[i] * 1.6 - 0.3, 0, 1), o), { bump: 3.4, gloss: 0.3 });
  },
  mossruin(S, c) {
    const m = masonry(S, 128, 64, 71, 7, 0.4), n = tileFbm(S, 8, 5, 72, 0.6), q = tileFbm(S, 5, 4, 73, 0.55), H = m.H;
    const mo = new Float32Array(S * S);
    for (let i = 0; i < H.length; i++) { mo[i] = clamp((q[i] - 0.5) * 7 + (0.55 - H[i]) * 0.8, 0, 1); H[i] = H[i] * 0.85 + n[i] * 0.6 + mo[i] * (0.18 + 0.3 * n[(i * 7) % n.length]); }
    const a = hexToRgb(shade(c, -0.22)), b = hexToRgb(shade(c, 0.14)), g0 = hexToRgb('#3f5a25'), g1 = hexToRgb('#7c9a3e'), t = [0, 0, 0];
    return litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(m.id[i] * 0.5 + n[i] * 0.6 - 0.05, 0, 1), o); if (mo[i] > 0) { lerpRgb(g0, g1, n[i], t); lerpRgb(o, t, mo[i] * 0.92, o); } }, { bump: 5.5 });
  },
  logs(S, c) {
    const n = tileFbm(S, 16, 4, 81, 0.6), H = new Float32Array(S * S), rng = mulberry32(82), tint = []; for (let i = 0; i < 16; i++) tint.push(rng());
    const id = new Float32Array(S * S);
    for (let i = 0; i < H.length; i++) { const x = i % S, k = Math.floor(x / 32), u = (x - k * 32) / 32 * 2 - 1; H[i] = Math.sqrt(Math.max(0, 1 - u * u)) * 0.95 + n[(((i / S) | 0) >> 2) * S + x] * 0.22; id[i] = tint[k]; }
    const a = hexToRgb(shade(c, -0.3)), b = hexToRgb(shade(c, 0.18));
    return litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(id[i] * 0.6 + n[i] * 0.5 - 0.1, 0, 1), o); if (h < 0.35) lerpRgb(o, [24, 15, 8], (0.35 - h) * 2, o); }, { bump: 5 });
  },
  rock(S, c, grass) {
    const w = tileWorley(S, 9, 91), w2 = tileWorley(S, 22, 92), n = tileFbm(S, 8, 5, 93, 0.6), q = tileFbm(S, 5, 4, 94, 0.55), H = new Float32Array(S * S), gr = new Float32Array(S * S);
    for (let i = 0; i < H.length; i++) {
      H[i] = Math.min(1, (w.f2[i] - w.f1[i]) * 2.2) * 0.5 + w.id[i] * 0.5 + Math.min(1, (w2.f2[i] - w2.f1[i]) * 2) * 0.18 + w2.id[i] * 0.14 + n[i] * 0.45;
      if (grass) { gr[i] = clamp((q[i] - 0.5) * 8, 0, 1); H[i] += gr[i] * (0.15 + n[(i * 5) % n.length] * 0.35); }
    }
    const a = hexToRgb(shade(c, -0.26)), b = hexToRgb(shade(c, 0.16)), g0 = grass && hexToRgb(grass[0]), g1 = grass && hexToRgb(grass[1]), t = [0, 0, 0];
    return litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(w.id[i] * 0.4 + n[i] * 0.7 - 0.1, 0, 1), o); if (gr[i] > 0) { lerpRgb(g0, g1, n[(i * 3) % n.length], t); lerpRgb(o, t, gr[i] * 0.95, o); } }, { bump: 5 });
  },
  planks(S, c) {
    const n = tileFbm(S, 8, 5, 95, 0.6), H = new Float32Array(S * S), id = new Float32Array(S * S), rng = mulberry32(96), tint = []; for (let i = 0; i < 64; i++) tint.push(rng());
    for (let i = 0; i < H.length; i++) { const x = i % S, y = (i / S) | 0, r = y >> 5, ly = y & 31, xx = (x + tint[r] * 200) % S, cx = Math.floor(xx / 128), lx = xx - cx * 128; const d = Math.min(ly, 31 - ly, lx, 127 - lx); H[i] = clamp(d / 3, 0, 1) * 0.7 + n[y * S + ((x >> 3) & (S - 1))] * 0.3; if ((Math.abs(lx - 7) < 2 || Math.abs(lx - 120) < 2) && Math.abs(ly - 16) < 2) H[i] += 0.4; id[i] = tint[(r * 4 + cx) & 63]; }
    const a = hexToRgb(shade(c, -0.3)), b = hexToRgb(shade(c, 0.16));
    return litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(id[i] * 0.7 + n[i] * 0.4 - 0.05, 0, 1), o); if (h < 0.4) lerpRgb(o, [30, 20, 12], (0.4 - h) * 1.6, o); }, { bump: 4.5 });
  },
};
const wallTexCache = {};
function getWallTex(th, kind) {
  const key = th.id + kind;
  if (wallTexCache[key]) return wallTexCache[key];
  const st = kind === 'brick' ? th.brickStyle : th.wallStyle;
  return (wallTexCache[key] = WALL_TEX[st](512, kind === 'brick' ? th.brickTop : th.wallTop, th.wallGrass));
}
// one wall block: textured top, lit rim, front face. Built on demand per position/neighbour mask.
class WallSet {
  constructor(th, kind) { this.th = th; this.kind = kind; this.tex = getWallTex(th, kind); this.cache = new Map(); }
  get(tx, ty, mask) {
    const k = ((tx & 3) << 6) | ((ty & 3) << 4) | mask;
    let c = this.cache.get(k);
    if (!c) { c = this.build(tx & 3, ty & 3, mask); this.cache.set(k, c); }
    return c;
  }
  build(qx, qy, mask) {
    const th = this.th, kind = this.kind, T = TILE, H = WALL_H, c = makeCanvas(T * SS, (T + H) * SS), x = c.getContext('2d');
    const N = mask & 1, E = mask & 2, S = mask & 4, W = mask & 8, soft = kind === 'wall' && th.wallRound ? th.wallRound : 5;
    const rnd = mulberry32(qx * 77 + qy * 913 + mask * 31 + 5);
    x.scale(SS, SS);
    const rTL = !N && !W ? soft : 0, rTR = !N && !E ? soft : 0, rBL = !S && !W ? soft : 0, rBR = !S && !E ? soft : 0;
    const top = (g, dy = 0) => { g.beginPath(); g.moveTo(rTL, dy); g.lineTo(T - rTR, dy); g.quadraticCurveTo(T, dy, T, dy + rTR); g.lineTo(T, dy + T - rBR); g.quadraticCurveTo(T, dy + T, T - rBR, dy + T); g.lineTo(rBL, dy + T); g.quadraticCurveTo(0, dy + T, 0, dy + T - rBL); g.lineTo(0, dy + rTL); g.quadraticCurveTo(0, dy, rTL, dy); g.closePath(); };
    const side = kind === 'brick' ? th.brickSide : th.wallSide;
    if (!S) {
      // front face
      x.save();
      x.beginPath(); x.moveTo(0, T - 12); x.lineTo(T, T - 12); x.lineTo(T, T + H - rBR * 0.7); x.quadraticCurveTo(T, T + H, T - rBR, T + H); x.lineTo(rBL, T + H); x.quadraticCurveTo(0, T + H, 0, T + H - rBL * 0.7); x.closePath(); x.clip();
      x.drawImage(this.tex, qx * T * SS, ((qy * T + 20) % (T * 3)) * SS, T * SS, H * SS * 1.4, 0, T - 12, T, H + 12);
      x.fillStyle = rgba(side, 0.62); x.fillRect(0, T - 12, T, H + 12);
      const g = x.createLinearGradient(0, T, 0, T + H); g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.25, 'rgba(0,0,0,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
      x.fillStyle = g; x.fillRect(0, T - 12, T, H + 12);
      if (!W) { x.fillStyle = 'rgba(255,240,210,0.16)'; x.fillRect(0, T - 4, 2.5, H + 4); }
      if (!E) { x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(T - 4, T - 4, 4, H + 4); }
      this.frontDetail(x, th, kind, rnd, T, H);
      x.restore();
    }
    x.save(); top(x); x.clip();
    x.drawImage(this.tex, qx * T * SS, qy * T * SS, T * SS, T * SS, 0, 0, T, T);
    const rim = (x0, y0, x1, y1, col, a, rx, ry, rw, rh) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); x.fillStyle = g; x.fillRect(rx, ry, rw, rh); };
    const hi = kind === 'brick' ? th.brickHi : th.wallHi;
    if (!E) rim(T, 0, T - 9, 0, '#000000', 0.42, T - 9, 0, 9, T);
    if (!S) rim(0, T, 0, T - 7, '#000000', 0.26, 0, T - 7, T, 7);
    if (!N) rim(0, 0, 0, 7, hi, 0.95, 0, 0, T, 7);
    if (!W) rim(0, 0, 7, 0, hi, 0.75, 0, 0, 7, T);
    x.restore();
    // crisp silhouette: bright where the sun grazes, dark on the far side
    x.lineWidth = 1.3; x.lineCap = 'round';
    const seg = (pts, col) => { x.strokeStyle = col; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
    if (!S) seg([[rBL, T - 0.6], [T - rBR, T - 0.6]], rgba(hi, 0.6));
    if (!E) seg([[T - 0.6, rTR], [T - 0.6, T + (S ? 0 : H) - rBR]], rgba(th.wallEdge, 0.75));
    if (!W) seg([[0.6, rTL], [0.6, T - rBL]], rgba(hi, 0.7));
    if (!N) seg([[rTL, 0.6], [T - rTR, 0.6]], rgba(hi, 0.85));
    c.uw = T; c.uh = T + H;
    return c;
  }
  frontDetail(x, th, kind, rnd, T, H) {
    if (th.id === 'snow') {
      x.fillStyle = kind === 'brick' ? '#e4f3fb' : '#f6fafd';
      x.beginPath(); x.moveTo(0, T - 12); x.lineTo(0, T + 3);
      for (let i = 0; i <= 8; i++) x.quadraticCurveTo(i * 8 - 4, T + 4 + rnd() * 5, i * 8, T + 2 + rnd() * 2);
      x.lineTo(T, T - 12); x.fill();
      for (let i = 4; i < T - 3; i += 6 + rnd() * 9) { const l = 5 + rnd() * 11; const g = x.createLinearGradient(0, T, 0, T + l); g.addColorStop(0, 'rgba(240,250,255,0.95)'); g.addColorStop(1, 'rgba(170,215,240,0.6)'); x.fillStyle = g; x.beginPath(); x.moveTo(i, T + 3); x.lineTo(i + 2.8, T + 3); x.lineTo(i + 1.4, T + 3 + l); x.closePath(); x.fill(); }
    } else if (th.id === 'foundry' && kind === 'wall' && rnd() < 0.5) {
      x.save(); x.beginPath(); x.rect(0, T + 3, T, 6); x.clip();
      for (let i = -1; i < 10; i++) { x.fillStyle = i & 1 ? '#181818' : '#d99d18'; x.beginPath(); x.moveTo(i * 8, T + 3); x.lineTo(i * 8 + 8, T + 3); x.lineTo(i * 8 + 3, T + 9); x.lineTo(i * 8 - 5, T + 9); x.fill(); }
      x.restore();
    } else if (th.id === 'jungle' && kind === 'wall') {
      for (let i = 0; i < 4; i++) { const px = rnd() * T, l = 8 + rnd() * 16; x.strokeStyle = pick(['#4b6a2b', '#638336', '#38511f']); x.lineWidth = 1.6; x.beginPath(); x.moveTo(px, T - 4); x.quadraticCurveTo(px + 4 * (rnd() - 0.5), T + l * 0.5, px + 5 * (rnd() - 0.5), T + l); x.stroke(); x.fillStyle = '#7d9b45'; for (let k = 0; k < 4; k++) { x.beginPath(); x.ellipse(px + (rnd() - 0.5) * 4, T + l * (k / 4), 1.8, 1.1, rnd() * 3, 0, TAU); x.fill(); } }
    } else if (th.wallGrass && kind === 'wall') {
      for (let i = 0; i < 16; i++) { const px = rnd() * T; x.strokeStyle = th.wallGrass[i & 1]; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, T - 3); x.lineTo(px + (rnd() - 0.5) * 3, T + 2 + rnd() * 6); x.stroke(); }
    }
  }
}

function makeCrackSprites() {
  return [1, 2].map((lvl) => spr(TILE, TILE, (c) => {
    const rng = mulberry32(lvl * 977);
    for (let k = 0; k < lvl * 3; k++) {
      let x = (rng() - 0.5) * 40, y = (rng() - 0.5) * 40; const pts = [[x, y]];
      for (let s = 0; s < 5; s++) { x += (rng() - 0.5) * 20; y += (rng() - 0.5) * 20; pts.push([x, y]); }
      for (const [col, w, o] of [['rgba(255,245,220,0.35)', 1, 0.9], ['rgba(14,8,4,0.8)', 1.6, 0]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0] + o, p[1] + o) : c.moveTo(p[0] + o, p[1] + o))); c.stroke(); }
    }
    if (lvl === 2) { c.fillStyle = 'rgba(14,8,4,0.6)'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc((rng() - 0.5) * 48, (rng() - 0.5) * 48, 2 + rng() * 4, 0, TAU); c.fill(); } }
  }, true));
}

// ---------- foliage ----------
// each leaf is painted into colour and height so clumps get real volume
function leaf(s, x, y, a, len, wid, col, z, vein) {
  for (const c of [s.a, s.h]) {
    c.save(); c.translate(x, y); c.rotate(a);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.45, -wid, len, 0); c.quadraticCurveTo(len * 0.45, wid, 0, 0);
    if (c === s.a) { c.fillStyle = col; c.fill(); if (vein) { c.strokeStyle = vein; c.lineWidth = 0.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.9, 0); c.stroke(); } }
    else { const g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, grayOf(z - 0.12)); g.addColorStop(0.4, grayOf(z)); g.addColorStop(1, grayOf(z - 0.2)); c.fillStyle = g; c.fill(); }
    c.restore();
  }
}
function leafClump(s, rng, n, R, len, wid, cols, z0, z1, cx = 0, cy = 0) {
  const L = [];
  for (let i = 0; i < n; i++) { const d = Math.sqrt(rng()) * R, a = rng() * TAU; L.push([d, a]); }
  L.sort((p, q) => q[0] - p[0]);
  for (const [d, a] of L) {
    const k = 1 - d / R, z = lerp(z0, z1, Math.sqrt(k));
    leaf(s, cx + Math.cos(a) * d * 0.8, cy + Math.sin(a) * d * 0.8, a + (rng() - 0.5) * 1.3, len * (0.7 + rng() * 0.6), wid * (0.7 + rng() * 0.6), mix(cols[2], mix(cols[0], cols[1], rng()), clamp(0.35 + k * 0.5 + rng() * 0.3, 0, 1)), z + rng() * 0.08);
  }
}
const LEAF_BAKE = { wear: 0, gloss: 0.12, relief: 4, rough: 0.02, amb: 0.5, dif: 0.72 };
const foliageCache = {};
function makeBushSprites(th) {
  const key = 'b' + th.id;
  if (foliageCache[key]) return foliageCache[key];
  const out = [];
  for (let v = 0; v < 4; v++) out.push(sculptStatic(92, 92, 2, (s) => {
    const rng = mulberry32(hashStr(th.id + 'bush' + v)), st = th.bushStyle, B = th.bush;
    if (st === 'wheat') {
      for (let i = 0; i < 300; i++) { const x = (rng() - 0.5) * 74, y = (rng() - 0.5) * 74, a = -0.9 + (rng() - 0.5) * 0.8; leaf(s, x, y, a, 9 + rng() * 7, 1.1, mix(B[2], mix(B[0], B[1], rng()), 0.3 + rng() * 0.7), 0.35 + rng() * 0.5); }
      for (let i = 0; i < 90; i++) { const x = (rng() - 0.5) * 72, y = (rng() - 0.5) * 72; leaf(s, x, y, -0.8 + (rng() - 0.5) * 0.6, 4.6, 1.5, shade(B[1], 0.18 + rng() * 0.2), 0.95); }
    } else if (st === 'tallgrass') {
      for (let k = 0; k < 9; k++) { const cx = (rng() - 0.5) * 48, cy = (rng() - 0.5) * 48; leafClump(s, rng, 38, 17, 15, 1.5, B, 0.3, 0.9, cx, cy); }
    } else if (st === 'fern') {
      leafClump(s, rng, 70, 34, 11, 3.4, [B[2], B[0], shade(B[2], -0.3)], 0.2, 0.5);
      for (let k = 0; k < 6; k++) {
        const cx = (rng() - 0.5) * 50, cy = (rng() - 0.5) * 50, n = 7 + (rng() * 3 | 0), a0 = rng() * TAU, zz = 0.12 * (k / 6);
        for (let f = 0; f < n; f++) { const a = a0 + (f / n) * TAU + (rng() - 0.5) * 0.3, L = 18 + rng() * 7, c = mix(B[0], B[1], rng()); for (let q = 1; q <= 7; q++) { const t = q / 7, px = cx + Math.cos(a) * L * t, py = cy + Math.sin(a) * L * t, w = 8.4 * Math.sin(Math.min(1, t * 1.1 + 0.16) * Math.PI * 0.9) + 1.4; for (const sd of [-1, 1]) leaf(s, px, py, a + sd * 0.95, w, 2.1, mix(shade(c, -0.12), c, rng()), 0.8 + zz - t * 0.3); } s.groove([[cx, cy], [cx + Math.cos(a) * L, cy + Math.sin(a) * L]], 0.7, 0.04, 0.12); }
      }
    } else {
      for (let k = 0; k < 6; k++) { const cx = (rng() - 0.5) * 38, cy = (rng() - 0.5) * 38; leafClump(s, rng, 60, 19 + rng() * 5, st === 'scrub' ? 6 : 7, st === 'scrub' ? 1.4 : 2.6, B, 0.25, 0.92, cx, cy); }
      if (st === 'scrub') s.paint((c) => { c.strokeStyle = '#6b4f2a'; c.lineWidth = 0.8; for (let i = 0; i < 9; i++) { const a = rng() * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); c.lineTo(Math.cos(a) * 38, Math.sin(a) * 38); c.stroke(); } });
      if (st === 'snowbush') for (let i = 0; i < 26; i++) { const a = rng() * TAU, d = rng() * 28; s.dome(Math.cos(a) * d - 2, Math.sin(a) * d - 2, 3 + rng() * 5, '#f3f8fc', 0.8, 1, { line: 0 }); }
    }
  }, LEAF_BAKE));
  return (foliageCache[key] = out);
}
function makeTreeSprites(th) {
  const key = 't' + th.id;
  if (foliageCache[key]) return foliageCache[key];
  const out = [];
  for (let v = 0; v < 4; v++) out.push(sculptStatic(116, 116, 2, (s) => {
    const rng = mulberry32(hashStr(th.id + 'tree' + v)), T = th.tree; let st = th.treeStyle;
    if (st === 'mixed') st = v < 2 ? 'pine' : 'dead';
    if (st === 'palm') {
      const n = 9 + v % 2, a0 = rng() * TAU;
      for (let f = 0; f < n; f++) {
        const a = a0 + (f / n) * TAU + (rng() - 0.5) * 0.3, L = 42 + rng() * 9, bend = (rng() - 0.5) * 0.5;
        for (let q = 1; q <= 15; q++) { const t = q / 15, aa = a + bend * t, px = Math.cos(aa) * L * t, py = Math.sin(aa) * L * t, w = 14 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.86) + 2; for (const sd of [-1, 1]) leaf(s, px, py, aa + sd * (0.75 - t * 0.35), w, 1.5, mix(T[2], mix(T[0], T[1], rng()), 0.35 + rng() * 0.6), 0.9 - t * 0.45); }
        s.groove([[0, 0], [Math.cos(a + bend * 0.5) * L * 0.5, Math.sin(a + bend * 0.5) * L * 0.5], [Math.cos(a + bend) * L * 0.95, Math.sin(a + bend) * L * 0.95]], 0.9, 0.05, 0.1);
      }
      for (let i = 0; i < 4; i++) { const a = i * 1.6 + v; s.dome(Math.cos(a) * 4, Math.sin(a) * 4, 3, '#7a5228', 0.8, 1, { line: 0.5 }); }
    } else if (st === 'pine') {
      const L = 6;
      for (let l = 0; l < L; l++) {
        const R = 47 * (1 - l / (L + 0.35)), n = 17 - l * 2, a0 = rng() * TAU, z = 0.22 + l * 0.135, base = mix(T[2], mix(T[0], T[1], l / L), 0.25 + l * 0.12);
        const pts = []; for (let i = 0; i < n * 2; i++) { const a = a0 + (i / (n * 2)) * TAU, r = i & 1 ? R * (0.62 + rng() * 0.08) : R * (0.9 + rng() * 0.16); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
        s.poly(pts, shade(base, -0.24), z - 0.06, 5, 0.2, { line: 0 });
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * TAU, rr = Math.hypot(pts[i * 2][0], pts[i * 2][1]);
          for (let q = 2; q <= 9; q++) { const t = q / 9, px = Math.cos(a) * rr * t * 0.93, py = Math.sin(a) * rr * t * 0.93, w = R * 0.26 * (1.12 - t * 0.72); for (const sd of [-1, 1]) leaf(s, px, py, a + sd * (0.85 - t * 0.3), w, 1.5, mix(base, T[1], rng() * 0.6 + t * 0.2), z + 0.1 - t * 0.12); }
          if (th.id === 'snow' && rng() < 0.86) { const t = 0.5 + rng() * 0.24; for (let k = 0; k < 5; k++) s.dome(Math.cos(a + (rng() - 0.5) * 0.18) * rr * (t + k * 0.075) - 0.8, Math.sin(a + (rng() - 0.5) * 0.18) * rr * (t + k * 0.075) - 0.8, 2.9 - k * 0.42, '#f1f6fb', z + 0.02, z + 0.16, { line: 0 }); }
        }
      }
      if (th.id === 'snow') s.dome(-1, -1, 5, '#ffffff', 0.92, 1, { line: 0 });
    } else if (st === 'dead') {
      const br = (x, y, a, len, w, z, d) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; for (const c of [s.a, s.h]) { c.strokeStyle = c === s.a ? mix('#4b4038', '#6d6054', rng()) : grayOf(z); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); } if (d > 0) for (let i = 0; i < 2 + (rng() * 1.6 | 0); i++) br(x2, y2, a + (rng() - 0.5) * 1.4, len * (0.55 + rng() * 0.3), w * 0.62, z * 0.9, d - 1); };
      for (let i = 0; i < 6; i++) br(0, 0, (i / 6) * TAU + rng() * 0.6, 15 + rng() * 6, 4.4, 0.9, 3);
      s.dome(0, 0, 5, '#5d5147', 0.8, 1, { line: 0 });
    } else {
      const lobes = 8 + v;
      const P = []; for (let i = 0; i < lobes; i++) { const a = (i / lobes) * TAU + rng() * 0.5; P.push([Math.cos(a) * (24 + rng() * 6), Math.sin(a) * (24 + rng() * 6), 17 + rng() * 6, 0.6]); }
      P.push([rng() * 8 - 4, rng() * 8 - 4, 26, 0.95]); P.push([-9, -9, 17, 1]);
      s.disc(0, 0, 40, T[2], 0.18, 6, 0.1, { line: 0 });
      for (const [x, y, r, z] of P) leafClump(s, rng, st === 'jungle' ? 62 : 80, r, st === 'jungle' ? 10 : 6, st === 'jungle' ? 3.4 : 2.7, T, z * 0.4, z, x, y);
    }
  }, LEAF_BAKE));
  return (foliageCache[key] = out);
}

// ---------- props ----------
function makeCrateSprite(th) {
  return sculptStatic(56, 70, 2.5, (s) => {
    for (const c of [s.a, s.h]) c.translate(0, -6);
    const z = 44, h = 13, a = -z / 2;
    s.box(a, z / 2 - 2, z, h + 2, 1, shade(th.crateDark, -0.1), 0.35, 1, 0.12);
    for (let i = 0; i < 5; i++) s.groove([[a + 5 + i * 8.6, z / 2 + 1], [a + 5 + i * 8.6, z / 2 + h - 1]], 0.8, 0.12, 0.4);
    s.box(a, a, z, z, 1.4, th.crateDark, 0.62, 1, 0.2);
    for (let i = 0; i < 5; i++) s.box(a + 3.4, a + 3.4 + i * 7.5, z - 6.8, 6.9, 0.6, mix(th.crate, th.crateLight, (i * 37 % 10) / 12), 0.6 + (i % 2) * 0.03, 0.9, 0.16, { line: 0.6 });
    s.paint((c) => { c.strokeStyle = 'rgba(60,34,10,0.25)'; c.lineWidth = 0.5; const r = mulberry32(5); for (let i = 0; i < 40; i++) { const y = a + 5 + r() * (z - 10), x = a + 4 + r() * 24; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6 + r() * 10, y + (r() - 0.5)); c.stroke(); } });
    for (const [x, y, w, hh] of [[a, a, z, 6], [a, z / 2 - 6, z, 6], [a, a, 6, z], [z / 2 - 6, a, 6, z]]) s.box(x, y, w, hh, 0.8, th.crate, 0.84, 1.1, 0.26);
    for (const c of [s.a, s.h]) { c.save(); c.rotate(Math.PI / 4); }
    s.box(-24, -3, 48, 6, 0.6, shade(th.crate, -0.06), 0.8, 1, 0.24);
    for (const c of [s.a, s.h]) c.restore();
    s.rivets([[a + 3, a + 3], [z / 2 - 3, a + 3], [a + 3, z / 2 - 3], [z / 2 - 3, z / 2 - 3], [a + 3, 0], [z / 2 - 3, 0], [-10, -10], [10, 10]], 0.9);
  }, { wear: 0.35, metal: '#e8c897', relief: 5, gloss: 0.12, rough: 0.05 });
}
function makeBarrelSprite(th) {
  return sculptStatic(46, 60, 2.5, (s) => {
    for (const c of [s.a, s.h]) c.translate(0, -6);
    const r = 16.5, h = 14;
    s.plate((c) => { c.beginPath(); c.moveTo(-r, 0); c.lineTo(-r, h); c.quadraticCurveTo(0, h + 12, r, h); c.lineTo(r, 0); c.closePath(); }, th.barrelDark, 0.4, 0, 0);
    s.relief((c) => { const g = c.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, '#000'); g.addColorStop(0.35, '#999'); g.addColorStop(0.6, '#999'); g.addColorStop(1, '#000'); c.fillStyle = g; c.globalAlpha = 0.8; c.fillRect(-r, 2, r * 2, h + 8); });
    s.paint((c) => { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-r, h * 0.62, r * 2, 2.4); c.fillStyle = '#f0c02e'; c.fillRect(-r, h * 0.28 + 4, r * 2, 3); });
    s.disc(0, 0, r, th.barrel, 0.72, 1.6, 0.3); s.disc(0, 0, r - 2.6, shade(th.barrel, -0.12), 0.6, 0.8, -0.1);
    s.disc(6.4, -6.4, 2.5, '#2d2d2d', 0.8, 0.8, 0.2); s.disc(-6, 6, 1.6, '#3b3b3b', 0.76, 0.6, 0.15);
    s.paint((c) => { c.fillStyle = '#ffd35a'; c.beginPath(); c.moveTo(-1, -8.6); c.quadraticCurveTo(7, -1, 4.4, 4.6); c.quadraticCurveTo(0, 8.6, -4.4, 4.6); c.quadraticCurveTo(-7, -1, -1, -8.6); c.fill(); c.fillStyle = th.barrelDark; c.beginPath(); c.moveTo(0, -2.4); c.quadraticCurveTo(3, 2, 1.7, 4.2); c.quadraticCurveTo(0, 5.4, -1.7, 4.2); c.quadraticCurveTo(-3, 2, 0, -2.4); c.fill(); });
  }, { wear: 0.8, relief: 5, gloss: 0.4 });
}
const mineCache = {};
function makeMineSprite(color) {
  return mineCache[color] || (mineCache[color] = sculptStatic(28, 28, 3, (s) => {
    s.disc(0, 0, 11, '#33363a', 0.4, 2.2, 0.3); s.disc(0, 0, 8.2, color, 0.52, 1, 0.12); s.disc(0, 0, 6.4, '#3b3e43', 0.58, 1, 0.12);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.disc(Math.cos(a) * 9.4, Math.sin(a) * 9.4, 1.4, '#6a6d70', 0.62, 0.6, 0.2); }
    s.dome(0, 0, 3.4, '#1a1b1e', 0.6, 0.9);
  }, { relief: 5, gloss: 0.6 }));
}
function makeShieldSprite() {
  return spr(80, 80, (c) => {
    const r = 36;
    const gr = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r);
    gr.addColorStop(0, 'rgba(79,179,255,0)');
    gr.addColorStop(0.8, 'rgba(79,179,255,0.18)');
    gr.addColorStop(1, 'rgba(160,220,255,0.6)');
    c.fillStyle = gr;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
    c.strokeStyle = 'rgba(170,225,255,0.35)';
    c.lineWidth = 0.8;
    const s = 8;
    for (let y = -r; y < r; y += s * 0.866) {
      for (let x = -r; x < r; x += s * 1.5) {
        const ox = (Math.round(y / (s * 0.866)) & 1) ? s * 0.75 : 0;
        c.beginPath();
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const px = x + ox + Math.cos(a) * s * 0.5, py = y + Math.sin(a) * s * 0.5; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
        c.closePath(); c.stroke();
      }
    }
    c.restore();
    c.strokeStyle = 'rgba(200,240,255,0.8)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(0, 0, r - 0.8, 0, TAU); c.stroke();
  });
}

