// Renders menu stills with the game's own renderer: node tools/render-art.js [name...]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..'), only = process.argv.slice(2);
const MAPS = ['dunes', 'frost', 'foundry', 'monsoon', 'blackout', 'frontline'];
const jobs = MAPS.map((m) => ({ name: 'map_' + m, map: m })).concat([{ name: 'survival', poster: 1 }, { name: 'front', poster: 1 }, { name: 'multi', poster: 1 }]).filter((j) => !only.length || only.includes(j.name));
(async () => {
  const b = await chromium.launch(); fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
  await Promise.all(jobs.map(async (job) => {
    const ctx = await b.newContext({ viewport: { width: 700, height: 620 }, deviceScaleFactor: 1 }), p = await ctx.newPage(); p.on('pageerror', (e) => console.log(job.name, e.message));
    await p.goto('file://' + path.join(root, 'dist', 'tread-and-thunder.html')); await p.waitForTimeout(1200);
    const url = await p.evaluate((job) => {
      const T = window.__TT, A = T.App, R = A.renderer; A.frame = () => {}; T.Settings.quality = 'high'; R.noLabels = true; R.hudHidden = true; const mk = (cfg) => { const g = T.createGame(Object.assign({ playerClass: 'striker', playerColor: '#3b7ff0', playerSkin: 'standard', playerName: 'You', difficulty: 'hard', scoreLimit: 999, timeLimit: 9999, bots: 7, tickets: 300, quality: 'high' }, cfg)); g.state = 'playing'; g.dep = null; return g; };
      const shot = (g, w, h, zoom, x, y) => { A.game = g; R.resize(w, h, 2); R.setGame(g); R.zoom = zoom; g.camera.update(0, x, y, true); g.camera.trauma = 0; for (let i = 0; i < 3; i++) R.render(g, 1 / 60, null); const c = document.createElement('canvas'); c.width = w; c.height = h; const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(A.canvas, 0, 0, w, h); return c.toDataURL('image/webp', job.map ? 0.74 : 0.8); };
      if (job.map) { const g = mk({ mapId: job.map, mode: 'ffa' }); g.tanks.length = 0; g.player = null; g.darkness = 0.3; const W = g.world.pxW, H = g.world.pxH, w = 620, h = Math.round(w * H / W); return shot(g, w, h, w / W, W / 2, H / 2); }
      const put = (g, t, x, y, a, tu = a) => { t.x = x; t.y = y; t.angle = a; t.turret = tu; t.alive = true; t.spawnProt = 0; t.vx = t.vy = 0; t.input.aim = tu; };
      const w = 420, h = 520;
      if (job.name === 'survival') {
        const g = mk({ mapId: 'blackout', mode: 'survival' }), P = g.player; let x = 0, y = 0, bs = -1; for (let ty = 8; ty < 40; ty++) for (let tx = 6; tx < 58; tx++) { let n = 0; for (let dy = -6; dy <= 1; dy++) for (let dx = -3; dx <= 3; dx++) { const t = g.world.tileAt(tx + dx, ty + dy), pi = g.world.propGrid[(ty + dy) * g.world.w + tx + dx]; if (t !== T.tiles.WALL && t !== T.tiles.BRICK && t !== T.tiles.WATER && !(pi >= 0)) n++; } if (n > bs) { bs = n; x = tx * 64 + 32; y = ty * 64 + 32; } } put(g, P, x, y, -1.2, -1.35); g.darkness = 0.66; g.wave = 9; const ids = [['brute', -120, -250], ['raider', 60, -300], ['raider', 150, -215], ['skitter', -30, -190], ['skitter', 60, -165], ['skitter', -170, -130], ['lancer', -20, -370], ['mortar', 150, -350], ['skitter', 170, -110], ['skitter', -90, -120], ['raider', -190, -330]];
        for (const [id, dx, dy] of ids) { const m = g.spawnMob(id, x + dx, y + dy); put(g, m, x + dx, y + dy, Math.atan2(-dy, -dx)); m.elite = null; m.aura = null; m.scale = 1; } g.announcements.length = 0; g.spawnBullet(P, x + 10, y - 85, -1.35, { dmg: 5 }); g.spawnBullet(P, x + 24, y - 150, -1.35, { dmg: 5 }); T.FX.explosion(x + 95, y - 150, 0.9); T.FX.muzzle(x + 8, y - 40, -1.35, 1.2); for (let i = 0; i < 13; i++) g.ps.update(1 / 60); return shot(g, w, h, 1.05, x + 5, y - 70);
      }
      if (job.name === 'front') {
        const g = mk({ mapId: 'frontline', mode: 'front', size: 12, rule: 'zones' }), z = g.zones[2], B = g.tanks.filter((t) => t.team === 0), Rr = g.tanks.filter((t) => t.team === 1); z.owner = 0; z.prog = 1; const bp = [[-170, 90], [-60, 150], [-200, -30], [60, 190], [-120, 210], [-20, 60]], rp = [[170, -110], [70, -170], [210, 20], [-50, -200], [150, -230], [20, -270]];
        bp.forEach(([a, c], i) => put(g, B[i], z.x + a, z.y + c, -0.7 + i * 0.05, -0.75)); rp.forEach(([a, c], i) => put(g, Rr[i], z.x + a, z.y + c, 2.4 - i * 0.05, 2.35)); B.slice(6).concat(Rr.slice(6)).forEach((t) => { t.alive = false; });
        for (const [t, k] of [[B[0], 90], [B[1], 130], [Rr[0], 110], [Rr[2], 80]]) g.spawnBullet(t, t.x + Math.cos(t.turret) * k, t.y + Math.sin(t.turret) * k, t.turret, { dmg: 5 }); T.FX.explosion(z.x + 100, z.y - 60, 1.3); T.FX.explosion(z.x - 190, z.y + 190, 0.8); T.FX.muzzle(B[1].x + 20, B[1].y - 20, -0.75, 1.4); for (let i = 0; i < 12; i++) g.ps.update(1 / 60); return shot(g, w, h, 0.98, z.x, z.y - 20);
      }
      const g = mk({ mapId: 'monsoon', mode: 'ffa', bots: 5 }), S = g.itemSpots.map((s) => s).sort((a, b) => Math.hypot(a.x - g.world.pxW / 2, a.y - g.world.pxH / 2) - Math.hypot(b.x - g.world.pxW / 2, b.y - g.world.pxH / 2))[0]; let best = [g.world.pxW / 2, g.world.pxH / 2], bs = -1; for (let i = 0; i < 400; i++) { const q = g.world.randomOpenPoint(); let n = 0, wtr = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) { const t = g.world.tileAt(Math.floor(q.x / 64) + dx, Math.floor(q.y / 64) + dy); if (t === 0) n++; if (t === T.tiles.WATER) wtr++; } const s = n + Math.min(wtr, 12) * 1.6; if (s > bs) { bs = s; best = [q.x, q.y]; } } void S;
      const [x, y] = best, pos = [[-85, 70, -0.9], [90, 30, -2.6], [-80, -150, 0.8], [90, -170, 2.4]]; g.tanks.forEach((t, i) => { if (i < 4) { const q = pos[i], n = g.world.nearestWalkable(g.world.indexAt(x + q[0], y + q[1]), 3), nx = (n % g.world.w) * 64 + 32, ny = Math.floor(n / g.world.w) * 64 + 32; put(g, t, nx, ny, q[2]); } else t.alive = false; }); g.items.push({ type: 'railgun', x, y, active: true, spot: null, t: 1, life: 99 });
      for (let i = 0; i < 3; i++) { const t = g.tanks[i]; g.spawnBullet(t, t.x + Math.cos(t.turret) * 80, t.y + Math.sin(t.turret) * 80, t.turret, { dmg: 5 }); } T.FX.explosion(x + 30, y - 80, 0.9); T.FX.muzzle(g.tanks[0].x + 24, g.tanks[0].y - 30, -0.9, 1.3); for (let i = 0; i < 13; i++) g.ps.update(1 / 60); return shot(g, w, h, 1.1, x, y + 10);
    }, job);
    const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(path.join(root, 'assets', job.name + '.webp'), buf); console.log(job.name, (buf.length / 1024).toFixed(0) + ' KB'); await ctx.close();
  }));
  await b.close();
})();
