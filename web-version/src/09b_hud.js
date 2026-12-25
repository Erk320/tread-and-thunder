// ============================================================
//  Labels and HUD
// ============================================================
class HudMixin {
  fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

  drawFeed(ctx, game) {
    const u = this.u, W = this.w, S = this.safe;
    let y = Math.max(S.t + 66 * u, this.narrow ? this.topY + 18 * u : 0);
    const right = W - S.r - 12;
    ctx.textAlign = 'right';
    for (const f of game.feed) {
      const a = Math.min(1, f.t);
      ctx.globalAlpha = a;
      ctx.font = `700 ${Math.round(13 * u)}px ${FONT_U}`;
      const vn = f.victim.name;
      const kn = f.killer ? f.killer.name : '';
      const icon = f.kind === 'rail' ? 'rail' : f.kind === 'missile' ? 'missile' : f.kind === 'mine' ? 'mine' : f.kind === 'barrel' ? 'boom' : f.kind === 'lava' ? 'lava' : 'shell';
      const vw = ctx.measureText(vn).width, kw = kn ? ctx.measureText(kn).width : 0;
      const iw = 22 * u;
      const total = vw + iw + kw + 18 * u;
      const hl = (f.killer && f.killer.isPlayer) || f.victim.isPlayer;
      ctx.fillStyle = hl ? 'rgba(80,60,20,0.75)' : 'rgba(20,19,15,0.55)';
      rrect(ctx, right - total, y - 14 * u, total, 20 * u, 6);
      ctx.fill();
      const col = (t) => (game.isTeam ? (t.team === 0 ? '#8fc0ff' : '#ff9a90') : shade(t.color, 0.3));
      ctx.fillStyle = col(f.victim);
      ctx.fillText(vn, right - 6 * u, y);
      this.feedIcon(ctx, icon, right - 6 * u - vw - iw / 2 - 2 * u, y - 4.5 * u, u);
      if (f.killer) { ctx.fillStyle = col(f.killer); ctx.fillText(kn, right - 6 * u - vw - iw - 4 * u, y); }
      y += 23 * u;
    }
    ctx.globalAlpha = 1;
  }

  feedIcon(ctx, type, x, y, u) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(u, u);
    ctx.fillStyle = '#efe3c2'; ctx.strokeStyle = '#efe3c2'; ctx.lineWidth = 1.6;
    if (type === 'shell') { ctx.fillRect(-7, -2, 10, 4); ctx.beginPath(); ctx.moveTo(3, -2); ctx.lineTo(7, 0); ctx.lineTo(3, 2); ctx.fill(); }
    else if (type === 'rail') { ctx.strokeStyle = '#7df9ff'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 2, 4.5, 0, 0, TAU); ctx.stroke(); }
    else if (type === 'missile') { ctx.fillStyle = '#d59cff'; ctx.fillRect(-6, -2, 9, 4); ctx.beginPath(); ctx.moveTo(3, -2); ctx.lineTo(7, 0); ctx.lineTo(3, 2); ctx.fill(); ctx.fillRect(-8, -4, 3, 8); }
    else if (type === 'mine') { ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff3b2e'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill(); }
    else if (type === 'lava') { ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(6, 1, 0, 6); ctx.quadraticCurveTo(-6, 1, 0, -6); ctx.fill(); }
    else { ctx.fillStyle = '#ffb35a'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 2.5 : 6.5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); }
    ctx.restore();
  }

  abilityGlyph(ctx, ab, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.18; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (ab === 'dash') {
      ctx.beginPath(); ctx.moveTo(-s * 0.9, -s * 0.5); ctx.lineTo(-s * 0.1, 0); ctx.lineTo(-s * 0.9, s * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.5); ctx.lineTo(s * 0.7, 0); ctx.lineTo(-s * 0.1, s * 0.5); ctx.stroke();
    } else if (ab === 'barrage') {
      for (let i = -2; i <= 2; i++) { const a = -Math.PI / 2 + i * 0.32; ctx.beginPath(); ctx.moveTo(0, s * 0.7); ctx.lineTo(Math.cos(a) * s, s * 0.7 + Math.sin(a) * s * 1.3); ctx.stroke(); }
    } else if (ab === 'shieldwave') {
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, -s * 0.65); ctx.quadraticCurveTo(s * 0.8, s * 0.55, 0, s); ctx.quadraticCurveTo(-s * 0.8, s * 0.55, -s * 0.8, -s * 0.65); ctx.closePath(); ctx.stroke(); ctx.fillRect(-s * 0.12, -s * 0.45, s * 0.24, s * 0.85); ctx.fillRect(-s * 0.42, -s * 0.15, s * 0.84, s * 0.24);
    } else if (ab === 'turret') {
      ctx.fillRect(-s * 0.2, -s, s * 0.13, s * 0.8); ctx.fillRect(s * 0.07, -s, s * 0.13, s * 0.8); ctx.beginPath(); ctx.arc(0, 0, s * 0.45, 0, TAU); ctx.fill(); ctx.beginPath(); for (const k of [-1, 1]) { ctx.moveTo(0, 0); ctx.lineTo(k * s * 0.85, s * 0.9); } ctx.moveTo(-s * 0.5, s * 0.9); ctx.lineTo(-s, s * 0.9); ctx.moveTo(s * 0.5, s * 0.9); ctx.lineTo(s, s * 0.9); ctx.stroke();
    } else if (ab === 'lance') {
      ctx.beginPath(); ctx.moveTo(-s, s); ctx.lineTo(s * 0.9, -s * 0.9); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s, -s); ctx.lineTo(s * 0.25, -s * 0.72); ctx.lineTo(s * 0.72, -s * 0.25); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.ellipse(-s * 0.15, s * 0.15, s * 0.22, s * 0.62, Math.PI / 4, 0, TAU); ctx.stroke();
    } else if (ab === 'smoke') {
      ctx.beginPath(); for (const [x1, y1, r] of [[-0.5, 0.25, 0.45], [0.5, 0.25, 0.45], [0, -0.2, 0.6], [0, 0.35, 0.45]]) { ctx.moveTo(x1 * s + r * s, y1 * s); ctx.arc(x1 * s, y1 * s, r * s, 0, TAU); } ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, s * 0.6, 0, TAU); ctx.fill();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6); ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s); ctx.stroke(); }
      ctx.fillStyle = '#e2412b'; ctx.beginPath(); ctx.arc(0, 0, s * 0.22, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawSticks(ctx, input, game) {
    const u = this.u;
    const drawStick = (st, label, fire) => {
      const R = input.stickR;
      const bx = st.active ? st.bx : st.hx, by = st.active ? st.by : st.hy;
      ctx.globalAlpha = st.active ? 0.9 : 0.35;
      ctx.fillStyle = 'rgba(20,19,15,0.35)';
      ctx.beginPath(); ctx.arc(bx, by, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = fire && st.active && st.mag > input.fireThreshold ? 'rgba(255,110,80,0.9)' : 'rgba(239,227,194,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      const kx = st.active ? bx + st.dx * R : bx, ky = st.active ? by + st.dy * R : by;
      ctx.fillStyle = fire && st.active && st.mag > input.fireThreshold ? 'rgba(226,65,43,0.9)' : 'rgba(239,227,194,0.75)';
      ctx.beginPath(); ctx.arc(kx, ky, R * 0.42, 0, TAU); ctx.fill();
      if (!st.active) {
        ctx.font = `700 ${Math.round(12 * u)}px ${FONT_U}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#efe3c2';
        ctx.fillText(label, bx, by + R + 16 * u);
      }
      ctx.globalAlpha = 1;
    };
    drawStick(input.move, 'Move', false);
    drawStick(input.aim, 'Aim · fire', true);
  }

  drawCrosshair(ctx, game, input) {
    const x = input.mx, y = input.my, u = this.u;
    const hit = game.hitMarker > 0;
    ctx.strokeStyle = hit ? '#ff5a4e' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    const r = 10 * u, g = 4 * u;
    ctx.beginPath();
    ctx.moveTo(x - r - g, y); ctx.lineTo(x - g, y);
    ctx.moveTo(x + g, y); ctx.lineTo(x + r + g, y);
    ctx.moveTo(x, y - r - g); ctx.lineTo(x, y - g);
    ctx.moveTo(x, y + g); ctx.lineTo(x, y + r + g);
    ctx.stroke();
    if (hit) { ctx.beginPath(); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6); ctx.stroke(); }
    const p = game.player;
    if (p.fireT > 0) {
      const cd = p.reload || p.cls.fireCd;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - clamp(p.fireT / cd, 0, 1))); ctx.stroke();
    }
  }

  drawAnnouncements(ctx, game) {
    const a = game.announcements[0];
    if (!a) return;
    const u = this.u, W = this.w, H = this.h;
    const k = 1 - a.t / a.max;
    const appear = Math.min(1, k * a.max * 5);
    const s = 0.6 + 0.4 * easeOutBack(appear);
    const alpha = Math.min(1, a.t * 3);
    ctx.save();
    ctx.translate(W / 2, Math.max(H * 0.27, this.topY + 46 * u));
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    const size = Math.round(Math.min(46 * u, W / Math.max(6, a.text.length) * 1.25));
    ctx.font = `${size}px ${FONT_D}`;
    ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const txt = a.text.toUpperCase();
    ctx.strokeText(txt, 0, 0);
    ctx.fillStyle = a.color;
    ctx.fillText(txt, 0, 0);
    if (a.sub) {
      ctx.font = `700 ${Math.round(17 * u)}px ${FONT_U}`;
      ctx.lineWidth = 4;
      ctx.strokeText(a.sub, 0, 26 * u);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(a.sub, 0, 26 * u);
    }
    ctx.restore();
  }

  drawScoreboard(ctx, game) {
    const u = this.u, W = this.w, H = this.h;
    const rows = game.standings();
    if (game.big) { this.drawBigScoreboard(ctx, game, rows); return; }
    const rh = 22 * u;
    const pw = Math.min(W - 40, 460 * u), ph = rh * (rows.length + 2) + 16;
    const x = W / 2 - pw / 2, y = Math.max(this.safe.t + 64 * u, H / 2 - ph / 2);
    this.panel(ctx, x, y, pw, ph, 12, 0.86);
    ctx.font = `700 ${Math.round(13 * u)}px ${FONT_U}`;
    const cols = [x + 16, x + pw * 0.56, x + pw * 0.67, x + pw * 0.78, x + pw - 16];
    ctx.fillStyle = 'rgba(239,227,194,0.6)';
    ctx.textAlign = 'left'; ctx.fillText('Player', cols[0], y + rh);
    ctx.textAlign = 'center'; ctx.fillText('K', cols[1], y + rh); ctx.fillText('D', cols[2], y + rh); ctx.fillText('A', cols[3], y + rh);
    ctx.textAlign = 'right'; ctx.fillText('Score', cols[4], y + rh);
    const list = game.isTeam ? rows.slice().sort((a, b) => a.team - b.team || game.frags(b) - game.frags(a)) : rows;
    list.forEach((t, i) => {
      const yy = y + rh * (i + 2);
      if (t.isPlayer) { ctx.fillStyle = 'rgba(255,210,58,0.15)'; ctx.fillRect(x + 6, yy - rh * 0.72, pw - 12, rh); }
      ctx.fillStyle = game.isTeam ? (t.team === 0 ? '#8fc0ff' : '#ff9a90') : shade(t.color, 0.3);
      ctx.textAlign = 'left';
      ctx.fillText(`${t.name}${t.isBot || t.name === 'You' ? '' : ' (you)'}`, cols[0], yy);
      ctx.fillStyle = '#efe3c2';
      ctx.textAlign = 'center';
      ctx.fillText(String(t.stats.kills), cols[1], yy); ctx.fillText(String(t.stats.deaths), cols[2], yy); ctx.fillText(String(t.stats.assists), cols[3], yy);
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.max(0, Math.round(t.stats.score))), cols[4], yy);
    });
  }

}
for (const k of Object.getOwnPropertyNames(HudMixin.prototype)) if (k !== 'constructor') Renderer.prototype[k] = HudMixin.prototype[k];
