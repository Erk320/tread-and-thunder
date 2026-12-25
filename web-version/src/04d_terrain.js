// ============================================================
//  Terrain baker: splatted materials, organic shores, height shadows
// ============================================================
const GT = 512; // texture pixels, 2 px per world unit -> repeats every 4 tiles
function bladeField(g, S, n, cols, len, seed, lean = -0.9) {
  const rng = mulberry32(seed);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rng() * S, y = rng() * S, a = lean + (rng() - 0.5) * 1.5, l = len * (0.5 + rng() * 0.9), dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    g.strokeStyle = cols[(rng() * cols.length) | 0]; g.lineWidth = 0.9 + rng() * 1.1;
    for (const ox of x < l ? [0, S] : x > S - l ? [0, -S] : [0]) for (const oy of y < l ? [0, S] : y > S - l ? [0, -S] : [0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + dx * 0.5 + 1, y + oy + dy * 0.6, x + ox + dx, y + oy + dy); g.stroke(); }
  }
}
const GROUND_TEX = {
  sand([a, b, s]) {
    const n = tileFbm(GT, 4, 6, 201, 0.55), f = tileFbm(GT, 64, 3, 202, 0.7), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) { const x = i % GT, y = (i / GT) | 0, u = (y * 17 + x * 5) / GT + (n[i] - 0.5) * 7; H[i] = Math.pow(0.5 + 0.5 * Math.sin(u * TAU), 1.6) * 0.36 * smoothstep(0.38, 0.62, n[(i + 9000) % H.length]) + n[i] * 1.4 + f[i] * 0.22; }
    const A = hexToRgb(a), B = hexToRgb(b), P = hexToRgb(s);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(n[i] * 1.5 - 0.25, 0, 1), o); if (f[i] > 0.7) lerpRgb(o, P, (f[i] - 0.7) * 2.4, o); }, { bump: 4.6, amb: 0.68, dif: 0.52 });
  },
  dirt([a, b, s]) {
    const n = tileFbm(GT, 6, 6, 211, 0.6), w = tileWorley(GT, 26, 212), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) { const p = w.id[i] > 0.8 ? clamp((0.34 - w.f1[i]) * 4, 0, 1) : 0; H[i] = n[i] * 1.5 + Math.sqrt(p) * 0.42; w.f2[i] = p; }
    const A = hexToRgb(a), B = hexToRgb(b), P = hexToRgb(s);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(n[i] * 1.7 - 0.35, 0, 1), o); if (w.f2[i] > 0) lerpRgb(o, P, Math.min(1, w.f2[i] * 2) * 0.8, o); }, { bump: 5, amb: 0.62, dif: 0.6 });
  },
  grass([a, b, s]) {
    const n = tileFbm(GT, 5, 5, 221, 0.6), A = hexToRgb(shade(a, -0.12)), B = hexToRgb(shade(b, -0.1));
    const c = litTexture(GT, n.map((v) => v * 2), (i, h, o) => lerpRgb(A, B, clamp(n[i] * 1.6 - 0.3, 0, 1), o), { bump: 4 });
    const g = c.getContext('2d');
    g.globalAlpha = 0.55; bladeField(g, GT, 5200, [shade(a, -0.35), shade(a, -0.22), a], 9, 222);
    g.globalAlpha = 0.6; bladeField(g, GT, 6200, [a, b, shade(b, 0.12), mix(a, b, 0.5)], 8, 223);
    g.globalAlpha = 0.6; bladeField(g, GT, 900, [s, shade(b, 0.28)], 7, 224);
    return c;
  },
  litter([a, b, s]) {
    const c = GROUND_TEX.dirt([a, b, shade(a, -0.2)]), g = c.getContext('2d'), rng = mulberry32(231);
    for (let i = 0; i < 900; i++) { const x = rng() * GT, y = rng() * GT, r = 2.4 + rng() * 3.6, an = rng() * TAU, col = mix(s, a, rng() * 0.8); for (const [o, k] of [[1.2, 'rgba(0,0,0,0.25)'], [0, col]]) { g.fillStyle = k; g.beginPath(); g.ellipse(x + o, y + o, r, r * 0.45, an, 0, TAU); g.fill(); } }
    return c;
  },
  snow([a, b]) {
    const n = tileFbm(GT, 3, 5, 241, 0.5), f = tileFbm(GT, 64, 3, 242, 0.7), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) H[i] = n[i] * 2.6 + f[i] * 0.09;
    const A = hexToRgb(a), B = hexToRgb(b);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(n[i] * 1.6 - 0.3, 0, 1), o); if (f[i] > 0.86) { o[0] = o[1] = o[2] = 270; } }, { bump: 7, amb: 0.74, dif: 0.42 });
  },
  ice([a, b]) {
    const w = tileWorley(GT, 6, 251), w2 = tileWorley(GT, 17, 252), n = tileFbm(GT, 5, 5, 253, 0.55), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) H[i] = n[i] * 0.7;
    const A = hexToRgb(a), B = hexToRgb(b);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(n[i] * 1.8 - 0.4, 0, 1), o); const c = clamp(1 - (w.f2[i] - w.f1[i]) * 26, 0, 1) * 0.7 + clamp(1 - (w2.f2[i] - w2.f1[i]) * 22, 0, 1) * 0.3 * clamp(n[(i + 4000) % n.length] * 3 - 1.2, 0, 1); if (c > 0) lerpRgb(o, [246, 252, 255], c, o); }, { bump: 3, amb: 0.72, dif: 0.46, gloss: 0.8 });
  },
  plates([a, b, s]) {
    const m = masonry(GT, 128, 128, 261, 3, 0.1), n = tileFbm(GT, 6, 6, 262, 0.55), f = tileFbm(GT, 64, 2, 263), H = m.H;
    for (let i = 0; i < H.length; i++) {
      const x = i % GT, y = (i / GT) | 0, lx = x & 127, ly = y & 127, q = (x >> 7) * 5 + (y >> 7) * 3, cx = Math.min(lx, 127 - lx), cy = Math.min(ly, 127 - ly), rv = Math.hypot(cx - 11, cy - 11);
      if (rv < 3.6) H[i] += 0.4 * (1 - rv / 3.6);
      if (q % 4 === 1 && cx > 16 && cy > 16) { const u = (x + y) % 16, v = (x - y + 512) % 16; if (((x >> 3) + (y >> 3)) & 1 ? Math.abs(u - 8) < 2 : Math.abs(v - 8) < 2) H[i] += 0.24; }
      if (q % 7 === 3 && cx > 22 && cy > 22) H[i] += (lx % 12) < 7 ? 0 : -0.5;
      H[i] += n[i] * 0.14;
    }
    const A = hexToRgb(a), B = hexToRgb(b), P = hexToRgb(s), ru = hexToRgb('#6b4129');
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(m.id[i] * 0.4 + n[i] * 0.8 - 0.15, 0, 1), o); if (h < 0.4) lerpRgb(o, P, 0.7, o); const r = clamp((n[i] - 0.6) * 5, 0, 0.55); if (r > 0) lerpRgb(o, ru, r, o); if (f[i] > 0.8) lerpRgb(o, B, 0.3, o); }, { bump: 4.6, amb: 0.6, dif: 0.66, gloss: 0.5 });
  },
  cobble([a, b, s]) {
    const w = tileWorley(GT, 18, 271), n = tileFbm(GT, 12, 4, 272, 0.6), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) { const k = clamp((w.f2[i] - w.f1[i]) * 4.2, 0, 1); H[i] = k * (2 - k) * 0.7 + w.id[i] * 0.2 * k + n[i] * 0.4; w.f1[i] = k; }
    const A = hexToRgb(a), B = hexToRgb(b), P = hexToRgb(s);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(w.id[i] * 0.7 + n[i] * 0.5 - 0.1, 0, 1), o); if (w.f1[i] < 0.5) lerpRgb(o, P, (0.5 - w.f1[i]) * 1.9, o); }, { bump: 4.6 });
  },
  mud([a, b, s]) {
    const n = tileFbm(GT, 5, 6, 281, 0.58), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) H[i] = Math.max(0.42, n[i]) * 2;
    const A = hexToRgb(a), B = hexToRgb(b), P = hexToRgb(s);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(n[i] * 1.8 - 0.5, 0, 1), o); if (n[i] < 0.42) lerpRgb(o, P, clamp((0.42 - n[i]) * 12, 0, 0.75), o); }, { bump: 6, gloss: 0.7 });
  },
  farm([a, b, s]) {
    const n = tileFbm(GT, 8, 5, 291, 0.6), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) { const y = (i / GT) | 0; H[i] = (0.5 + 0.5 * Math.sin((y / GT) * TAU * 16 + (n[i] - 0.5) * 2)) * 0.8 + n[i] * 0.6; }
    const A = hexToRgb(a), B = hexToRgb(b);
    const c = litTexture(GT, H, (i, h, o) => lerpRgb(A, B, clamp(h * 0.9 - 0.2, 0, 1), o), { bump: 4.4 }), g = c.getContext('2d');
    g.globalAlpha = 0.5; bladeField(g, GT, 1500, [s, shade(s, -0.2)], 6, 292);
    return c;
  },
};
const groundTexCache = {};
function getGroundTex(kind, cols) { const k = kind + cols.join(); return groundTexCache[k] || (groundTexCache[k] = GROUND_TEX[kind](cols)); }
let CAUSTIC = null;
function getCaustics() {
  if (CAUSTIC) return CAUSTIC;
  const S = 256, w = tileWorley(S, 7, 301), n = tileFbm(S, 4, 4, 302), c = makeCanvas(S, S), g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const v = Math.pow(clamp(1 - (w.f2[i] - w.f1[i]) * 1.5, 0, 1), 2.6) * (0.5 + n[i]) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  return (CAUSTIC = c);
}
let CLOUDS = null;
function getClouds() {
  if (CLOUDS) return CLOUDS;
  const S = 256, n = tileFbm(S, 3, 4, 311, 0.5), c = makeCanvas(S, S), g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { im.data[i * 4 + 2] = 20; im.data[i * 4 + 3] = smoothstep(0.5, 0.68, n[i]) * 255; }
  g.putImageData(im, 0, 0);
  return (CLOUDS = c);
}
// chamfer distance to the nearest set cell
function chamfer(src, W, H) {
  const D = new Float32Array(W * H), INF = 1e6;
  for (let i = 0; i < D.length; i++) D[i] = src[i] ? 0 : INF;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let d = D[i]; if (!d) continue;
    if (x) d = Math.min(d, D[i - 1] + 1);
    if (y) { d = Math.min(d, D[i - W] + 1); if (x) d = Math.min(d, D[i - W - 1] + 1.414); if (x < W - 1) d = Math.min(d, D[i - W + 1] + 1.414); }
    D[i] = d;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let d = D[i]; if (!d) continue;
    if (x < W - 1) d = Math.min(d, D[i + 1] + 1);
    if (y < H - 1) { d = Math.min(d, D[i + W] + 1); if (x) d = Math.min(d, D[i + W - 1] + 1.414); if (x < W - 1) d = Math.min(d, D[i + W + 1] + 1.414); }
    D[i] = d;
  }
  return D;
}
function blurField(a, W, H, r) {
  const t = new Float32Array(a.length), k = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) { const q = y * W; let s = 0; for (let x = -r; x <= r; x++) s += a[q + clamp(x, 0, W - 1)]; for (let x = 0; x < W; x++) { t[q + x] = s * k; s += a[q + Math.min(W - 1, x + r + 1)] - a[q + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s * k; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
  return a;
}
function rockSprites(th) {
  const key = 'r' + th.id;
  if (foliageCache[key]) return foliageCache[key];
  const out = [], c = th.rock || th.wallTop;
  for (let v = 0; v < 6; v++) out.push(sculptStatic(40, 40, 2, (s) => {
    const rng = mulberry32(v * 97 + 3), R = 5 + v * 1.7, pts = [], n = 8;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([Math.cos(a) * R * (0.75 + rng() * 0.4), Math.sin(a) * R * 0.86 * (0.75 + rng() * 0.4)]); }
    s.poly(pts, c, 0.6, R * 0.55, 0.45, { line: 0.6 });
    s.poly(pts.map(([x, y]) => [x * 0.5 - R * 0.14, y * 0.5 - R * 0.16]), shade(c, 0.1), 0.78, R * 0.3, 0.2, { line: 0 });
    s.groove([[pts[1][0] * 0.8, pts[1][1] * 0.8], [0, 1], [pts[4][0] * 0.7, pts[4][1] * 0.7]], 0.8, 0.2, 0.3);
    if (th.id === 'snow') s.poly(pts.map(([x, y]) => [x * 0.66 - R * 0.12, y * 0.6 - R * 0.24]), '#f7fafd', 0.95, R * 0.3, 0.2, { line: 0 });
  }, { rough: 0.22, wear: 0, relief: 5 }));
  return (foliageCache[key] = out);
}

function bakeGround(game, desiredR, cap) {
  ensureNoise();
  const w = game.world, th = w.theme, T = TILE, PW = w.pxW, PH = w.pxH;
  const R = Math.min(desiredR, Math.sqrt(cap / (PW * PH)));
  const c = makeCanvas(PW * R, PH * R), g = c.getContext('2d');
  g.scale(R, R);
  g.imageSmoothingEnabled = true;
  const rng = mulberry32(hashStr(w.def.id + 'ground'));
  const fillTex = (k, tex, x, y, ww, hh) => { k.save(); k.scale(0.5, 0.5); k.fillStyle = k.createPattern(tex, 'repeat'); k.fillRect(x * 2, y * 2, ww * 2, hh * 2); k.restore(); };
  // low-resolution fields, 4 world units per cell
  const Q = 4, CT = T / Q, GW = w.w * CT, GH = w.h * CT, N = GW * GH;
  const tileMask = (fn) => { const m = new Uint8Array(N); let any = false; for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) if (fn(w.tiles[ty * w.w + tx], tx, ty)) { any = true; for (let j = 0; j < CT; j++) m.fill(1, (ty * CT + j) * GW + tx * CT, (ty * CT + j) * GW + (tx + 1) * CT); } return any ? m : null; };
  const signed = (m, br = 3) => { const o = chamfer(m, GW, GH), inv = new Uint8Array(N); for (let i = 0; i < N; i++) inv[i] = m[i] ? 0 : 1; const d = chamfer(inv, GW, GH); for (let i = 0; i < N; i++) o[i] = (o[i] - d[i]) * Q; return blurField(o, GW, GH, br); };
  const solidM = tileMask((t) => t === T_WALL), waterM = tileMask((t) => t === T_WATER), lavaM = tileMask((t) => t === T_LAVA), iceM = tileMask((t) => t === T_ICE), bushM = tileMask((t) => t === T_BUSH);
  const dWall = chamfer(solidM || new Uint8Array(N), GW, GH), sW = waterM && signed(waterM), sL = lavaM && signed(lavaM), sI = iceM && signed(iceM, 7), dB = bushM && chamfer(bushM, GW, GH);
  // roads as a distance field
  let dR = null;
  const roads = w.map.roads || [];
  if (roads.length) {
    const mc = makeCanvas(GW, GH), m = mc.getContext('2d', { willReadFrequently: true });
    m.strokeStyle = '#fff'; m.lineCap = 'round'; m.lineJoin = 'round';
    for (const r of roads) { m.lineWidth = r.w / Q; m.beginPath(); r.pts.forEach((p, i) => { const x = p[0] * CT, y = p[1] * CT; if (i) m.lineTo(x, y); else m.moveTo(x, y); }); m.stroke(); }
    const im = m.getImageData(0, 0, GW, GH).data, rm = new Uint8Array(N); for (let i = 0; i < N; i++) rm[i] = im[i * 4 + 3] > 120 ? 1 : 0;
    dR = signed(rm);
  }
  const ctxF = { dWall, sW, sL, sI, dR, dB, i: 0, x: 0, y: 0, nA: (s, o = 0) => noiseAt(NOISE_A, ctxF.x * s + o, ctxF.y * s + o * 1.7), nB: (s, o = 0) => noiseAt(NOISE_B, ctxF.x * s + o, ctxF.y * s + o * 1.3) };
  if (w.def.fields) {
    const all = w.def.fields.concat(w.def.fields.map(([x, y, a, b]) => [w.w - x - a, w.h - y - b, a, b]));
    ctxF.fld = (x, y) => { let v = 0; const wo = (ctxF.nB(1.3) - 0.5) * 30; for (const [fx, fy, fw, fh] of all) { const d = Math.min(x - fx * T, (fx + fw) * T - x, y - fy * T, (fy + fh) * T - y) + wo; v = Math.max(v, clamp(d / 14, 0, 1)); } return v; };
  }
  const alphaCanvas = (fn) => { const m = makeCanvas(GW, GH), k = m.getContext('2d'), im = k.createImageData(GW, GH), D = im.data; for (let i = 0; i < N; i++) { ctxF.i = i; ctxF.x = i % GW; ctxF.y = (i / GW) | 0; D[i * 4 + 3] = clamp(fn(ctxF), 0, 1) * 255; } k.putImageData(im, 0, 0); return m; };
  // ---- material layers, composited in chunks so memory stays flat ----
  const M = th.mats;
  fillTex(g, getGroundTex(M.base[0], M.base[1]), 0, 0, PW, PH);
  const CH = 1024, tc = makeCanvas(CH * R + 2, CH * R + 2), tg = tc.getContext('2d');
  const layer = (tex, mask) => {
    for (let y = 0; y < PH; y += CH) for (let x = 0; x < PW; x += CH) {
      tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, tc.width, tc.height);
      tg.setTransform(R, 0, 0, R, -x * R, -y * R);
      fillTex(tg, tex, x, y, CH, CH);
      tg.globalCompositeOperation = 'destination-in'; tg.imageSmoothingEnabled = true;
      tg.drawImage(mask, 0, 0, GW, GH, 0, 0, PW, PH);
      g.drawImage(tc, x, y, tc.width / R, tc.height / R);
    }
  };
  for (const [kind, cols, fn] of M.layers || []) layer(getGroundTex(kind, cols), alphaCanvas(fn));
  // broad light and dark patches break up the repeat
  const tint = (N1, s, o, col, a) => { const m = alphaCanvas(() => smoothstep(0.5, 0.72, noiseAt(N1, ctxF.x * s + o, ctxF.y * s + o)) * a), k = m.getContext('2d'); k.globalCompositeOperation = 'source-in'; k.fillStyle = col; k.fillRect(0, 0, GW, GH); g.drawImage(m, 0, 0, PW, PH); };
  tint(NOISE_A, 0.31, 40, th.groundHi, 0.4); tint(NOISE_A, 0.27, 150, th.groundLo, 0.5);
  if (dR) {
    const road = th.road || ['dirt', ['#8a7450', '#a48c62', '#6d5b3e']];
    layer(getGroundTex(road[0], road[1]), alphaCanvas((f) => clamp((9 + (f.nB(1.1) - 0.5) * 26 - f.dR[f.i]) / 9, 0, 1)));
    // wheel ruts
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of roads) for (const off of [-0.24, 0.24]) { g.strokeStyle = 'rgba(30,20,10,0.13)'; g.lineWidth = 9; g.beginPath(); r.pts.forEach((p, i) => { const q = r.pts[Math.min(r.pts.length - 1, i + 1)], o = r.pts[Math.max(0, i - 1)], a = Math.atan2(q[1] - o[1], q[0] - o[0]) + Math.PI / 2, x = p[0] * T + Math.cos(a) * r.w * off, y = p[1] * T + Math.sin(a) * r.w * off; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
  }
  if (sI) {
    layer(getGroundTex('ice', [shade(th.ice, -0.2), shade(th.ice, 0.16)]), alphaCanvas((f) => clamp((8 + (f.nA(1.5) - 0.5) * 74 + (f.nB(2.1) - 0.5) * 20 - f.sI[f.i]) / 5, 0, 1)));
    const rim = alphaCanvas((f) => { const d = f.sI[f.i] - (f.nA(1.5) - 0.5) * 74 - (f.nB(2.1) - 0.5) * 20; return clamp(1 - Math.abs(d - 9) / 8, 0, 1) * 0.75; }), k = rim.getContext('2d'); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#fff'; k.fillRect(0, 0, GW, GH); g.drawImage(rim, 0, 0, PW, PH);
  }
  // ---- flat scatter ----
  const open = () => { const p = w.randomOpenPoint(rng); return { x: p.x + (rng() - 0.5) * 50, y: p.y + (rng() - 0.5) * 50 }; };
  const area = (w.w * w.h) / 1040;
  if (th.scatter) th.scatter(g, rng, open, area, th);
  // ---- fluids ----
  let waterMask = null, lavaMask = null;
  const fluid = (s, colorFn) => { const m = makeCanvas(GW, GH), k = m.getContext('2d'), im = k.createImageData(GW, GH), o = [0, 0, 0, 0]; for (let i = 0; i < N; i++) { if (s[i] > 34) continue; ctxF.i = i; ctxF.x = i % GW; ctxF.y = (i / GW) | 0; o[3] = 0; colorFn(ctxF, o); if (o[3] > 0) { im.data[i * 4] = o[0]; im.data[i * 4 + 1] = o[1]; im.data[i * 4 + 2] = o[2]; im.data[i * 4 + 3] = o[3] * 255; } } k.putImageData(im, 0, 0); g.drawImage(m, 0, 0, PW, PH); };
  if (sW) {
    const sh = hexToRgb(th.shore), wa = hexToRgb(th.water), de = hexToRgb(th.waterDeep), fo = hexToRgb(th.foam), wet = hexToRgb(shade(th.shore, -0.35)), hi = hexToRgb(th.waterHi);
    const wob = 26, dist0 = (f) => f.sW[f.i] + (f.nA(1.7) - 0.5) * 46 + (f.nB(2) - 0.5) * wob - 7;
    fluid(sW, (f, o) => {
      const d = -dist0(f) + 2;
      if (d < 0) { const a = clamp((d + 24) / 24, 0, 1); lerpRgb(sh, wet, smoothstep(0.35, 1, a), o); o[3] = a * a * 0.9; return; }
      if (d < 5) { lerpRgb(fo, hi, d / 5, o); lerpRgb(o, wa, 0.25, o); o[3] = 0.94; return; }
      const k = smoothstep(4, 78, d + (f.nA(1.4) - 0.5) * 30); lerpRgb(hi, wa, 0.4 + 0.6 * smoothstep(5, 20, d), o); lerpRgb(o, de, k, o); o[3] = 1;
    });
    waterMask = alphaCanvas((f) => clamp((-dist0(f) - 3) / 20, 0, 1) * 0.55);
  }
  if (sL) {
    fluid(sL, (f, o) => {
      const d = -(f.sL[f.i] + (f.nB(1.2) - 0.5) * (th.lavaWob || 0)) + 2;
      if (d < 0) { o[0] = 26; o[1] = 12; o[2] = 8; o[3] = clamp((d + 16) / 16, 0, 1) * 0.92; return; }
      const n = f.nA(2.2), m = f.nB(3.1, 60), cr = Math.abs(n - 0.5) * 2.2 + (m - 0.5) * 0.7, k = clamp(1 - cr * 2.1, 0, 1) * 0.75 + clamp(1 - d / 13, 0, 1) * 0.6;
      const h = clamp(k + 0.16, 0, 1); lerpRgb([96, 20, 6], [255, 108, 16], smoothstep(0, 0.6, h), o); lerpRgb(o, [255, 226, 120], smoothstep(0.62, 1, h), o); o[3] = 1;
    });
    lavaMask = alphaCanvas((f) => clamp((-(f.sL[f.i]) - 2) / 10, 0, 1));
  }
  for (const b of w.map.bridges || []) paintBridge(g, w, b);
  // ---- special tiles ----
  for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
    const t = w.tiles[ty * w.w + tx], x = tx * T, y = ty * T;
    if (t === T_BUSH) { const gr = g.createRadialGradient(x + 32, y + 34, 6, x + 32, y + 34, 50); gr.addColorStop(0, rgba(shade(th.bush[2], -0.5), 0.6)); gr.addColorStop(1, rgba(shade(th.bush[2], -0.5), 0)); g.fillStyle = gr; g.fillRect(x - 20, y - 20, T + 40, T + 40); }
    else if (t === T_BOOST) { if (!w.boostSprite) w.boostSprite = sculptStatic(T, T, 2, (s) => { s.box(-31, -31, 62, 62, 4, '#33373e', 0.5, 2, 0.3); s.box(-26, -26, 52, 52, 3, '#1c1f24', 0.34, 1.4, -0.1); for (let i = 0; i < 8; i++) s.paint((c) => { c.fillStyle = i & 1 ? '#161616' : '#e0a91c'; c.fillRect(-28 + i * 7, -30, 7, 3); c.fillRect(-28 + i * 7, 27, 7, 3); }); s.rivets([[-28, -24], [28, -24], [-28, 24], [28, 24]], 1.2); }, { wear: 0.7 }); g.drawImage(w.boostSprite, x, y, T, T); }
    else if (t === T_TELE) { if (!w.teleSprite) w.teleSprite = sculptStatic(T, T, 2, (s) => { s.disc(0, 0, 30, '#3a4046', 0.5, 2.4, 0.3); s.disc(0, 0, 24, '#1e4b46', 0.4, 1.4, -0.1); s.disc(0, 0, 18, '#2a3036', 0.6, 1.8, 0.24); s.disc(0, 0, 11, '#0f2724', 0.36, 1.6, -0.1); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; s.disc(Math.cos(a) * 27, Math.sin(a) * 27, 1.4, '#3ad6c0', 0.66, 0.8, 0.2); } }, { wear: 0.5, gloss: 0.6 }); g.drawImage(w.teleSprite, x, y, T, T); }
  }
  if (lavaM && th.id === 'foundry') hazardRims(g, w);
  // ---- height-field shadows + contact occlusion ----
  const HF = new Float32Array(N);
  for (let i = 0; i < N; i++) if (solidM && solidM[i]) HF[i] = WALL_H + 6;
  let maxH = WALL_H + 6;
  for (const s of w.structs || []) { const st = STRUCTS[s.type]; const hh = (st && st.shadow) || 40; maxH = Math.max(maxH, hh); const x0 = s.tx * CT, y0 = s.ty * CT, x1 = x0 + s.w * CT, y1 = y0 + s.h * CT; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (st && st.round) { const dx = (x + 0.5 - (x0 + x1) / 2) / ((x1 - x0) / 2), dy = (y + 0.5 - (y0 + y1) / 2) / ((y1 - y0) / 2); if (dx * dx + dy * dy > 1) continue; } HF[y * GW + x] = hh; } }
  const steps = Math.ceil(maxH / Q), sm = makeCanvas(GW, GH), sk = sm.getContext('2d'), si = sk.createImageData(GW, GH), SA = new Float32Array(N), scol = th.night ? [4, 6, 18] : th.shadowCol || [22, 18, 38];
  const ox = [], oy = []; for (let s = 1; s <= steps; s++) { ox.push(Math.round(s * SHADOW_X)); oy.push(Math.round(s * SHADOW_Y)); }
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = y * GW + x; let v = 0;
    for (let s = 0; s < steps; s++) { const xx = x - ox[s], yy = y - oy[s]; if (xx < 0 || yy < 0) break; const h = HF[yy * GW + xx] - (s + 1) * Q; if (h > 0) { v = Math.max(v, h > 7 ? 1 : h / 7); if (v >= 1) break; } }
    const ao = clamp(1 - dWall[i] * Q / 26, 0, 1);
    SA[i] = Math.max(v * (th.shadowA || 0.46), ao * ao * 0.42);
  }
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x, l = x ? i - 1 : i, r = x < GW - 1 ? i + 1 : i, u = y ? i - GW : i, d = y < GH - 1 ? i + GW : i; const j = i * 4; si.data[j] = scol[0]; si.data[j + 1] = scol[1]; si.data[j + 2] = scol[2]; si.data[j + 3] = (SA[i] * 0.36 + (SA[l] + SA[r] + SA[u] + SA[d]) * 0.16) * 255; }
  sk.putImageData(si, 0, 0); g.drawImage(sm, 0, 0, PW, PH);
  // ---- loose rocks with their own shadows ----
  const rocks = rockSprites(th), nr = Math.round((th.rocks !== undefined ? th.rocks : 60) * area);
  for (let i = 0; i < nr; i++) { const p = open(); const t = w.tileAtPos(p.x, p.y); if (t !== T_FLOOR && t !== T_BUSH) continue; if ((w.map.bridges || []).some(([bx, by, bw, bh]) => p.x > bx * TILE - 26 && p.x < (bx + bw) * TILE + 26 && p.y > by * TILE - 26 && p.y < (by + bh) * TILE + 26)) continue; const v = Math.min(5, (rng() * rng() * 6.5) | 0), sz = 40 * (0.6 + rng() * 0.6); g.fillStyle = 'rgba(16,12,26,0.32)'; g.beginPath(); g.ellipse(p.x + (3 + v) * 0.8, p.y + (3 + v) * 0.8, (4 + v * 1.7) * sz / 40, (3.4 + v * 1.4) * sz / 40, 0.6, 0, TAU); g.fill(); g.drawImage(rocks[v], p.x - sz / 2, p.y - sz / 2, sz, sz); }
  tc.width = tc.height = 1;
  return { canvas: c, ctx: g, R, waterMask, lavaMask };
}
function paintBridge(g, w, [bx, by, bw, bh, along]) {
  const T = TILE, x = bx * T, y = by * T, W = bw * T, H = bh * T, stone = bw * bh >= 40 || w.theme.id === 'jungle';
  g.fillStyle = 'rgba(6,10,22,0.4)'; g.fillRect(x + 9, y + 10, W, H);
  const tex = stone ? roofTex('stone', w.theme.id === 'jungle' ? '#98977f' : '#b3aa94') : roofTex('plank', '#94744d');
  g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); g.translate(x, y); if (along && !stone) { g.rotate(Math.PI / 2); g.translate(0, -W); } g.scale(0.5, 0.5); g.fillStyle = g.createPattern(tex, 'repeat'); g.fillRect(-10, -10, (W + H) * 2.4, (W + H) * 2.4); g.restore();
  const rng = mulberry32(bx * 91 + by); for (let i = 0; i < W * H / 900; i++) { const px = x + rng() * W, py = y + rng() * H, r = 5 + rng() * 15; const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, w.theme.id === 'jungle' && rng() < 0.6 ? 'rgba(74,104,40,0.5)' : 'rgba(30,20,10,0.22)'); gr.addColorStop(1, 'rgba(30,20,10,0)'); g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2); }
  const rail = (rx, ry, rw, rh) => { g.fillStyle = 'rgba(6,10,22,0.42)'; g.fillRect(rx + 4, ry + 4, rw, rh); g.fillStyle = stone ? '#8d8773' : '#6b4e30'; g.fillRect(rx, ry, rw, rh); g.fillStyle = 'rgba(255,244,212,0.5)'; if (rw > rh) g.fillRect(rx, ry, rw, 1.6); else g.fillRect(rx, ry, 1.6, rh); const n = Math.round(Math.max(rw, rh) / 32); for (let i = 0; i <= n; i++) { const px = rw > rh ? rx + (rw - 10) * i / n : rx - 1.5, py = rw > rh ? ry - 1.5 : ry + (rh - 10) * i / n; g.fillStyle = stone ? '#b5ae96' : '#8b6740'; g.fillRect(px, py, 10, 10); g.fillStyle = 'rgba(255,248,222,0.55)'; g.fillRect(px, py, 10, 1.6); g.fillRect(px, py, 1.6, 10); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(px + 8.6, py, 1.4, 10); g.fillRect(px, py + 8.6, 10, 1.4); } };
  if (along) { rail(x - 3, y, 7, H); rail(x + W - 4, y, 7, H); } else { rail(x, y - 3, W, 7); rail(x, y + H - 4, W, 7); }
}
function hazardRims(g, w) {
  const T = TILE;
  for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
    if (w.tiles[ty * w.w + tx] !== T_LAVA) continue;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nt = w.tileAt(tx + dx, ty + dy); if (nt === T_LAVA || nt === T_WALL) continue;
      g.save(); g.translate(tx * T + 32 + dx * 40, ty * T + 32 + dy * 40); g.rotate(Math.atan2(dy, dx) + Math.PI / 2);
      g.beginPath(); g.rect(-32, -7, 64, 11); g.clip();
      g.fillStyle = '#2b2d31'; g.fillRect(-32, -7, 64, 11);
      for (let k = -5; k < 6; k++) { g.fillStyle = k & 1 ? '#17171a' : '#d99d18'; g.beginPath(); g.moveTo(k * 8, -5); g.lineTo(k * 8 + 8, -5); g.lineTo(k * 8 + 2, 2); g.lineTo(k * 8 - 6, 2); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(-32, -5, 64, 1.4); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-32, 1.6, 64, 2.4);
      g.restore();
    }
  }
}
// scatter helpers shared by the themes
const SCATTER = {
  tufts(g, rng, open, n, cols, len = 11) { for (let i = 0; i < n; i++) { const p = open(); for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (rng() - 0.5) * 2, l = len * (0.5 + rng() * 0.7), x = p.x + (rng() - 0.5) * 9, y = p.y + (rng() - 0.5) * 5; g.strokeStyle = cols[(rng() * cols.length) | 0]; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.4, y + Math.sin(a) * l * 0.7, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } },
  flowers(g, rng, open, n, cols) { for (let i = 0; i < n; i++) { const p = open(), col = cols[(rng() * cols.length) | 0]; for (let k = 0; k < 7; k++) { const x = p.x + (rng() - 0.5) * 40, y = p.y + (rng() - 0.5) * 34; g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x + 1, y + 1.2, 1.9, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 1.7, 0, TAU); g.fill(); g.fillStyle = '#fff4c0'; g.beginPath(); g.arc(x, y, 0.6, 0, TAU); g.fill(); } } },
  cracks(g, rng, open, n, col) { for (let i = 0; i < n; i++) { let { x, y } = open(); g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (rng() - 0.5) * 34; y += (rng() - 0.5) * 34; g.lineTo(x, y); } g.stroke(); } },
  craters(g, rng, open, n, a = 0.5) { for (let i = 0; i < n; i++) { const p = open(), r = 14 + rng() * 26; let k = g.createRadialGradient(p.x + 2, p.y + 2, r * 0.1, p.x, p.y, r); k.addColorStop(0, `rgba(20,14,8,${a})`); k.addColorStop(0.62, `rgba(32,22,12,${a * 0.6})`); k.addColorStop(0.76, 'rgba(230,206,160,0.22)'); k.addColorStop(1, 'rgba(230,206,160,0)'); g.fillStyle = k; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill(); } },
  stains(g, rng, open, n, col, a) { for (let i = 0; i < n; i++) { const p = open(); for (let k = 0; k < 4; k++) { const x = p.x + (rng() - 0.5) * 40, y = p.y + (rng() - 0.5) * 40, r = 10 + rng() * 24, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } } },
  cables(g, rng, open, n) { for (let i = 0; i < n; i++) { const p = open(), q = [p.x - 50, p.y, p.x - 14, p.y + (rng() - 0.5) * 70, p.x + 14, p.y + (rng() - 0.5) * 70, p.x + 50, p.y + (rng() - 0.5) * 20]; for (const [o, c, l] of [[3, 'rgba(0,0,0,0.4)', 4], [0, '#17191d', 4], [-1, '#4b5059', 1.2]]) { g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'round'; g.beginPath(); g.moveTo(q[0] + o, q[1] + o); g.bezierCurveTo(q[2] + o, q[3] + o, q[4] + o, q[5] + o, q[6] + o, q[7] + o); g.stroke(); } } },
};
