// Records the web version driving a scripted course on every map, as the answer key for core/tests/world_test.cpp.
//   node tools/record-drive.js        writes ../core/tests/drive_key.txt
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => { console.log('PAGE ERROR', e.message); process.exitCode = 1; });
  await p.goto(require('url').pathToFileURL(require('path').join(__dirname, '..', 'dist', 'tread-and-thunder.html')).href); await p.waitForTimeout(900);
  const txt = await p.evaluate(() => {
    const T = window.__TT, L = []; T.App.frame = () => {};
    for (const m of [...T.MAPS, T.SURVIVAL_MAP, T.FRONT_MAP]) for (const cls of ['scout', 'titan']) {
      const g = T.createGame({ mapId: m.id, mode: 'ffa', bots: 1, difficulty: 'easy', playerClass: cls, playerColor: '#3b7ff0', playerSkin: 'standard', playerName: 'x', scoreLimit: 30, timeLimit: 300, quality: 'low' }), t = g.player, W = g.world, c = t.cls;
      g.state = 'playing'; t.takeDamage = () => {}; t.x = t.y = 0; let sp = g.parsed.spawns.ffa[0]; t.resetForSpawn(sp.x, sp.y, 0.3); t.treadL = t.treadR = 0;
      if (cls === 'scout') { L.push(`map ${m.id} ${W.w} ${W.h}`, Array.from(W.tiles).join('')); const pr = W.props.filter((q) => q.alive); L.push(`props ${pr.length} ` + pr.map((q) => `${q.tx} ${q.ty} ${['tree', 'crate', 'barrel'].indexOf(q.type)}`).join(' ')); const te = []; W.teleLink.forEach((v, i) => { if (v >= 0) te.push(i, v); }); L.push(`tele ${te.length / 2} ` + te.join(' ')); const bo = []; W.tiles.forEach((v, i) => { if (v === 7) bo.push(i, W.boostDir[i]); }); L.push(`boost ${bo.length / 2} ` + bo.join(' ')); }
      const out = []; for (let i = 0; i < 3600; i++) { const s = i / 60, a = Math.sin(s * 0.37) * 3.1 + Math.floor(s / 5) * 1.7; t.input.mx = Math.cos(a) * (i % 700 > 660 ? 0 : 1); t.input.my = Math.sin(a) * (i % 700 > 660 ? 0 : 1); t.input.aim = s; t.update(1 / 60, g); if (i % 300 === 299) out.push(t.x, t.y, t.angle); }
      const rays = []; for (let i = 0; i < 40; i++) { const x0 = W.pxW * (0.1 + 0.8 * ((i * 0.37) % 1)), y0 = W.pxH * (0.1 + 0.8 * ((i * 0.61) % 1)), x1 = W.pxW * (0.1 + 0.8 * ((i * 0.83) % 1)), y1 = W.pxH * (0.1 + 0.8 * ((i * 0.29) % 1)); const h = W.raycast(x0, y0, x1, y1, 0); rays.push(h ? h.t : 1); }
      L.push(`drive ${sp.x} ${sp.y} ${c.speed} ${c.accel} ${c.turn} ${c.radius} ${out.length / 3} ` + out.join(' '), 'rays ' + rays.join(' '));
    }
    return L.join('\n') + '\nend\n';
  });
  const f = path.join(__dirname, '..', '..', 'core', 'tests', 'drive_key.txt'); fs.writeFileSync(f, txt); console.log('wrote', f, (txt.length / 1024).toFixed(0) + ' KB'); await b.close();
})();
