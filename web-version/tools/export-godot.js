// Exports every picture and every number of the web version for Godot.
//   node tools/export-godot.js <godot project folder> [only]     only = tanks,machines,structs,plants,walls,ground,fx,icons,data
// Colour, normal map and team-colour mask are written separately, so Godot can light and recolour them live.
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || path.join(root, '..', 'game'));
const only = process.argv[3] ? process.argv[3].split(',') : null, want = (k) => !only || only.includes(k);

// a private copy of the game that keeps the height/normal data it normally throws away
let html = fs.readFileSync(path.join(root, 'dist', 'tread-and-thunder.html'), 'utf8');
const patch = (a, b) => { if (!html.includes(a)) throw new Error('exporter patch no longer matches: ' + a); html = html.replace(a, () => b); };
patch('drop() { this.C = this.nx = this.ny = this.nz = this.ao = null; }', 'drop() {}');
patch('    c.uw = this.uw; c.uh = this.uh;\n    return c;\n  }\n  drop()', '    c.uw = this.uw; c.uh = this.uh; c.sculpt = this;\n    return c;\n  }\n  drop()');
patch('window.__TT = {', 'window.__TT = { x: { SKINS, TANK_GEOM, MOB_EYE, POWERUPS, POWERUP_WEIGHTS, RARITY, SYNERGIES, WAVE_THEMES, BOSS_ORDER, SHOP, LOOT, MAX_MODULES, BOT_NAMES, BOT_LINES, SQUAD_PLAN, HEAL, WAVE, MARK, LANCE, SMOKE, FRONT_ARC, FRONT_CUT, SIDE_CUT, ROAD, TURRET_LIFE, ABIL_TEXT, ROLE_TIP, ZONE_PERK, SQUAD_NAMES, TEAM_COLORS, FFA_COLORS, BRICK_HP, TILE, WALL_H, ALL_MAPS, drawItemBadge, makeMineSprite, makeShieldSprite, makeCrackSprites, smokeMasks, roleGlyph, HudMixin, softShadow },');
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tt-export-')), 'game.html');
fs.writeFileSync(tmp, html);

(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0, n = 0, bytes = 0;
  p.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.message); });
  await p.exposeFunction('save', (name, b64) => { const f = path.join(out, name), d = Buffer.from(b64, 'base64'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); n++; bytes += d.length; });
  await p.goto(require('url').pathToFileURL(tmp).href); await p.waitForTimeout(900);
  await p.evaluate(() => {
    const T = window.__TT; T.App.frame = () => {};
    const url = (c, type, q) => c.toDataURL(type || 'image/png', q).split(',')[1];
    const img = (w, h, f) => { const c = T.makeCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h); f(im.data, w * h); g.putImageData(im, 0, 0); return c; };
    const E = (window.E = { T, url, img, meta: { note: 'w,h = size in world units (1 tile = 64). px = picture width in pixels.' } });
    E.canvas = async (name, c, webp) => window.save(name + (webp ? '.webp' : '.png'), url(c, webp ? 'image/webp' : 'image/png', webp || undefined));
    const k = (s, i) => (s.C[i * 4 + 3] ? s.ao[i] || 1 : 0);
    E.albedo = (s) => img(s.pw, s.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4, a = k(s, i); D[j] = s.C[j] * a; D[j + 1] = s.C[j + 1] * a; D[j + 2] = s.C[j + 2] * a; D[j + 3] = s.C[j + 3]; } });
    // Godot expects green = up, screen y grows downwards
    E.normal = (s) => img(s.pw, s.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4; D[j] = 127.5 + s.nx[i] * 127.5; D[j + 1] = 127.5 - s.ny[i] * 127.5; D[j + 2] = 127.5 + (s.nz[i] || 1) * 127.5; D[j + 3] = 255; } });
    // every team-coloured pixel is base + mask * colour, so black and white versions give both
    E.mask = (k0, k1) => img(k0.pw, k0.ph, (D, n) => { for (let i = 0; i < n; i++) { const j = i * 4, a = k(k0, i); const v = ((k1.C[j] - k0.C[j]) + (k1.C[j + 1] - k0.C[j + 1]) + (k1.C[j + 2] - k0.C[j + 2])) / 3 * a; D[j] = D[j + 1] = D[j + 2] = v; D[j + 3] = 255; } });
    E.dim = (s) => ({ w: s.uw, h: s.uh, px: s.pw });
    E.same = (a, b) => { let m = 0; for (let i = 0; i < a.nx.length; i++) m = Math.max(m, Math.abs(a.nx[i] - b.nx[i]), Math.abs(a.ny[i] - b.ny[i])); return m; };
    E.lit = async (name, c) => { await E.canvas(name, E.albedo(c.sculpt)); await E.canvas(name + '_n', E.normal(c.sculpt)); return { w: c.uw, h: c.uh, px: c.width, ...(c.ox !== undefined ? { ox: c.ox, oy: c.oy } : {}) }; };
  });
  const step = async (k, f, a) => { if (!want(k)) return; const t = Date.now(), r = await p.evaluate(f, a); console.log(k.padEnd(9), ((Date.now() - t) / 1000).toFixed(1) + ' s', r || ''); };

  await step('tanks', async () => {
    const { T } = E, M = (E.meta.tanks = {}); let worst = 0, nm = 0;
    for (const id of T.FRONT_IDS) for (const sk of T.x.SKINS) {
      const K = T.getTankSprites(id, '#000000', sk.id), W = T.getTankSprites(id, '#ffffff', sk.id), dir = `art/tanks/${id}/`, m = M[id] || (M[id] = { geom: K.g, barrel_x: K.barrel.x0 });
      for (const part of ['hull', 'turret']) { await E.canvas(`${dir}${part}_${sk.id}`, E.albedo(K[part])); await E.canvas(`${dir}${part}_${sk.id}_mask`, E.mask(K[part], W[part])); if (sk.id === 'standard') { await E.canvas(`${dir}${part}_n`, E.normal(K[part])); m[part] = E.dim(K[part]); } else nm = Math.max(nm, E.same(K[part], T.getTankSprites(id, '#000000', 'standard')[part])); }
      if (sk.id === 'standard') {
        await E.canvas(dir + 'barrel', E.albedo(K.barrel)); await E.canvas(dir + 'barrel_mask', E.mask(K.barrel, W.barrel)); await E.canvas(dir + 'barrel_n', E.normal(K.barrel)); m.barrel = E.dim(K.barrel);
        for (const [i, t] of K.treads.entries()) { await E.canvas(dir + 'tread_' + i, E.albedo(t)); await E.canvas(dir + `tread_${i}_n`, E.normal(t)); } m.tread = E.dim(K.treads[0]); m.tread_frames = K.treads.length;
        await E.canvas(dir + 'wreck_hull', E.albedo(K.wreckHull)); await E.canvas(dir + 'wreck_hull_n', E.normal(K.wreckHull)); m.wreck_hull = E.dim(K.wreckHull); m.wreck_turret = await E.lit(dir + 'wreck_turret', K.wreckTurret);
      }
      // proof: rebuild a coloured tank from base + mask and compare it with the real one
      const R = T.getTankSprites(id, '#3b7ff0', sk.id).hull, a = K.hull.C, w = W.hull.C, col = [0x3b, 0x7f, 0xf0]; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 250) { const v = (w[i] - a[i] + w[i + 1] - a[i + 1] + w[i + 2] - a[i + 2]) / 765; for (let q = 0; q < 3; q++) worst = Math.max(worst, Math.abs(a[i + q] + v * col[q] - R.C[i + q])); }
    }
    return `recolour error at most ${worst.toFixed(1)}/255, skins change normals by ${nm.toFixed(4)}`;
  });
  await step('machines', async () => {
    const { T } = E, M = (E.meta.machines = {});
    for (const id of Object.keys(T.MACHINE_GEOM)) {
      const eye = T.x.MOB_EYE[id], S = T.getTankSprites(id, eye || '#000000', 'standard'), W = eye ? null : T.getTankSprites(id, '#ffffff', 'standard'), dir = `art/machines/${id}/`, m = (M[id] = { geom: S.g, recolour: !eye });
      for (const part of ['hull', 'turret', 'barrel']) if (S[part]) { await E.canvas(dir + part, E.albedo(S[part])); await E.canvas(dir + part + '_n', E.normal(S[part])); if (W) await E.canvas(dir + part + '_mask', E.mask(S[part], W[part])); m[part] = E.dim(S[part]); if (part === 'barrel') m.barrel_x = S.barrel.x0; }
      if (S.treads) { for (const [i, t] of S.treads.entries()) { await E.canvas(dir + 'tread_' + i, E.albedo(t)); await E.canvas(dir + `tread_${i}_n`, E.normal(t)); } m.tread = E.dim(S.treads[0]); m.tread_frames = S.treads.length; }
      await E.canvas(dir + 'wreck_hull', E.albedo(S.wreckHull)); await E.canvas(dir + 'wreck_hull_n', E.normal(S.wreckHull)); m.wreck_hull = E.dim(S.wreckHull); m.wreck_turret = await E.lit(dir + 'wreck_turret', S.wreckTurret);
    }
    return Object.keys(M).length + ' machines';
  });
  await step('structs', async () => {
    const { T } = E, M = (E.meta.structs = {}); let n = 0;
    for (const map of T.x.ALL_MAPS()) for (const s of T.parseMap(map).structs) for (let v = 0; v < 3; v++) {
      const name = `${s.type}_${s.w}x${s.h}_${v}`; if (M[name]) continue; const a = T.getStructSprite({ ...s, v });
      const d = T.STRUCTS[s.type], twin = v && T.getStructSprite({ ...s, v: 0 }); if (twin && twin.width === a.width) { const q = twin.sculpt.C, r = a.sculpt.C; let same = q.length === r.length; for (let i = 0; same && i < q.length; i += 7) same = q[i] === r[i]; if (same) { M[name] = { same_as: `${s.type}_${s.w}x${s.h}_0` }; continue; } }
      M[name] = { ...(await E.lit(`art/structs/${name}`, a)), shadow: d.shadow || 40, glow: d.glow, mask: d.mask, round: d.round }; n++;
    }
    return n + ' buildings';
  });
  await step('plants', async () => {
    const { T } = E, M = (E.meta.plants = {});
    for (const id in T.THEMES) { const th = T.THEMES[id], dir = `art/themes/${id}/`; let i = 0; for (const c of T.makeBushSprites(th)) M[`${id}/bush_${i}`] = await E.lit(`${dir}bush_${i++}`, c); i = 0; for (const c of T.makeTreeSprites(th)) M[`${id}/tree_${i}`] = await E.lit(`${dir}tree_${i++}`, c); M[`${id}/crate`] = await E.lit(dir + 'crate', T.makeCrateSprite(th)); M[`${id}/barrel`] = await E.lit(dir + 'barrel', T.makeBarrelSprite(th)); }
    return Object.keys(M).length + ' sprites';
  });
  await step('walls', async () => {
    const { T } = E;
    // column = neighbour mask (1 north, 2 east, 4 south, 8 west has a wall), row = (ty & 3) * 4 + (tx & 3)
    E.meta.walls = { cell_px: [128, 176], cell_units: [64, 88], columns: 'neighbour mask: 1 N, 2 E, 4 S, 8 W', rows: '(ty & 3) * 4 + (tx & 3)', note: 'the lowest 24 units are the front face and hang over the tile below' };
    for (const id in T.THEMES) for (const kind of ['wall', 'brick']) { const S = new T.WallSet(T.THEMES[id], kind), c = T.makeCanvas(16 * 128, 16 * 176), g = c.getContext('2d'); for (let r = 0; r < 16; r++) for (let m = 0; m < 16; m++) g.drawImage(S.get(r & 3, r >> 2, m), m * 128, r * 176); await E.canvas(`art/themes/${id}/${kind}s`, c, 0.92); }
  });
  await step('ground', async () => {
    const { T } = E, M = (E.meta.ground = {}), P = 1024;
    for (const map of T.x.ALL_MAPS()) {
      const mode = map.exclusive || 'ffa', g = T.createGame({ mapId: map.id, mode, bots: mode === 'front' ? 15 : 3, size: 8, rule: 'zones', tickets: 300, scoreLimit: 30, timeLimit: 300, difficulty: 'normal', playerClass: 'striker', playerColor: '#3b7ff0', playerSkin: 'standard', playerName: 'You', armory: {}, quality: 'high' });
      const r = T.bakeGround(g, 1.5, 6e7), c = r.canvas, nx = Math.ceil(c.width / P), ny = Math.ceil(c.height / P);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const w = Math.min(P, c.width - x * P), h = Math.min(P, c.height - y * P), t = T.makeCanvas(w, h); t.getContext('2d').drawImage(c, -x * P, -y * P); await E.canvas(`art/ground/${map.id}_${x}_${y}`, t, 0.9); }
      M[map.id] = { px_per_unit: r.R, piece: P, nx, ny, w: c.width, h: c.height }; for (const k of ['waterMask', 'lavaMask']) if (r[k] && r[k].width > 1) { await E.canvas(`art/ground/${map.id}_${k === 'waterMask' ? 'water' : 'lava'}`, r[k]); M[map.id][k] = [r[k].width, r[k].height]; }
    }
    return Object.keys(M).join(', ');
  });
  await step('fx', async () => {
    const { T } = E, x = T.x; for (const v of [0, 1]) { const c = T.makeCanvas(112 * 16, 112), g = c.getContext('2d'); for (let f = 0; f < 16; f++) g.drawImage(T.getFireball(v, f), f * 112, 0); await E.canvas(`art/fx/fireball_${v}`, c); }
    let i = 0; for (const m of x.smokeMasks()) await E.canvas(`art/fx/smoke_${i++}`, E.img(m.N, m.N, (D, n) => { for (let q = 0; q < n; q++) { D[q * 4] = D[q * 4 + 1] = D[q * 4 + 2] = m.l[q] * 190; D[q * 4 + 3] = m.a[q] * 255; } }));
    for (const [k, col] of [['blue', '#3b7ff0'], ['red', '#e5463a'], ['amber', '#d8a03a']]) E.meta.mine = await E.lit(`art/fx/mine_${k}`, x.makeMineSprite(col)); await E.canvas('art/fx/shield', x.makeShieldSprite()); i = 1; for (const c of x.makeCrackSprites()) await E.canvas(`art/fx/crack_${i++}`, c);
  });
  await step('icons', async () => {
    const { T } = E, x = T.x, big = (f) => { const c = T.makeCanvas(192, 192), g = c.getContext('2d'); g.translate(96, 96); g.scale(4.8, 4.8); f(g); return c; };
    for (const id in x.POWERUPS) await E.canvas(`art/icons/item_${id}`, big((g) => x.drawItemBadge(g, id, 17)));
    for (const id of T.FRONT_IDS) await E.canvas(`art/icons/role_${id}`, big((g) => x.roleGlyph(g, id, 0, 0, 15, '#ffffff')));
    for (const id of new Set(T.FRONT_IDS.map((i) => T.CLASSES[i].ability))) await E.canvas(`art/icons/ability_${id}`, big((g) => { g.strokeStyle = g.fillStyle = '#ffffff'; x.HudMixin.prototype.abilityGlyph(g, id, 0, 0, 13); }));
    for (const id in T.MODULES) await window.save(`art/icons/module_${id}.svg`, btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${T.MODULES[id].i}"/></svg>`));
  });
  await step('data', async () => {
    const { T } = E, x = T.x, clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'function' ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v))), put = (n, o) => window.save(`data/${n}.json`, btoa(unescape(encodeURIComponent(JSON.stringify(clean(o), null, 1)))));
    const mods = {}; for (const id in T.MODULES) { const m = T.MODULES[id]; mods[id] = { name: m.n, rarity: m.r, max: m.max, text: Array.from({ length: m.max }, (_, l) => m.d(l + 1)) }; }
    const tanks = {}, machines = {}; for (const id in T.CLASSES) (T.FRONT_IDS.includes(id) || id === 'turret' ? tanks : machines)[id] = T.CLASSES[id];
    await put('tanks', { tanks, order: T.FRONT_IDS, roles: T.ROLES, role_tips: x.ROLE_TIP, ability_text: x.ABIL_TEXT, skins: x.SKINS, team_colors: x.TEAM_COLORS, ffa_colors: x.FFA_COLORS });
    await put('frontline', { squad_plan: x.SQUAD_PLAN, squad_names: x.SQUAD_NAMES, zone_perks: x.ZONE_PERK, heal: x.HEAL, shield_wave: x.WAVE, mark: x.MARK, lance: x.LANCE, smoke: x.SMOKE, titan_front_arc: x.FRONT_ARC, titan_front_damage: x.FRONT_CUT, titan_side_damage: x.SIDE_CUT, titan_road_speed: x.ROAD, turret_life: x.TURRET_LIFE });
    await put('survival', { machines, waves: T.WAVES, late_wave_themes: x.WAVE_THEMES, boss_order: x.BOSS_ORDER, modules: mods, max_modules: x.MAX_MODULES, rarity: x.RARITY, synergies: x.SYNERGIES, armory: T.ARMORY, shop: x.SHOP, loot: x.LOOT });
    await put('bots', { difficulty: T.DIFFICULTY, personalities: T.PERSONALITIES, names: x.BOT_NAMES, lines: x.BOT_LINES }); await put('items', { powerups: x.POWERUPS, weights: x.POWERUP_WEIGHTS }); await put('themes', T.THEMES);
    const TN = 'floor wall brick water lava ice bush boost teleporter'.split(' ');
    for (const m of x.ALL_MAPS()) { const P = T.parseMap(m), d = P.def, link = []; P.teleLink.forEach((v, i) => { if (v >= 0) link.push([i, v]); }); const boost = []; P.boostDir.forEach((v, i) => { if (P.tiles[i] === 7) boost.push([i, v]); });
      await put('maps/' + m.id, { id: m.id, name: m.name, theme: m.theme, blurb: m.blurb, tags: m.tags, w: P.w, h: P.h, tile_size: x.TILE, brick_hp: x.BRICK_HP, tile_names: TN, tiles: Array.from({ length: P.h }, (_, y) => Array.from(P.tiles.subarray(y * P.w, y * P.w + P.w)).join('')), props: P.props, item_spots: P.itemSpots, spawns: P.spawns, teleporters: link, boosts: boost, structs: P.structs, bridges: P.bridges, roads: P.roads, zones: d.zones, depot: d.depot, gates: d.gates, pois: d.pois, cells: d.cells, caches: d.caches }); }
    return x.ALL_MAPS().length + ' maps';
  });
  // sizes and offsets of every picture; a partial export only refreshes its own part
  const mf = path.join(out, 'data', 'art.json'), meta = await p.evaluate(() => JSON.parse(JSON.stringify(E.meta)));
  fs.mkdirSync(path.dirname(mf), { recursive: true }); fs.writeFileSync(mf, JSON.stringify({ ...(only && fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf)) : {}), ...meta }, null, 1));
  await b.close(); fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  console.log(`${n} files, ${(bytes / 1048576).toFixed(1)} MB, ${bad} errors -> ${out}`); process.exit(bad ? 1 : 0);
})();
