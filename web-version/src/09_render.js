// ============================================================
//  Renderer: terrain, entities, lighting, weather
// ============================================================
const FONT_D = '"Black Ops One", Impact, "Arial Black", sans-serif';
const FONT_U = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif';
const Q_RANK = { low: 0, medium: 1, high: 2 };

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.w = 1; this.h = 1; this.scale = 1;
    this.zoom = 1;
    this.safe = { t: 0, r: 0, b: 0, l: 0 };
    this.ground = null; this.gctx = null; this.R = 1;
    this.light = null; this.lctx = null; this.lightRes = 0.5;
    this.game = null;
    this.view = { x0: 0, y0: 0, x1: 1, y1: 1 };
    this.ambient = [];
    this.hud = { pause: null, ability: null, score: null, taps: [] }; this.topY = 0; this.topW = 0; this.mmRect = { x: 13, y: 13, w: 116, h: 80 };
    this.minimap = null; this.mmVer = -1;
    this.time = 0;
    this.lightSprite = this.makeLightSprite();
    this.coneSprite = this.makeConeSprite();
    this.u = 1; this.fps = 60;
    this.flash = 0; this.boltT = 6;
    this.hpGhost = 1; this.q = 2;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.scale = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.zoom = clamp(Math.sqrt(w * h) / 760, 0.5, 1.55);
    if (w < h) this.zoom *= 0.92;
    this.u = clamp(Math.min(w, h) / 400, 0.85, 1.4);
    if (this.light) this.makeLightCanvas();
    this.fluidC = null; this.bloomC = null;
    this.ambient.length = 0;
  }

  makeLightSprite() {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) { const k = i / 10; g.addColorStop(k, `rgba(255,255,255,${Math.pow(1 - k, 1.7).toFixed(3)})`); }
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return c;
  }
  makeConeSprite() {
    const W = 256, H = 160, c = makeCanvas(W, H), x = c.getContext('2d'), im = x.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const dy = j - H / 2, r = Math.hypot(i, dy) / W, a = Math.abs(Math.atan2(dy, i + 6));
      const v = clamp(1 - r, 0, 1) * smoothstep(0.42, 0.12, a) * (0.4 + 0.6 * Math.min(1, i / 24));
      const o = (j * W + i) * 4; im.data[o] = 255; im.data[o + 1] = 244; im.data[o + 2] = 214; im.data[o + 3] = v * 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  makeLightCanvas() {
    this.lightRes = this.q === 0 ? 0.25 : this.q === 1 ? 0.35 : 0.5;
    this.light = makeCanvas(this.w * this.lightRes, this.h * this.lightRes);
    this.lctx = this.light.getContext('2d');
  }

  // ---------- per match preparation ----------
  setGame(game) {
    this.game = game;
    this.q = Q_RANK[effQuality()];
    const th = game.theme;
    this.wallSet = new WallSet(th, 'wall');
    this.brickSet = new WallSet(th, 'brick');
    this.cracks = this.cracks || makeCrackSprites();
    this.bushes = makeBushSprites(th);
    this.trees = makeTreeSprites(th);
    this.crate = makeCrateSprite(th);
    this.barrel = makeBarrelSprite(th);
    this.shield = this.shield || makeShieldSprite();
    this.scorch = this.makeScorch(th);
    this.treeShadow = this.treeShadow || this.makeBlob();
    this.vignette = this.makeVignette(th);
    this.structs = (game.world.structs || []).map((s) => { s.sprite = getStructSprite(s); return s; }).sort((a, b) => a.ty + a.h - b.ty - b.h);
    if (this.ground) { this.ground.width = this.ground.height = 1; }
    const area = game.world.pxW * game.world.pxH, big = area > 9e6;
    const baked = bakeGround(game, clamp(this.zoom * this.scale, 0.8, 1.5), [5e6, 9e6, big ? 12.5e6 : 9.5e6][this.q]);
    this.ground = baked.canvas; this.gctx = baked.ctx; this.R = baked.R; this.waterMask = baked.waterMask; this.lavaMask = baked.lavaMask;
    this.thumb = makeCanvas(game.world.w * 6, game.world.h * 6);
    const tg = this.thumb.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(this.ground, 0, 0, this.thumb.width, this.thumb.height);
    this.detail = this.detail || this.makeDetail();
    this.mmVer = -1; this.minimap = null;
    if (th.night) this.makeLightCanvas(); else { this.light = null; this.lctx = null; }
    this.ambient.length = 0; this.flash = 0; this.lastCam = null; this.hpGhost = 1;
    game.world.onTerrainChange = () => { this.mmVer = -1; };
    this.cooling = [];
  }
  makeBlob() { const c = makeCanvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 6, 32, 32, 32); g.addColorStop(0, 'rgba(8,6,24,0.5)'); g.addColorStop(0.62, 'rgba(8,6,24,0.34)'); g.addColorStop(1, 'rgba(8,6,24,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; }
  makeVignette(th) {
    const c = makeCanvas(160, 160), x = c.getContext('2d');
    if (th.sunTint) { x.fillStyle = th.sunTint; x.fillRect(0, 0, 160, 160); }
    const g = x.createRadialGradient(80, 80, 46, 80, 80, 116); g.addColorStop(0, 'rgba(8,5,16,0)'); g.addColorStop(0.55, 'rgba(8,5,16,0.12)'); g.addColorStop(1, 'rgba(8,5,16,0.5)');
    x.fillStyle = g; x.fillRect(0, 0, 160, 160);
    return c;
  }
  makeDetail() {
    ensureNoise();
    const S = 256, c = makeCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), n = tileFbm(S, 64, 3, 611, 0.8);
    for (let i = 0; i < S * S; i++) { const v = n[i] - 0.5; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v > 0 ? 255 : 0; im.data[i * 4 + 3] = Math.min(255, Math.abs(v) * 190); }
    x.putImageData(im, 0, 0); return c;
  }
  makeScorch(th) {
    ensureNoise();
    return [0, 1, 2].map((v) => {
      const S = 128, c = makeCanvas(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), [r, g, b] = th.scorch;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const dx = (i - 64) / 64, dy = (j - 64) / 64, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const ray = noiseAt(NOISE_B, a * 26 + v * 50, d * 9 + v * 33), n = noiseAt(NOISE_A, i * 1.6 + v * 60, j * 1.6);
        const k = clamp((0.95 - d) * 1.7 - (ray - 0.4) * 1.5 - (n - 0.5) * 0.6, 0, 1), o = (j * S + i) * 4;
        im.data[o] = r; im.data[o + 1] = g; im.data[o + 2] = b; im.data[o + 3] = k * k * 215;
      }
      x.putImageData(im, 0, 0); return c;
    });
  }

  stampDecals() {
    const g = this.gctx, game = this.game;
    if (!g || !FX.decals.length) return;
    const th = game.theme, w = game.world;
    for (const d of FX.decals) {
      const tile = w.tileAtPos(d.x, d.y);
      if (tile === T_WATER || tile === T_LAVA || tile === T_WALL) continue;
      if (d.type === 'track') {
        const ice = tile === T_ICE, [r, gg, b] = ice ? [255, 255, 255] : th.track, a = ice ? 0.12 : th.trackAlpha;
        g.save(); g.translate(d.x, d.y); g.rotate(d.a);
        g.fillStyle = `rgba(${r},${gg},${b},${a * 0.8})`; g.fillRect(-3.8, -d.w / 2, 7.6, d.w);
        g.fillStyle = `rgba(${r},${gg},${b},${a * 1.2})`; g.fillRect(-1.6, -d.w / 2, 1.7, d.w); g.fillRect(-3.8, -d.w / 2, 7.6, 1.1); g.fillRect(-3.8, d.w / 2 - 1.1, 7.6, 1.1);
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0.4, -d.w / 2, 1.2, d.w);
        g.restore();
      } else if (d.type === 'scorch') {
        const s = d.r * 3.1; g.save(); g.translate(d.x, d.y); g.rotate(Math.random() * TAU); g.globalAlpha = th.id === 'snow' ? 0.6 : 0.85; g.drawImage(pick(this.scorch), -s / 2, -s / 2, s, s); g.restore();
        if (d.r > 20) this.cooling.push({ x: d.x, y: d.y, r: d.r, t: 3.2 });
      } else if (d.type === 'pock') {
        g.fillStyle = 'rgba(0,0,0,0.26)'; g.beginPath(); g.arc(d.x, d.y, d.r, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,240,210,0.16)'; g.beginPath(); g.arc(d.x + 1.4, d.y + 1.4, d.r * 0.6, 0, TAU); g.fill();
      } else if (d.type === 'rubble') {
        g.fillStyle = 'rgba(0,0,0,0.16)'; g.beginPath(); g.arc(d.x, d.y, 30, 0, TAU); g.fill();
        for (let i = 0; i < 26; i++) { const x = d.x + rand(-29, 29), y = d.y + rand(-29, 29), s = rand(2, 6.5), k = rand(1.5, 5); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 1.6, y + 1.6, s, k); g.fillStyle = mix(th.brickSide, th.brickHi, Math.random()); g.fillRect(x, y, s, k); }
      } else if (d.type === 'casing') { g.save(); g.translate(d.x, d.y); g.rotate(d.a); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-2, 0, 5.4, 2.6); g.fillStyle = '#c79b3e'; g.fillRect(-2.6, -1.1, 5.2, 2.2); g.fillStyle = '#f0cf7a'; g.fillRect(-2.6, -1.1, 5.2, 0.8); g.restore(); }
    }
    FX.decals.length = 0;
    if (this.cooling.length > 12) this.cooling.splice(0, this.cooling.length - 12);
  }

  // the menu's map stills double as the minimap background once decoded
  mapArt(id) {
    const src = ART['map_' + id]; if (!src) return null; this.arts = this.arts || {}; let im = this.arts[id];
    if (!im) { im = this.arts[id] = new Image(); im.onload = () => { this.mmVer = -1; }; im.src = src; }
    return im.complete && im.naturalWidth ? im : null;
  }
  buildMinimap() {
    const w = this.game.world, th = this.game.theme, s = this.game.world.w > 50 ? 10 : 12;
    const c = makeCanvas(w.w * s, w.h * s), g = c.getContext('2d'), art = this.mapArt(this.game.def.id);
    if (art) {
      g.imageSmoothingQuality = 'high'; g.drawImage(art, 0, 0, c.width, c.height);
      if (th.night) { g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(120,125,95,0.3)'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; }
      const patch = (tx, ty) => g.drawImage(this.thumb, tx * 6, ty * 6, 6, 6, tx * s, ty * s, s, s);
      for (let i = 0; i < w.w * w.h; i++) { const tx = i % w.w, ty = (i / w.w) | 0, t = w.tiles[i]; if (t === T_WALL) { g.fillStyle = w.noDraw && w.noDraw[i] ? 'rgba(255,232,180,0.2)' : 'rgba(255,246,220,0.34)'; g.fillRect(tx * s, ty * s - 2, s, s); } else if (t === T_BRICK) { g.fillStyle = 'rgba(255,190,130,0.28)'; g.fillRect(tx * s, ty * s - 2, s, s); } else if (this.game.parsed.tiles[i] === T_BRICK) patch(tx, ty); }
      this.minimap = c; this.mmVer = w.version; return;
    }
    g.drawImage(this.thumb, 0, 0, c.width, c.height); g.fillStyle = 'rgba(20,18,12,0.3)'; g.fillRect(0, 0, c.width, c.height);
    for (let ty = 0; ty < w.h; ty++) for (let tx = 0; tx < w.w; tx++) {
      const i = ty * w.w + tx, t = w.tiles[i]; let col = null;
      if (t === T_WALL) col = w.noDraw && w.noDraw[i] ? '#f2dfb0' : mix(th.wallHi, '#cfc6ae', 0.5); else if (t === T_BRICK) col = th.brickHi; else if (t === T_LAVA) col = '#ff7a1a'; else if (t === T_TELE) col = '#3ad6c0'; else if (t === T_BOOST) col = '#e0a91c';
      if (!col) continue;
      if (t === T_WALL || t === T_BRICK) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(tx * s + 1.4, ty * s + 1.4, s, s); }
      g.fillStyle = col; g.fillRect(tx * s, ty * s, s, s);
    }
    for (const p of w.props) { if (!p.alive) continue; g.fillStyle = p.type === 'tree' ? th.tree[2] : p.type === 'barrel' ? '#e0452c' : th.crateLight; g.beginPath(); g.arc((p.tx + 0.5) * s, (p.ty + 0.5) * s, p.type === 'tree' ? s * 0.62 : s * 0.38, 0, TAU); g.fill(); }
    this.minimap = c; this.mmVer = w.version;
  }

  // ---------- frame ----------
  render(game, dt, input) {
    this.time += dt;
    this.stampDecals();
    const ctx = this.ctx, cam = game.camera, th = game.theme, W = this.w, H = this.h;
    const z = this.zoom * (game.zoomMul || 1) * (1 + cam.punch * 0.025) * (game.camZoom || 1);
    const cx = cam.x + cam.sx, cy = cam.y + cam.sy;
    this.cz = z; this.ccx = cx; this.ccy = cy;
    const vw = W / z, vh = H / z, v = this.view;
    v.x0 = cx - vw / 2; v.y0 = cy - vh / 2; v.x1 = cx + vw / 2; v.y1 = cy + vh / 2;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = th.void; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cx, -cy);
    this.drawGround(ctx, game);
    this.drawFluids(ctx, game);
    this.drawAnimatedTiles(ctx, game);
    if (game.drawFloor) game.drawFloor(ctx, this);
    this.drawCooling(ctx, dt);
    this.drawShadows(ctx, game);
    this.drawWrecks(ctx, game);
    this.drawMines(ctx, game);
    this.drawPads(ctx, game);
    game.ps.draw(ctx, 0, v);
    this.drawScraps(ctx, game);
    for (const t of game.tanks) if (t.alive && !t.flying && this.inView(t.x, t.y, 90)) this.drawTank(ctx, t, game);
    this.drawBushes(ctx, game);
    this.drawBullets(ctx, game);
    this.drawItems(ctx, game);
    this.drawWalls(ctx, game);
    if (game.drawAir) game.drawAir(ctx, this);
    for (const t of game.tanks) if (t.alive && t.flying && this.inView(t.x, t.y, 90)) this.drawTank(ctx, t, game);
    game.ps.draw(ctx, 1, v);
    if (Settings.aiDebug) this.drawAIDebug(ctx, game);
    if (game.player && game.player.alive && input && input.mode === 'touch' && input.aimActive) this.drawAimLine(ctx, game);
    if (th.clouds && this.q > 0) this.drawClouds(ctx, th.clouds);
    ctx.restore();
    if (this.light) this.drawLighting(ctx, game);
    this.drawAmbient(ctx, game, dt);
    if (this.q === 2 && !Settings.noBloom) this.drawBloom(ctx);
    ctx.drawImage(this.vignette, 0, 0, W, H);
    if (this.flash > 0) { ctx.fillStyle = `rgba(214,232,255,${Math.min(0.42, this.flash)})`; ctx.fillRect(0, 0, W, H); this.flash -= dt * (this.flash > 0.2 ? 2.4 : 0.8); }
    if (!this.noLabels) this.drawLabels(ctx, game);
    if (!game.attract && !this.hudHidden) this.drawHUD(ctx, game, input, dt);
  }

  inView(x, y, m) { const v = this.view; return x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m; }
  toScreen(x, y) { return [(x - this.ccx) * this.cz + this.w / 2, (y - this.ccy) * this.cz + this.h / 2]; }
  tileRange(pad = 1) {
    const v = this.view, w = this.game.world;
    return { tx0: Math.max(0, Math.floor(v.x0 / TILE) - pad), ty0: Math.max(0, Math.floor(v.y0 / TILE) - pad), tx1: Math.min(w.w - 1, Math.floor(v.x1 / TILE) + pad), ty1: Math.min(w.h - 1, Math.floor((v.y1 + WALL_H) / TILE) + pad) };
  }
  clip() { const w = this.game.world, v = this.view; return { x0: Math.max(0, v.x0), y0: Math.max(0, v.y0), x1: Math.min(w.pxW, v.x1), y1: Math.min(w.pxH, v.y1) }; }

  drawGround(ctx) {
    const R = this.R, { x0, y0, x1, y1 } = this.clip();
    if (x1 <= x0 || y1 <= y0) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.ground, x0 * R, y0 * R, (x1 - x0) * R, (y1 - y0) * R, x0, y0, x1 - x0, y1 - y0);
    if (this.q > 0 && R < this.cz * this.scale * 0.95) {
      ctx.save(); ctx.scale(0.5, 0.5); ctx.globalAlpha = 0.5; ctx.fillStyle = this.detailPat || (this.detailPat = ctx.createPattern(this.detail, 'repeat')); ctx.fillRect(x0 * 2, y0 * 2, (x1 - x0) * 2, (y1 - y0) * 2); ctx.restore();
    }
  }
  drawFluids(ctx, game) {
    if ((!this.waterMask && !this.lavaMask) || this.q === 0) return;
    const { x0, y0, x1, y1 } = this.clip(), w = game.world; if (x1 <= x0 || y1 <= y0) return;
    const { tx0, ty0, tx1, ty1 } = this.tileRange(0); let hasW = false, hasL = false;
    for (let ty = ty0; ty <= ty1 && !(hasW && hasL); ty++) for (let tx = tx0; tx <= tx1; tx++) { const t = w.tiles[ty * w.w + tx]; if (t === T_WATER) hasW = true; else if (t === T_LAVA) hasL = true; }
    if (!hasW && !hasL) return;
    const k = 0.42, W = Math.ceil((x1 - x0) * k), H = Math.ceil((y1 - y0) * k);
    if (!this.fluidC || this.fluidC.width < W || this.fluidC.height < H) this.fluidC = makeCanvas(W + 32, H + 32);
    const c = this.fluidC, g = c.getContext('2d'), t = this.time;
    const pass = (mask, scale, col, alpha, sp) => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over';
      const pat = this.caPat || (this.caPat = g.createPattern(getCaustics(), 'repeat'));
      for (let i = 0; i < 2; i++) { g.globalCompositeOperation = i ? 'multiply' : 'source-over'; const s = scale * (i ? 1.37 : 1); g.setTransform(k * s, 0, 0, k * s, (-x0 + (i ? -1 : 1) * t * sp + Math.sin(t * 0.5 + i) * 6) * k, (-y0 + t * sp * 0.6 * (i ? 1 : -0.7)) * k); g.fillStyle = pat; const q = 1 / (k * s); g.save(); const m = g.getTransform().inverse(), a = m.transformPoint({ x: 0, y: 0 }); g.fillRect(a.x, a.y, W * q + 2, H * q + 2); g.restore(); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, x0 / 4, y0 / 4, (x1 - x0) / 4, (y1 - y0) / 4, 0, 0, W, H); g.globalCompositeOperation = 'source-over';
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha; ctx.drawImage(c, 0, 0, W, H, x0, y0, x1 - x0, y1 - y0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };
    if (hasW && this.waterMask) pass(this.waterMask, 0.62, game.theme.waterHi, 1, 13);
    if (hasL && this.lavaMask) pass(this.lavaMask, 0.8, '#ff8a2a', 1, 9);
  }
  drawClouds(ctx, a) {
    const { x0, y0, x1, y1 } = this.clip(); if (x1 <= x0 || y1 <= y0) return;
    const s = 9, t = this.time * 16; ctx.save(); ctx.globalAlpha = a; ctx.translate(t, t * 0.45); ctx.scale(s, s);
    ctx.fillStyle = this.clPat || (this.clPat = ctx.createPattern(getClouds(), 'repeat')); ctx.fillRect((x0 - t) / s, (y0 - t * 0.45) / s, (x1 - x0) / s, (y1 - y0) / s); ctx.restore();
  }
  drawBloom(ctx) {
    const k = 6, W = Math.ceil(this.canvas.width / k / this.scale * 1.2), H = Math.ceil(this.canvas.height / k / this.scale * 1.2);
    if (!this.bloomC || this.bloomC.width !== W || this.bloomC.height !== H) this.bloomC = makeCanvas(W, H);
    const c = this.bloomC, g = c.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(this.canvas, 0, 0, W, H);
    g.globalCompositeOperation = 'multiply'; g.drawImage(c, 0, 0); g.drawImage(c, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.2; ctx.imageSmoothingEnabled = true; ctx.drawImage(c, 0, 0, this.w, this.h); ctx.restore();
  }
  drawCooling(ctx, dt) {
    if (!this.cooling.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.cooling.length - 1; i >= 0; i--) { const c = this.cooling[i]; c.t -= dt; if (c.t <= 0) { this.cooling.splice(i, 1); continue; } const k = c.t / 3.2; ctx.globalAlpha = k * k * 0.7; const s = c.r * 1.1; ctx.drawImage(getGlow(k > 0.6 ? '#ff8a2a' : '#c93a12'), c.x - s, c.y - s, s * 2, s * 2); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  drawAnimatedTiles(ctx, game) {
    const w = game.world, t = this.time, { tx0, ty0, tx1, ty1 } = this.tileRange(0);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const tile = w.tiles[ty * w.w + tx]; if (tile < T_WATER || tile === T_ICE || tile === T_BUSH) continue;
      const x = tx * TILE, y = ty * TILE;
      if (tile === T_LAVA) {
        if (this.q === 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,120,20,${0.08 + (0.5 + 0.5 * Math.sin(t * 2.2 + tx * 0.9 + ty * 1.3)) * 0.12})`; ctx.fillRect(x, y, TILE, TILE); ctx.globalCompositeOperation = 'source-over'; }
        if (Math.random() < 0.014) { const px = x + rand(8, 56), py = y + rand(8, 56); game.ps.emit(P_FIRE, px, py, { vy: -34, life: 0.6, size: 9, size2: 2, color: '#ffb03a' }, 0); game.ps.emit(P_EMBER, px, py, { vy: rand(-90, -40), vx: rand(-20, 20), life: rand(0.8, 1.6), size: 3, size2: 1, color: '#ff8a2a' }); }
      } else if (tile === T_BOOST) {
        ctx.save(); ctx.translate(x + 32, y + 32); ctx.rotate(w.boostDir[ty * w.w + tx]); ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) { const ph = (t * 1.6 + k / 3) % 1, xx = -22 + ph * 44; ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.95; ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(xx - 7, -13); ctx.lineTo(xx + 5, 0); ctx.lineTo(xx - 7, 13); ctx.stroke(); }
        ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      } else if (tile === T_TELE) {
        ctx.save(); ctx.translate(x + 32, y + 32); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 4); ctx.drawImage(getGlow('#3ad6c0'), -44, -44, 88, 88); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#9ffcec';
        for (let k = 0; k < 4; k++) { const ph = (t * 0.7 + k / 4) % 1; ctx.globalAlpha = (1 - ph) * 0.8; ctx.lineWidth = 2.6 * (1 - ph) + 0.4; ctx.beginPath(); ctx.ellipse(0, -ph * 26, 22 - ph * 6, 20 - ph * 6, 0, 0, TAU); ctx.stroke(); }
        ctx.globalAlpha = 0.9; ctx.rotate(t * 2.5); ctx.lineWidth = 2.5; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, 13, k * 2.09, k * 2.09 + 1); ctx.stroke(); }
        ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  drawShadows(ctx, game) {
    const w = game.world, { tx0, ty0, tx1, ty1 } = this.tileRange(1), col = game.theme.shadowCol || [16, 12, 26], H = WALL_H, sx = H * SHADOW_X, sy = H * SHADOW_Y;
    ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.4)`;
    ctx.beginPath();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (w.tiles[ty * w.w + tx] !== T_BRICK) continue;
      const x = tx * TILE, y = ty * TILE; ctx.moveTo(x, y + TILE); ctx.lineTo(x + sx, y + TILE + sy); ctx.lineTo(x + TILE + sx, y + TILE + sy); ctx.lineTo(x + TILE + sx, y + sy); ctx.lineTo(x + TILE, y); ctx.lineTo(x + TILE, y + TILE); ctx.closePath();
    }
    ctx.fill();
    const b = this.treeShadow;
    for (const p of w.props) {
      if (!p.alive || !this.inView(p.x, p.y, 100)) continue;
      if (p.type === 'tree') { const s = 62; ctx.globalAlpha = 1; ctx.drawImage(b, p.x - s + 21, p.y - s + 20, s * 2, s * 2); }
      else if (p.box) { ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.42)`; const h = p.half; ctx.beginPath(); ctx.moveTo(p.x - h, p.y + h); ctx.lineTo(p.x - h + 11, p.y + h + 10); ctx.lineTo(p.x + h + 11, p.y + h + 10); ctx.lineTo(p.x + h + 11, p.y - h + 10); ctx.lineTo(p.x + h, p.y - h); ctx.closePath(); ctx.fill(); }
      else { ctx.save(); ctx.translate(p.x + 8, p.y + 8); ctx.rotate(0.74); ctx.drawImage(b, -30, -21, 60, 42); ctx.restore(); }
    }
    for (const t of game.tanks) {
      if (!t.alive || !this.inView(t.x, t.y, 90) || this.tankAlpha(t, game) <= 0) continue;
      const s = t.sprites.shadow, o = t.flying ? 26 : 5 + t.r * 0.1;
      ctx.save(); ctx.translate(t.x + o * 1.1, t.y + o * 1.2); ctx.rotate(t.angle); ctx.globalAlpha = t.cloaked() ? 0.3 : t.flying ? 0.6 : 1;
      ctx.drawImage(s, -s.uw / 2, -s.uh / 2, s.uw, s.uh); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawWrecks(ctx, game) {
    for (const wk of game.wrecks) {
      if (!this.inView(wk.x, wk.y, 90)) continue;
      ctx.save(); ctx.globalAlpha = Math.min(1, wk.life / 2);
      ctx.translate(wk.x + 5, wk.y + 6); ctx.rotate(wk.a); const s = wk.shadow; if (s) ctx.drawImage(s, -s.uw / 2, -s.uh / 2, s.uw, s.uh); ctx.restore();
      ctx.save(); ctx.globalAlpha = Math.min(1, wk.life / 2); ctx.translate(wk.x, wk.y); ctx.rotate(wk.a); drawLit(ctx, wk.sprite, wk.a);
      const heat = clamp((wk.life - 7) / 4, 0, 1); if (heat > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = heat * (0.5 + 0.2 * Math.sin(this.time * 13 + wk.x)); ctx.drawImage(getGlow('#ff7a1e'), -24, -24, 48, 48); }
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  drawMines(ctx, game) {
    const p = game.player;
    for (const m of game.mines) {
      if (!m.alive || !this.inView(m.x, m.y, 30)) continue;
      const ally = !p || !p.isEnemy(m.owner) || m.owner === p;
      const near = p && dist(p.x, p.y, m.x, m.y) < 160;
      if (!ally && !near && !game.attract) continue;
      ctx.globalAlpha = ally ? 1 : 0.75;
      ctx.drawImage(m.sprite, m.x - 13, m.y - 13, 26, 26);
      const armed = m.arm <= 0;
      const blink = armed ? (Math.sin(m.t * 10) > 0) : (Math.sin(m.t * 25) > 0);
      if (blink) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(getGlow(armed ? '#ff3b2e' : '#ffd23a'), m.x - 10, m.y - 10, 20, 20);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.globalAlpha = 1;
  }

  drawPads(ctx, game) {
    if (!this.padSprite) this.padSprite = sculptStatic(64, 64, 2, (s) => { s.disc(0, 0, 25, '#5d625c', 0.42, 2.4, 0.26); s.disc(0, 0, 20, '#3f4440', 0.34, 1.4, 0.1); s.disc(0, 0, 13, '#555a54', 0.42, 1.4, 0.16); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; s.rivets([[Math.cos(a) * 22.6, Math.sin(a) * 22.6]], 1.2); } s.paint((c) => { c.strokeStyle = '#e0b23a'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, 0, 17, i * 1.571 + 0.3, i * 1.571 + 1.27); c.stroke(); } }); }, { wear: 0.7, dirt: 0.3 });
    for (const s of game.itemSpots) {
      if (!this.inView(s.x, s.y, 40)) continue;
      ctx.drawImage(this.padSprite, s.x - 32, s.y - 32, 64, 64);
      if (!s.item && s.timer < 5) { ctx.strokeStyle = 'rgba(255,226,130,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, 17, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - s.timer / 5)); ctx.stroke(); }
    }
  }

  drawScraps(ctx, game) {
    for (const s of game.scraps) {
      if (!this.inView(s.x, s.y, 30) || (s.life < 3 && Math.sin(s.life * 18) < 0)) continue;
      const bob = Math.sin(this.time * 4 + s.x) * 2, gold = s.kind === 'metal';
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(getGlow(gold ? '#ffb84a' : '#3ddc84'), s.x - 18, s.y - 18, 36, 36);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (gold) { const g = this.gear || (this.gear = sculptStatic(24, 24, 3, (q) => { q.plate((c) => { c.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, r = (i >> 1) & 1 ? 9.6 : 7.4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); }, '#d9a441', 0.7, 1.8, 0.34); q.disc(0, 0, 3.2, '#6d4d1c', 0.4, 0.8, 0.1); }, { gloss: 1, wear: 0.3 })); ctx.save(); ctx.translate(s.x, s.y + bob); ctx.rotate(this.time * 1.4 + s.x); const k = s.big ? 1.35 : 0.9; ctx.scale(k, k); ctx.drawImage(g, -12, -12, 24, 24); ctx.restore(); }
      else ctx.drawImage(getItemSprite('scrap'), s.x - 11, s.y - 11 + bob, 22, 22);
    }
  }

  tankAlpha(t, game) {
    const p = game.player, friendly = !p || t === p || !p.isEnemy(t);
    if (t.cloaked()) return friendly ? 0.35 : game.visible.has(t) ? 0.3 : 0;
    if (t.inBush && t.revealT <= 0 && t.r < 40 && !t.flying) {
      if (friendly) return 0.6;
      if (p && p.alive && !game.visible.has(t)) return 0;
    }
    return 1;
  }

  drawTank(ctx, t, game) {
    const a = this.tankAlpha(t, game);
    if (a <= 0) return;
    const s = t.sprites, g = s.g, fr = (v) => ((Math.floor(v / 1.05) % 4) + 4) % 4;
    ctx.globalAlpha = a;
    if (t.pw.speed > 0 && t.speedNow > 120) {
      for (const k of [0.09, 0.045]) { ctx.save(); ctx.globalAlpha = a * 0.16; ctx.translate(t.x - t.vx * k, t.y - t.vy * k); ctx.rotate(t.angle); drawLit(ctx, s.hull, t.angle); ctx.restore(); }
      ctx.globalAlpha = a;
    }
    if (t.aura) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (0.42 + 0.14 * Math.sin(this.time * 5 + t.id)); const r = t.r * 2.3; ctx.drawImage(getGlow(t.aura), t.x - r, t.y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; }
    const wob = !s.treads && s.machine ? Math.sin(this.time * 14 + t.id) * Math.min(1, t.speedNow / 80) * 0.09 : 0, ha = t.angle + wob, lift = t.flying ? -20 + Math.sin(this.time * 3 + t.id) * 3 : 0, scl = t.scale || 1;
    ctx.save();
    ctx.translate(t.x, t.y + lift); if (scl !== 1) ctx.scale(scl, scl);
    ctx.rotate(ha);
    if (s.treads) { drawLit(ctx, s.treads[fr(t.treadL)], ha, 0, -g.W / 2 + g.tw / 2); drawLit(ctx, s.treads[fr(t.treadR)], ha, 0, g.W / 2 - g.tw / 2); }
    drawLit(ctx, s.hull, ha);
    const kick = t.recoil * 0.22;
    if (s.turret) { ctx.save(); ctx.rotate(-ha); ctx.translate(2.4 + g.tr * 0.09, 2.8 + g.tr * 0.1); ctx.rotate(t.turret); ctx.globalAlpha = a * 0.8; ctx.drawImage(s.tShadow, -s.tShadow.uw / 2, -s.tShadow.uh / 2, s.tShadow.uw, s.tShadow.uh); ctx.restore(); }
    ctx.rotate(t.turret - ha);
    if (t.pw.damage > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (0.5 + 0.3 * Math.sin(this.time * 10)); ctx.drawImage(getGlow('#ff4fa3'), -g.tr * 2, -g.tr * 2, g.tr * 4, g.tr * 4); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; }
    drawBarrels(ctx, s, t.turret, t.recoil);
    if (s.turret) drawLit(ctx, s.turret, t.turret, -kick, 0);
    if (t.barrelHeat > 0.05 && s.barrel) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * t.barrelHeat * 0.7; for (const y of g.guns || [0]) ctx.drawImage(getGlow('#ff6a1e'), g.bl - 13, y - 7, 18, 14); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; }
    if (t.hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * clamp(t.hitFlash / 0.1, 0, 1) * 0.85;
      if (s.turret) drawLit(ctx, s.turret, t.turret, -kick, 0);
      ctx.rotate(ha - t.turret); drawLit(ctx, s.hull, ha); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (s.machine && t.team === 1) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * a; const r = g.tr * 1.1; ctx.drawImage(getGlow(t.color), t.x - r, t.y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    if (t.shield > 0) {
      const r = t.r * 1.85; ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(this.time * 0.6);
      ctx.globalAlpha = a * (0.65 + 0.2 * Math.sin(this.time * 5)) * (t.shieldT < 3 && Math.sin(this.time * 20) < 0 ? 0.4 : 1); ctx.drawImage(this.shield, -r, -r, r * 2, r * 2); ctx.restore(); ctx.globalAlpha = 1;
    }
    if (t.slowT > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45; const r = t.r * 1.5; ctx.drawImage(getGlow('#8fd8ff'), t.x - r, t.y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    if (t.stunT > 0) { ctx.strokeStyle = '#a8f1ff'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = 0; i < 3; i++) { let q = Math.random() * TAU; ctx.moveTo(t.x + Math.cos(q) * t.r, t.y + Math.sin(q) * t.r); for (let k = 0; k < 3; k++) { q += 0.5; const r = t.r * rand(0.6, 1.3); ctx.lineTo(t.x + Math.cos(q) * r, t.y + Math.sin(q) * r); } } ctx.stroke(); }
    if (t.spawnProt > 0) { const k = 0.5 + 0.5 * Math.sin(this.time * 14); ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.35 * k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, t.r + 9 + k * 3, 0, TAU); ctx.stroke(); }
    if (t.dashT > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(getGlow('#7fdcff'), t.x - 40, t.y - 40, 80, 80); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  }

  drawBushes(ctx, game) {
    const w = game.world, p = game.player, { tx0, ty0, tx1, ty1 } = this.tileRange(1);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (w.tiles[ty * w.w + tx] !== T_BUSH) continue;
      const x = tx * TILE + 32, y = ty * TILE + 32, sp = this.bushes[(tx * 7 + ty * 13) % 4];
      let press = 0; if (p && p.alive) { const d = dist(p.x, p.y, x, y); if (d < 90) press = 1 - d / 90; }
      ctx.globalAlpha = press > 0 ? 1 - press * 0.62 : 1;
      const sw = Math.sin(this.time * 1.5 + tx * 0.8 + ty * 0.5) * 0.035;
      const j = (tx * 31 + ty * 17) % 13 - 6, sz = 100 + ((tx * 5 + ty * 11) % 5) * 3;
      ctx.save(); ctx.translate(x + j, y - 4 + ((tx * 13 + ty * 29) % 11) - 5); ctx.transform(1, sw * 0.4, sw, 1, 0, 0); ctx.drawImage(sp, -sz / 2, -sz / 2, sz, sz); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawBullets(ctx, game) {
    for (const b of game.bullets) {
      if (!b.alive || !this.inView(b.x, b.y, 40)) continue;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / sp, uy = b.vy / sp;
      if (b.homing) {
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(uy, ux));
        ctx.fillStyle = '#3a3640'; ctx.fillRect(-7, -2.5, 12, 5);
        ctx.fillStyle = '#d59cff'; ctx.beginPath(); ctx.moveTo(5, -2.5); ctx.lineTo(9, 0); ctx.lineTo(5, 2.5); ctx.fill();
        ctx.fillStyle = '#5a5464'; ctx.beginPath(); ctx.moveTo(-7, -2.5); ctx.lineTo(-10, -5); ctx.lineTo(-4, -2.5); ctx.moveTo(-7, 2.5); ctx.lineTo(-10, 5); ctx.lineTo(-4, 2.5); ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const b of game.bullets) {
      if (!b.alive || !this.inView(b.x, b.y, 40)) continue;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / sp, uy = b.vy / sp;
      const g = getGlow(b.color);
      const gs = b.r * 4.5;
      ctx.globalAlpha = 0.85;
      if (b.homing) {
        ctx.drawImage(getGlow('#ffb35a'), b.x - ux * 9 - 9, b.y - uy * 9 - 9, 18, 18);
        continue;
      }
      ctx.drawImage(g, b.x - gs, b.y - gs, gs * 2, gs * 2);
      const len = 22 + b.r * 2;
      ctx.strokeStyle = b.color;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = b.r * 2;
      ctx.beginPath(); ctx.moveTo(b.x - ux * len, b.y - uy * len); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = b.r * 0.9;
      ctx.beginPath(); ctx.moveTo(b.x - ux * len * 0.5, b.y - uy * len * 0.5); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.75, 0, TAU); ctx.fill();
    }
    ctx.lineCap = 'butt';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawItems(ctx, game) {
    for (const it of game.items) {
      if (!this.inView(it.x, it.y, 40) || (it.life !== Infinity && it.life < 4 && Math.sin(it.life * 16) < 0)) continue;
      const P = POWERUPS[it.type], appear = Math.min(1, it.t * 3), bob = Math.sin(this.time * 3 + it.x * 0.01) * 3.5;
      ctx.globalAlpha = 0.45 * appear; ctx.drawImage(this.treeShadow, it.x - 12, it.y - 1, 34, 20);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 * appear; const g = getGlow(P.color); ctx.drawImage(g, it.x - 13, it.y - 72, 26, 96);
      ctx.globalAlpha = 0.65 * appear; ctx.drawImage(g, it.x - 36, it.y - 36, 72, 72);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = appear;
      const s = 36 * (0.6 + 0.4 * easeOutBack(appear)); ctx.drawImage(getItemSprite(it.type), it.x - s / 2, it.y - s / 2 - 8 + bob, s, s);
      ctx.globalAlpha = 0.55 * appear; ctx.strokeStyle = P.color; ctx.lineWidth = 1.8; for (let k = 0; k < 3; k++) { const q = this.time * 1.5 + k * 2.09; ctx.beginPath(); ctx.arc(it.x, it.y - 8 + bob, 23, q, q + 1.1); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }

  drawStruct(ctx, st, game) {
    const c = st.sprite, x = st.tx * TILE + c.ox, y = st.ty * TILE + c.oy; let a = 1;
    if (st.h * TILE - c.oy > 40) { const bx0 = st.tx * TILE - 6, bx1 = (st.tx + st.w) * TILE + 6, by1 = st.ty * TILE + 6, by0 = st.ty * TILE + c.oy + 4; for (const t of game.tanks) if (t.alive && (t === game.player || game.visible.has(t)) && t.x > bx0 && t.x < bx1 && t.y > by0 && t.y < by1) { a = 0.5; break; } }
    st.fade = st.fade === undefined ? a : st.fade + (a - st.fade) * 0.15;
    ctx.globalAlpha = st.fade; ctx.drawImage(c, x, y, c.uw, c.uh);
    const d = STRUCTS[st.type]; if (d.over) d.over(ctx, st, this.time, st.active);
    ctx.globalAlpha = 1;
  }
  drawWalls(ctx, game) {
    const w = game.world, { tx0, ty0, tx1, ty1 } = this.tileRange(1), p0 = game.player, nd = w.noDraw;
    const solid = (x, y) => { const t = w.tileAt(x, y); if (t !== T_WALL && t !== T_BRICK) return false; return !(nd && x >= 0 && y >= 0 && x < w.w && y < w.h && nd[y * w.w + x]); };
    let si = 0; const S = this.structs, v = this.view, seen = (s) => { const c = s.sprite, x = s.tx * TILE + c.ox, y = s.ty * TILE + c.oy; return x < v.x1 && x + c.uw > v.x0 && y - 90 < v.y1 && y + c.uh > v.y0; };
    const trees = [];
    for (let ty = ty0; ty <= ty1; ty++) {
      while (si < S.length && S[si].ty + S[si].h - 1 < ty) { if (seen(S[si])) this.drawStruct(ctx, S[si], game); si++; }
      for (let tx = tx0; tx <= tx1; tx++) {
        const i = ty * w.w + tx, t = w.tiles[i];
        if (t === T_WALL || t === T_BRICK) {
          if (nd && nd[i]) continue;
          const mask = (solid(tx, ty - 1) ? 1 : 0) | (solid(tx + 1, ty) ? 2 : 0) | (solid(tx, ty + 1) ? 4 : 0) | (solid(tx - 1, ty) ? 8 : 0);
          ctx.drawImage((t === T_WALL ? this.wallSet : this.brickSet).get(tx, ty, mask), tx * TILE, ty * TILE - WALL_H, TILE, TILE + WALL_H);
          if (t === T_BRICK) { const hp = w.brickHp[i] / BRICK_HP; if (hp < 0.7) ctx.drawImage(this.cracks[hp < 0.35 ? 1 : 0], tx * TILE, ty * TILE - WALL_H, TILE, TILE); }
          continue;
        }
        const pi = w.propGrid[i]; if (pi < 0) continue;
        const p = w.props[pi], jx = p.hitFlash > 0 ? Math.sin(this.time * 90) * 1.5 : 0;
        if (p.type === 'tree') trees.push(p);
        else if (p.type === 'crate') { ctx.drawImage(this.crate, p.x - 28 + jx, p.y - 40, 56, 70); if (p.hp < p.maxHp) ctx.drawImage(this.cracks[p.hp < p.maxHp * 0.5 ? 1 : 0], p.x - 22, p.y - 32, 44, 44); }
        else { ctx.drawImage(this.barrel, p.x - 23 + jx, p.y - 34, 46, 60); if (p.fuse > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.time * 40); ctx.drawImage(getGlow('#ff6a1a'), p.x - 34, p.y - 40, 68, 68); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; } }
      }
    }
    for (; si < S.length; si++) if (seen(S[si])) this.drawStruct(ctx, S[si], game);
    for (const p of trees) {
      let a = 1; if (p0 && p0.alive) { const d = dist(p0.x, p0.y, p.x, p.y - 14); if (d < 84) a = 0.42; else if (d < 120) a = 0.42 + 0.58 * (d - 84) / 36; }
      const s = 116 + (p.variant % 5) * 5, sw = Math.sin(this.time * 1.1 + p.x * 0.01 + p.y * 0.013) * 0.02;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y - 14); ctx.transform(1, 0, sw, 1, 0, 0); ctx.drawImage(this.trees[p.variant % 4], -s / 2, -s / 2, s, s); ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (game.lamps.length) for (const l of game.lamps) { if (!this.inView(l.x, l.y, 40) || l.off) continue; if (l.bare) continue; ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(l.x + 2, l.y + 3, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#3a3f47'; ctx.beginPath(); ctx.arc(l.x, l.y, 7.4, 0, TAU); ctx.fill(); ctx.strokeStyle = '#7d8794'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = '#fff1c9'; ctx.beginPath(); ctx.arc(l.x, l.y, 4.4, 0, TAU); ctx.fill(); }
  }

  drawAimLine(ctx, game) {
    const p = game.player; if (p.cls.lob) return;
    const m = p.muzzle();
    const rail = p.weapon === 'railgun';
    const L = rail ? 1100 : p.cls.reach ? 700 : 420;
    const ex = m.x + Math.cos(p.turret) * L, ey = m.y + Math.sin(p.turret) * L;
    const hit = game.world.raycast(m.x, m.y, ex, ey, 0);
    const hx = hit ? hit.x : ex, hy = hit ? hit.y : ey;
    ctx.strokeStyle = rail ? 'rgba(125,249,255,0.55)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = rail ? 2 : 1.6;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -this.time * 40;
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(hx, hy, 3, 0, TAU); ctx.fill();
  }

  drawAIDebug(ctx, game) {
    ctx.font = `600 12px ${FONT_U}`;
    ctx.textAlign = 'center';
    for (const t of game.tanks) {
      if (!t.alive || !t.brain) continue;
      const b = t.brain;
      if (b.path) {
        ctx.strokeStyle = rgba(t.color, 0.8);
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(t.x, t.y);
        for (let i = b.pathIdx; i < b.path.length; i++) ctx.lineTo(b.path[i].x, b.path[i].y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (b.aimTarget) {
        ctx.strokeStyle = 'rgba(255,60,60,0.5)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(b.aimTarget.x, b.aimTarget.y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.arc(t.x, t.y, b.visionRange(), 0, TAU); ctx.stroke();
      const label = `${b.state}${b.target ? ' > ' + b.target.name : ''}`;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const tw = ctx.measureText(label).width + 8;
      ctx.fillRect(t.x - tw / 2, t.y + t.r + 8, tw, 15);
      ctx.fillStyle = '#9ff7a5';
      ctx.fillText(label, t.x, t.y + t.r + 20);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText(`${b.pers.name} · ${b.skill.name}`, t.x, t.y + t.r + 34);
    }
  }

  drawLighting(ctx, game) {
    const dark = game.darkness !== undefined ? game.darkness : game.theme.darkness || 0.68;
    if (dark < 0.03) return;
    const lc = this.lctx, L = this.light, q = this.lightRes, lw = L.width, lh = L.height, full = this.q > 0;
    lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalCompositeOperation = 'copy'; lc.globalAlpha = 1;
    lc.fillStyle = `rgba(${game.theme.id === 'valley' ? '9,12,38' : '6,10,26'},${dark})`; lc.fillRect(0, 0, lw, lh);
    lc.globalCompositeOperation = 'destination-out';
    const k = q * this.cz; lc.setTransform(k, 0, 0, k, lw / 2 - this.ccx * k, lh / 2 - this.ccy * k);
    const ls = this.lightSprite, light = (x, y, r, a) => { if (!this.inView(x, y, r)) return; lc.globalAlpha = a; lc.drawImage(ls, x - r, y - r, r * 2, r * 2); };
    for (const l of game.lamps) if (!l.off) light(l.x, l.y + 24, l.r * 1.25, l.a || 0.95);
    const w = game.world, { tx0, ty0, tx1, ty1 } = this.tileRange(2);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const t = w.tiles[ty * w.w + tx]; if (t === T_LAVA) light(tx * TILE + 32, ty * TILE + 32, 170, 0.6); else if (t === T_TELE) light(tx * TILE + 32, ty * TILE + 32, 130, 0.8); else if (t === T_BOOST) light(tx * TILE + 32, ty * TILE + 32, 70, 0.5); }
    for (const it of game.items) light(it.x, it.y, 100, 0.75);
    for (const s of game.scraps) if (s.kind === 'metal') light(s.x, s.y, 34, 0.6);
    for (const t of game.tanks) {
      if (!t.alive || this.tankAlpha(t, game) <= 0 || !this.inView(t.x, t.y, 420)) continue;
      const mob = t.sprites.machine && t.team === 1;
      light(t.x, t.y, t.isPlayer ? 250 : mob ? 40 + t.r * 1.8 : 110, t.isPlayer ? 0.95 : 0.7);
      if (!t.cloaked() && !mob && (full || t.isPlayer)) { lc.save(); lc.translate(t.x, t.y); lc.rotate(t.isPlayer ? t.turret : t.angle); lc.globalAlpha = 1; const R = t.isPlayer ? 560 : 340; lc.drawImage(this.coneSprite, t.r * 0.5, -R * 0.36, R, R * 0.72); lc.restore(); }
    }
    for (const b of game.bullets) if (b.alive) light(b.x, b.y, 58, 0.8);
    let n = 0;
    for (const p of game.ps.high) {
      if (n > 70) break;
      if (p.type === P_FLASH || p.type === P_FIRE || p.type === P_BOOM) { const tt = p.life / p.max; n++; light(p.x, p.y, p.type === P_FLASH ? p.size2 * 2.8 : p.type === P_BOOM ? p.size * 3.4 : p.size * 3, Math.min(1, tt * (p.type === P_FIRE ? 0.5 : 1.3))); }
      else if (p.type === P_BEAM) { const tt = p.life / p.max; for (let i = 0; i <= 8; i++) light(lerp(p.x, p.x2, i / 8), lerp(p.y, p.y2, i / 8), 80, tt * 0.85); }
    }
    for (const wk of game.wrecks) if (wk.life > 7) light(wk.x, wk.y, 90 + Math.sin(this.time * 11 + wk.x) * 8, clamp((wk.life - 7) / 4, 0, 1) * 0.7);
    if (game.drawLights) game.drawLights(light, lc, this);
    lc.globalCompositeOperation = 'source-over'; lc.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true; ctx.drawImage(L, 0, 0, lw, lh, 0, 0, this.w, this.h);
    ctx.save(); ctx.translate(this.w / 2, this.h / 2); ctx.scale(this.cz, this.cz); ctx.translate(-this.ccx, -this.ccy); ctx.globalCompositeOperation = 'lighter';
    const glow = Math.min(1, dark * 1.6);
    for (const l of game.lamps) { if (l.off || !this.inView(l.x, l.y, 100)) continue; ctx.globalAlpha = 0.4 * glow; const r = l.bare ? 46 : 74; ctx.drawImage(getGlow(l.color || '#ffb35a'), l.x - r, l.y - r, r * 2, r * 2); }
    if (full) for (const t of game.tanks) { if (!t.alive || t.cloaked() || !this.inView(t.x, t.y, 200) || (t.sprites.machine && t.team === 1) || this.tankAlpha(t, game) < 1) continue; ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.isPlayer ? t.turret : t.angle); ctx.globalAlpha = 0.11 * glow; const R = t.isPlayer ? 420 : 240; ctx.drawImage(this.coneSprite, t.r * 0.8, -R * 0.36, R, R * 0.72); ctx.restore(); }
    ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  drawAmbient(ctx, game, dt) {
    const type = game.theme.ambient, W = this.w, H = this.h, A = this.ambient, base = [26, 60, 110][this.q];
    const n = type === 'rain' ? base * 1.5 : type === 'fireflies' ? base * 0.4 : base;
    if (!this.lastCam) this.lastCam = { x: game.camera.x, y: game.camera.y };
    const dcx = (game.camera.x - this.lastCam.x) * this.cz, dcy = (game.camera.y - this.lastCam.y) * this.cz;
    this.lastCam.x = game.camera.x; this.lastCam.y = game.camera.y;
    while (A.length < n) A.push({ x: Math.random() * W, y: Math.random() * H, z: rand(0.4, 1.4), s: rand(0, TAU) });
    if (type === 'rain') {
      ctx.strokeStyle = 'rgba(200,226,232,0.34)'; ctx.lineWidth = 1.1; ctx.beginPath();
      for (const p of A) { const v = 900 * (0.7 + p.z * 0.5); p.x += -150 * dt - dcx * p.z; p.y += v * dt - dcy * p.z; if (p.y > H + 20) { p.y = -20 - Math.random() * 40; p.x = Math.random() * (W + 120); } if (p.x < -30) p.x += W + 60; if (p.x > W + 90) p.x -= W + 100; if (p.y < -90) p.y += H + 90; const l = 15 * p.z + 8; ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + l * 0.17, p.y - l); }
      ctx.stroke();
      if (dt > 0) {
        const v = this.view, w = game.world; for (let i = 0; i < [1, 2, 3][this.q]; i++) { const x = rand(v.x0, v.x1), y = rand(v.y0, v.y1), t = w.tileAtPos(x, y); if (t !== T_WALL && t !== T_BRICK) game.ps.emit(P_RING, x, y, { size: 1, size2: t === T_WATER ? 13 : 6, life: t === T_WATER ? 0.6 : 0.26, color: '#d8ecec', w: 1.2, alpha: 0.5 }, 0); }
        this.boltT -= dt; if (this.boltT <= 0) { this.boltT = rand(9, 22); this.flash = 0.42; Sound.play('thunder', game.camera.x + rand(-500, 500), game.camera.y, 0.8); }
      }
      return;
    }
    const night = game.darkness === undefined ? 1 : game.darkness;
    if (type === 'embers' || type === 'fireflies') ctx.globalCompositeOperation = 'lighter';
    for (const p of A) {
      p.s += dt;
      if (type === 'snow') { p.x += (Math.sin(p.s * 0.8) * 20 + 30) * p.z * dt; p.y += 58 * p.z * dt; }
      else if (type === 'dust') { p.x += 90 * p.z * dt; p.y += Math.sin(p.s) * 12 * dt; }
      else if (type === 'pollen') { p.x += (18 + Math.sin(p.s * 0.6) * 14) * p.z * dt; p.y += Math.sin(p.s * 0.9) * 9 * dt; }
      else if (type === 'fireflies') { p.x += Math.sin(p.s * 0.9 + p.z * 9) * 24 * dt; p.y += Math.cos(p.s * 0.7 + p.z * 5) * 20 * dt; }
      else { p.y -= 40 * p.z * dt; p.x += Math.sin(p.s * 1.7) * 16 * dt; }
      p.x -= dcx * p.z * 1.1; p.y -= dcy * p.z * 1.1;
      if (p.x < -10) p.x += W + 20; if (p.x > W + 10) p.x -= W + 20; if (p.y < -10) p.y += H + 20; if (p.y > H + 10) p.y -= H + 20;
      if (type === 'snow') { ctx.globalAlpha = 0.4 + 0.4 * (p.z / 1.4); if (p.z > 1.15) { const r = p.z * 3.4; ctx.drawImage(getGlow('#ffffff'), p.x - r, p.y - r, r * 2, r * 2); } else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 0.7 + p.z * 1.3, 0, TAU); ctx.fill(); } }
      else if (type === 'dust') { ctx.globalAlpha = 0.24 * p.z; ctx.fillStyle = game.theme.dustColor; ctx.fillRect(p.x, p.y, 4 + p.z * 7, 0.8 + p.z * 0.6); }
      else if (type === 'pollen') { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(p.s * 2); ctx.fillStyle = '#fff6cf'; ctx.beginPath(); ctx.arc(p.x, p.y, 0.6 + p.z * 0.9, 0, TAU); ctx.fill(); }
      else if (type === 'fireflies') { ctx.globalAlpha = clamp(Math.sin(p.s * 1.8 + p.z * 20), 0, 1) * night; const r = 6 * p.z + 2; ctx.drawImage(getGlow('#d9ff7a'), p.x - r, p.y - r, r * 2, r * 2); }
      else { ctx.globalAlpha = 0.5 + 0.4 * Math.sin(p.s * 5); ctx.drawImage(getGlow(p.z > 1 ? '#ffb03a' : '#ff6a1a'), p.x - 3.4 * p.z, p.y - 3.4 * p.z, 6.8 * p.z, 6.8 * p.z); }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
