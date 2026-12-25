// Pictures of the battlefield events, drawn with the web version's own kit (Sculpt, roofTex, bakeStruct), so they match the rest.
// Runs inside the page that tools/export_events.py serves. Everything is original.
(async () => {
  const save = (name, blob) => fetch('/save/' + name, { method: 'POST', body: blob }).then((r) => { if (!r.ok) throw new Error(name); });
  const canvasBlob = (c, type = 'image/png', q) => new Promise((ok) => c.toBlob(ok, type, q));
  const img = (w, h, f) => { const c = makeCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h); f(im.data, w * h); g.putImageData(im, 0, 0); return c; };
  const albedo = (s) => img(s.pw, s.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4, a = s.C[j + 3] ? s.ao[i] || 1 : 0; D[j] = s.C[j] * a; D[j + 1] = s.C[j + 1] * a; D[j + 2] = s.C[j + 2] * a; D[j + 3] = s.C[j + 3]; } });
  const normal = (s) => img(s.pw, s.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4; D[j] = 127.5 + s.nx[i] * 127.5; D[j + 1] = 127.5 - s.ny[i] * 127.5; D[j + 2] = 127.5 + (s.nz[i] || 1) * 127.5; D[j + 3] = 255; } });
  const meta = {};
  const lit = async (name, c) => { await save(`art/events/${name}.png`, await canvasBlob(albedo(c.sculpt))); await save(`art/events/${name}_n.png`, await canvasBlob(normal(c.sculpt))); meta[name] = { w: c.uw, h: c.uh, px: c.width, ...(c.ox !== undefined ? { ox: c.ox, oy: c.oy } : {}) }; };

  // ---------- old fuel truck, lying across the lane or along it ----------
  const RED = '#a83f2c', CREAM = '#cbbd97', DARK = '#26262a';
  const rust = (s, list) => s.paint((c) => { for (const [x, y, r] of list) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(92,52,26,0.75)'); g.addColorStop(1, 'rgba(92,52,26,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); } });
  const stripes = (s, x, y, w, h) => s.paint((c) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#e8b52e'; c.fillRect(x, y, w, h); c.fillStyle = '#231f18'; for (let k = -h; k < w + h; k += 9) { c.beginPath(); c.moveTo(x + k, y + h); c.lineTo(x + k + 4.5, y + h); c.lineTo(x + k + 4.5 + h, y); c.lineTo(x + k + h, y); c.fill(); } c.restore(); });
  await lit('truck_h', bakeStruct(3, 1, 26, (s, W, D, H) => {
    for (const x of [24, 45, 66, 160]) s.disc(x, D - 8, 9, '#1c1b1b', 0.42, 1.8, 0.26).disc(x, D - 8, 3.6, '#8a857a', 0.5, 0.8, 0.2);
    s.box(6, 22, W - 14, D - 35, 1, DARK, 0.4, 1, 0.24); s.box(6, D - 21, W - 14, 8, 1, shade(DARK, 0.14), 0.46, 1, 0.24);
    // tank
    s.tube(8, 10, 122, 25, RED, 0.9, 'x', { r: 12, drop: 0.5 }); s.paint((c) => { c.fillStyle = CREAM; c.fillRect(9, 5, 120, 9); });
    for (const x of [30, 68, 106]) s.box(x, -16, 4.5, 51, 1, '#6d2b1f', 0.92, 1, 0.16);
    for (const x of [50, 88]) { s.disc(x, -5, 7.4, '#8f8b80', 0.98, 1.6, 0.24); s.disc(x, -5, 4, '#6d695f', 1, 1, 0.16); }
    s.box(12, 24, 12, 8, 1, CREAM, 0.7, 0.8, 0.16); stripes(s, 78, 24, 24, 8);
    s.paint((c) => { c.fillStyle = '#c4472e'; c.beginPath(); c.moveTo(18, 25); c.quadraticCurveTo(23, 30, 18, 31); c.quadraticCurveTo(13, 30, 18, 25); c.fill(); });
    // cab
    s.box(134, -14, 46, 52, 5, CREAM, 0.86, 4, 0.4); s.box(139, -9, 26, 26, 3, '#ded2ae', 0.94, 1.6, 0.18); s.box(167, -8, 9, 32, 2, '#26343c', 0.7, 1, 0.16);
    s.paint((c) => { c.fillStyle = 'rgba(190,220,235,0.45)'; c.beginPath(); c.moveTo(168, 2); c.lineTo(175, -6); c.lineTo(175, 2); c.lineTo(168, 12); c.fill(); });
    s.box(140, 24, 22, 10, 1.4, '#26343c', 0.6, 0.8, 0.14); s.box(180, -8, 6, 40, 1.6, '#77736a', 0.55, 1.2, 0.24); for (const y of [-4, 25]) s.disc(184, y, 3, '#ffe9a8', 0.7, 0.8, 0.16);
    rust(s, [[20, 20, 16], [60, 24, 12], [112, -8, 14], [120, 26, 13], [150, 30, 12], [172, -8, 10]]);
  }, { wear: 0.7, dirt: 0.3, gloss: 0.35 }));
  await lit('truck_v', bakeStruct(1, 3, 26, (s, W, D, H) => {
    for (const y of [16, 38, 60, 150]) for (const x of [7, W - 7]) s.box(x - 5, y - 9, 10, 20, 3, '#1c1b1b', 0.42, 1.6, 0.26);
    s.box(9, -18, W - 18, D + 10, 1, DARK, 0.4, 1, 0.24);
    s.tube(32, -22, 128, 24, RED, 0.9, 'y', { r: 11, drop: 0.5 }); s.paint((c) => { c.fillStyle = CREAM; c.fillRect(28, -21, 8, 126); });
    for (const y of [-2, 38, 78]) s.box(7, y, 50, 4.5, 1, '#6d2b1f', 0.92, 1, 0.16);
    for (const y of [18, 58]) { s.disc(32, y, 7.4, '#8f8b80', 0.98, 1.6, 0.24); s.disc(32, y, 4, '#6d695f', 1, 1, 0.16); }
    s.box(8, 106, 48, 46, 5, CREAM, 0.86, 4, 0.4); s.box(14, 111, 36, 27, 3, '#ded2ae', 0.94, 1.6, 0.18);
    // the front looks at the viewer
    s.box(9, 152, 46, 33, 2, shade(CREAM, -0.2), 0.6, 1.2, 0.2); s.box(13, 154, 38, 12, 1.6, '#26343c', 0.5, 0.8, 0.14);
    s.paint((c) => { c.fillStyle = 'rgba(190,220,235,0.4)'; c.beginPath(); c.moveTo(16, 165); c.lineTo(26, 155); c.lineTo(33, 155); c.lineTo(22, 165); c.fill(); });
    s.box(19, 170, 26, 9, 1, '#3a3833', 0.5, 0.6, 0.14); for (let x = 21; x < 44; x += 4) s.groove([[x, 171], [x, 178]], 0.8, 0.2, 0.3); for (const x of [14, 50]) s.disc(x, 174, 3, '#ffe9a8', 0.7, 0.8, 0.16);
    s.box(7, 182, 50, 6, 1.6, '#77736a', 0.7, 1.4, 0.24); stripes(s, 24, 183, 16, 4);
    rust(s, [[14, 6, 16], [50, 50, 14], [16, 92, 13], [48, 118, 12], [20, 160, 10]]);
  }, { wear: 0.7, dirt: 0.3, gloss: 0.35 }));

  // ---------- log pile and one rolling log ----------
  const bark = (r) => mix('#5f4227', '#8f683c', r);
  await lit('logs', bakeStruct(1, 5, 18, (s, W, D) => {
    const rng = mulberry32(31);
    s.box(0, 6, 5, D - 12, 1, '#4b3a26', 0.3, 1, 0.2).box(W - 5, 6, 5, D - 12, 1, '#4b3a26', 0.3, 1, 0.2);
    const layer = (xs, z, lift, ends) => { for (const x of xs) for (const [y0, l] of [[2, D / 2 - 5], [D / 2 + 1, D / 2 - 6]]) { const j = rng() * 7 - 3, col = bark(rng()); s.tube(x, y0 - lift + j, l, 8.6, col, z, 'y', { r: 4 }); for (let i = 0; i < 9; i++) { const gx = x - 6 + rng() * 12, gy = y0 - lift + j + 6 + rng() * (l - 40); s.groove([[gx, gy], [gx + rng() * 2 - 1, gy + 12 + rng() * 22]], 0.8, 0.12, 0.28); } if (y0 > 9 || ends) { const ey = y0 - lift + j + l - 4; s.disc(x, ey, 7.8, '#c79c66', z + 0.02, 1.2, 0.16); s.paint((c) => { c.strokeStyle = 'rgba(96,60,28,0.6)'; c.lineWidth = 0.9; for (const r of [2, 4.4, 6.4]) { c.beginPath(); c.arc(x, ey, r, 0, TAU); c.stroke(); } }); } } };
    layer([11, 32, 53], 0.55, 0, true); layer([21, 43], 0.78, 12, true); layer([32], 0.98, 22, true);
    for (const y of [40, D / 2 - 2, D - 46]) { s.box(-1, y - 16, 4, 26, 1, '#7c6142', 0.9, 1, 0.24).box(W - 3, y - 16, 4, 26, 1, '#7c6142', 0.9, 1, 0.24); s.paint((c) => { c.strokeStyle = 'rgba(214,190,140,0.85)'; c.lineWidth = 2; c.beginPath(); c.moveTo(1, y); c.quadraticCurveTo(32, y - 34, W - 1, y); c.stroke(); }); }
  }, { rough: 0.08, wear: 0.4 }));
  for (let f = 0; f < 4; f++) { const c = sculptStatic(30, 72, 3, (s) => { const rng = mulberry32(77); s.tube(0, -33, 64, 10, bark(0.45), 0.9, 'y', { r: 4, drop: 0.5 }); for (let i = 0; i < 46; i++) { const a = ((rng() + f / 4) % 1) * TAU, y = -32 + rng() * 46, l = 6 + rng() * 14; if (Math.cos(a) < 0.1) continue; const x = Math.sin(a) * 9.4; s.groove([[x, y], [x, y + l]], 0.9, 0.14, 0.34); } const k = (0.2 + f / 4) * TAU; if (Math.cos(k) > 0.2) s.disc(Math.sin(k) * 9, -8, 2.6, '#7a5530', 0.95, 1, 0.2); s.disc(0, 31, 9, '#c79c66', 0.9, 1.4, 0.2); s.paint((g) => { g.strokeStyle = 'rgba(96,60,28,0.6)'; g.lineWidth = 0.9; for (const r of [2.4, 5, 7.4]) { g.beginPath(); g.arc(0, 31, r, 0, TAU); g.stroke(); } }); }, { rough: 0.07, wear: 0.3 }); c.uw = 30; c.uh = 72; await lit('log_' + f, c); }

  // ---------- church without its tower, the tower alone, and the rubble ----------
  const stoneFront = (s, x0, y0, x1, y1) => { const p = quad(x0, y0, x1, y0, x1, y1, x0, y1); texFill(s, p, roofTex('stone', '#d8ccb0'), 0.6); toneGrad(s, p, x0, 0, x1, 0, 'rgba(255,240,210,0.05)', 'rgba(10,4,26,0.36)'); };
  await lit('church_broken', bakeStruct(2, 3, 40, (s, W, D, H) => {
    frontWall(s, W, D, H, roofTex('stone', '#cfc3a8'));
    const e = 5, yT = -H - e, yB = D - H + 2, xm = W / 2, tex = roofTex('tile', '#4c5a66'), L = quad(-e, yT, xm, yT, xm, yB, -e, yB), R = quad(xm, yT, W + e, yT, W + e, yB, xm, yB);
    texFill(s, L, tex, 0.7); texFill(s, R, tex, 0.7); tone(s, L, 'rgba(255,238,205,0.2)'); tone(s, R, 'rgba(14,6,34,0.36)'); s.tube(xm, yT, yB - yT, 2.6, '#39434c', 0.95, 'y', { r: 1 });
    // torn hole where the tower stood, with a stump
    const x0 = xm - 24, x1 = xm + 24, top = D - H - 26, edge = [[x0, D - 14], [x0 - 3, D - 40], [x0 + 3, top + 18], [x0 + 9, top + 5], [xm - 5, top + 9], [xm + 6, top - 2], [x1 - 7, top + 7], [x1 + 2, top + 20], [x1 - 1, D - 38], [x1, D - 14]];
    s.poly(edge, '#120e0d', 0.3, 1.4, 0.1); s.paint((c) => { c.strokeStyle = '#6b5136'; c.lineWidth = 3; for (const [a, b, q, r] of [[x0 + 2, top + 22, xm + 2, D - 48], [x1 - 2, top + 16, xm - 6, D - 44], [xm - 14, top + 14, xm - 10, D - 40]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(q, r); c.stroke(); } });
    const jag = [[x0 + 3, D], [x0 + 3, D - 27], [x0 + 9, D - 33], [x0 + 13, D - 24], [xm - 6, D - 29], [xm + 1, D - 20], [xm + 9, D - 26], [x1 - 9, D - 36], [x1 - 3, D - 28], [x1 - 3, D]], p = (c) => { c.beginPath(); jag.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); };
    texFill(s, p, roofTex('stone', '#d8ccb0'), 0.6); toneGrad(s, p, x0, 0, x1, 0, 'rgba(255,240,210,0.05)', 'rgba(10,4,26,0.36)'); s.box(xm - 8, D - 18, 16, 18, 1, '#17110c', 0.3, 0.8, 0.1);
  }));
  { const c = sculptStatic(64, 108, 2, (s) => { // base in the middle of the lower edge: 0, 54
    s.a.translate(0, 0); const W = 42, x0 = -21, x1 = 21, B = 54, y0 = -2; stoneFront(s, x0, y0, x1, B); doorAt(s, -8, B - 24, 16, 24, '#5a3a22');
    s.paint((g) => { g.fillStyle = '#211a14'; g.beginPath(); g.arc(0, y0 + 14, 7, Math.PI, 0); g.lineTo(7, y0 + 25); g.lineTo(-7, y0 + 25); g.fill(); g.fillStyle = '#caa24a'; g.beginPath(); g.arc(0, y0 + 19, 4, Math.PI, 0); g.lineTo(5, y0 + 23); g.lineTo(-5, y0 + 23); g.fill(); });
    const ty = y0 - 36, cx = 0, cy = ty + 8; for (const [a, col] of [[[x0 - 3, ty + 38, x0 - 3, ty - 4], '#8796a3'], [[x0 - 3, ty - 4, x1 + 3, ty - 4], '#aab7c2'], [[x1 + 3, ty - 4, x1 + 3, ty + 38], '#46525e'], [[x1 + 3, ty + 38, x0 - 3, ty + 38], '#33404c']]) s.plate(quad(a[0], a[1], a[2], a[3], cx, cy), col, 0.9, 0, 0, { line: 0.8 });
    s.box(-1.2, cy - 15, 2.4, 17, 0.6, '#d8b24c', 1, 0.6, 0.2).box(-5, cy - 11, 10, 2.4, 0.6, '#d8b24c', 1, 0.6, 0.2); }, { wear: 0.2 }); c.uw = 64; c.uh = 108; await lit('tower', c); }
  await lit('rubble', bakeStruct(2, 3, 16, (s, W, D, H) => {
    const rng = mulberry32(58), st = ['#d8ccb0', '#bfb394', '#a89d83', '#8f856e'];
    s.paint((c) => { c.save(); c.translate(W / 2, D / 2 - 6); c.scale(0.68, 1); const g = c.createRadialGradient(0, 0, 20, 0, 0, 112); g.addColorStop(0, 'rgba(120,108,84,0.95)'); g.addColorStop(0.7, 'rgba(120,108,84,0.75)'); g.addColorStop(1, 'rgba(120,108,84,0)'); c.fillStyle = g; c.fillRect(-118, -118, 236, 236); c.restore(); });
    const block = (x, y, w, h, a, col, z) => { const c = Math.cos(a), k = Math.sin(a), P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([p, q]) => [x + p * c - q * k, y + p * k + q * c]); s.poly(P.map(([p, q]) => [p, q + 6]), shade(col, -0.42), z - 0.12, 1, 0.2); s.poly(P, col, z, 2.4, 0.3); };
    for (let i = 0; i < 74; i++) { const y = -4 + (i / 74) * (D - 4), x = 6 + rng() * (W - 12), m = 1 - Math.abs(x / W - 0.5) * 1.2; block(x, y - 12 * m, 6 + rng() * 9, 5 + rng() * 6, rng() * 3, st[(rng() * 4) | 0], 0.4 + 0.4 * m * rng() + 0.1); if (i === 24) { s.poly([[26, 34], [84, 20], [96, 62], [36, 80]], '#4c5a66', 0.9, 2, 0.3); s.groove([[32, 46], [88, 32]], 1, 0.2).groove([[34, 60], [92, 46]], 1, 0.2); } if (i === 46) { s.poly([[40, 100], [58, 92], [100, 122], [84, 134]], '#6b5136', 0.86, 1.6, 0.3); s.poly([[18, 124], [24, 116], [66, 130], [62, 139]], '#7d6040', 0.88, 1.6, 0.3); } }
    s.box(70, 140, 3, 24, 0.8, '#d8b24c', 0.98, 0.8, 0.2).box(62, 146, 19, 3, 0.8, '#d8b24c', 0.98, 0.8, 0.2); s.disc(44, 158, 9, '#b8924a', 0.86, 3, 0.3); s.disc(44, 158, 4, '#5c4722', 0.6, 1, 0.1);
  }, { rough: 0.09, wear: 0.4 }));

  // ---------- supply plane and crate, as in the web version ----------
  { drawPlaneReady(); const c = planeSpr.render(0), m = { ...{ w: planeSpr.uw, h: planeSpr.uh, px: planeSpr.pw } }; void c; await save('art/events/plane.png', await canvasBlob(albedo(planeSpr))); await save('art/events/plane_n.png', await canvasBlob(normal(planeSpr))); meta.plane = m; }
  { const c = cacheSprite(); c.uw = 48; c.uh = 40; await lit('crate', c); }

  // ---------- the third bridge: finished and broken ----------
  const w = { theme: THEMES.steppe }, bw = 4.8, bh = 3, P = 24, R = 2, W = bw * TILE, H = bh * TILE;
  const deck = () => { const c = makeCanvas((W + P * 2) * R, (H + P * 2) * R), g = c.getContext('2d'); g.scale(R, R); g.translate(P, P); paintBridge(g, w, [0, 0, bw, bh]); return c; };
  await save('art/events/bridge.png', await canvasBlob(deck())); meta.bridge = { w: W + P * 2, h: H + P * 2, px: (W + P * 2) * R };
  { const c = deck(), g = c.getContext('2d'), rng = mulberry32(12); g.setTransform(R, 0, 0, R, P * R, P * R); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    for (let x = 0; x < W; x += 8) { const near = Math.min(x, W - 8 - x); if (near < 60) continue; if (near >= 100) g.fillRect(x - 0.5, -P, 9, H + P * 2); else { const n = 1 + ((rng() * 3) | 0); if (rng() < (near - 52) / 44) g.fillRect(x - 0.5, -P, 9, H + P * 2); else for (let k = 0; k < n; k++) g.fillRect(x - 0.5, -8 + rng() * H, 9, 20 + rng() * 60); } }
    g.globalCompositeOperation = 'source-over'; const post = (x, y) => { g.fillStyle = 'rgba(6,10,22,0.4)'; g.fillRect(x + 4, y + 4, 11, 13); g.fillStyle = '#6b4e30'; g.fillRect(x, y, 11, 13); g.fillStyle = '#a9804f'; g.fillRect(x, y, 11, 6); g.fillStyle = 'rgba(255,248,222,0.5)'; g.fillRect(x, y, 11, 1.4); };
    for (const x of [96, W / 2 - 5, W - 107]) for (const y of [10, H - 24]) post(x, y);
    await save('art/events/bridge_broken.png', await canvasBlob(c)); meta.bridge_broken = meta.bridge; }

  // ---------- ground of the map without the shadows of the silos: they can collapse ----------
  const game = createGame({ mapId: 'frontline', mode: 'front', bots: 15, size: 8, rule: 'zones', tickets: 300, scoreLimit: 30, timeLimit: 300, difficulty: 'normal', playerClass: 'striker', playerColor: '#3b7ff0', playerSkin: 'standard', playerName: 'You', armory: {}, quality: 'high' });
  const report = { changed: [] }, world = game.world, all = world.structs, PC = 1024;
  const A = bakeGround(game, 1.5, 6e7).canvas;
  world.bare = all.filter((s) => s.type === 'silo'); const B = bakeGround(game, 1.5, 6e7).canvas;
  const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
  const px = (src, x, y, W1, H1, own) => { const c = makeCanvas(W1, H1), g = c.getContext('2d', { willReadFrequently: true }); if (own) g.drawImage(src, 0, 0); else g.drawImage(src, -x * PC, -y * PC); return g.getImageData(0, 0, W1, H1).data; };
  const diff = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); s += d; if (d > m) m = d; } return [s / (a.length / 4) / 3, m / 3]; };
  let same = 0, count = 0;
  for (let y = 0; y < Math.ceil(A.height / PC); y++) for (let x = 0; x < Math.ceil(A.width / PC); x++) {
    const W1 = Math.min(PC, A.width - x * PC), H1 = Math.min(PC, A.height - y * PC), a = px(A, x, y, W1, H1), b = px(B, x, y, W1, H1), [, most] = diff(a, b);
    if (count < 6 || most > 3) { const old = px(await load(`/ground/frontline_${x}_${y}.webp`), 0, 0, W1, H1, true); same = Math.max(same, diff(a, old)[0]); count++; }
    if (most > 3) { const c = makeCanvas(W1, H1); c.getContext('2d').drawImage(B, -x * PC, -y * PC); await save(`art/ground/frontline_${x}_${y}.webp`, await canvasBlob(c, 'image/webp', 0.9)); report.changed.push([x, y, Math.round(most)]); }
  }
  report.mean_difference_to_the_old_ground = same; meta.bare = { frontline: ['silo'] }; meta.note = 'pictures of battlefield events, made by tools/export_events.py';
  await fetch('/meta', { method: 'POST', body: JSON.stringify(meta) });
  window.__done = report; document.title = 'done';
})().catch((e) => { window.__done = { error: String(e && e.stack || e) }; });
