// ============================================================
//  Sculpted art: noise fields, height maps and per-pixel sunlight
//  Every sprite is painted twice (colour + height); normals from the
//  height map are lit by one shared sun so the whole world agrees.
// ============================================================
const SUN = (() => { const x = -0.56, y = -0.62, z = 0.62, l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; })();
const SHADOW_X = 0.72, SHADOW_Y = 0.66;     // ground shadow offset per unit of height
const LIT_DIRS = 16;

// ---------- tileable noise ----------
function tileNoise(size, cells, seed) {
  const rng = mulberry32(seed), L = new Float32Array(cells * cells);
  for (let i = 0; i < L.length; i++) L[i] = rng();
  const out = new Float32Array(size * size), k = cells / size;
  const ix0 = new Int32Array(size), ix1 = new Int32Array(size), fx = new Float32Array(size);
  for (let x = 0; x < size; x++) { const gx = x * k, i = Math.floor(gx), f = gx - i; ix0[x] = i % cells; ix1[x] = (i + 1) % cells; fx[x] = f * f * (3 - 2 * f); }
  for (let y = 0; y < size; y++) {
    const r0 = ix0[y] * cells, r1 = ix1[y] * cells, fy = fx[y];
    for (let x = 0; x < size; x++) {
      const a = L[r0 + ix0[x]], b = L[r0 + ix1[x]], c = L[r1 + ix0[x]], d = L[r1 + ix1[x]], f = fx[x];
      const t = a + (b - a) * f, u = c + (d - c) * f;
      out[y * size + x] = t + (u - t) * fy;
    }
  }
  return out;
}
function tileFbm(size, cells, oct, seed, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1, sum = 0;
  for (let o = 0; o < oct && cells <= size; o++) {
    const n = tileNoise(size, cells, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    sum += amp; amp *= gain; cells *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
// cellular noise: distance to nearest / second nearest feature point (in cells) and the cell id
function tileWorley(size, cells, seed) {
  const rng = mulberry32(seed), px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), idv = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) { px[i] = 0.12 + rng() * 0.76; py[i] = 0.12 + rng() * 0.76; idv[i] = rng(); }
  const f1 = new Float32Array(size * size), f2 = new Float32Array(size * size), id = new Float32Array(size * size);
  const k = cells / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = x * k, gy = y * k, cx = Math.floor(gx), cy = Math.floor(gy);
    let a = 9, b = 9, best = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const wx = ((cx + i) % cells + cells) % cells, wy = ((cy + j) % cells + cells) % cells, q = wy * cells + wx;
      const dx = cx + i + px[q] - gx, dy = cy + j + py[q] - gy, d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; best = idv[q]; } else if (d < b) b = d;
    }
    const i = y * size + x;
    f1[i] = Math.sqrt(a); f2[i] = Math.sqrt(b); id[i] = best;
  }
  return { f1, f2, id };
}
// shared world-space noise used for masks and wobble
const NOISE_N = 256;
let NOISE_A = null, NOISE_B = null;
function ensureNoise() { if (!NOISE_A) { NOISE_A = tileFbm(NOISE_N, 4, 5, 9001, 0.55); NOISE_B = tileFbm(NOISE_N, 8, 4, 4242, 0.5); } }
function noiseAt(N, x, y) {
  x = ((x % NOISE_N) + NOISE_N) % NOISE_N; y = ((y % NOISE_N) + NOISE_N) % NOISE_N;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255;
  const a = N[(y0 << 8) + x0], b = N[(y0 << 8) + x1], c = N[(y1 << 8) + x0], d = N[(y1 << 8) + x1];
  return a + (b - a) * fx + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}

// light a tileable height field; col(i, h, out) writes an rgb triple
function litTexture(size, H, col, o = {}) {
  const c = makeCanvas(size, size), g = c.getContext('2d'), im = g.createImageData(size, size), D = im.data;
  const bump = o.bump || 4, amb = o.amb !== undefined ? o.amb : 0.62, dif = o.dif !== undefined ? o.dif : 0.62, gloss = o.gloss || 0;
  const rgb = [0, 0, 0], m = size - 1;
  for (let y = 0; y < size; y++) {
    const yu = ((y - 1) & m) * size, yd = ((y + 1) & m) * size, yy = y * size;
    for (let x = 0; x < size; x++) {
      const i = yy + x;
      const nx = (H[yy + ((x - 1) & m)] - H[yy + ((x + 1) & m)]) * bump, ny = (H[yu + x] - H[yd + x]) * bump;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const d = (nx * SUN.x + ny * SUN.y + SUN.z) * inv;
      let l = amb + dif * (d > 0 ? d : 0);
      col(i, H[i], rgb);
      let s = 0;
      if (gloss) { const hz = (SUN.z + 1) * inv + (nx * SUN.x + ny * SUN.y) * inv, q = hz / 1.8; if (q > 0.93) s = (q - 0.93) * 14 * gloss * 255; }
      D[i * 4] = rgb[0] * l + s; D[i * 4 + 1] = rgb[1] * l + s; D[i * 4 + 2] = rgb[2] * l + s; D[i * 4 + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}
const lerpRgb = (a, b, t, out) => { out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t; return out; };

// ---------- sculpt: a sprite with colour and height ----------
let WEAR_NOISE = null;
const grayOf = (z) => { const v = Math.round(clamp(z, 0, 1) * 255); return `rgb(${v},${v},${v})`; };
class Sculpt {
  constructor(w, h, ss = 3) {
    this.uw = w; this.uh = h; this.ss = ss;
    this.pw = Math.ceil(w * ss); this.ph = Math.ceil(h * ss);
    this.ac = makeCanvas(this.pw, this.ph); this.hc = makeCanvas(this.pw, this.ph);
    this.a = this.ac.getContext('2d', { willReadFrequently: true });
    this.h = this.hc.getContext('2d', { willReadFrequently: true });
    for (const c of [this.a, this.h]) { c.scale(ss, ss); c.translate(w / 2, h / 2); c.lineJoin = 'round'; c.lineCap = 'round'; }
    this.frames = new Array(LIT_DIRS).fill(null);
    this.baked = false;
  }
  // a raised plate with a rounded bevel
  plate(path, color, z, bevel = 2, drop = 0.3, o = {}) {
    const a = this.a, h = this.h;
    a.save(); path(a); a.fillStyle = color; a.fill();
    if (o.line !== 0) { a.strokeStyle = o.lineColor || 'rgba(8,8,10,0.55)'; a.lineWidth = o.line || 0.9; a.stroke(); }
    a.restore();
    h.save(); path(h); h.fillStyle = grayOf(z); h.fill();
    if (o.slope) { const s = o.slope, gr = h.createLinearGradient(s[0], s[1], s[2], s[3]); gr.addColorStop(0, grayOf(s[4])); gr.addColorStop(1, grayOf(s[5])); h.fillStyle = gr; h.fill(); }
    if (bevel > 0) {
      h.clip();
      const n = Math.max(2, Math.ceil(bevel * this.ss));
      for (let i = 0; i < n; i++) {
        const d = bevel * (1 - i / n), k = 1 - d / bevel;
        path(h); h.lineWidth = d * 2;
        h.strokeStyle = o.slope ? `rgba(0,0,0,${(0.55 / n * (1 + k)).toFixed(3)})` : grayOf(z - drop * k * k);
        h.stroke();
      }
    }
    h.restore();
    return this;
  }
  box(x, y, w, h, r, color, z, bevel, drop, o) { return this.plate((c) => rrect(c, x, y, w, h, r), color, z, bevel, drop, o); }
  disc(x, y, r, color, z, bevel, drop, o) { return this.plate((c) => { c.beginPath(); c.arc(x, y, r, 0, TAU); }, color, z, bevel, drop, o); }
  poly(pts, color, z, bevel, drop, o) { return this.plate((c) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); }, color, z, bevel, drop, o); }
  dome(x, y, r, color, z0, z1, o = {}) {
    this.plate((c) => { c.beginPath(); c.arc(x, y, r, 0, TAU); }, color, z0, 0, 0, o);
    const h = this.h;
    for (let i = 0; i <= 10; i++) { const k = i / 10; h.fillStyle = grayOf(lerp(z0, z1, Math.sqrt(1 - (1 - k) * (1 - k)))); h.beginPath(); h.arc(x, y, Math.max(0.1, r * (1 - k)), 0, TAU); h.fill(); }
    return this;
  }
  // cylinder lying along x (or y)
  tube(x, y, len, rad, color, z, along = 'x', o = {}) {
    const p = (c) => rrect(c, along === 'x' ? x : x - rad, along === 'x' ? y - rad : y, along === 'x' ? len : rad * 2, along === 'x' ? rad * 2 : len, o.r !== undefined ? o.r : 0.6);
    this.plate(p, color, z, 0, 0, o);
    const h = this.h; h.save(); p(h); h.clip();
    const n = Math.max(4, Math.ceil(rad * this.ss));
    for (let i = 0; i <= n; i++) {
      const k = 1 - i / n, hh = Math.sqrt(1 - k * k);
      h.fillStyle = grayOf(z - (o.drop || 0.3) + (o.drop || 0.3) * hh);
      if (along === 'x') h.fillRect(x - 1, y - rad * k, len + 2, rad * 2 * k); else h.fillRect(x - rad * k, y - 1, rad * 2 * k, len + 2);
    }
    h.restore();
    return this;
  }
  groove(pts, w = 0.7, depth = 0.35, dark = 0.35) {
    for (const [c, s] of [[this.a, `rgba(0,0,0,${dark})`], [this.h, `rgba(0,0,0,${depth})`]]) {
      c.strokeStyle = s; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke();
    }
    return this;
  }
  rivets(list, r = 0.7) {
    for (const [x, y] of list) {
      this.h.fillStyle = 'rgba(255,255,255,0.45)'; this.h.beginPath(); this.h.arc(x, y, r, 0, TAU); this.h.fill();
      this.a.fillStyle = 'rgba(0,0,0,0.18)'; this.a.beginPath(); this.a.arc(x, y, r * 1.35, 0, TAU); this.a.fill();
    }
    return this;
  }
  paint(fn) { this.a.save(); fn(this.a); this.a.restore(); return this; }
  relief(fn) { this.h.save(); fn(this.h); this.h.restore(); return this; }
  grille(x, y, w, h, step, along = 'y') {
    this.plate((c) => rrect(c, x, y, w, h, 1), '#17181a', 0.3, 0.6, 0.1);
    for (const c of [this.a, this.h]) {
      c.save(); rrect(c, x, y, w, h, 1); c.clip();
      c.strokeStyle = c === this.a ? '#6c6b66' : 'rgba(255,255,255,0.35)'; c.lineWidth = step * 0.5;
      if (along === 'y') for (let k = x + step * 0.5; k < x + w; k += step) { c.beginPath(); c.moveTo(k, y); c.lineTo(k, y + h); c.stroke(); }
      else for (let k = y + step * 0.5; k < y + h; k += step) { c.beginPath(); c.moveTo(x, k); c.lineTo(x + w, k); c.stroke(); }
      c.restore();
    }
    return this;
  }
  fan(x, y, r) {
    this.disc(x, y, r, '#1b1c1e', 0.32, 0.8, 0.12);
    this.paint((c) => { c.translate(x, y); c.fillStyle = '#55564f'; for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 0.86, 0, 0.5); c.closePath(); c.fill(); } c.fillStyle = '#8c8a80'; c.beginPath(); c.arc(0, 0, r * 0.24, 0, TAU); c.fill(); });
    this.relief((c) => { c.translate(x, y); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 0.5; for (let i = 0; i < 3; i++) { c.rotate(TAU / 6); c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke(); } });
    return this;
  }
  bake(o = {}) {
    const n = this.pw * this.ph, W = this.pw, Hh = this.ph;
    const A = this.a.getImageData(0, 0, W, Hh).data, B = this.h.getImageData(0, 0, W, Hh).data;
    let H = new Float32Array(n), T = new Float32Array(n);
    if (!WEAR_NOISE) WEAR_NOISE = tileFbm(256, 8, 5, 777, 0.6);
    const rough = o.rough !== undefined ? o.rough : 0.03, seed = o.seed || 0;
    for (let i = 0; i < n; i++) { const x = i % W, y = (i / W) | 0; H[i] = (B[i * 4] / 255) * (B[i * 4 + 3] / 255) + (WEAR_NOISE[(((y * 2 + seed * 7) & 255) << 8) + ((x * 2 + seed * 13) & 255)] - 0.5) * rough; }
    // light 3x3 smoothing hides 8-bit steps
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, l = x ? i - 1 : i, r = x < W - 1 ? i + 1 : i, u = y ? i - W : i, d = y < Hh - 1 ? i + W : i;
      T[i] = H[i] * 0.4 + (H[l] + H[r] + H[u] + H[d]) * 0.15;
    }
    [H, T] = [T, H];
    // blurred copy for ambient occlusion and edge wear
    const R = Math.max(2, Math.round(this.ss * 1.4)), BL = new Float32Array(n);
    for (let y = 0; y < Hh; y++) { let s = 0; for (let x = -R; x <= R; x++) s += H[y * W + clamp(x, 0, W - 1)]; for (let x = 0; x < W; x++) { T[y * W + x] = s; s += H[y * W + Math.min(W - 1, x + R + 1)] - H[y * W + Math.max(0, x - R)]; } }
    const kk = 1 / ((2 * R + 1) * (2 * R + 1));
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -R; y <= R; y++) s += T[clamp(y, 0, Hh - 1) * W + x]; for (let y = 0; y < Hh; y++) { BL[y * W + x] = s * kk; s += T[Math.min(Hh - 1, y + R + 1) * W + x] - T[Math.max(0, y - R) * W + x]; } }
    const relief = (o.relief || 5) * this.ss / 3;
    const nx = (this.nx = new Float32Array(n)), ny = (this.ny = new Float32Array(n)), nz = (this.nz = new Float32Array(n)), ao = new Float32Array(n);
    const wear = o.wear !== undefined ? o.wear : 0.6, dirt = o.dirt || 0, dc = hexToRgb(o.dirtColor || '#8b7550'), mc = hexToRgb(o.metal || '#c6c2b6');
    const C = (this.C = new Uint8ClampedArray(A));
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!A[i * 4 + 3]) continue;
      const l = x ? i - 1 : i, r = x < W - 1 ? i + 1 : i, u = y ? i - W : i, d = y < Hh - 1 ? i + W : i;
      const gx = (H[l] - H[r]) * relief, gy = (H[u] - H[d]) * relief, inv = 1 / Math.sqrt(gx * gx + gy * gy + 1);
      nx[i] = gx * inv; ny[i] = gy * inv; nz[i] = inv;
      const cur = H[i] - BL[i];
      ao[i] = clamp(1 + cur * 2.6, 0.5, 1.06);
      const nn = WEAR_NOISE[(((y + seed * 31) & 255) << 8) + ((x + seed * 17) & 255)];
      if (wear > 0 && cur > 0.018) { const w = clamp((cur - 0.018) * 14, 0, 1) * clamp((nn - 0.5) * 7, 0, 1) * wear; for (let k = 0; k < 3; k++) C[i * 4 + k] = A[i * 4 + k] + (mc[k] - A[i * 4 + k]) * w; }
      if (dirt > 0) { const w = clamp((nn - 0.42) * 3 - cur * 6, 0, 1) * dirt; for (let k = 0; k < 3; k++) C[i * 4 + k] += (dc[k] - C[i * 4 + k]) * w; }
    }
    this.ao = ao; this.gloss = o.gloss !== undefined ? o.gloss : 0.35; this.amb = o.amb !== undefined ? o.amb : 0.5; this.dif = o.dif !== undefined ? o.dif : 0.78;
    this.ac = this.hc = this.a = this.h = null;
    this.baked = true;
    return this;
  }
  // lit canvas for a given world rotation (cached per direction)
  at(angle) {
    let b = Math.round((angle / TAU) * LIT_DIRS) % LIT_DIRS; if (b < 0) b += LIT_DIRS;
    return this.frames[b] || (this.frames[b] = this.render((b / LIT_DIRS) * TAU));
  }
  render(ang) {
    const ca = Math.cos(-ang), sa = Math.sin(-ang);
    const lx = SUN.x * ca - SUN.y * sa, ly = SUN.x * sa + SUN.y * ca, lz = SUN.z;
    const hl = Math.hypot(lx, ly, lz + 1), hx = lx / hl, hy = ly / hl, hz = (lz + 1) / hl;
    const c = makeCanvas(this.pw, this.ph), g = c.getContext('2d'), im = g.createImageData(this.pw, this.ph), D = im.data;
    const { nx, ny, nz, C, ao, gloss, amb, dif } = this, n = nx.length;
    for (let i = 0; i < n; i++) {
      const j = i * 4, al = C[j + 3];
      if (!al) continue;
      let d = nx[i] * lx + ny[i] * ly + nz[i] * lz; if (d < 0) d = 0;
      const l = (amb + dif * d) * ao[i];
      let s = nx[i] * hx + ny[i] * hy + nz[i] * hz;
      if (s > 0.9) { s = (s - 0.9) * 10; s = s * s * s * gloss * 120; } else s = 0;
      D[j] = C[j] * l * 1.02 + s; D[j + 1] = C[j + 1] * l + s; D[j + 2] = C[j + 2] * (l * 0.96 + 0.03) + s; D[j + 3] = al;
    }
    g.putImageData(im, 0, 0);
    c.uw = this.uw; c.uh = this.uh;
    return c;
  }
  drop() { this.C = this.nx = this.ny = this.nz = this.ao = null; }
}
// draws a sculpt at the origin of a context already rotated by `ang`
function drawLit(ctx, sc, ang, ox = 0, oy = 0) {
  const c = sc.at(ang);
  ctx.drawImage(c, ox - c.uw / 2, oy - c.uh / 2, c.uw, c.uh);
}
// one-off static sculpt -> canvas
function sculptStatic(w, h, ss, fn, o) { const s = new Sculpt(w, h, ss); fn(s); s.bake(o); const c = s.render(0); s.drop(); return c; }
