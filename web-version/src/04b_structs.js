// ============================================================
//  Buildings and landmarks (static 2.5D sprites on solid tiles)
// ============================================================
const roofTexCache = {};
function roofTex(kind, col) {
  const key = kind + col;
  if (roofTexCache[key]) return roofTexCache[key];
  const S = 256, n = tileFbm(S, 8, 5, 401, 0.6), H = new Float32Array(S * S), id = new Float32Array(S * S), rng = mulberry32(402), tint = []; for (let i = 0; i < 512; i++) tint.push(rng());
  let bump = 4, gloss = 0;
  for (let i = 0; i < H.length; i++) {
    const x = i % S, y = (i / S) | 0;
    if (kind === 'tile') { const r = y >> 4, xx = (x + (r & 1) * 8) & 255, c = xx >> 4, lx = xx & 15, ly = y & 15; H[i] = (ly / 16) * 0.7 + Math.sin((lx / 16) * Math.PI) * 0.45 + n[i] * 0.2; id[i] = tint[r * 16 + c]; }
    else if (kind === 'tin') { H[i] = 0.5 + 0.42 * Math.sin((x / S) * TAU * 20) + n[i] * 0.12 - ((y & 63) < 2 ? 0.4 : 0); id[i] = n[i] * 0.8 + tint[(x >> 6) + (y >> 6) * 4] * 0.3; }
    else if (kind === 'tinv') { H[i] = 0.5 + 0.42 * Math.sin((y / S) * TAU * 20) + n[i] * 0.12 - ((x & 63) < 2 ? 0.4 : 0); id[i] = n[i] * 0.8 + tint[(x >> 6) + (y >> 6) * 4] * 0.3; }
    else if (kind === 'plank') { const c = x >> 4, lx = x & 15, d = Math.min(lx, 15 - lx); H[i] = clamp(d / 2, 0, 1) * 0.6 + n[(y >> 3) * S + x] * 0.35; id[i] = tint[c] * 0.7 + n[i] * 0.3; }
    else if (kind === 'stone') { const r = y >> 5, xx = (x + (r & 1) * 32) & 255, c = xx >> 6, lx = xx & 63, ly = y & 31, d = Math.min(lx, 63 - lx, ly, 31 - ly); H[i] = clamp(d / 3, 0, 1) * 0.6 + n[i] * 0.6; id[i] = tint[r * 4 + c] * 0.6 + n[i] * 0.4; }
    else { H[i] = n[i] * 1.1 + ((x & 127) < 2 || (y & 127) < 2 ? -0.35 : 0); id[i] = n[i]; bump = 3.4; }
  }
  if (kind === 'tin' || kind === 'tinv') { bump = 2.6; gloss = 0.5; }
  const a = hexToRgb(shade(col, -0.24)), b = hexToRgb(shade(col, 0.16)), ru = hexToRgb('#7a4a2a'), tin = kind[0] === 't' && kind[1] === 'i' && kind[2] === 'n';
  return (roofTexCache[key] = litTexture(S, H, (i, h, o) => { lerpRgb(a, b, clamp(id[i], 0, 1), o); if (tin) { const r = clamp((n[i] - 0.58) * 6, 0, 0.65); if (r > 0) lerpRgb(o, ru, r, o); } }, { bump, gloss }));
}
// canvas helper: origin at the top-left corner of the base footprint, +y towards the viewer
function bakeStruct(wT, hT, H, fn, opts = {}) {
  const P = 16, W = wT * TILE, D = hT * TILE, w = W + P * 2, h = D + H + P * 2;
  const c = sculptStatic(w, h, 2, (s) => { for (const k of [s.a, s.h]) k.translate(-w / 2 + P, -h / 2 + P + H); fn(s, W, D, H); }, Object.assign({ wear: 0.15, relief: 5, gloss: 0.2, rough: 0.02 }, opts));
  c.ox = -P; c.oy = -P - H;
  return c;
}
const texFill = (s, path, tex, z, line = 1) => {
  s.plate(path, '#888', z, 0, 0, { line: 0 });
  s.paint((c) => { path(c); c.clip(); c.scale(0.5, 0.5); c.fillStyle = c.createPattern(tex, 'repeat'); c.fillRect(-800, -800, 2400, 2400); });
  if (line) s.paint((c) => { path(c); c.strokeStyle = 'rgba(12,8,6,0.65)'; c.lineWidth = line; c.stroke(); });
};
const quad = (...p) => (c) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) (i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[i], p[i + 1])); c.closePath(); };
const tone = (s, path, col) => s.paint((c) => { path(c); c.fillStyle = col; c.fill(); });
const toneGrad = (s, path, x0, y0, x1, y1, c0, c1) => s.paint((c) => { path(c); const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); c.fillStyle = g; c.fill(); });
function frontWall(s, W, D, H, tex, x0 = 0, x1 = W) {
  const p = quad(x0, D - H, x1, D - H, x1, D, x0, D);
  texFill(s, p, tex, 0.4);
  toneGrad(s, p, 0, D - H, 0, D, 'rgba(20,12,26,0.5)', 'rgba(20,12,26,0.3)');
  toneGrad(s, p, 0, D - H, 0, D - H + 12, 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0)');
  toneGrad(s, p, 0, D - 9, 0, D, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.45)');
}
function windowAt(s, x, y, w, h, lit) {
  s.box(x - 1.6, y - 1.6, w + 3.2, h + 3.2, 0.6, '#5a4a38', 0.52, 0.7, 0.14);
  s.box(x, y, w, h, 0.3, lit ? '#ffcf72' : '#1d2730', 0.36, 0.4, 0.06);
  s.paint((c) => { c.fillStyle = lit ? 'rgba(255,255,230,0.5)' : 'rgba(150,190,215,0.4)'; c.beginPath(); c.moveTo(x, y + h * 0.7); c.lineTo(x + w * 0.6, y); c.lineTo(x + w * 0.9, y); c.lineTo(x, y + h); c.fill(); c.strokeStyle = '#5a4a38'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); c.stroke(); });
}
function doorAt(s, x, y, w, h, col) {
  s.box(x - 1.6, y - 1.6, w + 3.2, h + 1.6, 0.6, shade(col, -0.3), 0.5, 0.6, 0.12); s.box(x, y, w, h, 0.4, col, 0.42, 0.5, 0.1);
  s.groove([[x + w / 3, y + 1], [x + w / 3, y + h]], 0.6, 0.16).groove([[x + (w * 2) / 3, y + 1], [x + (w * 2) / 3, y + h]], 0.6, 0.16); s.disc(x + w - 2.4, y + h * 0.55, 0.9, '#d9b45a', 0.6, 0.4, 0.2);
}
// gabled roof with the ridge along x
function gable(s, W, D, H, tex, o = {}) {
  const e = o.eave !== undefined ? o.eave : 5, rise = o.rise || 15, x0 = -e, x1 = W + e, yT = -H - e + 2, yB = D - H + e, yR = (yT + yB) / 2 - rise;
  const north = quad(x0, yT, x1, yT, x1, yR, x0, yR), south = quad(x0, yR, x1, yR, x1, yB, x0, yB);
  texFill(s, south, tex, 0.7); texFill(s, north, tex, 0.7);
  tone(s, north, 'rgba(255,236,196,0.2)');
  toneGrad(s, north, 0, yT, 0, yR, 'rgba(255,240,210,0)', 'rgba(255,240,210,0.16)');
  toneGrad(s, south, 0, yR, 0, yB, 'rgba(24,10,34,0.2)', 'rgba(24,10,34,0.42)');
  toneGrad(s, quad(x0, yT, x1, yT, x1, yB, x0, yB), x0, 0, x1, 0, 'rgba(255,240,210,0.1)', 'rgba(0,0,0,0.16)');
  s.tube(x0, yR, W + e * 2, 2.6, o.ridge || '#6b5545', 0.95, 'x', { r: 1 });
  s.box(x0, yB - 2.6, W + e * 2, 3, 0.6, o.trim || '#5b4635', 0.86, 0.8, 0.2);
  return { yR, yT, yB };
}
function chimney(s, x, y, col = '#8d5a45') { s.box(x, y - 13, 11, 18, 0.8, shade(col, -0.25), 0.8, 0.8, 0.2); s.box(x - 1.4, y - 17, 13.8, 9, 1, col, 0.96, 1, 0.2); s.box(x + 2, y - 14.6, 7, 4.4, 0.6, '#0d0b0a', 0.5, 0.5, 0.1); s.groove([[x, y - 5], [x + 11, y - 5]], 0.7, 0.2).groove([[x, y - 0.5], [x + 11, y - 0.5]], 0.7, 0.2); }
const HOUSE_LOOKS = [['tile', '#a8492f', 'stone', '#c9b18a'], ['tile', '#5d6a78', 'plank', '#8d7a5e'], ['tile', '#8a6a3a', 'stone', '#b5a68f']];

const STRUCTS = {
  house: { shadow: 62, make(st) {
    const [rk, rc, wk, wc] = HOUSE_LOOKS[st.v % 3];
    return bakeStruct(st.w, st.h, 34, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex(wk, wc));
      const n = st.w, dw = 13; doorAt(s, W / 2 - dw / 2, D - 23, dw, 23, st.v ? '#4d6b5a' : '#7b3b2a');
      for (let i = 0; i < n; i++) { const x = (i + 0.5) * (W / n) - 6; if (Math.abs(x + 6 - W / 2) > 15) windowAt(s, x, D - 22, 12, 11, (i + st.v) % 2 === 0); }
      const r = gable(s, W, D, H, roofTex(rk, rc));
      chimney(s, W * (st.v % 2 ? 0.74 : 0.2), r.yR + 6);
      if (st.v === 0) { s.box(W * 0.56, (r.yR + r.yB) / 2 - 7, 17, 13, 0.8, '#3c4a54', 0.8, 0.8, 0.2); s.paint((c) => { c.fillStyle = 'rgba(170,210,230,0.45)'; c.fillRect(W * 0.56 + 2, (r.yR + r.yB) / 2 - 5, 13, 3); }); }
      if (st.v === 1) s.paint((c) => { const x = W * 0.36, y = (r.yR + r.yB) / 2; c.fillStyle = '#120d0c'; c.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, q = i % 2 ? 13 : 8; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72); } c.fill(); c.strokeStyle = '#6b5136'; c.lineWidth = 2.2; for (const d of [-6, 0, 6]) { c.beginPath(); c.moveTo(x + d, y - 8); c.lineTo(x + d + 1, y + 8); c.stroke(); } });
    });
  } },
  barn: { shadow: 78, make(st) {
    return bakeStruct(st.w, st.h, 44, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex('plank', '#9c3a2a'));
      s.box(W / 2 - 25, D - 34, 50, 34, 0.6, '#ead9bb', 0.5, 0.8, 0.16); for (const k of [0, 1]) { const x = W / 2 - 22 + k * 22.5; s.box(x, D - 31, 21.5, 31, 0.4, '#7f2c20', 0.44, 0.6, 0.1); s.paint((c) => { c.strokeStyle = '#ead9bb'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 1, D - 30); c.lineTo(x + 20, D - 1); c.moveTo(x + 20, D - 30); c.lineTo(x + 1, D - 1); c.stroke(); }); }
      windowAt(s, 14, D - 27, 14, 12, true); windowAt(s, W - 28, D - 27, 14, 12, false);
      const r = gable(s, W, D, H, roofTex('tin', '#8a8f92'), { rise: 24, eave: 7, ridge: '#5d6265', trim: '#e6d6b8' });
      for (const k of [0.3, 0.7]) { s.disc(W * k, r.yR - 1, 7, '#6c7174', 0.9, 1.4, 0.2); s.disc(W * k, r.yR - 3, 4.4, '#9ba1a3', 1, 1.2, 0.2); }
    });
  } },
  church: { shadow: 88, make(st) {
    return bakeStruct(st.w, st.h, 40, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex('stone', '#cfc3a8'));
      const e = 5, yT = -H - e, yB = D - H + 2, xm = W / 2, tex = roofTex('tile', '#4c5a66');
      const L = quad(-e, yT, xm, yT, xm, yB, -e, yB), R = quad(xm, yT, W + e, yT, W + e, yB, xm, yB);
      texFill(s, L, tex, 0.7); texFill(s, R, tex, 0.7); tone(s, L, 'rgba(255,238,205,0.2)'); tone(s, R, 'rgba(14,6,34,0.36)');
      s.tube(xm, yT, yB - yT, 2.6, '#39434c', 0.95, 'y', { r: 1 });
      const tx = xm - 21, ty = D - H - 38, tw = 42, B = D - 12;
      texFill(s, quad(tx, ty + 34, tx + tw, ty + 34, tx + tw, B + 12, tx, B + 12), roofTex('stone', '#d8ccb0'), 0.6); toneGrad(s, quad(tx, ty + 34, tx + tw, ty + 34, tx + tw, B + 12, tx, B + 12), tx, 0, tx + tw, 0, 'rgba(255,240,210,0.05)', 'rgba(10,4,26,0.36)');
      doorAt(s, xm - 8, D - 24, 16, 24, '#5a3a22');
      s.paint((c) => { c.fillStyle = '#211a14'; c.beginPath(); c.arc(xm, ty + 52, 7, Math.PI, 0); c.lineTo(xm + 7, ty + 64); c.lineTo(xm - 7, ty + 64); c.fill(); c.fillStyle = '#caa24a'; c.beginPath(); c.arc(xm, ty + 58, 4, Math.PI, 0); c.lineTo(xm + 5, ty + 62); c.lineTo(xm - 5, ty + 62); c.fill(); });
      const cx = xm, cy = ty + 8;
      for (const [a, col] of [[[tx - 3, ty + 36, tx - 3, ty - 6], '#8796a3'], [[tx - 3, ty - 6, tx + tw + 3, ty - 6], '#aab7c2'], [[tx + tw + 3, ty - 6, tx + tw + 3, ty + 36], '#46525e'], [[tx + tw + 3, ty + 36, tx - 3, ty + 36], '#33404c']]) s.plate(quad(a[0], a[1], a[2], a[3], cx, cy), col, 0.9, 0, 0, { line: 0.8 });
      s.box(cx - 1.2, cy - 15, 2.4, 17, 0.6, '#d8b24c', 1, 0.6, 0.2).box(cx - 5, cy - 11, 10, 2.4, 0.6, '#d8b24c', 1, 0.6, 0.2);
    });
  } },
  silo: { shadow: 74, round: true, make() {
    return bakeStruct(1, 1, 46, (s, W, D, H) => {
      const r = 27, x = 32, y0 = 32 - H, y1 = 36;
      const p = (c) => { c.beginPath(); c.moveTo(x - r, y0); c.lineTo(x - r, y1); c.quadraticCurveTo(x, y1 + 30, x + r, y1); c.lineTo(x + r, y0); c.closePath(); };
      texFill(s, p, roofTex('tinv', '#a3a8a8'), 0.5); toneGrad(s, p, x - r, 0, x + r, 0, 'rgba(255,255,255,0.18)', 'rgba(8,8,24,0.62)');
      s.dome(x, y0, r + 1.5, '#b9bebc', 0.45, 1); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; s.groove([[x + Math.cos(a) * 5, y0 + Math.sin(a) * 5], [x + Math.cos(a) * r, y0 + Math.sin(a) * r]], 0.8, 0.12, 0.25); }
      s.disc(x, y0, 5, '#7c8180', 1, 1.2, 0.2);
      s.paint((c) => { c.strokeStyle = '#55595a'; c.lineWidth = 1.4; for (const q of [-4, 4]) { c.beginPath(); c.moveTo(x + 8 + q, y0 + 24); c.lineTo(x + 8 + q, y1 + 12); c.stroke(); } for (let y = y0 + 28; y < y1 + 12; y += 5) { c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + 12, y); c.stroke(); } });
    }, { gloss: 0.5 });
  } },
  fueltank: { shadow: 58, round: true, make() {
    return bakeStruct(2, 2, 32, (s, W, D, H) => {
      const r = 57, x = 64, y0 = 64 - H, y1 = 66;
      const p = (c) => { c.beginPath(); c.moveTo(x - r, y0); c.lineTo(x - r, y1); c.bezierCurveTo(x - r, y1 + r * 1.1, x + r, y1 + r * 1.1, x + r, y1); c.lineTo(x + r, y0); c.closePath(); };
      texFill(s, p, roofTex('conc', '#d9d3c0'), 0.4); s.paint((c) => { p(c); c.clip(); c.fillStyle = '#c4472e'; c.fillRect(x - r, y1 + 8, r * 2, 14); }); toneGrad(s, p, x - r, 0, x + r, 0, 'rgba(255,255,255,0.12)', 'rgba(8,8,24,0.6)');
      s.disc(x, y0, r + 1, '#cfcab8', 0.62, 3, 0.24); s.disc(x, y0, r - 7, '#e2ddcc', 0.6, 2, 0.08); s.disc(x + 16, y0 - 14, 8, '#8c8a80', 0.75, 1.4, 0.2); s.disc(x - 20, y0 + 16, 5, '#6d6b63', 0.75, 1.2, 0.2);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.groove([[x + Math.cos(a) * 14, y0 + Math.sin(a) * 14], [x + Math.cos(a) * (r - 9), y0 + Math.sin(a) * (r - 9)]], 0.7, 0.1, 0.16); }
      s.paint((c) => { c.fillStyle = '#c4472e'; c.beginPath(); c.moveTo(x - 1, y0 - 11); c.quadraticCurveTo(x + 13, y0 + 3, x, y0 + 13); c.quadraticCurveTo(x - 13, y0 + 3, x - 1, y0 - 11); c.fill(); });
    }, { wear: 0.6 });
  } },
  bunker: { shadow: 40, make(st) {
    return bakeStruct(st.w, st.h, 22, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex('conc', '#a5a294'));
      s.box(10, D - 15, W - 20, 7, 1.4, '#0b0b0c', 0.2, 0.6, 0.1); s.box(8, D - 18, W - 16, 3, 0.8, '#b9b6a7', 0.62, 0.8, 0.2);
      const p = quad(6, -H, W - 6, -H, W, -H + 6, W, D - H - 6, W - 6, D - H, 6, D - H, 0, D - H - 6, 0, -H + 6);
      s.plate(p, '#a5a294', 0.62, 7, 0.34); s.paint((c) => { p(c); c.clip(); c.globalAlpha = 0.85; c.scale(0.5, 0.5); c.fillStyle = c.createPattern(roofTex('conc', '#b1ae9f'), 'repeat'); c.fillRect(-60, -100, W * 3, D * 3); });
      s.disc(W * 0.32, D / 2 - H, 14, '#8a887c', 0.74, 2, 0.24); s.disc(W * 0.32, D / 2 - H, 10, '#5a5a54', 0.8, 1.4, 0.18); s.groove([[W * 0.32 - 6, D / 2 - H], [W * 0.32 + 6, D / 2 - H]], 1.4, 0.3);
      s.box(W * 0.62, D * 0.24 - H, 24, 20, 1, '#6b7252', 0.76, 1.6, 0.24).groove([[W * 0.62 + 12, D * 0.24 - H], [W * 0.62 + 12, D * 0.24 - H + 20]], 1, 0.3);
      for (let i = 0; i < 7; i++) s.box(8 + i * 13, D - H - 16 + (i % 2) * 2, 13, 8, 3.4, mix('#a08f62', '#8a7a52', (i % 3) / 2), 0.86, 2.6, 0.36, { line: 0.6 });
    }, { rough: 0.05 });
  } },
  shack: { shadow: 46, make(st) {
    return bakeStruct(st.w, st.h, 26, (s, W, D, H) => { frontWall(s, W, D, H, roofTex('plank', '#7d6547')); doorAt(s, W * 0.24, D - 20, 12, 20, '#54422e'); windowAt(s, W * 0.62, D - 19, 14, 9, true); gable(s, W, D, H, roofTex('tin', '#8c7a63'), { rise: 7, eave: 4 }); });
  } },
  logpile: { shadow: 30, make(st) {
    return bakeStruct(st.w, st.h, 18, (s, W) => {
      const rng = mulberry32(9);
      for (const [y, z] of [[50, 0.4], [38, 0.45], [26, 0.45], [14, 0.4], [36, 0.7], [24, 0.72], [12, 0.7], [22, 0.95], [10, 0.95]]) { const x = 3 + rng() * 7, c = mix('#6b4a2c', '#94693d', rng()); s.tube(x, y - z * 16, W - 12, 6.2, c, z, 'x', { r: 3 }); s.disc(x + W - 13, y - z * 16, 5.4, '#c9a06a', z, 1, 0.2); s.disc(x + W - 13, y - z * 16, 2.6, '#a87f4c', z, 0.8, 0.1); }
    }, { rough: 0.08 });
  } },
  container: { shadow: 52, make(st) {
    const col = ['#a9432e', '#3d6a7c', '#6d7d3f'][st.v % 3];
    return bakeStruct(st.w, st.h, 30, (s, W, D, H) => {
      const y = 5; texFill(s, quad(2, D - H - y, W - 2, D - H - y, W - 2, D - y, 2, D - y), roofTex('tin', shade(col, -0.12)), 0.4); toneGrad(s, quad(2, D - H - y, W - 2, D - H - y, W - 2, D - y, 2, D - y), 0, D - H, 0, D, 'rgba(10,4,20,0.5)', 'rgba(10,4,20,0.3)');
      texFill(s, quad(2, -H + 5, W - 2, -H + 5, W - 2, D - H - y, 2, D - H - y), roofTex('tin', col), 0.7); tone(s, quad(2, -H + 5, W - 2, -H + 5, W - 2, D - H - y, 2, D - H - y), 'rgba(255,240,210,0.08)');
      for (const yy of [-H + 4, D - H - y - 3]) s.box(1, yy, W - 2, 3.6, 0.6, shade(col, 0.12), 0.86, 0.9, 0.22); for (const xx of [1, W - 5]) s.box(xx, -H + 4, 4, D - 6, 0.6, shade(col, 0.08), 0.86, 0.9, 0.22);
      s.paint((c) => { c.fillStyle = 'rgba(240,230,205,0.75)'; c.font = '700 13px "Black Ops One", Impact, sans-serif'; c.fillText(['TT-07', 'TT-12', 'TT-31'][st.v % 3], 14, D - y - 9); });
    }, { wear: 0.5 });
  } },
  traincar: { shadow: 54, make(st) {
    const col = ['#7b3a2b', '#4b5a4a', '#5a5148'][st.v % 3];
    return bakeStruct(st.w, st.h, 26, (s, W, D, H) => {
      for (const x of [18, 38, W - 38, W - 18]) s.disc(x, D - 6, 8, '#2e2d2d', 0.5, 1.6, 0.24).disc(x, D - 6, 3, '#77746c', 0.6, 0.8, 0.2);
      s.box(3, D - 12, W - 6, 6, 0.6, '#26262a', 0.55, 0.8, 0.2);
      texFill(s, quad(4, D - H - 12, W - 4, D - H - 12, W - 4, D - 11, 4, D - 11), roofTex('plank', shade(col, -0.1)), 0.4); toneGrad(s, quad(4, D - H - 12, W - 4, D - H - 12, W - 4, D - 11, 4, D - 11), 0, D - H - 12, 0, D - 11, 'rgba(10,4,20,0.5)', 'rgba(10,4,20,0.26)');
      s.box(W / 2 - 20, D - H - 9, 40, H - 3, 0.5, shade(col, 0.1), 0.52, 0.8, 0.2).groove([[W / 2, D - H - 8], [W / 2, D - 14]], 1, 0.3);
      const y0 = -H + 4, y1 = D - H - 12, p = quad(3, y0, W - 3, y0, W - 3, y1, 3, y1);
      if (st.v === 2) { s.box(3, y0, W - 6, y1 - y0, 1, '#4b443d', 0.8, 1.4, 0.2); s.box(8, y0 + 5, W - 16, y1 - y0 - 10, 1, '#17130f', 0.4, 1.2, 0.1); const r = mulberry32(4); for (let i = 0; i < 90; i++) s.dome(12 + r() * (W - 24), y0 + 9 + r() * (y1 - y0 - 18), 2 + r() * 4, mix('#23211f', '#3f3b38', r()), 0.5, 0.86, { line: 0.4 }); }
      else { texFill(s, p, roofTex('tinv', shade(col, 0.1)), 0.8); toneGrad(s, p, 0, y0, 0, y1, 'rgba(255,240,210,0.16)', 'rgba(10,4,20,0.35)'); for (let x = 30; x < W - 10; x += 34) s.box(x, (y0 + y1) / 2 - 5, 12, 10, 1, '#6d685e', 0.95, 1, 0.2); s.box(3, y0 - 1, W - 6, 2.6, 0.6, shade(col, 0.2), 0.9, 0.7, 0.2); }
    }, { wear: 0.4 });
  } },
  temple: { shadow: 96, make(st) {
    return bakeStruct(st.w, st.h, 78, (s, W, D) => {
      const tex = roofTex('stone', '#a3a088'), L = 4, step = 19, inset = 25, rng = mulberry32(17);
      for (let i = 0; i < L; i++) {
        const x0 = i * inset, x1 = W - i * inset, y0 = i * inset - i * step, y1 = D - i * inset - i * step;
        const top = quad(x0, y0 - step, x1, y0 - step, x1, y1 - step, x0, y1 - step), front = quad(x0, y1 - step, x1, y1 - step, x1, y1, x0, y1);
        texFill(s, top, tex, 0.4 + i * 0.12); tone(s, top, `rgba(255,248,214,${0.05 + i * 0.05})`); texFill(s, front, tex, 0.3 + i * 0.12); toneGrad(s, front, 0, y1 - step, 0, y1, 'rgba(16,22,26,0.62)', 'rgba(16,22,26,0.36)');
        s.paint((c) => { c.fillStyle = 'rgba(255,252,226,0.6)'; c.fillRect(x0, y0 - step, x1 - x0, 1.6); c.fillRect(x0, y0 - step, 1.6, y1 - y0); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(x1 - 2, y0 - step, 2, y1 - y0 + step); });
        for (let k = 0; k < 26 - i * 4; k++) { const e = rng() < 0.5, px = lerp(x0 + 4, x1 - 4, rng()), py = e ? y1 - step - 1 + rng() * 9 : lerp(y0 - step + 3, y1 - step - 3, rng()); s.dome(px, py, 2 + rng() * 4.4, mix('#4c6a2a', '#8aa648', rng()), 0.4 + i * 0.12, 0.62 + i * 0.12, { line: 0 }); }
      }
      // stairway and shrine
      const yTop = D - 3 * inset - 4 * step; for (let k = 0; k < 20; k++) { const f = k / 20, y = lerp(D, yTop + 4, f); s.box(W / 2 - 19, y - 7.4, 38, 7, 0.4, mix('#8f8c76', '#c6c2a4', f), 0.42 + f * 0.4, 0.7, 0.2, { line: 0.6 }); }
      for (const k of [-1, 1]) for (let q = 0; q < 14; q++) { const f = q / 14; s.box(W / 2 + k * 23 - 4, lerp(D, yTop + 4, f) - 10, 8, 10, 1, mix('#85826c', '#bbb79a', f), 0.52 + f * 0.4, 1, 0.24, { line: 0.6 }); }
      const cx = W / 2, cy = D / 2 - 4 * step - 6;
      s.box(cx - 25, cy - 12, 50, 30, 1.4, '#75735e', 0.9, 1.4, 0.2); s.box(cx - 9, cy - 1, 18, 19, 0.8, '#0c0f0e', 0.4, 0.6, 0.1); s.box(cx - 29, cy - 34, 58, 25, 2, '#b6b294', 1, 3, 0.3); s.disc(cx, cy - 22, 8, '#8d8a70', 1, 1.4, 0.2); s.dome(cx, cy - 22, 5, '#4fe0c0', 0.8, 1, { line: 0.6 });
    }, { rough: 0.05, gloss: 0.1 });
  }, glow: [{ x: 128, y: 24, r: 90, color: '#4fe0c0' }] },
  depot: { shadow: 60, make(st) {
    return bakeStruct(st.w, st.h, 34, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex('conc', '#8e9086'));
      for (const [x, w] of [[14, 48], [70, 52], [130, 48]]) { s.box(x - 2, D - 29, w + 4, 29, 0.8, '#55574f', 0.56, 1, 0.2); s.box(x, D - 27, w, 27, 0.4, '#3a3d3b', 0.4, 0.6, 0.1); for (let y = D - 24; y < D; y += 4.4) s.groove([[x, y], [x + w, y]], 0.8, 0.16, 0.3); s.paint((c) => { for (let i = 0; i < w / 6; i++) { c.fillStyle = i & 1 ? '#1a1a1a' : '#e0a91c'; c.fillRect(x + i * 6, D - 30.6, 6, 3); } }); }
      const p = quad(0, -H, W, -H, W, D - H, 0, D - H); texFill(s, p, roofTex('conc', '#9a9c90'), 0.6); s.box(0, -H, W, 5, 0.6, '#b9bbad', 0.8, 1, 0.24).box(0, D - H - 5, W, 5, 0.6, '#b9bbad', 0.8, 1, 0.24).box(0, -H, 5, D, 0.6, '#b9bbad', 0.8, 1, 0.24).box(W - 5, -H, 5, D, 0.6, '#b9bbad', 0.8, 1, 0.24);
      const cx = W / 2, cy = D / 2 - H; s.paint((c) => { c.strokeStyle = '#f0c63a'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 44, 0, TAU); c.stroke(); c.fillStyle = 'rgba(240,198,58,0.16)'; c.fill(); c.fillStyle = '#f0c63a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 12 : 29; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.fill(); });
      s.fan(26, -H + 28, 13).fan(26, -H + 62, 13); s.box(W - 46, -H + 14, 30, 24, 1.4, '#6d7a63', 0.8, 1.8, 0.24).grille(W - 42, -H + 18, 22, 15, 3); s.tube(W - 22, -H + 50, 76, 3, '#8a7a5c', 0.8, 'y'); s.box(14, D - H - 40, 24, 22, 1, '#59614f', 0.8, 1.6, 0.24); s.disc(W - 30, D - H - 24, 10, '#cfcfc4', 0.8, 1.4, 0.2).disc(W - 30, D - H - 24, 3, '#62645c', 0.95, 0.8, 0.2);
    }, { rough: 0.04, wear: 0.3 });
  }, glow: [{ x: 38, y: 196, r: 120, color: '#ffd59a' }, { x: 154, y: 196, r: 120, color: '#ffd59a' }, { x: 96, y: -10, r: 130, color: '#ffd59a' }] },
  mast: { shadow: 34, make(st) {
    return bakeStruct(st.w, st.h, 24, (s, W, D, H) => { frontWall(s, W, D, H, roofTex('conc', '#8d8f86')); const p = quad(0, -H, W, -H, W, D - H, 0, D - H); texFill(s, p, roofTex('conc', '#a2a498'), 0.6); s.box(0, -H, W, 4, 0.6, '#bfc1b3', 0.8, 1, 0.24).box(0, -H, 4, D, 0.6, '#bfc1b3', 0.8, 1, 0.24); if (W > 70) { doorAt(s, W * 0.68, D - 20, 13, 20, '#4c5a50'); s.box(12, D - H - 38, 26, 22, 1, '#5c665a', 0.85, 1.6, 0.24).grille(15, D - H - 34, 20, 13, 3); s.fan(W - 26, -H + 26, 11); } }, { rough: 0.04 });
  }, over(ctx, st, t, on) {
    const x = (st.tx + st.w / 2) * TILE, y = (st.ty + st.h / 2) * TILE - 24, big = st.w > 1, HH = big ? 118 : 84, b = big ? 24 : 15, lean = 0.1;
    ctx.lineCap = 'round';
    const px = (k, sx) => x + sx * b * (1 - k) + HH * k * lean, py = (k, sy) => y + sy * b * 0.62 * (1 - k) - HH * k;
    for (const [sx, sy, c, w] of [[-1, -1, '#6f756f', 2.4], [1, -1, '#4d524e', 2.4], [-1, 1, '#c5cbc2', 3], [1, 1, '#8a908a', 3]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(px(0, sx), py(0, sy)); ctx.lineTo(px(1, 0), py(1, 0)); ctx.stroke(); }
    ctx.strokeStyle = '#9ba19a'; ctx.lineWidth = 1.3; for (let i = 1; i < 6; i++) { const k = i / 6.5, k2 = (i - 1) / 6.5; ctx.beginPath(); ctx.moveTo(px(k, -1), py(k, 1)); ctx.lineTo(px(k, 1), py(k, 1)); ctx.lineTo(px(k2, -1), py(k2, 1)); ctx.stroke(); }
    const tx = px(1, 0), ty = py(1, 0); ctx.strokeStyle = '#d7dbd2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty - 16); ctx.stroke();
    if (big) { ctx.save(); ctx.translate(px(0.74, 0), py(0.74, 0)); const a = Math.sin(t * 0.7) * 0.5; ctx.scale(Math.cos(a) * 0.5 + 0.5, 1); ctx.fillStyle = '#d5d8cf'; ctx.beginPath(); ctx.ellipse(0, 0, 17, 13, -0.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#8b908a'; ctx.beginPath(); ctx.ellipse(2.5, 2, 13, 10, -0.3, 0, TAU); ctx.fill(); ctx.strokeStyle = '#eef0e8'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(1, 1); ctx.lineTo(12, -9); ctx.stroke(); ctx.restore(); }
    const bl = on === false ? 0 : 0.5 + 0.5 * Math.sin(t * 4); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + bl * 0.75; ctx.drawImage(getGlow('#ff3b2e'), tx - 15, ty - 31, 30, 30); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
  } },
  windmill: { shadow: 84, make() {
    return bakeStruct(2, 2, 60, (s, W, D, H) => {
      const x = 64, yb = 104, yt = 64 - H + 6, rb = 44, rt = 29;
      const p = (c) => { c.beginPath(); c.moveTo(x - rt, yt); c.lineTo(x - rb, yb); c.quadraticCurveTo(x, yb + 26, x + rb, yb); c.lineTo(x + rt, yt); c.closePath(); };
      texFill(s, p, roofTex('stone', '#d2c6aa'), 0.4); toneGrad(s, p, x - rb, 0, x + rb, 0, 'rgba(255,246,220,0.12)', 'rgba(12,6,30,0.66)');
      doorAt(s, x - 8, yb - 14, 16, 26, '#6d4526'); windowAt(s, x - 6, yt + 34, 12, 12, true);
      s.dome(x, yt, rt + 5, '#7a3f2c', 0.4, 1); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; s.groove([[x, yt], [x + Math.cos(a) * (rt + 4), yt + Math.sin(a) * (rt + 4)]], 0.9, 0.12, 0.3); }
      s.disc(x, yt, 5, '#c9a45a', 1, 1, 0.2);
    }, { rough: 0.05 });
  }, over(ctx, st, t, on) {
    const x = (st.tx + 1) * TILE, y = (st.ty + 1) * TILE - 42; st.rot = (st.rot || 0) + (on ? 0.022 : 0.0035);
    ctx.save(); ctx.translate(x + 5, y + 22);
    for (let pass = 0; pass < 2; pass++) { ctx.save(); if (!pass) { ctx.translate(9, 12); ctx.globalAlpha = 0.24; } ctx.rotate(st.rot); for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); if (!pass) { ctx.fillStyle = '#0a0814'; ctx.fillRect(-2, 0, 17, 74); continue; } ctx.strokeStyle = '#5b3f28'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 76); ctx.stroke(); ctx.fillStyle = '#efe4c6'; ctx.fillRect(1.6, 16, 14, 58); ctx.fillStyle = 'rgba(80,50,30,0.24)'; ctx.fillRect(9, 16, 6.6, 58); ctx.strokeStyle = 'rgba(91,63,40,0.8)'; ctx.lineWidth = 1; for (let k = 16; k <= 74; k += 9.6) { ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(16, k); ctx.stroke(); } ctx.strokeRect(1.6, 16, 14, 58); } ctx.restore(); ctx.globalAlpha = 1; }
    ctx.fillStyle = '#3c2a1b'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#c9a45a'; ctx.beginPath(); ctx.arc(-1, -1, 4, 0, TAU); ctx.fill(); ctx.restore();
  } },
  battery: { shadow: 30, make() {
    return bakeStruct(2, 2, 14, (s, W, D, H) => {
      const x = 64, y = 64 - H; s.disc(x, 64, 62, '#57564c', 0.3, 3, 0.2); s.disc(x, y, 60, '#9b988a', 0.5, 5, 0.3); s.paint((c) => { c.beginPath(); c.arc(x, y, 57, 0, TAU); c.clip(); c.globalAlpha = 0.8; c.scale(0.5, 0.5); c.fillStyle = c.createPattern(roofTex('conc', '#a5a294'), 'repeat'); c.fillRect(-60, -100, 500, 500); }); s.disc(x, y, 42, '#4c4d49', 0.4, 2.4, -0.1); s.disc(x, y, 38, '#66675f', 0.5, 2, 0.2);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; s.box(x + Math.cos(a) * 52 - 6, y + Math.sin(a) * 52 - 4.4, 12, 8.8, 3.4, mix('#a08f62', '#8a7a52', (i % 3) / 2), 0.8, 2.6, 0.36, { line: 0.6 }); }
    }, { rough: 0.05 });
  }, over(ctx, st, t, on) {
    if (!st.gun) { const g = { bl: 74, bw: 11, brake: 17, brakeL: 12 }; st.gunB = sculptBarrel(g, '#6d7453'); const s = new Sculpt(74, 62); s.box(-30, -24, 48, 48, 4, '#6d7453', 0.7, 3, 0.36).box(-34, -15, 16, 30, 2, '#59603f', 0.6, 2, 0.3).box(6, -13, 18, 26, 2, '#4e5439', 0.82, 2.4, 0.4); s.poly([[12, -28], [24, -24], [24, 24], [12, 28]], '#7f8761', 0.9, 2, 0.34); hatch(s, -10, 8, 6, '#6d7453', 0.8); s.rivets([[-26, -20], [-26, 20], [0, -20], [0, 20], [18, -20], [18, 20]], 1); st.gun = s.bake({ wear: on ? 0.4 : 0.9, dirt: on ? 0.1 : 0.5 }); }
    const x = (st.tx + 1) * TILE, y = (st.ty + 1) * TILE - 16, a = st.aim !== undefined ? st.aim : -2.3, rc = st.recoil || 0; if (st.recoil) st.recoil = Math.max(0, rc - 0.6);
    ctx.save(); ctx.translate(x + 9, y + 12); ctx.rotate(a); ctx.fillStyle = 'rgba(8,6,20,0.3)'; ctx.fillRect(-28, -22, 48, 44); ctx.fillRect(10, -6, 74 - rc, 12); ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); drawLit(ctx, st.gunB, a, st.gunB.x0 + 8 - rc, 0); drawLit(ctx, st.gun, a, 0, 0); ctx.restore();
  } },
  repairbay: { shadow: 48, make() {
    return bakeStruct(3, 2, 34, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex('plank', '#6f7a58')); s.box(24, D - 30, W - 48, 30, 1, '#23261f', 0.3, 0.8, 0.12); s.box(40, D - 12, 34, 12, 1, '#a5482d', 0.5, 1, 0.2).box(120, D - 16, 22, 16, 1, '#4f6b78', 0.5, 1, 0.2); s.tube(20, D - 31, W - 40, 2.4, '#c9ba8e', 0.7, 'x');
      const x0 = -5, x1 = W + 5, yT = -H - 4, yB = D - H + 4, yR = (yT + yB) / 2 - 12, tex = roofTex('conc', '#8a9668'), a = quad(x0, yT, x1, yT, x1, yR, x0, yR), b = quad(x0, yR, x1, yR, x1, yB, x0, yB); texFill(s, a, tex, 0.7); texFill(s, b, tex, 0.7); tone(s, a, 'rgba(255,240,205,0.2)'); tone(s, b, 'rgba(14,8,34,0.26)');
      for (let i = 1; i < 6; i++) s.groove([[(W * i) / 6, yT], [(W * i) / 6, yB]], 1, 0.16, 0.22);
      const cx = W / 2, cy = (yR + yB) / 2 + 4; s.paint((c) => { c.fillStyle = '#f2ead2'; c.beginPath(); c.arc(cx, cy, 24, 0, TAU); c.fill(); c.translate(cx, cy); c.rotate(-0.78); c.fillStyle = '#c4472e'; c.fillRect(-4, -9, 8, 26); c.beginPath(); c.arc(0, -11, 9.6, 0, TAU); c.fill(); c.fillStyle = '#f2ead2'; c.fillRect(-3.6, -23, 7.2, 13); });
    });
  }, glow: [{ x: 96, y: 118, r: 130, color: '#ffd59a' }] },
  vault: { shadow: 44, make() {
    return bakeStruct(3, 2, 30, (s, W, D, H) => {
      frontWall(s, W, D, H, roofTex('conc', '#77797b')); const p = quad(10, -H, W - 10, -H, W, -H + 10, W, D - H - 6, W - 6, D - H, 6, D - H, 0, D - H - 6, 0, -H + 10); s.plate(p, '#85888a', 0.6, 8, 0.36); s.paint((c) => { p(c); c.clip(); c.globalAlpha = 0.8; c.scale(0.5, 0.5); c.fillStyle = c.createPattern(roofTex('conc', '#94979a'), 'repeat'); c.fillRect(-60, -100, 600, 400); });
      const cx = W / 2; s.disc(cx, D - 15, 24, '#4c4f52', 0.5, 2.4, 0.3); s.disc(cx, D - 15, 19, '#8b9094', 0.62, 2, 0.24); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; s.disc(cx + Math.cos(a) * 15, D - 15 + Math.sin(a) * 15, 2, '#c9b066', 0.8, 0.8, 0.2); } s.box(cx - 12, D - 16.4, 24, 2.8, 1, '#c9b066', 0.8, 0.8, 0.2).box(cx - 1.4, D - 27, 2.8, 24, 1, '#c9b066', 0.8, 0.8, 0.2);
      for (const k of [-1, 0, 1]) s.box(cx + k * 46 - 8, D / 2 - H - 8, 16, 16, 2, '#33373a', 0.74, 1.6, 0.24); s.box(cx - 74, D / 2 - H - 26, 148, 5, 1, '#d99d18', 0.8, 1, 0.2);
    }, { wear: 0.5 });
  }, over(ctx, st, t) { const cx = (st.tx + 1.5) * TILE, y = (st.ty + 1) * TILE - 30, n = st.cells || 0; ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) { ctx.globalAlpha = k < n ? 0.95 : 0.28 + 0.14 * Math.sin(t * 3 + k); const r = k < n ? 19 : 11; ctx.drawImage(getGlow(k < n ? '#4fe0ff' : '#ff4a3a'), cx + (k - 1) * 46 - r, y - r, r * 2, r * 2); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } },
  bomber: { shadow: 36, mask: ['..#..', '#####', '..#..', '..#..'], make() {
    return bakeStruct(5, 4, 16, (s, W, D, H) => {
      const c1 = '#7d8577', c2 = '#646c5f';
      for (const c of [s.a, s.h]) { c.translate(W / 2, D / 2 - H + 4); }
      s.poly([[-150, -34], [-146, -48], [-20, -66], [-20, -18], [-146, -30]], c1, 0.6, 4, 0.34); s.poly([[20, -66], [92, -58], [108, -50], [96, -42], [112, -36], [100, -30], [20, -18]], c1, 0.6, 4, 0.34);
      for (const x of [-96, -52, 52]) { s.tube(x, -80, 48, 11, c2, 0.8, 'y', { r: 7 }); s.disc(x, -80, 7, '#2a2b28', 0.9, 1.6, 0.3); s.paint((c) => { c.strokeStyle = '#1d1d1c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 20, -84); c.lineTo(x + 18, -80); c.stroke(); }); }
      s.tube(0, -118, 226, 23, c1, 0.95, 'y', { r: 20, drop: 0.5 });
      s.poly([[-52, 96], [-48, 84], [48, 84], [52, 96], [46, 106], [-46, 106]], c1, 0.7, 3, 0.3); s.poly([[-3, 70], [3, 70], [4, 110], [-4, 110]], c2, 1, 2, 0.3);
      s.box(-13, -102, 26, 17, 6, '#27424f', 0.98, 2, 0.2).paint((c) => { c.strokeStyle = '#a6adA0'.toLowerCase(); c.lineWidth = 1.4; for (const x of [-5, 5]) { c.beginPath(); c.moveTo(x, -102); c.lineTo(x, -85); c.stroke(); } c.fillStyle = 'rgba(190,230,240,0.5)'; c.fillRect(-11, -100, 9, 4); });
      for (let y = -70; y < 80; y += 19) s.groove([[-22, y], [22, y]], 0.9, 0.14, 0.26); for (const x of [-130, -110, -74, -34, 34, 76]) s.groove([[x, -58], [x, -28]], 0.9, 0.12, 0.26);
      s.paint((c) => { c.globalCompositeOperation = 'source-atop'; const r = mulberry32(8); for (let i = 0; i < 34; i++) { c.fillStyle = r() < 0.4 ? 'rgba(130,74,36,0.35)' : 'rgba(14,12,11,0.42)'; c.beginPath(); c.ellipse((r() - 0.5) * 240, (r() - 0.6) * 220, 3 + r() * 15, 2 + r() * 8, r() * 3, 0, TAU); c.fill(); } c.fillStyle = '#0e0c0b'; c.beginPath(); for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU, q = i % 2 ? 21 : 13; c.lineTo(Math.cos(a) * q * 0.9, 34 + Math.sin(a) * q); } c.fill(); c.strokeStyle = '#8a917f'; c.lineWidth = 2; for (const y of [26, 34, 42]) { c.beginPath(); c.moveTo(-15, y); c.lineTo(15, y + 2); c.stroke(); } c.fillStyle = '#e8dcba'; c.beginPath(); c.arc(-118, -40, 8, 0, TAU); c.fill(); c.fillStyle = '#c4472e'; c.beginPath(); c.arc(-118, -40, 4, 0, TAU); c.fill(); });
    }, { wear: 0.9, rough: 0.06, gloss: 0.4 });
  } },
};
const structCache = {};
function getStructSprite(st) { const d = STRUCTS[st.type], k = `${st.type}|${st.w}x${st.h}|${st.v % 3}`; return structCache[k] || (structCache[k] = d.make(st)); }
