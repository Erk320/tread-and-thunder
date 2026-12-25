// The seven maps for free for all and team deathmatch: three new landscapes, all ground pictures, and the things a player can use.
// Drawn with the web version's own kit, so they match the rest. Runs inside the page that "python tools/export_events.py maps" serves. Everything is original.
// ?only=pics,themes,ground,dunes,...  makes only a part
(async () => {
  const only = (new URLSearchParams(location.search).get('only') || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
  const save = (name, blob) => fetch('/save/' + name, { method: 'POST', body: blob }).then((r) => { if (!r.ok) throw new Error('not allowed: ' + name); });
  const canvasBlob = async (c, type = 'image/png', q) => { const b = atob(c.toDataURL(type, q).split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type }); };
  const img = (w, h, f) => { const c = makeCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h); f(im.data, w * h); g.putImageData(im, 0, 0); return c; };
  const albedo = (s) => img(s.pw, s.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4, a = s.C[j + 3] ? s.ao[i] || 1 : 0; D[j] = s.C[j] * a; D[j + 1] = s.C[j + 1] * a; D[j + 2] = s.C[j + 2] * a; D[j + 3] = s.C[j + 3]; } });
  const normal = (s) => img(s.pw, s.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4; D[j] = 127.5 + s.nx[i] * 127.5; D[j + 1] = 127.5 - s.ny[i] * 127.5; D[j + 2] = 127.5 + (s.nz[i] || 1) * 127.5; D[j + 3] = 255; } });
  const meta = { arena: {}, structs: {}, plants: {}, ground: {}, themes: {} };
  const both = async (path, c) => { const s = c.sculpt || c; await save(path + '.png', await canvasBlob(albedo(s))); await save(path + '_n.png', await canvasBlob(normal(s))); return { w: s.uw, h: s.uh, px: s.pw, ...(c.ox !== undefined ? { ox: c.ox, oy: c.oy } : {}) }; };
  const lit = async (name, make) => { if (want('pics') || want(name)) meta.arena[name] = await both('art/arena/' + name, make()); };
  const sculpt = (w, h, ss, fn, o) => { const s = new Sculpt(w, h, ss); fn(s); return s.bake(o); };
  const flat = async (name, w, h, R, fn) => { if (!want('pics') && !want(name)) return; const c = makeCanvas(w * R, h * R), g = c.getContext('2d'); g.scale(R, R); fn(g, c); await save(`art/arena/${name}.png`, await canvasBlob(c)); meta.arena[name] = { w, h, px: w * R }; };
  const turn = (s, x, y, a, fn) => { for (const c of [s.a, s.h]) { c.save(); c.translate(x, y); c.rotate(a); } fn(); for (const c of [s.a, s.h]) c.restore(); };
  // amber and black: "this can be used"
  const stripes = (s, x, y, w, h, n = 7) => s.paint((c) => { c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#e8a91c'; c.fillRect(x, y, w, h); c.fillStyle = '#1b1814'; for (let k = -h; k < w + h; k += n * 2) { c.beginPath(); c.moveTo(x + k, y + h); c.lineTo(x + k + n, y + h); c.lineTo(x + k + n + h, y); c.lineTo(x + k + h, y); c.fill(); } });
  const AMBER = '#e8a91c', STEEL = '#59616a';

  // ---------- three new landscapes ----------
  GROUND_TEX.slabs = ([a, b, p]) => { // concrete slabs with joints and cracks
    const m = masonry(GT, 256, 256, 271, 3, 0.02), n = tileFbm(GT, 5, 6, 272, 0.6), f = tileFbm(GT, 64, 3, 273, 0.7), w = tileWorley(GT, 5, 274), H = new Float32Array(GT * GT);
    for (let i = 0; i < H.length; i++) { const crack = clamp(1 - (w.f2[i] - w.f1[i]) * 60, 0, 1) * clamp(n[(i + 7000) % n.length] * 6 - 3.3, 0, 1); H[i] = m.H[i] * 0.7 + n[i] * 0.5 + f[i] * 0.16 - crack * 0.5; w.id[i] = crack; }
    const A = hexToRgb(a), B = hexToRgb(b), P = hexToRgb(p);
    return litTexture(GT, H, (i, h, o) => { lerpRgb(A, B, clamp(n[i] * 1.5 - 0.3 + (m.id[i] - 0.5) * 0.24, 0, 1), o); if (m.H[i] < 0.5) lerpRgb(o, P, (0.5 - m.H[i]) * 1.5, o); if (w.id[i] > 0) lerpRgb(o, P, w.id[i] * 0.7, o); }, { bump: 4, amb: 0.64, dif: 0.56 });
  };
  const patchOf = (v, t, k) => clamp((v - t) * k + 0.5, 0, 1), wallNear = (f, r) => clamp(1 - f.dWall[f.i] / r, 0, 1), waterNear = (f, r) => (f.sW ? clamp(1 - f.sW[f.i] / r, 0, 1) : 0);
  const grey = { ice: '#bfe3f2', iceLine: '#ffffff', lava: '#ff6a00' };
  THEMES.yard = { id: 'yard', void: '#1d1410', ground: '#8a7763', groundHi: '#b79c7e', groundLo: '#4c3d33', speck: '#4a3c32',
    wallStyle: 'mudbrick', brickStyle: 'planks', bushStyle: 'tallgrass', treeStyle: 'round', wallRound: 5,
    wallTop: '#94503d', wallHi: '#e0987a', wallLo: '#6e382a', wallSide: '#4f281f', wallLine: '#6b3628', wallEdge: '#1f100c', brickTop: '#8b6a4a', brickHi: '#d2ab80', brickSide: '#48321f', brickLine: '#664a30',
    mats: { base: ['dirt', ['#6f5d4c', '#97826a', '#4d4038']], layers: [
      ['slabs', ['#8a7d6e', '#a99a87', '#4a4038'], (f) => patchOf(f.nA(0.7, 40), 0.54, 9)],
      ['grass', ['#6c6b34', '#94904a', '#bdb062'], (f) => patchOf(f.nB(0.9, 12), 0.66, 8) * 0.8],
      ['dirt', ['#4d423a', '#6d5e50', '#39302a'], (f) => wallNear(f, 9) * 1.3 - 0.5 + (f.nB(1.5) - 0.5) * 1.4]] },
    road: ['slabs', ['#8a7d6e', '#a99a87', '#4a4038']], rock: '#7b6d5e', rocks: 70, shadowCol: [44, 16, 40], shadowA: 0.54,
    water: '#3a6470', waterDeep: '#1b3a46', waterHi: '#b0a08c', shore: '#6b5a45', foam: '#e6d6bc', bush: ['#8a8238', '#b8a850', '#4d4a1c'], tree: ['#7f7a2e', '#b59b42', '#3d3c16'],
    crate: '#a56e3c', crateDark: '#5e3a1c', crateLight: '#cf955a', barrel: '#d0442f', barrelDark: '#7e2718', barrelBand: '#2a2420', ...grey,
    track: [40, 28, 20], trackAlpha: 0.19, scorch: [24, 16, 12], dustColor: '#d6a878', ambient: 'dust', night: false, clouds: 0.14, sunTint: 'rgba(255,132,64,0.15)', wind: 0.35, mist: ['#e2a878', 0.13],
    scatter(g, rng, open, k) { SCATTER.stains(g, rng, open, 34 * k, '#15100c', 0.36); SCATTER.tufts(g, rng, open, 52 * k, ['#8f8a40', '#b3a558', '#6a6a2c'], 11); SCATTER.craters(g, rng, open, 6 * k, 0.34); } };
  THEMES.harbour = { id: 'harbour', void: '#070d14', ground: '#4d5a63', groundHi: '#74838c', groundLo: '#26313a', speck: '#28323a',
    wallStyle: 'sandstone', brickStyle: 'planks', bushStyle: 'tallgrass', treeStyle: 'pine', wallRound: 6,
    wallTop: '#73828b', wallHi: '#c6d6de', wallLo: '#54626c', wallSide: '#35424d', wallLine: '#48555f', wallEdge: '#0d141a', brickTop: '#8b7450', brickHi: '#d6bb8a', brickSide: '#4a3b26', brickLine: '#685435',
    mats: { base: ['slabs', ['#4c575e', '#6b777e', '#1e272e']], layers: [
      ['cobble', ['#4b565c', '#6e7a80', '#20292f'], (f) => patchOf(f.nA(0.8, 70), 0.6, 9)],
      ['mud', ['#343b3a', '#525953', '#1e2c36'], (f) => waterNear(f, 34) * 1.2 - 0.5 + (f.nB(1.4) - 0.5) * 0.9],
      ['dirt', ['#39424a', '#566068', '#252d33'], (f) => wallNear(f, 8) * 1.2 - 0.6 + (f.nB(1.5) - 0.5) * 1.3]] },
    road: ['slabs', ['#59646b', '#7b878d', '#2a343b']], rock: '#66727a', rocks: 38, shadowCol: [4, 8, 22], shadowA: 0.52,
    water: '#1c4a60', waterDeep: '#0a2234', waterHi: '#6aa9bb', shore: '#39444a', foam: '#c3dbe2', bush: ['#4d6a48', '#7c9862', '#22361f'], tree: ['#2c5143', '#4a7a62', '#122a22'],
    crate: '#94693a', crateDark: '#533619', crateLight: '#bd8d52', barrel: '#2f7fa0', barrelDark: '#174457', barrelBand: '#1d242a', ...grey,
    track: [14, 18, 24], trackAlpha: 0.2, scorch: [10, 12, 16], dustColor: '#8b98a0', ambient: 'mist', night: true, darkness: 0.62, clouds: 0.1, wind: 0.45, mist: ['#8fb0c4', 0.17],
    scatter(g, rng, open, k) { SCATTER.stains(g, rng, open, 30 * k, '#0b1116', 0.4); SCATTER.cables(g, rng, open, 11 * k); SCATTER.tufts(g, rng, open, 18 * k, ['#54684a', '#77896a'], 9); } };
  THEMES.garden = { id: 'garden', void: '#16210f', ground: '#6f8d47', groundHi: '#a3bf66', groundLo: '#3f5a2a', speck: '#4d6a30',
    wallStyle: 'sandstone', brickStyle: 'mudbrick', bushStyle: 'leafy', treeStyle: 'round', wallRound: 7,
    wallTop: '#c9c3ae', wallHi: '#fdf8e4', wallLo: '#a39d89', wallSide: '#7c7a68', wallLine: '#98937f', wallEdge: '#33352a', brickTop: '#b9633f', brickHi: '#efab84', brickSide: '#713520', brickLine: '#8a4329',
    mats: { base: ['grass', ['#55793a', '#7a9e4c', '#a5c065']], layers: [
      ['grass', ['#6c8a3e', '#93b054', '#c0cf74'], (f) => patchOf(f.nA(0.9, 30), 0.55, 6)],
      ['dirt', ['#6b5436', '#8a6f4a', '#574229'], (f) => wallNear(f, 7) * 1.4 - 0.6 + (f.nB(1.5) - 0.5) * 1.1]] },
    road: ['cobble', ['#a59e8b', '#cbc4ae', '#686350']], rock: '#a9a48f', rocks: 26, shadowCol: [18, 34, 40], shadowA: 0.46,
    water: '#3c98a0', waterDeep: '#1f6370', waterHi: '#b5ece0', shore: '#a59e8b', foam: '#f4faf0', bush: ['#3f8a3c', '#74b552', '#1b4a20'], tree: ['#4a8a3a', '#8abf55', '#1d4a20'],
    crate: '#a8753f', crateDark: '#694321', crateLight: '#d09c5d', barrel: '#d0502b', barrelDark: '#7a2c14', barrelBand: '#2a2621', ...grey,
    track: [48, 42, 20], trackAlpha: 0.17, scorch: [26, 24, 14], dustColor: '#b8b088', ambient: 'pollen', night: false, clouds: 0.13, sunTint: 'rgba(255,240,190,0.06)', wind: 0.16, mist: ['#e8f4dc', 0.06],
    scatter(g, rng, open, k) { SCATTER.tufts(g, rng, open, 80 * k, ['#6d9440', '#95b85a', '#4a702c'], 10); SCATTER.flowers(g, rng, open, 46 * k, ['#e9567f', '#f6c443', '#f4f0ff', '#8d6be0', '#f08a3c']); } };
  for (const id of ['yard', 'harbour', 'garden']) {
    const th = THEMES[id], dir = `art/themes/${id}/`; meta.themes[id] = JSON.parse(JSON.stringify(th, (k, v) => (typeof v === 'function' ? undefined : v))); if (!want('themes')) continue;
    let i = 0; for (const c of makeBushSprites(th)) meta.plants[`${id}/bush_${i}`] = await both(`${dir}bush_${i++}`, c); i = 0; for (const c of makeTreeSprites(th)) meta.plants[`${id}/tree_${i}`] = await both(`${dir}tree_${i++}`, c);
    meta.plants[`${id}/crate`] = await both(dir + 'crate', makeCrateSprite(th)); meta.plants[`${id}/barrel`] = await both(dir + 'barrel', makeBarrelSprite(th));
    for (const kind of ['wall', 'brick']) { const S = new WallSet(th, kind), c = makeCanvas(16 * 128, 16 * 176), g = c.getContext('2d'); for (let r = 0; r < 16; r++) for (let m = 0; m < 16; m++) g.drawImage(S.get(r & 3, r >> 2, m), m * 128, r * 176); await save(`${dir}${kind}s.webp`, await canvasBlob(c, 'image/webp', 0.92)); }
  }

  // ---------- things that can be used ----------
  await lit('pump', () => bakeStruct(2, 2, 44, (s, W, D, H) => { // oil pump: base, motor and frame; the beam on top is a picture of its own
    s.box(4, 58, W - 8, D - 62, 3, '#7a7466', 0.3, 2, 0.24); s.box(4, D - 10, W - 8, 8, 1, '#4c483f', 0.2, 1, 0.14); stripes(s, 6, D - 10, W - 12, 7);
    s.disc(18, 92, 12, '#35322e', 0.42, 2, 0.3).disc(18, 92, 7, '#8c867a', 0.56, 1.6, 0.3); s.tube(18, 20, 70, 2.4, '#c9c4b4', 0.7, 'y', { r: 1 });
    s.box(80, 74, 38, 30, 4, '#b3472f', 0.62, 3, 0.36); s.grille(84, 80, 14, 18, 3); s.disc(107, 88, 9, '#3a3d40', 0.74, 2, 0.3).disc(107, 88, 4, '#b7b1a2', 0.86, 1.2, 0.3); s.tube(86, 71, 26, 3, '#46494c', 0.66, 'x');
    for (const [a, b] of [[36, 58], [92, 70]]) s.poly([[a, 102], [a + 9, 102], [b + 4, 18], [b - 4, 18]], '#c9922a', 0.8, 2, 0.34); s.poly([[60, 104], [68, 104], [67, 18], [61, 18]], '#e0a838', 0.9, 2, 0.34);
    for (const [y, x0, x1] of [[84, 41, 89], [58, 48, 81]]) s.box(x0, y, x1 - x0, 5, 1, '#a97820', 0.76, 1.2, 0.24); s.disc(64, 16, 9, '#54585a', 0.96, 2.4, 0.34).disc(64, 16, 4, '#d2ccba', 1, 1.2, 0.3);
  }, { wear: 0.7, dirt: 0.24, gloss: 0.4 }));
  await lit('pump_beam', () => sculpt(136, 52, 2.5, (s) => { s.box(-46, -5, 100, 10, 2, '#c9922a', 0.8, 2.4, 0.4); s.groove([[-40, 0], [50, 0]], 1, 0.2); s.poly([[-64, -4], [-54, -18], [-44, -16], [-40, 0], [-44, 14], [-55, 22], [-60, 12]], '#b3472f', 0.92, 4, 0.44); s.groove([[-56, -8], [-52, 10]], 1.4, 0.2); s.box(34, -13, 26, 26, 3, '#454a4e', 0.94, 3, 0.42); s.rivets([[39, -8], [55, -8], [39, 8], [55, 8]], 1.4); s.disc(0, 0, 7, '#6f7476', 1, 2, 0.34).disc(0, 0, 3, '#d2ccba', 1, 1, 0.3); }, { wear: 0.7, gloss: 0.4 }));
  await flat('oil', 256, 256, 1, (g, c) => { const n = tileFbm(256, 5, 5, 611, 0.6), im = g.createImageData(256, 256), D = im.data; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = y * 256 + x, dx = (x - 128) / 128, dy = (y - 128) / 128, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) + (n[(((a / TAU + 1) * 256) & 255) + 256 * 40] - 0.5) * 0.34, k = clamp((0.88 - d) * 14, 0, 1), rim = clamp(1 - Math.abs(d - 0.83) * 16, 0, 1), sh = clamp((n[(i * 3 + 999) % n.length] - 0.56) * 7, 0, 1), hue = Math.sin(d * 24 + n[i] * 9) * 0.5 + 0.5; D[i * 4] = 14 + sh * (40 + hue * 34) + rim * 40; D[i * 4 + 1] = 12 + sh * (34 + (1 - hue) * 34) + rim * 34; D[i * 4 + 2] = 18 + sh * 62 + rim * 34; D[i * 4 + 3] = k * 226; } g.putImageData(im, 0, 0); });

  const heap = (s, r, x, y, w, h, z, col, bevel) => { const q = [], n = 13; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 0.84 + r() * 0.24; q.push([x + Math.cos(a) * w * k, y + Math.sin(a) * h * k]); } const p = (c) => { c.beginPath(); for (let i = 0; i < n; i++) { const u = q[i], v = q[(i + 1) % n], m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; if (i) c.quadraticCurveTo(u[0], u[1], m[0], m[1]); else { const l = q[n - 1]; c.moveTo((l[0] + u[0]) / 2, (l[1] + u[1]) / 2); c.quadraticCurveTo(u[0], u[1], m[0], m[1]); } } c.closePath(); }; s.plate(p, col, z, bevel, 0.3, { line: 0 }); };
  await lit('ledge', () => bakeStruct(4, 1, 40, (s, W, D, H) => { // a cornice of snow on the edge of the rock
    const r = mulberry32(71); for (let x = 6; x < W - 3; x += 8) { const l = 10 + r() * 24; s.poly([[x - 4, D - H + 12], [x + 4, D - H + 12], [x + 0.6, D - H + 14 + l], [x - 0.6, D - H + 14 + l]], mix('#9cc4dc', '#dff1fa', r()), 0.4, 1.4, 0.2, { line: 0.5 }); }
    for (let i = 0; i < 9; i++) heap(s, r, 18 + i * 27.5, D - H + 4, 24, 14, 0.5, '#c9d9e8', 9); for (let i = 0; i < 8; i++) heap(s, r, 24 + i * 30, D - H - 10, 28, 19, 0.72, '#e4edf5', 12); for (let i = 0; i < 7; i++) heap(s, r, 32 + i * 32 + r() * 8, -H + 16, 26, 14, 0.94, '#f6fafd', 11);
    for (const x of [14, W - 14]) { s.box(x - 4, D - H - 18, 8, 58, 1.4, AMBER, 1, 1.6, 0.4); stripes(s, x - 4, D - H - 18, 8, 58, 6); }
  }, { rough: 0.05, wear: 0, gloss: 0.2 }));
  for (let v = 0; v < 3; v++) await lit('snow_' + v, () => bakeStruct(1, 1, 24, (s) => { const r = mulberry32(81 + v); for (let i = 0; i < 3; i++) heap(s, r, 14 + i * 18, 50, 19, 14, 0.4, '#b9cbdc', 9); heap(s, r, 32, 32, 36, 30, 0.56, '#d6e2ed', 16); for (let i = 0; i < 3; i++) heap(s, r, 16 + r() * 32, 14 + r() * 28, 20, 16, 0.74, '#e8f0f6', 11); heap(s, r, 26 + r() * 12, 8 + r() * 8, 19, 13, 0.94, '#f8fbfd', 10); for (let i = 0; i < 5; i++) { const x = 6 + r() * 52, y = 12 + r() * 44, q = 3 + r() * 4; s.poly([[x - q, y], [x, y - q], [x + q, y + 1], [x, y + q]], '#7c8995', 0.7, 1.6, 0.3); } }, { rough: 0.06, wear: 0, gloss: 0.2 }));
  const cracks = (g, r, n, reach, col, w) => { g.strokeStyle = col; g.lineCap = 'round'; for (let i = 0; i < n; i++) { let a = r() * TAU, x = 96 + (r() - 0.5) * 60, y = 96 + (r() - 0.5) * 60; g.lineWidth = w * (0.5 + r() * 0.8); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * reach; y += Math.sin(a) * reach; if (x < 4 || y < 4 || x > 188 || y > 188) break; g.lineTo(x, y); } g.stroke(); } };
  await flat('ice_thin', 192, 192, 1.5, (g) => { const r = mulberry32(91), k = g.createRadialGradient(96, 96, 20, 96, 96, 100); k.addColorStop(0, 'rgba(20,80,120,0.5)'); k.addColorStop(0.75, 'rgba(24,88,128,0.36)'); k.addColorStop(1, 'rgba(24,88,128,0)'); g.fillStyle = k; g.fillRect(0, 0, 192, 192); cracks(g, r, 9, 14, 'rgba(10,50,80,0.4)', 2.4); cracks(g, mulberry32(91), 9, 14, 'rgba(255,255,255,0.75)', 1.2); });
  await flat('ice_crack', 192, 192, 1.5, (g) => { cracks(g, mulberry32(92), 22, 19, 'rgba(6,34,58,0.85)', 4.4); cracks(g, mulberry32(92), 22, 19, 'rgba(255,255,255,0.95)', 1.4); });
  await lit('stake', () => sculpt(26, 44, 3, (s) => { s.box(-2, -18, 4, 38, 1, AMBER, 0.8, 1.2, 0.3); stripes(s, -2, -18, 4, 38, 5); s.poly([[2, -18], [12, -13], [2, -7]], '#d8452e', 0.9, 1, 0.3); }, { wear: 0.2 }));

  for (const on of [0, 1]) await lit('plate_' + on, () => sculpt(64, 64, 3, (s) => { // a floor switch
    s.box(-30, -30, 60, 60, 4, '#2b2f35', 0.3, 2, 0.2); stripes(s, -28, -28, 56, 56, 6); s.box(-21, -21, 42, 42, 3, on ? '#3d444c' : '#8b949e', on ? 0.2 : 0.74, 3, on ? -0.16 : 0.4); for (const q of [-12, -4, 4, 12]) s.groove([[-16, q], [16, q]], 1.6, 0.2, 0.34); s.poly([[-9, 4], [0, -8], [9, 4], [4, 4], [4, 11], [-4, 11], [-4, 4]], on ? '#e25a2a' : '#f0b52a', on ? 0.3 : 0.86, 1, 0.16); s.rivets([[-26, -26], [26, -26], [-26, 26], [26, 26]], 1.4);
  }, { wear: 0.7, dirt: 0.2 }));
  await lit('load', () => bakeStruct(2, 2, 46, (s, W, D, H) => { // the container a crane carries
    const col = '#b9562f', y0 = -H + 4, y1 = D - H - 2, tin = roofTex('tinv', col); texFill(s, quad(3, y1, W - 3, y1, W - 3, D - 3, 3, D - 3), roofTex('tin', shade(col, -0.12)), 0.4); toneGrad(s, quad(3, y1, W - 3, y1, W - 3, D - 3, 3, D - 3), 0, y1, 0, D, 'rgba(10,4,20,0.5)', 'rgba(10,4,20,0.26)');
    texFill(s, quad(3, y0, W - 3, y0, W - 3, y1, 3, y1), tin, 0.7); for (const [x, y, w, h] of [[2, y0 - 1, W - 4, 7], [2, y1 - 6, W - 4, 7], [2, y0, 7, y1 - y0], [W - 9, y0, 7, y1 - y0]]) s.box(x, y, w, h, 1, shade(col, 0.12), 0.88, 1.6, 0.3); s.box(W / 2 - 3, y0, 6, y1 - y0, 1, shade(col, 0.1), 0.84, 1.2, 0.24);
    for (const x of [8, W - 8]) for (const y of [y0 + 6, y1 - 6]) s.disc(x, y, 5, '#33373a', 0.96, 1.6, 0.3).disc(x, y, 2.4, '#c9c4b4', 1, 1, 0.3); stripes(s, 6, D - 13, W - 12, 8);
    s.paint((c) => { c.fillStyle = 'rgba(244,234,210,0.85)'; c.font = '700 17px "Black Ops One", Impact, sans-serif'; c.fillText('5 TONS', 26, D - 21); });
  }, { wear: 0.6, dirt: 0.2 }));
  await lit('trolley', () => sculpt(84, 72, 2.5, (s) => { s.box(-36, -28, 72, 10, 2, '#3b4046', 0.6, 2, 0.3).box(-36, 18, 72, 10, 2, '#3b4046', 0.6, 2, 0.3); s.box(-28, -24, 56, 48, 4, AMBER, 0.86, 3, 0.4); stripes(s, -26, -22, 52, 7); stripes(s, -26, 15, 52, 7); s.disc(-10, 0, 11, '#4a4f54', 0.96, 2.4, 0.34).disc(-10, 0, 5, '#b8b2a2', 1, 1.4, 0.3); s.box(6, -10, 16, 20, 2, '#59616a', 0.98, 2, 0.3); for (const x of [-30, 30]) for (const y of [-23, 23]) s.disc(x, y, 5, '#1d1f22', 0.8, 1.6, 0.3); }, { wear: 0.7, gloss: 0.4 }));
  await flat('girder', 128, 22, 2, (g) => { g.fillStyle = '#262b30'; g.fillRect(0, 0, 128, 22); for (const y of [0, 17]) { g.fillStyle = '#727b84'; g.fillRect(0, y, 128, 5); g.fillStyle = 'rgba(230,238,245,0.5)'; g.fillRect(0, y, 128, 1.2); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, y + 4, 128, 1); } g.strokeStyle = '#5b646d'; g.lineWidth = 3; for (let x = 0; x < 128; x += 32) { g.beginPath(); g.moveTo(x, 17); g.lineTo(x + 16, 5); g.lineTo(x + 32, 17); g.stroke(); } });

  // ---------- the freight train, driving to the right ----------
  const under = (s, L) => { s.box(-L / 2, -36, L, 72, 3, '#232326', 0.24, 3, 0.2); for (const k of [-1, 1]) { s.box(k * (L / 2 + 3) - 5, -4, 10, 8, 1.4, '#4a4a4a', 0.3, 1.4, 0.2); for (const y of [-22, 22]) s.disc(k * (L / 2 + 2), y, 5, '#6b6a66', 0.36, 1.6, 0.3); } };
  await lit('loco', () => sculpt(192, 96, 2, (s) => { under(s, 168);
    s.poly([[-84, -40], [66, -40], [84, -26], [84, 26], [66, 40], [-84, 40]], '#b3472f', 0.5, 4, 0.34); s.poly([[60, -40], [84, -26], [84, 26], [60, 40]], AMBER, 0.52, 3, 0.3); stripes(s, 66, -30, 16, 60, 8);
    s.box(-78, -26, 96, 52, 5, '#d9603a', 0.8, 5, 0.42); for (const x of [-70, -44]) s.fan(x + 8, 0, 15); s.grille(-22, -18, 34, 36, 4, 'x'); s.box(-80, -36, 100, 7, 1, '#e6d7b4', 0.62, 1.2, 0.24).box(-80, 29, 100, 7, 1, '#e6d7b4', 0.62, 1.2, 0.24);
    s.box(22, -35, 40, 70, 5, '#e6d7b4', 0.94, 5, 0.44); s.box(54, -28, 9, 56, 2, '#20303a', 0.8, 1.6, 0.24); s.paint((c) => { c.fillStyle = 'rgba(190,225,240,0.5)'; c.beginPath(); c.moveTo(55, 6); c.lineTo(62, -12); c.lineTo(62, -2); c.lineTo(55, 18); c.fill(); }); s.box(30, -13, 16, 26, 2, '#b8a987', 1, 2, 0.24);
    for (const y of [-19, 19]) s.disc(80, y, 5, '#fff2b8', 0.9, 1.6, 0.3); s.disc(-6, -20, 5, '#1c1c1e', 0.96, 1.6, 0.3).disc(-6, 20, 5, '#1c1c1e', 0.96, 1.6, 0.3);
  }, { wear: 0.6, dirt: 0.22, gloss: 0.4 }));
  await lit('wagon_0', () => sculpt(192, 96, 2, (s) => { under(s, 168); s.box(-84, -40, 168, 80, 3, '#5a5148', 0.8, 5, 0.5); s.box(-76, -32, 152, 64, 2, '#1a1918', 0.4, 3, -0.2); const r = mulberry32(61); for (let i = 0; i < 260; i++) { const x = -72 + r() * 144, y = -28 + r() * 56, q = 3 + r() * 5, h = 1 - Math.abs(y) / 40; s.poly([[x - q, y + 1], [x - q * 0.3, y - q], [x + q, y - q * 0.4], [x + q * 0.6, y + q]], mix('#1e1e20', '#4d4d52', r()), 0.4 + h * 0.4, 1.6, 0.3, { line: 0.4 }); } for (const x of [-42, 0, 42]) s.box(x - 2.5, -40, 5, 80, 1, '#6d6257', 0.86, 1.4, 0.3); }, { wear: 0.6, dirt: 0.2 }));
  await lit('wagon_1', () => sculpt(192, 96, 2, (s) => { under(s, 168); s.box(-84, -30, 168, 60, 2, '#3b3f43', 0.36, 2, 0.24); s.tube(-80, 0, 160, 34, '#c8c3b2', 0.96, 'x', { r: 16, drop: 0.6 }); s.paint((c) => { c.fillStyle = '#c4472e'; c.fillRect(-22, -34, 44, 68); }); for (const x of [-56, -24, 24, 56]) s.box(x - 2, -34, 4, 68, 1, '#7d796c', 0.98, 1, 0.16); s.disc(0, 0, 13, '#8f8b80', 1, 2.4, 0.3).disc(0, 0, 7, '#5f5c54', 1, 1.6, 0.2); s.box(-76, -3, 62, 6, 1, '#6b675c', 1, 1, 0.14).box(14, -3, 62, 6, 1, '#6b675c', 1, 1, 0.14); }, { wear: 0.6, dirt: 0.25, gloss: 0.5 }));
  await lit('wagon_2', () => sculpt(192, 96, 2, (s) => { under(s, 168); for (const [x, col] of [[-82, '#3d6a7c'], [2, '#6d7d3f']]) { texFill(s, quad(x, -38, x + 80, -38, x + 80, 38, x, 38), roofTex('tin', col), 0.76); for (const [a, b, w, h] of [[x, -38, 80, 5], [x, 33, 80, 5], [x, -38, 5, 76], [x + 75, -38, 5, 76]]) s.box(a, b, w, h, 1, shade(col, 0.14), 0.92, 1.6, 0.34); } }, { wear: 0.6, dirt: 0.2 }));
  for (const side of [0, 1]) await lit('gate_' + 'we'[side], () => sculpt(120, 176, 2, (s) => { // where the train comes from: a brick tunnel seen from above
    const X = (x, w) => (side ? -x - w : x), r = mulberry32(21); s.box(X(-58, 90), -80, 90, 160, 4, '#5f3427', 0.6, 5, 0.36); s.paint((c) => { c.beginPath(); c.rect(X(-56, 86), -78, 86, 156); c.clip(); c.scale(0.5, 0.5); c.fillStyle = c.createPattern(roofTex('tile', '#74463a'), 'repeat'); c.fillRect(-300, -300, 600, 600); });
    for (let i = 0; i < 12; i++) s.box(X(24, 18), -82 + i * 13.7, 18, 12.6, 1.4, mix('#94503d', '#b56a50', r()), 0.96, 2, 0.34); s.box(X(41, 9), -50, 9, 100, 1, '#060606', 0.2, 1, 0.1); s.paint((c) => { const g = c.createLinearGradient(side ? -38 : 38, 0, side ? -60 : 60, 0); g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(X(38, 22), -48, 22, 96); }); for (const y of [-58, 48]) { s.box(X(20, 26), y, 26, 10, 1.4, '#cbb79a', 1, 2, 0.34); } stripes(s, X(26, 13), -46, 13, 92, 8);
  }, { rough: 0.06, wear: 0.35 }));
  await lit('signal', () => sculpt(44, 56, 3, (s) => { s.box(-7, 8, 14, 14, 2, '#6d675a', 0.3, 2, 0.24); s.box(-2.6, -6, 5.2, 24, 1, '#a59f8e', 0.6, 1.4, 0.3); s.box(-17, -22, 34, 18, 4, '#1e2126', 0.86, 3, 0.4); stripes(s, -16, -6, 32, 4, 4); for (const x of [-8.4, 8.4]) s.disc(x, -13, 6, '#4a1711', 0.7, 1.6, -0.2); }, { wear: 0.5 }));

  await lit('gong', () => bakeStruct(2, 1, 52, (s, W, D, H) => { for (const x of [10, W - 18]) { s.box(x, D - H - 6, 8, H, 1.4, '#7d3b26', 0.6, 2, 0.34); s.box(x - 5, D - 12, 18, 11, 2, '#7f7d68', 0.4, 2, 0.24); stripes(s, x, D - 26, 8, 12, 4); } s.box(0, D - H - 14, W, 10, 2, '#8f452c', 0.84, 2.4, 0.36); s.box(-4, D - H - 17, W + 8, 5, 2, '#b3603c', 0.94, 1.4, 0.3);
    s.paint((c) => { c.strokeStyle = '#c9b98a'; c.lineWidth = 1.6; for (const x of [48, 80]) { c.beginPath(); c.moveTo(x, D - H - 5); c.lineTo(x + (x < 60 ? 3 : -3), D - H + 6); c.stroke(); } }); const y = D - 27; s.disc(64, y, 24, '#a8752a', 0.7, 4, 0.36).disc(64, y, 18, '#d09a3e', 0.62, 2.4, -0.1).disc(64, y, 8, '#e6bb62', 0.9, 3, 0.36); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.disc(64 + Math.cos(a) * 13, y + Math.sin(a) * 13, 1.4, '#7a5118', 0.6, 0.6, 0.1); } }, { wear: 0.5, gloss: 0.9 }));
  await lit('lighthouse', () => bakeStruct(2, 2, 104, (s, W, D, H) => { const x = 64, yb = 96, yt = 64 - H + 20, rb = 46, rt = 27, at = (k) => [lerp(yb, yt, k), lerp(rb, rt, k)]; s.disc(x, 70, 60, '#5d6a72', 0.2, 3, 0.2); s.disc(x, 66, 58, '#7b8890', 0.3, 4, 0.24);
    const p = (c) => { c.beginPath(); c.moveTo(x - rt, yt); c.lineTo(x - rb, yb); c.quadraticCurveTo(x, yb + 30, x + rb, yb); c.lineTo(x + rt, yt); c.closePath(); }; texFill(s, p, roofTex('conc', '#e9e4d6'), 0.5); s.paint((c) => { p(c); c.clip(); c.fillStyle = '#c4402e'; for (const [a, b] of [[0.22, 0.46], [0.7, 0.94]]) { const [y0, r0] = at(a), [y1, r1] = at(b); c.beginPath(); c.moveTo(x - r0 - 2, y0); c.quadraticCurveTo(x, y0 + 26, x + r0 + 2, y0); c.lineTo(x + r1 + 2, y1); c.quadraticCurveTo(x, y1 + 20, x - r1 - 2, y1); c.fill(); } }); toneGrad(s, p, x - rb, 0, x + rb, 0, 'rgba(255,255,255,0.14)', 'rgba(4,8,30,0.66)');
    doorAt(s, x - 8, yb - 10, 16, 24, '#33505e'); windowAt(s, x - 5, yt + 46, 10, 12, true); s.disc(x, yt, rt + 9, '#3a444c', 0.8, 2.4, 0.3); s.disc(x, yt, rt + 5, '#68757e', 0.84, 1.6, 0.2); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; s.disc(x + Math.cos(a) * (rt + 7), yt + Math.sin(a) * (rt + 7), 1.6, '#d5dce0', 0.96, 0.8, 0.2); } s.disc(x, yt, 19, '#ffeeb0', 0.9, 2, 0.16); s.dome(x, yt - 5, 16, '#a5301f', 0.8, 1); s.disc(x, yt - 7, 3, '#e6d9b0', 1, 1, 0.3); }, { rough: 0.04, wear: 0.3 }));

  // ---------- glass ----------
  for (const [name, a] of [['glass_h', 0], ['glass_v', 1]]) for (const broken of [0, 1]) await flat(name + (broken ? '_broken' : ''), 72, 96, 2, (g) => { // origin of the tile at 4, 28; the pane is 24 high
    g.translate(4, 28); const r = mulberry32(31 + a), iron = (x, y, w, h) => { g.fillStyle = '#1f3a34'; g.fillRect(x, y, w, h); g.fillStyle = '#7fb3a3'; g.fillRect(x, y, w, Math.min(h, 1.6)); g.fillStyle = '#4b7f70'; g.fillRect(x + 0.8, y + 1.6, Math.max(0, w - 1.6), Math.max(0, h - 2.6)); };
    const x0 = a ? 20 : 0, x1 = a ? 44 : 64, y0 = a ? 0 : 20, y1 = a ? 64 : 44, H = 24; g.fillStyle = 'rgba(8,20,20,0.24)'; g.fillRect(x0 + 6, y0 + 4, x1 - x0 + 4, y1 - y0 + 6);
    if (broken) { iron(x0, y1 - 6, x1 - x0, 6); iron(x0, y0, x1 - x0, 4); if (a) { iron(x0, y0, 4, 64); iron(x1 - 4, y0, 4, 64); } for (let i = 0; i < 24; i++) { const x = x0 - 6 + r() * (x1 - x0 + 12), y = y0 - 4 + r() * (y1 - y0 + 10), q = 2 + r() * 5; g.fillStyle = `rgba(${200 + r() * 55},245,240,${0.4 + r() * 0.4})`; g.beginPath(); g.moveTo(x - q, y); g.lineTo(x + q * 0.4, y - q); g.lineTo(x + q, y + q * 0.6); g.fill(); } return; }
    const pane = (x, y, w, h, k) => { const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, `rgba(222,255,250,${0.5 * k})`); q.addColorStop(0.5, `rgba(120,205,200,${0.32 * k})`); q.addColorStop(1, `rgba(60,140,150,${0.42 * k})`); g.fillStyle = q; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = `rgba(255,255,255,${0.4 * k})`; for (const o of [0.15, 0.6]) { g.beginPath(); g.moveTo(x + w * o, y + h); g.lineTo(x + w * o + h * 0.7, y); g.lineTo(x + w * o + h * 0.7 + 7, y); g.lineTo(x + w * o + 7, y + h); g.fill(); } g.restore(); };
    pane(x0, y1 - H, x1 - x0, H, 1.1); pane(x0, y0 - H, x1 - x0, y1 - y0, 0.95); iron(x0, y0 - H, x1 - x0, 4); iron(x0, y1 - H - 2, x1 - x0, 4); iron(x0, y1 - 4, x1 - x0, 4); for (const x of a ? [x0, x1 - 4] : [x0, 30, x1 - 4]) iron(x, y0 - H, 4, y1 - y0 + H); if (a) iron(x0, 32 - H, x1 - x0, 3); });
  await lit('pipe', () => bakeStruct(1, 1, 26, (s, W, D, H) => { s.box(6, D - 16, 52, 14, 3, '#5a5f58', 0.3, 2, 0.24); stripes(s, 8, D - 9, 48, 6, 5); for (const x of [14, 38]) { s.tube(x + 6, -4, D - 14, 7, x < 20 ? '#a8623a' : '#8f9a94', 0.7, 'y', { r: 3 }); s.box(x - 4, 6, 20, 6, 1, '#4b514c', 0.8, 1.4, 0.3).box(x - 4, 30, 20, 6, 1, '#4b514c', 0.8, 1.4, 0.3); } s.disc(32, 18, 17, '#c4402e', 0.96, 2.4, 0.4).disc(32, 18, 11.6, '#3a3f3b', 0.7, 1.6, -0.16); for (let i = 0; i < 3; i++) turn(s, 32, 18, i * TAU / 6, () => s.box(-14, -1.8, 28, 3.6, 1, '#d4543c', 0.98, 1, 0.3)); s.disc(32, 18, 4.4, '#e6c45a', 1, 1.6, 0.3); }, { wear: 0.7, gloss: 0.5 }));
  if (want('pics') || want('fountain')) { const c = bakeStruct(2, 2, 20, (s, W, D, H) => { const y = 64 - 12; s.disc(64, 70, 61, '#8d8875', 0.3, 3, 0.24); s.disc(64, y, 60, '#d4cdb6', 0.6, 5, 0.34); s.disc(64, y, 49, '#5fb4b4', 0.3, 3, -0.2); s.paint((c) => { for (let i = 0; i < 5; i++) { c.strokeStyle = `rgba(230,255,250,${0.5 - i * 0.07})`; c.lineWidth = 1.6; c.beginPath(); c.arc(64, y, 20 + i * 6, i, i + 4.4); c.stroke(); } }); s.disc(64, y - 4, 19, '#c6bfa8', 0.76, 4, 0.36).disc(64, y - 4, 13, '#79c6c2', 0.6, 2, -0.1); s.dome(64, y - 10, 7, '#e8e1ca', 0.8, 1); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; s.groove([[64 + Math.cos(a) * 50, y + Math.sin(a) * 50], [64 + Math.cos(a) * 59, y + Math.sin(a) * 59]], 1, 0.2, 0.25); } }, { rough: 0.05, gloss: 0.4 });
    for (let v = 0; v < 1; v++) meta.structs[`fountain_2x2_${v}`] = { ...(await both(`art/structs/fountain_2x2_${v}`, c)), shadow: 30, round: true }; }
  STRUCTS.fountain = { shadow: 30, round: true };

  // ---------- the ground ----------
  const bed = (g, tex, x, y, w, h, soft) => { const c = makeCanvas(w + soft * 2, h + soft * 2), k = c.getContext('2d'); k.filter = `blur(${soft / 2.4}px)`; k.fillStyle = '#fff'; k.fillRect(soft, soft, w, h); k.filter = 'none'; k.globalCompositeOperation = 'source-in'; k.scale(0.5, 0.5); k.fillStyle = k.createPattern(tex, 'repeat'); k.fillRect(0, 0, c.width * 2, c.height * 2); g.drawImage(c, x - soft, y - soft); };
  const rails = (g, y, x0, x1) => { // a track in the middle of a lane two tiles wide
    const N = tileFbm(256, 32, 4, 31, 0.6), W = x1 - x0, c = makeCanvas(256, 104), k = c.getContext('2d'), im = k.createImageData(256, 104), D = im.data; for (let v = 0; v < 104; v++) for (let u = 0; u < 256; u++) { const i = (v * 256 + u) * 4, n = N[v * 256 + u], l = (N[((v - 1) & 255) * 256 + ((u - 1) & 255)] - n) * -3, q = Math.abs(v / 104 - 0.5) * 2 + (N[((v * 3) & 255) * 256 + ((u * 3) & 255)] - 0.5) * 0.4, b = 0.7 + l + n * 0.4; D[i] = 104 * b; D[i + 1] = 92 * b; D[i + 2] = 82 * b; D[i + 3] = 240 * clamp((0.98 - q) * 6, 0, 1); } k.putImageData(im, 0, 0);
    for (let x = x0; x < x1; x += 256) g.drawImage(c, 0, 0, Math.min(256, x1 - x), 104, x, y - 52, Math.min(256, x1 - x), 104); const r = mulberry32(3); for (let x = x0 + 2; x < x1; x += 21) { const h = 76, a = y - 38 + (r() - 0.5) * 2; g.fillStyle = 'rgba(6,8,16,0.42)'; g.fillRect(x + 2, a + 2.4, 12, h); g.fillStyle = ['#5d4732', '#54402d', '#68503a', '#4d3a29'][(r() * 4) | 0]; g.fillRect(x, a, 12, h); g.fillStyle = 'rgba(255,236,200,0.2)'; g.fillRect(x, a, 12, 1.4); g.fillRect(x, a, 1.4, h); }
    for (const q of [-25, 25]) { g.fillStyle = 'rgba(4,6,14,0.5)'; g.fillRect(x0, y + q - 1, W, 7); g.fillStyle = '#4b4540'; g.fillRect(x0, y + q - 3, W, 6); g.fillStyle = '#94897c'; g.fillRect(x0, y + q - 2.4, W, 3.2); g.fillStyle = 'rgba(240,230,210,0.8)'; g.fillRect(x0, y + q - 2, W, 1); } };
  const pad = (g, [x, y, w, h]) => { const X = x * TILE, Y = y * TILE, W = w * TILE, H = h * TILE; g.fillStyle = 'rgba(10,10,14,0.28)'; g.fillRect(X, Y, W, H); g.save(); g.beginPath(); g.rect(X, Y, W, H); g.rect(X + 9, Y + 9, W - 18, H - 18); g.clip('evenodd'); g.fillStyle = 'rgba(232,169,28,0.86)'; g.fillRect(X, Y, W, H); g.fillStyle = 'rgba(20,18,14,0.86)'; for (let k = -H; k < W; k += 22) { g.beginPath(); g.moveTo(X + k, Y + H); g.lineTo(X + k + 11, Y + H); g.lineTo(X + k + 11 + H, Y); g.lineTo(X + k + H, Y); g.fill(); } g.restore(); g.strokeStyle = 'rgba(232,169,28,0.6)'; g.lineWidth = 5; g.beginPath(); g.moveTo(X + 34, Y + 34); g.lineTo(X + W - 34, Y + H - 34); g.moveTo(X + W - 34, Y + 34); g.lineTo(X + 34, Y + H - 34); g.stroke(); };
  const P = 1024;
  for (const id of ['dunes', 'frost', 'foundry', 'monsoon', 'switchyard', 'breakwater', 'glasshouse']) {
    if (!want('ground') && !want(id)) continue;
    const m = await (await fetch('/maps/' + id + '.json')).json(), start = Uint8Array.from(m.tiles.join(''), (c) => c.charCodeAt(0) - 48), zones = [];
    m.features.forEach((f, n) => { if (['lava', 'sluice', 'ice'].includes(f.type)) f.zones.forEach((z, k) => zones.push({ kind: f.type, n, k, z })); });
    const set = (t, z, v) => { for (let y = z[1]; y < z[1] + z[3]; y++) for (let x = z[0]; x < z[0] + z[2]; x++) t[y * m.w + x] = v; };
    const taken = start.map((t) => (t > 8 ? T_WALL : t)); for (const q of zones) set(taken, q.z, T_WATER); // the same for both paintings, so that stones and grass stay where they are
    for (const f of m.features) { if (f.box) set(taken, f.box, T_WALL); if (f.type === 'train') for (const z of f.zones) set(taken, z, T_WATER); if (f.type === 'crane') for (const z of f.zones) set(taken, z, T_WATER); }
    const theme = THEMES[m.theme], props = new Set(m.props.map((p) => p.ty * m.w + p.tx));
    const paint = (full) => {
      const t = start.map((v) => (v > 8 ? 0 : v)); for (const q of zones) set(t, q.z, q.kind === 'ice' ? (full ? T_WATER : T_ICE) : !full ? 0 : q.kind === 'lava' ? T_LAVA : T_WATER);
      const boostDir = new Float32Array(m.w * m.h); for (const [i, a] of m.boosts) boostDir[i] = a;
      const plain = theme.scatter, th = { ...theme, scatter(g, rng, open, k, q) { plain.call(theme, g, rng, open, k, q); for (const f of m.features) { if (f.type === 'train') for (const z of f.zones) rails(g, (z[1] + z[3] / 2) * TILE, 0, m.w * TILE); if (f.type === 'crane') for (const z of f.zones) pad(g, z); } for (const q of zones) { const [x, y, w, h] = q.z.map((v) => v * TILE); if (q.kind === 'lava') bed(g, getGroundTex('cobble', ['#2b2422', '#40352f', '#6a220c']), x, y, w, h, 8); if (q.kind === 'sluice') bed(g, getGroundTex('mud', ['#40331f', '#5e4c33', '#24332f']), x - 8, y - 8, w + 16, h + 16, 22); } } };
      const w = Object.assign(Object.create(World.prototype), { map: m, def: { id: m.id }, theme: th, w: m.w, h: m.h, pxW: m.w * TILE, pxH: m.h * TILE, tiles: t, structs: m.structs, boostDir });
      w.randomOpenPoint = (rng) => { for (let k = 0; k < 200; k++) { const x = 1 + Math.floor(rng() * (m.w - 2)), y = 1 + Math.floor(rng() * (m.h - 2)), i = y * m.w + x, v = taken[i]; if (v !== T_WALL && v !== T_BRICK && v !== T_WATER && v !== T_LAVA && v !== T_TELE && !props.has(i)) return { x: x * TILE + 32, y: y * TILE + 32 }; } return { x: w.pxW / 2, y: w.pxH / 2 }; };
      w.tileAtPos = (x, y) => { const a = Math.floor(x / TILE), b = Math.floor(y / TILE); return a < 0 || b < 0 || a >= m.w || b >= m.h ? T_WALL : taken[b * m.w + a]; };
      const r = bakeGround({ world: w }, 1.5, 6e7);
      if (!full && zones.some((q) => q.kind === 'lava')) { const u = t.slice(); for (const q of zones) set(u, q.z, T_LAVA); hazardRims(r.ctx, Object.assign(Object.create(World.prototype), { w: m.w, h: m.h, tiles: u })); }
      return r;
    };
    const r = paint(false), c = r.canvas, nx = Math.ceil(c.width / P), ny = Math.ceil(c.height / P), M = (meta.ground[id] = { px_per_unit: r.R, piece: P, nx, ny, w: c.width, h: c.height });
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const w = Math.min(P, c.width - x * P), h = Math.min(P, c.height - y * P), t = makeCanvas(w, h); t.getContext('2d').drawImage(c, -x * P, -y * P); await save(`art/ground/${id}_${x}_${y}.webp`, await canvasBlob(t, 'image/webp', 0.9)); }
    for (const [k, n] of [['waterMask', 'water'], ['lavaMask', 'lava']]) if (r[k] && r[k].width > 1) { await save(`art/ground/${id}_${n}.png`, await canvasBlob(r[k])); M[k] = [r[k].width, r[k].height]; }
    if (zones.length) {
      const f = paint(true); M.zones = {};
      for (const q of zones) {
        const E = q.kind === 'lava' ? 40 : 88, x0 = Math.max(0, q.z[0] * TILE - E), y0 = Math.max(0, q.z[1] * TILE - E), x1 = Math.min(m.w * TILE, (q.z[0] + q.z[2]) * TILE + E), y1 = Math.min(m.h * TILE, (q.z[1] + q.z[3]) * TILE + E), R = r.R, name = `${id}_z${q.n}_${q.k}`;
        const t = makeCanvas((x1 - x0) * R, (y1 - y0) * R), g = t.getContext('2d'); g.drawImage(f.canvas, -x0 * R, -y0 * R); g.globalCompositeOperation = 'destination-in'; const s = makeCanvas(t.width, t.height), k = s.getContext('2d'); k.filter = `blur(${10 * R}px)`; k.fillRect(22 * R, 22 * R, t.width - 44 * R, t.height - 44 * R); g.drawImage(s, 0, 0); await save(`art/ground/${name}.webp`, await canvasBlob(t, 'image/webp', 0.9));
        const fm = q.kind === 'lava' ? f.lavaMask : f.waterMask, bm = q.kind === 'lava' ? r.lavaMask : r.waterMask, a = makeCanvas((x1 - x0) / 4, (y1 - y0) / 4), e = a.getContext('2d'); e.drawImage(fm, -x0 / 4, -y0 / 4); if (bm && bm.width > 1) { const F = e.getImageData(0, 0, a.width, a.height), B = bm.getContext('2d').getImageData(x0 / 4, y0 / 4, a.width, a.height).data; for (let i = 3; i < B.length; i += 4) F.data[i] = Math.max(0, F.data[i] - B[i]); e.putImageData(F, 0, 0); }
        await save(`art/ground/${name}_m.png`, await canvasBlob(a)); M.zones[`${q.n}_${q.k}`] = [x0, y0, x1 - x0, y1 - y0];
      }
      f.canvas.width = 1;
    }
    c.width = 1; document.title = id;
  }
  await fetch('/meta', { method: 'POST', body: JSON.stringify(meta) });
  document.title = 'done';
})().catch((e) => { document.title = 'failed: ' + e.message; console.error(e); });
