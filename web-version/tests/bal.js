// balance rig: node bal.js file compA compB seconds size tickets difficulty rule
// comp = comma list for one squad of 4 (repeated for each squad), or 'mix' to leave the game's own pick
const { chromium } = require('playwright');
(async () => {
  const [, , file, A, B, secs = 50, size = 12, tickets = 250, diff = 'normal', rule = 'zones', tag = ''] = process.argv;
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message + (e.stack || '').split('\n').slice(1, 3).join('|')));
  await p.goto(file === 'dist' ? require('url').pathToFileURL(require('path').join(__dirname, '..', 'dist', 'tread-and-thunder.html')).href : require('url').pathToFileURL(file).href); await p.waitForTimeout(700);
  const out = await p.evaluate(({ A, B, secs, size, tickets, diff, rule }) => {
    const T = window.__TT; T.App.frame = () => {}; const FX = T.FX; for (const k of Object.keys(FX)) if (typeof FX[k] === 'function' && k !== 'init' && k !== 'n') FX[k] = () => {}; T.Sound.play = () => {};
    const t0 = performance.now(), R = { n: 0, w: 0, d: 0, margin: 0, dur: 0, flips: 0, cls: {} };
    const add = (id) => R.cls[id] || (R.cls[id] = { t: 0, k: 0, d: 0, a: 0, dmg: 0, sc: 0, alive: 0, inz: 0, heal: 0, sh: 0 });
    while (performance.now() - t0 < secs * 1000) {
      const sw = R.n & 1; // swap sides every match
      const g = T.createGame({ mode: 'front', mapId: 'frontline', bots: size * 2, size, rule, tickets, scoreLimit: rule === 'zones' ? tickets : 100, difficulty: diff, playerClass: 'striker', playerColor: '#3b7ff0', playerSkin: 'standard', playerName: 'x', timeLimit: 1500, quality: 'low', attract: true, fixedClasses: true, sim: true });
      g.ps.emit = () => {}; g.camera.addTrauma = () => {};
      const lists = [A, B].map((c) => (c === 'mix' ? null : c.split(','))); g.tanks.filter((t) => t.squad).forEach((t) => { const l = lists[t.team ^ sw]; if (l) { const i = g.squads[t.team].indexOf(t.squad) * 4 + t.squad.members.indexOf(t); g.setClass(t, l[i % l.length]); t.hp = t.maxHp; } });
      const prev = g.zones.map((z) => z.owner); let tick = 0, last = null;
      while (g.state !== 'ended' && tick < 95000) { g.update(1 / 60); tick++; g.zones.forEach((z, i) => { if (z.owner !== prev[i]) { R.flips++; prev[i] = z.owner; } });
        if (tick % 30 === 0) for (const t of g.tanks) if (t.alive && t.squad) { const s = add((t.team ^ sw ? 'B:' : 'A:') + t.clsId); s.alive += 0.5; if (rule === 'zones' && g.zones.some((z) => (z.x - t.x) ** 2 + (z.y - t.y) ** 2 < z.r * z.r)) s.inz += 0.5; } if (performance.now() - t0 > secs * 1000 + 25000) break; }
      if (g.state !== 'ended') break;
      const m = (rule === 'zones' ? g.tickets : g.teamScore.slice()); const my = m[0 ^ sw], th = m[1 ^ sw]; R.n++; R.w += my > th ? 1 : 0; R.d += my === th ? 1 : 0; R.margin += (my - th) / (rule === 'zones' ? tickets : 100); R.dur += g.time;
      for (const t of g.tanks) if (t.squad) { const s = add((t.team ^ sw ? 'B:' : 'A:') + t.clsId), q = t.stats; s.t++; s.k += q.kills; s.d += q.deaths; s.a += q.assists; s.dmg += q.damage; s.sc += q.score; s.heal += q.heal || 0; s.sh += q.shielded || 0; }
    }
    return R;
  }, { A, B, secs: +secs, size: +size, tickets: +tickets, diff, rule });
  console.log(JSON.stringify({ tag: tag || `${A} vs ${B}`, A, B, ...out, errs: errs.slice(0, 2) })); await b.close();
})();
