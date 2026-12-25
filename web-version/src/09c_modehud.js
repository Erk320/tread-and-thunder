// ============================================================
//  HUD: panels, armor, minimap, survival and frontline readouts
// ============================================================
const iconPaths = {};
function modIcon(ctx, id, x, y, size, color) {
  const m = MODULES[id]; if (!m) return; const p = iconPaths[id] || (iconPaths[id] = new Path2D(m.i));
  ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(p); ctx.restore();
}
function gearIcon(ctx, x, y, r, col = '#d9c48a') { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, q = (i >> 1) & 1 ? r * 0.76 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.moveTo(x + r * 0.34, y); ctx.arc(x, y, r * 0.34, 0, TAU, true); ctx.fill('evenodd'); }
function coreIcon(ctx, x, y, r) { ctx.fillStyle = '#ffb03a'; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff0c8'; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill(); }

// one small symbol per role, used in the squad list, the scoreboard and over allies
function roleGlyph(ctx, id, x, y, s, col, ring) {
  ctx.save(); ctx.translate(x, y); if (ring) { ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(0, 0, s * 1.55, 0, TAU); ctx.fill(); } ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = s * 0.34; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  if (id === 'guardian') { ctx.fillRect(-s * 0.28, -s, s * 0.56, s * 2); ctx.fillRect(-s, -s * 0.28, s * 2, s * 0.56); }
  else if (id === 'scout') { ctx.ellipse(0, 0, s, s * 0.6, 0, 0, TAU); ctx.lineWidth = s * 0.28; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, TAU); ctx.fill(); }
  else if (id === 'striker') { for (const k of [-0.1, 0.65]) { ctx.moveTo(-s * 0.75, s * (k + 0.2)); ctx.lineTo(0, s * (k - 0.6)); ctx.lineTo(s * 0.75, s * (k + 0.2)); } ctx.stroke(); }
  else if (id === 'titan') { ctx.moveTo(0, -s); ctx.lineTo(s * 0.85, -s * 0.65); ctx.quadraticCurveTo(s * 0.85, s * 0.5, 0, s); ctx.quadraticCurveTo(-s * 0.85, s * 0.5, -s * 0.85, -s * 0.65); ctx.closePath(); ctx.fill(); }
  else if (id === 'sapper') { ctx.lineWidth = s * 0.42; ctx.moveTo(-s * 0.7, s * 0.7); ctx.lineTo(s * 0.2, -s * 0.2); ctx.stroke(); ctx.beginPath(); ctx.arc(s * 0.4, -s * 0.4, s * 0.48, -0.1, Math.PI * 1.6); ctx.stroke(); }
  else if (id === 'longbow') { ctx.arc(0, 0, s * 0.6, 0, TAU); ctx.lineWidth = s * 0.26; ctx.stroke(); ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.moveTo(Math.cos(a) * s * 0.35, Math.sin(a) * s * 0.35); ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s); } ctx.stroke(); }
  else if (id === 'howitzer') { ctx.lineWidth = s * 0.28; ctx.moveTo(-s * 0.9, s * 0.8); ctx.quadraticCurveTo(-s * 0.1, -s * 1.5, s * 0.65, s * 0.2); ctx.stroke(); ctx.beginPath(); ctx.arc(s * 0.7, s * 0.6, s * 0.4, 0, TAU); ctx.fill(); }
  ctx.restore();
}

class HudModes {
  // both armies side by side, so 24 tanks fit on a phone
  drawBigScoreboard(ctx, game, rows) {
    const u = this.u, W = this.w, H = this.h, S = this.safe, n = Math.max(1, game.size), narrow = W < 560 * u, top = S.t + 8, rh = Math.min(21 * u, (H - top - S.b - 16) / (narrow ? n * 2 + 4 : n + 2.4)), k = clamp(rh / (21 * u), 0.62, 1), pw = Math.min(W - 20 - S.l - S.r, narrow ? 400 * u : 720 * u), ph = narrow ? rh * (n * 2 + 3.6) : rh * (n + 2.2), x = W / 2 - pw / 2, y = Math.max(top, H / 2 - ph / 2), cw = narrow ? pw : pw / 2;
    ctx.fillStyle = 'rgba(8,8,6,0.45)'; ctx.fillRect(0, 0, W, H); this.panel(ctx, x, y, pw, ph, 10, 0.94);
    for (const team of [0, 1]) {
      const cx = x + (narrow ? 0 : team * cw), cy = y + (narrow ? team * rh * (n + 1.7) : 0), list = rows.filter((t) => t.team === team).sort((a, b) => b.stats.score - a.stats.score), fs = 14 * u * k, col = [cx + 14, cx + 34 * k * u, cx + cw * 0.6, cx + cw * 0.7, cx + cw * 0.8, cx + cw - 14];
      this.txt(ctx, FRONT_TEAMS[team], col[0], cy + rh * 1.15, 16 * u * k, team ? '#ff9a90' : '#8fc0ff', 'left', FONT_D); ['K', 'D', 'A', 'Score'].forEach((h, i) => this.txt(ctx, h, col[i + 2], cy + rh * 1.15, fs * 0.92, 'rgba(239,227,194,0.65)', i === 3 ? 'right' : 'center'));
      list.forEach((t, i) => { const yy = cy + rh * (i + 2.1); if (t.isPlayer) { ctx.fillStyle = 'rgba(255,210,58,0.18)'; ctx.fillRect(cx + 6, yy - rh * 0.74, cw - 12, rh); } const c = t.isPlayer ? '#ffd23a' : game.mySquad() === t.squad ? SQUAD_COL : team ? '#ffb5ad' : '#b9d7ff'; roleGlyph(ctx, t.clsId, col[0] + 6 * u * k, yy - fs * 0.34, 5.2 * u * k, c); this.txt(ctx, t.name, col[1], yy, fs, c); [t.stats.kills, t.stats.deaths, t.stats.assists, Math.max(0, Math.round(t.stats.score))].forEach((v, j) => this.txt(ctx, String(v), col[j + 2], yy, fs, '#efe3c2', j === 3 ? 'right' : 'center')); });
    }
  }
  txt(ctx, s, x, y, size, color, align = 'left', font = FONT_U, weight = 700, stroke = 0) { ctx.font = font === FONT_D ? `${Math.round(size)}px ${FONT_D}` : `${weight} ${Math.round(size)}px ${FONT_U}`; ctx.textAlign = align; if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = stroke; ctx.strokeStyle = 'rgba(0,0,0,0.72)'; ctx.strokeText(s, x, y); } ctx.fillStyle = color; ctx.fillText(s, x, y); }
  tap(x, y, w, h, fn) { this.hud.taps.push({ x, y, w, h, fn }); }

  panel(ctx, x, y, w, h, r = 8, a = 0.62) {
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(48,46,37,${a})`); g.addColorStop(1, `rgba(18,17,13,${Math.min(1, a + 0.12)})`);
    ctx.fillStyle = g; rrect(ctx, x, y, w, h, r); ctx.fill(); ctx.strokeStyle = 'rgba(8,7,5,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(241,230,200,0.2)'; ctx.lineWidth = 1; rrect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(1, r - 1.5)); ctx.stroke();
  }

  // ---------- labels in screen space ----------
  drawLabels(ctx, game) {
    const u = this.u, p = game.player, big = game.big, mySq = p && p.squad; ctx.textBaseline = 'alphabetic';
    for (const t of game.tanks) {
      if (!t.alive || t.ghost || !this.inView(t.x, t.y, 80)) continue; const a = this.tankAlpha(t, game); if (a <= 0.2) continue;
      const [sx, sy] = this.toScreen(t.x, t.y), top = sy - (t.r + 16) * this.cz - 6, mob = t.sprites.machine, mate = mySq && t.squad === mySq, ally = p && !p.isEnemy(t);
      if (!t.isPlayer && !t.cls.boss) {
        const hr = t.hp / t.maxHp, showBar = mob ? hr < 0.995 : !(big && ally && !mate) || hr < 0.995, showName = !mob && !(big && ally && !mate), bw = (mob ? clamp(t.r * 1.7, 24, 52) : 38) * u, bh = (mob ? 3.4 : 4.5) * u;
        ctx.globalAlpha = a;
        if (showBar) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - bw / 2 - 1, top, bw + 2, bh + 2); t.hpG = t.hpG === undefined || t.hpG < hr ? hr : Math.max(hr, t.hpG - 0.012); ctx.fillStyle = '#fff1c8'; ctx.fillRect(sx - bw / 2, top + 1, bw * t.hpG, bh); ctx.fillStyle = mob && t.team === 1 ? '#ff6a3a' : ally ? (mate ? SQUAD_COL : '#5be37a') : hr > 0.5 ? '#5be37a' : hr > 0.25 ? '#ffc93a' : '#ff4b3a'; ctx.fillRect(sx - bw / 2, top + 1, bw * hr, bh); if (t.shield > 0) { ctx.fillStyle = '#6cc4ff'; ctx.fillRect(sx - bw / 2, top + 1, bw * Math.min(1, t.shield / 60), bh * 0.45); } }
        if (showName && t.squad) roleGlyph(ctx, t.clsId, sx, top - 21 * u, 5 * u, t.clsId === 'guardian' ? '#fff' : ally ? SQUAD_COL : '#ffc2ba', t.clsId === 'guardian' ? '#2f9a58' : 'rgba(14,13,10,0.6)');
        if (showName) this.txt(ctx, t.name, sx, top - 4, 12 * u, mate ? SQUAD_COL : game.isTeam ? (t.team === 0 ? '#8fc0ff' : '#ff9a90') : shade(t.color, 0.35), 'center', FONT_U, 700, 3);
        else if (big && ally && !mob && t.clsId === 'guardian') roleGlyph(ctx, 'guardian', sx, top - 7 * u, 5 * u, '#fff', '#2f9a58');
        else if (big && ally && !mob) { ctx.fillStyle = '#8fc0ff'; ctx.beginPath(); ctx.moveTo(sx, top + 1); ctx.lineTo(sx - 5 * u, top - 6 * u); ctx.lineTo(sx + 5 * u, top - 6 * u); ctx.fill(); }
        if (t.elite) this.txt(ctx, t.elite[0].toUpperCase() + t.elite.slice(1), sx, top - 4, 12 * u, t.aura, 'center', FONT_U, 700, 3);
      }
      if (t.chat) { const ca = Math.min(1, t.chat.t * 3, (t.chat.max - t.chat.t) * 6); ctx.globalAlpha = ca * a; ctx.font = `700 ${Math.round(13 * u)}px ${FONT_U}`; ctx.textAlign = 'center'; const tw = ctx.measureText(t.chat.text).width + 14, by = top - (t.isPlayer ? 8 : 24) * u - 18 * u; ctx.fillStyle = 'rgba(248,240,218,0.96)'; rrect(ctx, sx - tw / 2, by, tw, 20 * u, 6); ctx.fill(); ctx.beginPath(); ctx.moveTo(sx - 5, by + 20 * u - 1); ctx.lineTo(sx + 5, by + 20 * u - 1); ctx.lineTo(sx, by + 26 * u); ctx.fill(); ctx.fillStyle = '#1d1c18'; ctx.fillText(t.chat.text, sx, by + 14.5 * u); }
      ctx.globalAlpha = 1;
    }
    for (const tx of FX.texts) { if (!this.inView(tx.x, tx.y, 40)) continue; const [sx, sy] = this.toScreen(tx.x, tx.y), k = tx.life / tx.max, pop = k > 0.8 ? 1 + (k - 0.8) * 2.5 : 1; ctx.globalAlpha = Math.min(1, k * 2); this.txt(ctx, tx.str, sx, sy, tx.size * u * pop, tx.color, 'center', FONT_U, 700, 3); }
    ctx.globalAlpha = 1;
    if (p && p.alive) {
      for (const t of game.tanks) {
        if (!t.alive || t === p || t.ghost || t.sprites.machine && t.team === 0) continue; const enemy = p.isEnemy(t);
        if (enemy && !game.visible.has(t) && !t.marked && !t.cls.boss) continue; if (!enemy && (!game.isTeam || (big && t.squad !== mySq))) continue;
        this.edge(ctx, t.x, t.y, (ang) => { const k = t.cls.boss ? 1.9 : t.marked ? 1.3 : 1; ctx.rotate(ang); ctx.scale(k, k); ctx.fillStyle = enemy ? '#ff4b3a' : big ? SQUAD_COL : game.isTeam ? TEAM_COLORS[t.team] : t.color; ctx.globalAlpha = 0.88; ctx.beginPath(); ctx.moveTo(10 * u, 0); ctx.lineTo(-6 * u, -7 * u); ctx.lineTo(-3 * u, 0); ctx.lineTo(-6 * u, 7 * u); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(); });
      }
      ctx.globalAlpha = 1;
    }
  }
  // draws something pinned to the screen edge when the world point is out of view
  edge(ctx, wx, wy, draw, inset = 26) {
    const u = this.u, m = inset * u, [sx, sy] = this.toScreen(wx, wy), W = this.w, H = this.h; if (sx > 0 && sx < W && sy > 0 && sy < H) return false;
    const cx = W / 2, cy = H / 2, dx = sx - cx, dy = sy - cy, x0 = m + this.safe.l, x1 = W - m - this.safe.r, y0 = m + this.safe.t, y1 = H - m - this.safe.b, k = Math.min(dx > 0 ? (x1 - cx) / dx : dx < 0 ? (x0 - cx) / dx : 1e9, dy > 0 ? (y1 - cy) / dy : dy < 0 ? (y0 - cy) / dy : 1e9);
    let ex = cx + dx * k, ey = cy + dy * k; const pd = m * 0.75;
    for (let pass = 0; pass < 2; pass++) for (const r of this.avoid || []) { if (ex < r[0] - pd || ex > r[2] + pd || ey < r[1] - pd || ey > r[3] + pd) continue; let bd = 1e9, bx = ex, by = ey; for (const [qx, qy] of [[r[0] - pd - 1, ey], [r[2] + pd + 1, ey], [ex, r[1] - pd - 1], [ex, r[3] + pd + 1]]) { const d = Math.abs(qx - ex) + Math.abs(qy - ey); if (qx >= x0 - 2 && qx <= x1 + 2 && qy >= y0 - 2 && qy <= y1 + 2 && d < bd) { bd = d; bx = qx; by = qy; } } ex = bx; ey = by; }
    ctx.save(); ctx.translate(ex, ey); draw(Math.atan2(dy, dx)); ctx.restore(); ctx.globalAlpha = 1; return true;
  }

  // ---------- main ----------
  drawHUD(ctx, game, input) {
    const u = this.u, W = this.w, H = this.h, S = this.safe, p = game.player, mode = game.mode; this.hud.taps = []; this.hud.ability = null; ctx.textBaseline = 'alphabetic';
    const touch = input && input.mode === 'touch', ended = game.state === 'ended'; this.touch = touch; this.narrow = W < 620 * u;
    if (p && p.alive && p.hp < p.maxHp * 0.3) { const k = 0.5 + 0.5 * Math.sin(this.time * 6), g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.6); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${0.36 + 0.2 * k})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    for (const d of game.damageInd) { ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(d.a); const R = Math.min(W, H) * 0.3; ctx.globalAlpha = d.t; const g = ctx.createRadialGradient(0, 0, R * 0.9, 0, 0, R * 1.12); g.addColorStop(0, 'rgba(255,59,46,0)'); g.addColorStop(0.5, 'rgba(255,59,46,0.95)'); g.addColorStop(1, 'rgba(255,59,46,0)'); ctx.strokeStyle = g; ctx.lineWidth = R * 0.2; ctx.beginPath(); ctx.arc(0, 0, R, -0.32, 0.32); ctx.stroke(); ctx.restore(); } ctx.globalAlpha = 1;
    const pb = 40 * u, px = W - S.r - pb - 10, py = S.t + 10; this.pauseX = px;
    this.drawMinimap(ctx, game);
    if (mode === 'survival') this.drawWavePanel(ctx, game); else if (mode === 'front' && game.rule === 'zones') this.drawFrontPanel(ctx, game); else this.drawScorePanel(ctx, game);
    if (mode !== 'survival') this.drawFeed(ctx, game);
    this.panel(ctx, px, py, pb, pb, 8); ctx.fillStyle = '#efe3c2'; ctx.fillRect(px + pb * 0.33, py + pb * 0.28, pb * 0.12, pb * 0.44); ctx.fillRect(px + pb * 0.55, py + pb * 0.28, pb * 0.12, pb * 0.44); this.hud.pause = { x: px - 6, y: py - 6, w: pb + 12, h: pb + 12 };
    if (p) this.drawPlayerStatus(ctx, game, input);
    if (mode === 'survival' && !ended) this.drawSurvivalHUD(ctx, game, input); if (mode === 'front' && !ended) this.drawFrontHUD(ctx, game, input);
    if (touch && p && p.alive && !ended) this.drawSticks(ctx, input, game);
    if (input && input.mode === 'mouse' && p && p.alive && input.mouseIn) this.drawCrosshair(ctx, game, input);
    this.drawAnnouncements(ctx, game);
    // screen areas that edge markers must keep clear of
    const mm = this.mmRect, ab = this.hud.ability, surv = mode === 'survival', rows = surv ? Math.ceil(Object.keys(game.levels).length / 4) * 34 * u : mode === 'front' ? 78 * u : 0; this.avoid = [[0, 0, mm.x + mm.w, mm.y + mm.h + 6 + rows], [W / 2 - this.topW / 2, 0, W / 2 + this.topW / 2, this.topY], [W - S.r - (surv ? 84 : 58) * u, 0, W, surv ? S.t + 104 * u : mode === 'front' ? S.t + (66 + game.feed.length * 23) * u : S.t + 56 * u]];
    if (this.narrow) this.avoid[1] = [mm.x, 0, W, this.topY]; if (p) { const hw = Math.max(this.statusW / 2, surv ? (W / 2 - this.slotX) : 0); this.avoid.push([W / 2 - hw, surv && !(touch && H > W) ? this.slotY : this.statusY, W / 2 + hw, H]); if (surv && touch && H > W) this.avoid.push([this.slotX, this.slotY, W - this.slotX, this.slotY + this.slotS]); } if (ab) this.avoid.push([ab.x + 6, ab.y + 6, ab.x + ab.w - 6, ab.y + ab.h + 8 * u]);
    if (game.state === 'countdown') { const n = Math.ceil(game.countdown - 0.6); if (n >= 1) { const f = (game.countdown - 0.6) % 1, s = 1 + f * 0.6; ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.scale(s, s); ctx.globalAlpha = Math.min(1, 1.4 - f); this.txt(ctx, String(n), 0, 30 * u, 90 * u, '#ffd23a', 'center', FONT_D, 0, 8); ctx.restore(); let gs = 17 * u; const gt = game.goalText(); ctx.font = `700 ${gs}px ${FONT_U}`; gs *= Math.min(1, (W - 30) / ctx.measureText(gt).width); this.txt(ctx, gt, W / 2, H * 0.42 + 70 * u, gs, '#ffffff', 'center', FONT_U, 700, 4); } }
    if (p && !p.alive && !ended && !game.dep) this.drawDeathScreen(ctx, game);
    if (game.bigMap && !ended) this.drawBigMap(ctx, game);
    else if (input && input.showScores) { if (mode === 'survival') this.drawBigMap(ctx, game); else this.drawScoreboard(ctx, game); }
    if (Settings.showFps) this.txt(ctx, `${Math.round(this.fps)} fps`, S.l + 10, H - S.b - 8, 12 * u, '#9f9');
  }

  // fits a panel between the minimap and the pause button when the screen is narrow
  topSlot(pw, ph) { const mm = this.mmRect, left = mm.x + mm.w + 12, right = this.pauseX - 10; let x = this.w / 2 - pw / 2, k = 1; if (x < left || x + pw > right) { k = Math.min(1, (right - left) / pw); x = left + (right - left - pw * k) / 2; } const y = this.safe.t + 10; this.topY = y + ph * k; this.topW = pw * k; return { x, y, k }; }

  drawMinimap(ctx, game) {
    if (this.mmVer !== game.world.version || !this.minimap) this.buildMinimap(); const u = this.u, S = this.safe, w = game.world, mw = clamp(this.w * 0.17, this.narrow ? 96 : 116, game.big || game.mode === 'survival' ? 230 : 200), mh = mw * (w.h / w.w), x = S.l + 13, y = S.t + 13;
    this.panel(ctx, x - 5, y - 5, mw + 10, mh + 10, 7, 0.85); this.mmRect = { x, y, w: mw, h: mh }; this.paintMap(ctx, game, x, y, mw, mh, false);
    if (game.mode === 'survival' || game.big) this.tap(x - 5, y - 5, mw + 10, mh + 10, () => { game.bigMap = !game.bigMap; Sound.play('click'); }); void u;
  }
  paintMap(ctx, game, x, y, mw, mh, big) {
    const w = game.world, sx = mw / w.pxW, sy = mh / w.pxH, p = game.player, now = game.time, q = big ? 1.7 : 1, u = this.u; ctx.save(); ctx.beginPath(); ctx.rect(x, y, mw, mh); ctx.clip();
    ctx.drawImage(this.minimap, x, y, mw, mh);
    if (game.fogC) { ctx.globalAlpha = 0.93; ctx.imageSmoothingEnabled = true; ctx.drawImage(game.fogC, x, y, mw, mh); ctx.globalAlpha = 1; }
    const X = (v) => x + v * sx, Y = (v) => y + v * sy, dot = (a, b, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(a), Y(b), r * q, 0, TAU); ctx.fill(); };
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1;
    if (game.zones && game.rule === 'zones') for (const z of game.zones) { const c = z.owner < 0 ? '#efe3c2' : TEAM_COLORS[z.owner], r = (big ? 13 : 7) * (z.contested ? 1 + 0.15 * Math.sin(now * 9) : 1); ctx.globalAlpha = 0.3; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(z.x), Y(z.y), z.r * sx, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = c; rrect(ctx, X(z.x) - r, Y(z.y) - r, r * 2, r * 2, 2.5); ctx.fill(); ctx.strokeStyle = game.mySquad() && game.mySquad().zone === z ? '#ffffff' : 'rgba(0,0,0,0.7)'; ctx.lineWidth = game.mySquad() && game.mySquad().zone === z ? 2 : 1; ctx.stroke(); this.txt(ctx, z.id, X(z.x), Y(z.y) + r * 0.62, r * 1.7, z.owner < 0 ? '#2a271f' : '#fff', 'center'); if (big) this.txt(ctx, z.name, X(z.x), Y(z.y) + r + 14 * u, 13 * u, '#fff', 'center', FONT_U, 700, 3); }
    if (game.pois) {
      const seen = (o) => game.seenAt(o.x, o.y), mast = game.poi('mast').on, d = game.depot; ctx.fillStyle = '#ffd23a'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, r = (i & 1 ? 2.4 : 5.6) * q; ctx.lineTo(X(d.x) + Math.cos(a) * r, Y(d.y) + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); if (big) this.txt(ctx, 'Depot', X(d.x), Y(d.y) + 20 * u, 13 * u, '#ffe9a8', 'center', FONT_U, 700, 3);
      for (const o of game.pois) if (o.found || seen(o)) { const r = 4.4 * q; ctx.fillStyle = o.on ? '#7ee08a' : '#ffb03a'; ctx.beginPath(); ctx.moveTo(X(o.x), Y(o.y) - r); ctx.lineTo(X(o.x) + r, Y(o.y)); ctx.lineTo(X(o.x), Y(o.y) + r); ctx.lineTo(X(o.x) - r, Y(o.y)); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#000'; ctx.stroke(); if (big) this.txt(ctx, o.name + (o.on ? '' : o.id === 'vault' ? ` ${Math.min(3, game.cellsHeld)}/3` : ''), X(o.x), Y(o.y) + r + 13 * u, 13 * u, o.on ? '#b6f2be' : '#ffd9a0', 'center', FONT_U, 700, 3); }
      for (const c of game.caches) if (c.on && (seen(c) && (mast || c.supply || big) || c.supply)) { ctx.fillStyle = c.supply ? '#fff' : '#d8b04a'; ctx.fillRect(X(c.x) - 2 * q, Y(c.y) - 2 * q, 4 * q, 4 * q); }
      for (const c of game.cells) if (!c.taken && seen(c)) dot(c.x, c.y, 2.8, '#4fe0ff');
      for (const g of game.warnings) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(now * 14); dot(g.x, g.y, 5, '#ff3a1e'); ctx.globalAlpha = 1; }
      for (const m of game.mobs) if (mast || m.marked || m.cls.boss || game.visible.has(m)) dot(m.x, m.y, m.cls.boss ? 5 : m.r > 24 ? 3.2 : 2.3, '#ff5146');
      for (const t of game.tanks) if (t.alive && t.clsId === 'sentry') dot(t.x, t.y, 2.4, '#b8d070');
    } else {
      for (const it of game.items) dot(it.x, it.y, big ? 2 : game.big ? 1.8 : 2.6, POWERUPS[it.type].color);
      for (const c of game.drops || []) { ctx.fillStyle = '#fff'; ctx.fillRect(X(c.x) - 2.6 * q, Y(c.y) - 2.6 * q, 5.2 * q, 5.2 * q); }
      for (const t of game.tanks) { if (!t.alive || t === p) continue; let show = false, col = t.color; if (!p || !p.isEnemy(t)) { show = game.isTeam || !p; col = t.turretOf ? '#e0ab2e' : game.big && p && t.squad === p.squad ? SQUAD_COL : game.isTeam ? TEAM_COLORS[t.team] : t.color; } else { if (game.visible.has(t)) show = true; else if (game.isTeam) { const f = game.teamIntel[p.team].get(t.id); if (f && now - f.t < (f.ping ? 1.8 : 0.4)) { show = true; if (f.ping) { dot(f.x, f.y, 2.6, '#ff5146'); continue; } } } col = game.isTeam ? '#ff5146' : t.color; } if (!show) continue; ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y), (game.big ? 2.7 : 3.3) * q, 0, TAU); ctx.fill(); ctx.stroke(); }
    }
    for (const s of game.strikes || []) { ctx.globalAlpha = 0.6; ctx.strokeStyle = s.col; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(X(s.x), Y(s.y), 3.4 * q, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    if (game.radarPing > 0) { ctx.globalAlpha = Math.min(1, game.radarPing) * 0.6; ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 1.5; const z = game.zones[2]; ctx.beginPath(); ctx.arc(X(z.x), Y(z.y), (1.6 - game.radarPing) * mw * 0.45, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    if (p && p.alive) { ctx.save(); ctx.translate(X(p.x), Y(p.y)); ctx.rotate(p.angle); ctx.scale(q, q); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4.5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    if (!big) { const v = this.view, x0 = clamp(v.x0, 0, w.pxW), y0 = clamp(v.y0, 0, w.pxH); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(X(x0), Y(y0), (clamp(v.x1, 0, w.pxW) - x0) * sx, (clamp(v.y1, 0, w.pxH) - y0) * sy); }
    ctx.restore();
  }
  drawBigMap(ctx, game) {
    const u = this.u, W = this.w, H = this.h, w = game.world, S = this.safe, asp = w.w / w.h; let mw = Math.min(W - 36 - S.l - S.r, (H - 84 * u - S.t - S.b) * asp); const mh = mw / asp, x = W / 2 - mw / 2, y = H / 2 - mh / 2 + 12 * u;
    ctx.fillStyle = 'rgba(8,8,6,0.5)'; ctx.fillRect(0, 0, W, H); this.panel(ctx, x - 9, y - 32 * u, mw + 18, mh + 32 * u + 9, 10, 0.96); this.txt(ctx, game.def.name, x, y - 10 * u, 19 * u, '#f1e6c8', 'left', FONT_D); this.txt(ctx, game.big && game.rule === 'zones' ? 'Tap a sector to send your squad' : this.touch ? 'Tap to close' : 'Tab to close', x + mw, y - 11 * u, 14 * u, 'rgba(241,230,200,0.7)', 'right'); this.paintMap(ctx, game, x, y, mw, mh, true);
    if (game.bigMap) { this.hud.taps.unshift({ x: 0, y: 0, w: W, h: H, fn: () => { game.bigMap = false; } }); if (game.big && game.rule === 'zones') for (const z of game.zones) { const r = 26 * u; this.hud.taps.unshift({ x: x + (z.x / w.pxW) * mw - r, y: y + (z.y / w.pxH) * mh - r, w: r * 2, h: r * 2, fn: () => { game.orderSquad(z.i); game.bigMap = false; } }); } }
  }

  // ---------- score panels ----------
  drawScorePanel(ctx, game) {
    const u = this.u, lim = game.cfg.scoreLimit, p = game.player, W2 = 236 * u, Hh = 47 * u, o = this.topSlot(W2, Hh); ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.k, o.k); this.panel(ctx, 0, 0, W2, Hh, 8); const late = game.timeLeft < 30;
    if (game.isTeam) {
      const bw = 76 * u; for (const team of [0, 1]) { const bx = team ? W2 - 11 * u - bw : 11 * u, fw = bw * Math.min(1, game.teamScore[team] / lim); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx, Hh - 12 * u, bw, 5 * u); ctx.fillStyle = TEAM_COLORS[team]; ctx.fillRect(team ? bx + bw - fw : bx, Hh - 12 * u, fw, 5 * u); this.txt(ctx, String(game.teamScore[team]), bx + bw / 2, 27 * u, 24 * u, team ? '#ff9a90' : '#8fc0ff', 'center', FONT_D); }
      this.txt(ctx, this.fmtTime(game.timeLeft), W2 / 2, 23 * u, 19 * u, late ? '#ff6b5e' : '#efe3c2', 'center'); this.txt(ctx, `first to ${lim}`, W2 / 2, 39 * u, 12 * u, 'rgba(239,227,194,0.66)', 'center');
    } else {
      const st = game.standings(), place = st.indexOf(p) + 1, L = st[0], n = place, ord = n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'), ln = L.name.length > 11 ? L.name.slice(0, 10) + '…' : L.name; this.txt(ctx, this.fmtTime(game.timeLeft), W2 / 2, 21 * u, 19 * u, late ? '#ff6b5e' : '#efe3c2', 'center'); if (p) this.txt(ctx, `You ${game.frags(p)} · ${ord}`, 11 * u, 39 * u, 13.500 * u, '#fff'); this.txt(ctx, `${L === p ? 'Leading' : ln} ${game.frags(L)}/${lim}`, W2 - 11 * u, 39 * u, 13.500 * u, L === p ? '#ffd23a' : shade(L.color, 0.3), 'right');
    }
    ctx.restore(); this.hud.score = { x: o.x, y: o.y, w: W2 * o.k, h: Hh * o.k };
  }
  drawFrontPanel(ctx, game) {
    const u = this.u, W2 = 292 * u, H1 = 42 * u, o = this.topSlot(W2, H1 + 38 * u), t = this.time; ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.k, o.k); this.panel(ctx, 0, 0, W2, H1, 8); const max = game.cfg.tickets, bw = 98 * u;
    for (const team of [0, 1]) { const bx = team ? W2 - 10 * u - bw : 10 * u, f = game.tickets[team] / max, fw = bw * f, bleed = game.bleed === team; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx, H1 - 12 * u, bw, 6 * u); ctx.fillStyle = TEAM_COLORS[team]; ctx.fillRect(team ? bx + bw - fw : bx, H1 - 12 * u, fw, 6 * u); ctx.globalAlpha = bleed ? 0.7 + 0.3 * Math.sin(t * 7) : 1; this.txt(ctx, String(Math.ceil(game.tickets[team])), team ? bx + bw : bx, 24 * u, 23 * u, team ? '#ff9a90' : '#8fc0ff', team ? 'right' : 'left', FONT_D); if (bleed) for (let i = 0; i < game.own[1 - team] - game.own[team] && i < 3; i++) { const ax = team ? bx + 12 * u + i * 9 * u : bx + bw - 12 * u - i * 9 * u, ay = 16 * u + Math.sin(t * 5 + i) * 2; ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(ax - 4 * u, ay - 3 * u); ctx.lineTo(ax + 4 * u, ay - 3 * u); ctx.lineTo(ax, ay + 4 * u); ctx.fill(); } ctx.globalAlpha = 1; }
    this.txt(ctx, 'tickets', W2 / 2, 17 * u, 13 * u, 'rgba(239,227,194,0.72)', 'center'); this.txt(ctx, this.fmtTime(game.timeLeft), W2 / 2, 33 * u, 15 * u, '#efe3c2', 'center');
    const sq = game.mySquad(), gap = 40 * u, y = H1 + 20 * u;
    game.zones.forEach((z, i) => { const x = W2 / 2 + (i - 2) * gap, r = 14 * u, c = z.owner < 0 ? '#cfc4a2' : TEAM_COLORS[z.owner], mine = sq && sq.zone === z; ctx.fillStyle = 'rgba(14,13,10,0.72)'; ctx.beginPath(); ctx.arc(x, y, r + 4 * u, 0, TAU); ctx.fill(); if (z.flash > 0 || z.contested) { ctx.globalAlpha = z.contested ? 0.4 + 0.35 * Math.sin(t * 10) : z.flash; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r + 4 * u, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; } ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); if (Math.abs(z.prog) < 0.995 && (z.moving || Math.abs(z.prog) > 0.02)) { ctx.strokeStyle = TEAM_COLORS[z.prog >= 0 ? 0 : 1]; ctx.lineWidth = 3.4 * u; ctx.beginPath(); ctx.arc(x, y, r + 2 * u, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(z.prog)); ctx.stroke(); } this.txt(ctx, z.id, x, y + 6 * u, 17 * u, z.owner < 0 ? '#2a271f' : '#fff', 'center', FONT_D); if (mine) { ctx.strokeStyle = SQUAD_COL; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 5.500 * u, 0, TAU); ctx.stroke(); } this.tap(o.x + (x - gap / 2) * o.k, o.y + (y - 19 * u) * o.k, gap * o.k, 40 * u * o.k, () => game.orderSquad(i)); });
    ctx.restore(); this.hud.score = { x: o.x, y: o.y, w: W2 * o.k, h: H1 * o.k };
  }

  // ---------- armor, power-ups, ability ----------
  drawPlayerStatus(ctx, game, input) {
    const p = game.player, u = this.u, W = this.w, H = this.h, S = this.safe, touch = this.touch, bw = Math.min(250 * u, touch ? W - 2 * (input.stickR * 2 + 46 * u) - S.l - S.r : W * 0.4), bh = 15 * u, x = W / 2 - bw / 2, y = H - S.b - bh - 13 * u; this.statusY = y - 22 * u; this.statusW = bw + 20;
    this.panel(ctx, x - 8, y - 22 * u, bw + 16, bh + 30 * u, 8, 0.66); const hr = p.alive ? clamp(p.hp / p.maxHp, 0, 1) : 0, col = hr > 0.5 ? '#4fd36b' : hr > 0.25 ? '#ffc93a' : '#ff4b3a'; this.hpGhost = this.hpGhost < hr ? hr : Math.max(hr, this.hpGhost - 0.006);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y, bw, bh); ctx.fillStyle = '#fff1c8'; ctx.fillRect(x, y, bw * this.hpGhost, bh); const g = ctx.createLinearGradient(0, y, 0, y + bh); g.addColorStop(0, shade(col, 0.35)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -0.35)); ctx.fillStyle = g; ctx.fillRect(x, y, bw * hr, bh);
    if (game.big && p.healedBy && game.time - p.healedT < 0.4) { ctx.fillStyle = `rgba(88,208,124,${0.35 + 0.25 * Math.sin(this.time * 9)})`; ctx.fillRect(x - 3, y - 3, bw + 6, 3); ctx.fillRect(x - 3, y + bh, bw + 6, 3); this.txt(ctx, `Repaired by ${p.healedBy.name}`, W / 2, y - 6 * u, 12.5 * u, '#a9ffc6', 'center'); }
    if (p.shield > 0) { ctx.fillStyle = 'rgba(108,196,255,0.95)'; ctx.fillRect(x, y + bh * 0.62, bw * Math.min(1, p.shield / 60), bh * 0.38); } if (game.barrierMax > 0) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y - 5 * u, bw, 3.4 * u); ctx.fillStyle = '#7fd8ff'; ctx.fillRect(x, y - 5 * u, bw * (game.barrier / game.barrierMax), 3.4 * u); }
    ctx.fillStyle = 'rgba(12,11,8,0.6)'; const seg = Math.max(4, Math.round(p.maxHp / 20)); for (let i = 1; i < seg; i++) ctx.fillRect(x + (bw * i) / seg - 0.75, y, 1.5, bh); const ty = y - (game.barrierMax ? 8 : 6) * u; this.txt(ctx, p.cls.name, x, ty, 13.500 * u, '#efe3c2'); this.txt(ctx, `${Math.ceil(p.hp)} / ${p.maxHp}`, x + bw, ty, 13.500 * u, '#efe3c2', 'right');
    const act = []; if (p.weapon) act.push([p.weapon, p.weaponT / POWERUPS[p.weapon].dur]); for (const k of ['speed', 'rapid', 'damage', 'cloak']) if (p.pw[k] > 0) act.push([k, p.pw[k] / POWERUPS[k].dur]); if (p.shield > 0) act.push(['shield', p.shieldT / POWERUPS.shield.dur]);
    const isz = 27 * u, surv = game.mode === 'survival'; this.slotGeom(game); let ix = W / 2 - (act.length * (isz + 7)) / 2 + 3; const iy = (surv ? this.slotY : this.statusY) - isz - 9 * u;
    for (const [type, f] of act) { ctx.save(); ctx.translate(ix + isz / 2, iy + isz / 2); ctx.fillStyle = 'rgba(14,13,10,0.66)'; ctx.beginPath(); ctx.arc(0, 0, isz / 2 + 3, 0, TAU); ctx.fill(); ctx.strokeStyle = POWERUPS[type].color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, isz / 2 + 1.5, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(f, 0, 1)); ctx.stroke(); ctx.drawImage(getItemSprite(type), -isz * 0.42, -isz * 0.42, isz * 0.84, isz * 0.84); ctx.restore(); ix += isz + 7; } this.actY = act.length ? iy : iy + isz + 6 * u;
    if (!p.alive || game.state === 'ended') return; let ax, ay, rr; if (touch) { ax = input.abilityBtn.x; ay = input.abilityBtn.y; rr = input.abilityBtn.r; } else { rr = 21 * u; ax = x + bw + 20 + rr; ay = y - 15 * u; }
    const ready = p.abilityT <= 0; if (ready) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32 + 0.16 * Math.sin(this.time * 5); ctx.drawImage(getGlow('#e2412b'), ax - rr * 1.9, ay - rr * 1.9, rr * 3.8, rr * 3.8); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    const bg = ctx.createLinearGradient(0, ay - rr, 0, ay + rr); if (ready) { bg.addColorStop(0, '#f2614b'); bg.addColorStop(1, '#b8301d'); } else { bg.addColorStop(0, 'rgba(52,50,41,0.86)'); bg.addColorStop(1, 'rgba(20,19,15,0.86)'); } ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(ax, ay, rr, 0, TAU); ctx.fill(); if (!ready) { ctx.fillStyle = 'rgba(239,227,194,0.28)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.arc(ax, ay, rr, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.abilityT / (p.abilityMax || p.cls.abilityCd))); ctx.closePath(); ctx.fill(); } ctx.beginPath(); ctx.arc(ax, ay, rr, 0, TAU); ctx.strokeStyle = 'rgba(8,7,5,0.8)'; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = ready ? '#ffd9cf' : 'rgba(239,227,194,0.4)'; ctx.lineWidth = 2; ctx.stroke();
    this.abilityGlyph(ctx, p.cls.ability, ax, ay, rr * 0.5); this.txt(ctx, ready ? (touch ? p.cls.abilityName : `${p.cls.abilityName} · Space`) : `${Math.ceil(p.abilityT)}s`, ax, ay + rr + 14 * u, 12.500 * u, '#efe3c2', 'center', FONT_U, 700, 3); this.hud.ability = { x: ax - rr - 10, y: ay - rr - 10, w: rr * 2 + 20, h: rr * 2 + 20 };
  }

  // ---------- survival ----------
  slotGeom(game) { const u = this.u, n = game.slots ? game.slots.length : 0, s = Math.max(this.touch ? 44 : 40, 42 * u), g = 6 * u, tall = this.touch && this.h > this.w; this.slotS = s; this.slotX = this.w / 2 - (n * (s + g) - g) / 2; this.slotY = tall ? this.h - this.safe.b - 2 * App.input.stickR - 80 * u - s : this.statusY - s - 9 * u; this.slotG = g; }
  drawWavePanel(ctx, game) {
    const u = this.u, W2 = 250 * u, Hh = 47 * u, o = this.topSlot(W2, Hh), rest = game.phase === 'rest', t = this.time; ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.k, o.k); this.panel(ctx, 0, 0, W2, Hh, 8);
    const left = game.queue.reduce((s, q) => s + q.ids.length, 0) + game.mobs.filter((m) => !m.minion).length + game.warnings.reduce((s, q) => s + q.ids.length, 0);
    if (rest) { this.txt(ctx, game.wave ? `Wave ${game.wave + 1} next` : 'Scout the valley', 12 * u, 21 * u, 17 * u, '#efe3c2', 'left', FONT_D); this.txt(ctx, `Machines in ${this.fmtTime(game.restT)}`, 12 * u, 38 * u, 14 * u, game.restT < 6 ? '#ff8a6a' : 'rgba(239,227,194,0.8)'); const bx = W2 - 84 * u, bw = 76 * u; const g = ctx.createLinearGradient(0, 8 * u, 0, 39 * u); g.addColorStop(0, '#f2614b'); g.addColorStop(1, '#b8301d'); ctx.fillStyle = g; rrect(ctx, bx, 8 * u, bw, 31 * u, 5); ctx.fill(); ctx.strokeStyle = 'rgba(255,220,205,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(); this.txt(ctx, this.touch ? 'Start' : 'Start · N', bx + bw / 2, 28.500 * u, 15 * u, '#fff', 'center'); this.tap(o.x + (bx - 6) * o.k, o.y, (bw + 14) * o.k, Hh * o.k, () => game.startWave()); ctx.fillStyle = 'rgba(232,195,90,0.85)'; ctx.fillRect(3 * u, Hh - 4 * u, (W2 - 6 * u) * clamp(game.restT / game.restMax, 0, 1), 2.4 * u); }
    else { this.txt(ctx, `Wave ${game.wave}`, 12 * u, 22 * u, 19 * u, '#ff9a7a', 'left', FONT_D); this.txt(ctx, `${left} left`, W2 - 12 * u, 22 * u, 17 * u, '#efe3c2', 'right'); const f = game.total ? clamp(1 - left / game.total, 0, 1) : 0; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(12 * u, 31 * u, W2 - 24 * u, 7 * u); ctx.fillStyle = '#ff7a4a'; ctx.fillRect(12 * u, 31 * u, (W2 - 24 * u) * f, 7 * u); }
    ctx.restore(); void t; this.hud.score = null;
    const b = game.boss; if (b && b.alive) { const lx = this.mmRect.x + this.mmRect.w + 15, bw = this.narrow ? Math.min(400 * u, this.w - lx - 84 * u) : Math.min(400 * u, this.w * 0.56), x = this.narrow ? lx : this.w / 2 - bw / 2, y = this.topY + 22 * u, hr = b.hp / b.maxHp; game.bossGhost = Math.max(hr, game.bossGhost - 0.004); this.panel(ctx, x - 7, y - 17 * u, bw + 14, 33 * u, 6, 0.72); this.txt(ctx, b.name, x, y - 2 * u, 15 * u, '#ffb39f', 'left', FONT_D); this.txt(ctx, `${Math.ceil(hr * 100)}%`, x + bw, y - 2 * u, 14 * u, '#efe3c2', 'right'); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y + 3 * u, bw, 8 * u); ctx.fillStyle = '#fff1c8'; ctx.fillRect(x, y + 3 * u, bw * game.bossGhost, 8 * u); const g = ctx.createLinearGradient(0, y, 0, y + 11 * u); g.addColorStop(0, '#ff8a5a'); g.addColorStop(1, '#c2281a'); ctx.fillStyle = g; ctx.fillRect(x, y + 3 * u, bw * hr, 8 * u); ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x + bw / 2 - 1, y + 3 * u, 2, 8 * u); this.topY = y + 16 * u; this.topW = Math.max(this.topW, bw); }
  }
  pillBtn(ctx, x, y, w, h, label, o = {}) { const u = this.u; if (o.prog !== undefined) { this.panel(ctx, x, y, w, h, h / 2, 0.8); ctx.save(); rrect(ctx, x + 3, y + 3, w - 6, h - 6, h / 2 - 3); ctx.clip(); ctx.fillStyle = o.color || '#c89a2e'; ctx.fillRect(x + 3, y + 3, (w - 6) * clamp(o.prog, 0, 1), h - 6); ctx.restore(); } else { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#e8c35a'); g.addColorStop(1, '#a87c22'); ctx.fillStyle = g; rrect(ctx, x, y, w, h, 7); ctx.fill(); ctx.strokeStyle = 'rgba(20,16,6,0.8)'; ctx.lineWidth = 2; ctx.stroke(); } this.txt(ctx, label, x + w / 2, y + h / 2 + 5.500 * u, 16 * u, o.prog !== undefined ? '#fff' : '#241d0a', 'center', FONT_U, 700, o.prog !== undefined ? 3 : 0); }
  drawSurvivalHUD(ctx, game, input) {
    const u = this.u, W = this.w, H = this.h, S = this.safe, p = game.player, t = this.time, mm = this.mmRect;
    // scrap, cores, lives
    let rx = W - S.r - 12, ry = S.t + 72 * u; const pop = 1 + 0.25 * Math.max(0, game.scrapPop || 0); ctx.save(); ctx.translate(rx, ry); ctx.scale(pop, pop); this.txt(ctx, String(game.scrap), 0, 0, 21 * u, '#f3dc9a', 'right', FONT_D, 0, 4); const sw = ctx.measureText(String(game.scrap)).width; gearIcon(ctx, -sw - 13 * u, -7 * u, 8.500 * u); ctx.restore();
    ry += 22 * u; this.txt(ctx, String(game.cores), rx, ry, 16 * u, '#ffcf8a', 'right', FONT_D, 0, 3); coreIcon(ctx, rx - ctx.measureText(String(game.cores)).width - 12 * u, ry - 5.500 * u, 7 * u);
    if (game.lives > 0) { ry += 20 * u; const hx = rx - 8 * u; modIcon(ctx, 'wind', hx, ry - 5 * u, 17 * u, '#ff9a90'); if (game.lives > 1) this.txt(ctx, `${game.lives}`, hx - 13 * u, ry, 15 * u, '#ff9a90', 'right', FONT_U, 700, 3); }
    if (game.cellsHeld && !game.poi('vault').on) { ry += 20 * u; this.txt(ctx, `${Math.min(3, game.cellsHeld)}/3 cells`, rx, ry, 15 * u, '#7ff0ff', 'right', FONT_U, 700, 3); }
    if (game.combo > 4) { ry += 24 * u; this.txt(ctx, `${game.combo} chain`, rx, ry, 19 * u, '#ffd23a', 'right', FONT_D, 0, 4); ctx.fillStyle = '#ffd23a'; ctx.fillRect(rx - 60 * u * clamp(game.comboT / 2.6, 0, 1), ry + 4 * u, 60 * u * clamp(game.comboT / 2.6, 0, 1), 3); }
    // fitted modules under the minimap
    const own = Object.keys(game.levels).filter((k) => game.levels[k] > 0), ms = 25 * u; own.forEach((id, i) => { const x = mm.x - 4 + (i % 4) * (ms + 4), y = mm.y + mm.h + 12 + Math.floor(i / 4) * (ms + 9), m = MODULES[id], c = RARITY[m.r].c; ctx.fillStyle = 'rgba(18,17,13,0.74)'; rrect(ctx, x, y, ms, ms, 4); ctx.fill(); ctx.strokeStyle = c; ctx.globalAlpha = 0.65; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1; modIcon(ctx, id, x + ms / 2, y + ms / 2, ms * 0.68, '#f1e6c8'); for (let k = 0; k < game.levels[id]; k++) { ctx.fillStyle = c; ctx.fillRect(x + 2 + k * (ms / 5), y + ms + 2, ms / 5 - 1.6, 2.6); } });
    // gear slots
    const s = this.slotS, g = this.slotG; if (p.alive) game.slots.forEach((q, i) => {
      const x = this.slotX + i * (s + g), y = this.slotY; ctx.globalAlpha = q ? 1 : 0.55; this.panel(ctx, x, y, s, s, 7, 0.7); ctx.globalAlpha = 1; if (!this.touch) this.txt(ctx, String(i + 1), x + 5, y + 13 * u, 12 * u, 'rgba(241,230,200,0.75)'); if (!q) return;
      if (q.flash > 0) { ctx.globalAlpha = q.flash * 0.8; ctx.fillStyle = POWERUPS[q.type].color; rrect(ctx, x, y, s, s, 7); ctx.fill(); ctx.globalAlpha = 1; } const z = s * 0.74 * (1 + 0.2 * Math.max(0, q.flash)); ctx.drawImage(getItemSprite(q.type), x + s / 2 - z / 2, y + s / 2 - z / 2, z, z); if (q.n > 1) { ctx.fillStyle = '#17150f'; ctx.beginPath(); ctx.arc(x + s - 7 * u, y + s - 7 * u, 8.500 * u, 0, TAU); ctx.fill(); this.txt(ctx, String(q.n), x + s - 7 * u, y + s - 2.500 * u, 13.500 * u, '#ffe9a8', 'center'); }
      this.tap(x - g / 2, y - 4, s + g, s + 8, () => game.useSlot(i));
    });
    // context action
    let ay = this.actY - 40 * u; if (p.alive && game.near) { const q = game.near, locked = q.id === 'vault' && game.cellsHeld < 3, w = 218 * u; this.pillBtn(ctx, W / 2 - w / 2, ay, w, 32 * u, locked ? `Vault: ${game.cellsHeld} of 3 power cells` : { mast: 'Raising the signal', power: 'Starting the windmill', battery: 'Loading the howitzer', repair: 'Opening the repair bay', bomber: 'Salvaging the bomber', vault: 'Opening the vault' }[q.id], { prog: locked ? 0 : q.prog }); }
    else if (game.nearDepot() && !game.dialog) { const w = 176 * u, h = 36 * u; this.pillBtn(ctx, W / 2 - w / 2, ay - 4, w, h, this.touch ? 'Open workshop' : 'Open workshop · B'); this.tap(W / 2 - w / 2 - 6, ay - 10, w + 12, h + 12, () => game.openShop()); }
    // edge markers: gates, supplies, landmarks, depot
    if (p.alive) {
      for (const w of game.warnings) this.edge(ctx, w.x, w.y, (a) => { const k = 1 + 0.18 * Math.sin(t * 14); ctx.scale(k, k); ctx.fillStyle = '#ff3a1e'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -12 * u); ctx.lineTo(12 * u, 9 * u); ctx.lineTo(-12 * u, 9 * u); ctx.closePath(); ctx.fill(); ctx.stroke(); this.txt(ctx, '!', 0, 6.500 * u, 16 * u, '#fff', 'center'); void a; }, 30);
      for (const c of game.caches) if (c.supply && c.on) this.edge(ctx, c.x, c.y, () => { ctx.fillStyle = '#e8c35a'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2; ctx.fillRect(-7 * u, -6 * u, 14 * u, 12 * u); ctx.strokeRect(-7 * u, -6 * u, 14 * u, 12 * u); ctx.fillStyle = '#2a271f'; ctx.fillRect(-7 * u, -1.5 * u, 14 * u, 2.4 * u); this.txt(ctx, `${Math.round(dist(p.x, p.y, c.x, c.y) / 10)} m`, 0, 19 * u, 12 * u, '#ffe9a8', 'center', FONT_U, 700, 3); }, 30);
      if (game.phase === 'rest') { const mk = (o, col, label) => this.edge(ctx, o.x, o.y, () => { ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -8 * u); ctx.lineTo(8 * u, 0); ctx.lineTo(0, 8 * u); ctx.lineTo(-8 * u, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); this.txt(ctx, label, 0, 21 * u, 12.500 * u, '#fff', 'center', FONT_U, 700, 3); }, 34); if (game.wave) mk({ x: game.depot.sx, y: game.depot.sy }, '#7ee08a', 'Depot'); for (const q of game.pois) if (q.found && !q.on && (q.id !== 'vault' || game.cellsHeld >= 3)) mk(q, '#ffb03a', q.name); }
      // landmarks too far to see still read as silhouettes in the dark
      for (const q of game.pois) if (!q.found && dist(p.x, p.y, q.x, q.y) < 1500) this.edge(ctx, q.x, q.y, () => { ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 2); this.txt(ctx, '?', 0, 7 * u, 21 * u, '#f3dc9a', 'center', FONT_D, 0, 4); }, 26);
    }
    // first sighting card
    const tip = game.tipQ[0]; if (tip && p.alive) { const w = Math.min(232 * u, W * 0.44), x = W - S.r - 10 - w * Math.min(1, (7 - tip.t) * 5) * Math.min(1, tip.t * 4), y = Math.max(ry + 12 * u, this.narrow ? this.topY + 60 * u : 0); const lines = this.wrap(ctx, tip.d, w - 66 * u, 13.500 * u), h = Math.max(56 * u, (26 + lines.length * 15) * u); this.panel(ctx, x, y, w, h, 7, 0.82); const sp = getTankSprites(tip.id, MOB_EYE[tip.id], 'standard'), k = 34 * u / Math.max(26, CLASSES[tip.id].radius * 1.7); ctx.save(); ctx.translate(x + 30 * u, y + h / 2); ctx.scale(k, k); ctx.rotate(-0.5); drawLit(ctx, sp.hull, -0.5); if (sp.turret) drawLit(ctx, sp.turret, -0.5); ctx.restore(); this.txt(ctx, tip.n, x + 58 * u, y + 19 * u, 16 * u, '#ff9a7a', 'left', FONT_D); lines.forEach((l, i) => this.txt(ctx, l, x + 58 * u, y + (35 + i * 15) * u, 13.500 * u, '#efe3c2', 'left', FONT_U, 500)); }
    void H; void input;
  }
  wrap(ctx, s, w, size) { ctx.font = `500 ${Math.round(size)}px ${FONT_U}`; const out = []; let l = ''; for (const k of s.split(' ')) { const n = l ? l + ' ' + k : k; if (ctx.measureText(n).width > w && l) { out.push(l); l = k; } else l = n; } if (l) out.push(l); return out; }

  // ---------- frontline ----------
  drawFrontHUD(ctx, game) {
    const u = this.u, W = this.w, H = this.h, p = game.player, mm = this.mmRect, t = this.time; if (!p) return; const sq = p.squad;
    // squad list
    let y = mm.y + mm.h + 22 * u; this.txt(ctx, `${sq.name} squad${sq.zone && game.rule === 'zones' ? ` · ${sq.zone.owner === 0 ? 'defend' : 'take'} ${sq.zone.id}` : ''}`, mm.x - 4, y, 14 * u, SQUAD_COL, 'left', FONT_U, 700, 3);
    for (const m of sq.members) { if (m === p) continue; y += 16 * u; const hr = m.alive ? m.hp / m.maxHp : 0; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(mm.x - 4, y - 9 * u, 30 * u, 7 * u); ctx.fillStyle = SQUAD_COL; ctx.fillRect(mm.x - 3, y - 8 * u, 28 * u * hr, 5 * u); roleGlyph(ctx, m.clsId, mm.x + 38 * u, y - 5.6 * u, 5 * u, m.alive ? '#e8f5dc' : 'rgba(232,220,190,0.5)'); this.txt(ctx, m.name, mm.x + 49 * u, y - 1.5 * u, 13 * u, m.alive ? '#e8f5dc' : 'rgba(232,220,190,0.5)', 'left', FONT_U, 700, 3); }
    // capture readout while inside a sector
    let by = this.topY + 8 * u; if (game.rule === 'zones' && p.alive) for (const z of game.zones) if (dist(p.x, p.y, z.x, z.y) < z.r) {
      const w = 190 * u, x = this.narrow ? W - w - 8 * u : W / 2 - w / 2, mine = z.owner === 0, full = Math.abs(z.prog) > 0.995 && z.owner >= 0; const label = z.contested ? `Contested · ${z.n[0]} against ${z.n[1]}` : full ? (mine ? `${z.name} secured` : '') : z.prog < 0 ? `Neutralizing ${z.id}` : z.owner === 0 ? `Securing ${z.id}` : `Capturing ${z.id}`; this.panel(ctx, x, by, w, 31 * u, 6, 0.72); this.txt(ctx, label, x + w / 2, by + 15 * u, 14 * u, z.contested ? '#ffd23a' : '#fff', 'center'); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x + 10 * u, by + 20 * u, w - 20 * u, 5 * u); ctx.fillStyle = TEAM_COLORS[z.prog >= 0 ? 0 : 1]; ctx.fillRect(x + 10 * u, by + 20 * u, (w - 20 * u) * Math.abs(z.prog), 5 * u); this.topY = by + 32 * u;
    }
    if (game.squadMsg) this.txt(ctx, game.squadMsg.text, W / 2, this.topY + (W < 560 * u ? 104 : 20) * u, 16 * u, SQUAD_COL, 'center', FONT_U, 700, 4);
    game.awards.forEach((a, i) => { const k = Math.min(1, (2.6 - a.t) * 7), yy = H * 0.6 + i * 18 * u; ctx.globalAlpha = Math.min(1, a.t * 2) * (1 - i * 0.18); this.txt(ctx, `+${a.n}`, W / 2 + 74 * u - (1 - k) * 20, yy, (i ? 15 : 18) * u, '#ffd23a', 'right', FONT_U, 700, 4); this.txt(ctx, a.label, W / 2 + 80 * u - (1 - k) * 20, yy, (i ? 14 : 16) * u, '#fff', 'left', FONT_U, 700, 4); }); ctx.globalAlpha = 1;
    if (p.alive) {
      if (game.rule === 'zones') for (const z of game.zones) { const tgt = sq.zone === z; this.edge(ctx, z.x, z.y, () => { ctx.globalAlpha = tgt ? 1 : 0.62; const r = (tgt ? 13 : 10) * u; ctx.fillStyle = z.owner < 0 ? '#cfc4a2' : TEAM_COLORS[z.owner]; rrect(ctx, -r, -r, r * 2, r * 2, 4); ctx.fill(); ctx.strokeStyle = tgt ? SQUAD_COL : 'rgba(0,0,0,0.6)'; ctx.lineWidth = tgt ? 2.4 : 1.5; ctx.stroke(); this.txt(ctx, z.id, 0, r * 0.52, r * 1.5, z.owner < 0 ? '#2a271f' : '#fff', 'center', FONT_D); if (tgt) this.txt(ctx, `${Math.round(dist(p.x, p.y, z.x, z.y) / 10)} m`, 0, r + 13 * u, 12 * u, '#fff', 'center', FONT_U, 700, 3); }, 30); }
      if (p.clsId === 'guardian') { let k = 0; for (const o of game.tanks.filter((o) => o.alive && o !== p && o.team === 0 && !o.turretOf && o.hp < o.maxHp * 0.6 && dist(o.x, o.y, p.x, p.y) < 1300).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))) { if (k++ > 2) break; if (!this.edge(ctx, o.x, o.y, () => { roleGlyph(ctx, 'guardian', 0, 0, 7 * u, '#fff', '#2f9a58'); this.txt(ctx, `${Math.round((100 * o.hp) / o.maxHp)}%`, 0, 23 * u, 12 * u, '#c9ffd9', 'center', FONT_U, 700, 3); }, 32)) { const [ox, oy] = this.toScreen(o.x, o.y); ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 7); roleGlyph(ctx, 'guardian', ox + (o.r + 14) * this.cz, oy - (o.r + 6) * this.cz, 5.5 * u, '#fff', '#2f9a58'); ctx.globalAlpha = 1; } } }
      if (p.hp < p.maxHp * 0.5) { let g = null, gd = 1500; for (const o of game.tanks) if (o.alive && o.clsId === 'guardian' && o.team === 0 && o !== p) { const d = dist(o.x, o.y, p.x, p.y); if (d < gd) { gd = d; g = o; } } if (g && gd > 230) this.edge(ctx, g.x, g.y, () => { roleGlyph(ctx, 'guardian', 0, 0, 7 * u, '#fff', '#2f9a58'); this.txt(ctx, 'Repairs', 0, 23 * u, 12 * u, '#c9ffd9', 'center', FONT_U, 700, 3); }, 32); }
      for (const c of game.drops) this.edge(ctx, c.x, c.y, () => { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.fillRect(-6 * u, -5 * u, 12 * u, 10 * u); ctx.strokeRect(-6 * u, -5 * u, 12 * u, 10 * u); }, 30);
      if (game.toast) this.txt(ctx, `${game.toast.text} · ${Math.round(dist(p.x, p.y, game.toast.x, game.toast.y) / 10)} m`, W / 2, this.actY - 10 * u, 15 * u, '#ffe9a8', 'center', FONT_U, 700, 4);
    } void t;
  }

  drawDeathScreen(ctx, game) {
    const p = game.player, u = this.u, W = this.w, H = this.h; ctx.fillStyle = 'rgba(30,10,8,0.3)'; ctx.fillRect(0, 0, W, H); this.txt(ctx, 'DESTROYED', W / 2, H * 0.6, 32 * u, '#ff6b5e', 'center', FONT_D, 0, 6); this.txt(ctx, p.killedBy ? `by ${p.killedBy.name}` : 'Watch your step', W / 2, H * 0.6 + 24 * u, 17 * u, '#fff', 'center', FONT_U, 700, 4); if (game.mode === 'survival') return;
    const r = 16 * u, cy = H * 0.6 + 56 * u; ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W / 2, cy, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(W / 2, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - clamp(p.respawnT / 3.2, 0, 1))); ctx.stroke(); this.txt(ctx, String(Math.max(1, Math.ceil(p.respawnT))), W / 2, cy + 5 * u, 14 * u, '#fff', 'center');
  }
}
for (const k of Object.getOwnPropertyNames(HudModes.prototype)) if (k !== 'constructor') Renderer.prototype[k] = HudModes.prototype[k];
