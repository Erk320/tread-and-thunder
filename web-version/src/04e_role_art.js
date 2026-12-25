// ============================================================
//  Frontline role tanks: each one reads by its outline alone
// ============================================================
Object.assign(TANK_GEOM, {
  guardian: { L: 48, W: 42, tw: 9,  tr: 12.5, bl: 22, bw: 4.4, brake: 6.4, brakeL: 4.5 },
  sapper:   { L: 46, W: 42, tw: 10, tr: 12,   bl: 21, bw: 7.6, brake: 10,  brakeL: 6 },
  longbow:  { L: 54, W: 34, tw: 8,  tr: 11,   bl: 56, bw: 4.8, brake: 8.4, brakeL: 8 },
  howitzer: { L: 52, W: 42, tw: 9,  tr: 14,   bl: 25, bw: 10.5, brake: 13.5, brakeL: 6 },
});
const GO_GREEN = '#58d07c', CREAM = '#ded7c0';
const plusMark = (s, x, y, r, w, col = '#ffffff') => s.paint((c) => { c.fillStyle = col; c.fillRect(x - r, y - w / 2, r * 2, w); c.fillRect(x - w / 2, y - r, w, r * 2); });

Object.assign(HULLS, {
  // repair carrier: pressure bottles down both flanks and a pale service deck
  guardian(s, g, col, skin, seed) {
    s.poly(mirrorY([[-23, -10], [-21, -12.6], [13, -13], [21, -8.6], [23.4, -4]]), col, 0.62, 2.4, 0.34);
    s.poly(mirrorY([[11, -11], [19, -7.4], [22, -3.2]]), shade(col, 0.08), 0.62, 1, 0.1, { slope: [10, 0, 23, 0, 0.7, 0.36] });
    skinOver(s, skin, col, 54, 44, seed);
    for (const k of [-1, 1]) {
      s.box(-20, k * 16 - 4.2, 32, 8.4, 2, shade(col, -0.24), 0.56, 1.2, 0.24);
      s.tube(-17.5, k * 16, 13, 3.1, CREAM, 0.82, 'x', { r: 2.8 }).tube(-2.8, k * 16, 13, 3.1, CREAM, 0.82, 'x', { r: 2.8 });
      s.paint((c) => { c.fillStyle = GO_GREEN; c.fillRect(-12.6, k * 16 - 2.7, 3, 5.4); c.fillRect(2.2, k * 16 - 2.7, 3, 5.4); });
      s.disc(11.4, k * 16, 1.5, STEEL_D, 0.9, 0.6, 0.16);
    }
    s.box(-22, -8, 11.4, 16, 1.4, CREAM, 0.76, 1.4, 0.26); s.groove([[-16.4, -7], [-16.4, 7]], 0.7, 0.25); s.grille(-21, -6.4, 4, 12.8, 1.7);
    lampPair(s, 18.6, 7.4, 1.6); tailLights(s, -23.4, 9);
    s.rivets([[8, -11], [8, 11], [-8, -11], [-8, 11], [20, -4], [20, 4]], 0.6);
  },
  // combat engineer: dozer blade, tool lockers, warning stripes
  sapper(s, g, col, skin, seed) {
    s.poly(mirrorY([[-22, -11], [-20, -13.4], [15, -13.4], [20, -10]]), col, 0.64, 2.4, 0.34);
    skinOver(s, skin, col, 52, 44, seed);
    for (const k of [-1, 1]) s.box(17, k * 9 - 1.8, 9, 3.6, 0.6, STEEL_D, 0.6, 1, 0.24);
    s.poly(mirrorY([[24, -20.6], [28.4, -22.4], [30.6, -14], [31, 0]]).filter((p, i) => i !== 4), '#c9992a', 0.92, 2.2, 0.42);
    s.poly(mirrorY([[24.4, -19.6], [25.6, -19.6], [25.8, 0]]), '#7d6a3a', 0.7, 0.8, 0.16);
    hazard(s, 27.2, -18, 2.6, 36);
    for (const k of [-1, 1]) { s.box(-19, k * 16.6 - 3.4, 13, 6.8, 1, '#c9992a', 0.76, 1.2, 0.26); s.groove([[-12.5, k * 16.6 - 3], [-12.5, k * 16.6 + 3]], 0.7, 0.3); s.box(-3, k * 16.6 - 2.6, 12, 5.2, 0.8, shade(col, -0.2), 0.62, 1, 0.24); }
    s.tube(-1.6, 16.6, 9, 1.2, KHAKI, 0.84, 'x'); s.tube(-1.6, -16.6, 9, 1.1, STEEL, 0.84, 'x');
    s.grille(-20.4, -7, 8, 14, 1.8); s.box(10, -5, 5, 10, 0.8, STEEL_D, 0.76, 1, 0.24);
    towCable(s, -8, 8, 11); tailLights(s, -22, 10);
    s.rivets([[6, -11.6], [6, 11.6], [-9, -11.6], [-9, 11.6], [13, -9], [13, 9]], 0.65);
  },
  // tank destroyer: long, low and narrow with a sloped nose
  longbow(s, g, col, skin, seed) {
    s.poly(mirrorY([[-26, -8.6], [-24, -10.4], [6, -10.8], [20, -6.4], [27, -1.6]]), col, 0.52, 2.2, 0.3);
    s.poly(mirrorY([[5, -9.2], [19, -5.2], [25, -1.4]]), shade(col, 0.08), 0.52, 1, 0.1, { slope: [4, 0, 26, 0, 0.6, 0.26] });
    skinOver(s, skin, col, 58, 38, seed);
    for (const k of [-1, 1]) { s.box(-22, k * 13 - 2.4, 30, 4.8, 1, shade(col, -0.22), 0.48, 1, 0.2); for (let i = 0; i < 3; i++) s.box(-20 + i * 9.4, k * 13 - 1.9, 8.2, 3.8, 0.6, i === 1 ? KHAKI_D : shade(col, -0.12), 0.58, 0.8, 0.18); }
    // foliage netting rolled along the deck
    s.tube(-25, -5.6, 12, 1.9, '#56613a', 0.74, 'x', { r: 1.4 }).tube(-25, 5.6, 12, 1.9, '#4c5735', 0.72, 'x', { r: 1.4 });
    s.grille(-24, -3.2, 10, 6.4, 1.6); s.groove([[6, -9.6], [6, 9.6]], 0.8, 0.3).groove([[10, -4], [20, 0], [10, 4]], 0.6, 0.18, 0.2);
    lampPair(s, 21.4, 4.6, 1.3); tailLights(s, -26, 7);
    s.rivets([[3, -9], [3, 9], [-8, -9], [-8, 9], [22, -2], [22, 2]], 0.55);
  },
  // self-propelled gun: open fighting deck, shell racks, rear spades
  howitzer(s, g, col, skin, seed) {
    for (const k of [-1, 1]) { s.box(-31, k * 11 - 2, 9, 4, 0.8, STEEL_D, 0.5, 1, 0.24); s.poly([[-33, k * 11 - 5], [-29.6, k * 11 - 5], [-29.6, k * 11 + 5], [-33, k * 11 + 5]], '#5d5a50', 0.7, 1.2, 0.3); }
    s.poly(mirrorY([[-25, -12], [-23, -14.4], [17, -14.4], [24.4, -9]]), col, 0.58, 2.4, 0.34);
    s.poly(mirrorY([[14, -12.6], [23, -8]]), shade(col, 0.07), 0.58, 1, 0.1, { slope: [13, 0, 25, 0, 0.66, 0.34] });
    skinOver(s, skin, col, 58, 46, seed);
    for (const k of [-1, 1]) { s.box(-18, k * 16.4 - 3.4, 26, 6.8, 1, shade(col, -0.24), 0.54, 1.1, 0.24); for (let i = 0; i < 5; i++) { s.disc(-15 + i * 5.1, k * 16.4, 2, '#c9a24a', 0.74, 0.9, 0.2); s.disc(-15 + i * 5.1, k * 16.4, 0.8, '#8c3b22', 0.86, 0.4, 0.1); } }
    s.box(-22, -9, 13, 18, 1.4, shade(col, -0.34), 0.44, 1.2, 0.1); s.grille(14, -6, 5, 12, 1.6);
    lampPair(s, 21, 9, 1.6); tailLights(s, -25, 11);
    s.rivets([[11, -12.6], [11, 12.6], [-8, -12.6], [-8, 12.6], [20, -6], [20, 6]], 0.65);
  },
});
Object.assign(TURRETS, {
  guardian(s, g, col, skin, seed) {
    s.poly(mirrorY([[-13, -6], [-10, -10.6], [4, -10.6], [10.6, -5]]), col, 0.74, 2.5, 0.35);
    skinOver(s, skin, shade(col, 0.04), 34, 28, seed + 7);
    s.box(7.4, -3.4, 5, 6.8, 1, shade(col, -0.3), 0.68, 1.3, 0.3);
    // repair projector: pale drum with the green service mark
    s.disc(-3.4, 0, 8.2, CREAM, 0.86, 1.8, 0.3); s.disc(-3.4, 0, 6.2, shade(GO_GREEN, -0.18), 0.94, 1, 0.14); plusMark(s, -3.4, 0, 4.4, 2.6);
    s.relief((c) => { c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-7.8, -1.3, 8.8, 2.6); c.fillRect(-4.7, -4.4, 2.6, 8.8); });
    for (const k of [-1, 1]) s.tube(-1, k * 9.4, 10, 1.5, CREAM, 0.9, 'x', { r: 1 }).disc(9.4, k * 9.4, 1.8, GO_GREEN, 1, 0.8, 0.2);
    s.rivets([[3, 7.6], [3, -7.6], [-10.6, -6], [-10.6, 6]], 0.6);
  },
  sapper(s, g, col, skin, seed) {
    s.box(-12, -9.4, 19, 18.8, 2.4, col, 0.74, 2.4, 0.36); skinOver(s, skin, shade(col, 0.04), 34, 28, seed + 7);
    s.box(4.6, -5.4, 7, 10.8, 1.2, shade(col, -0.3), 0.72, 1.6, 0.36);
    s.box(-11, -8.6, 8, 5, 0.8, '#c9992a', 0.88, 1, 0.22).box(-11, 3.6, 8, 5, 0.8, '#c9992a', 0.88, 1, 0.22);
    hatch(s, -5.6, 0, 3, col, 0.86);
    // folded crane jib
    s.tube(-9, -11, 19, 1.5, '#e0ab2e', 1, 'x', { r: 0.6 }).disc(-9, -11, 2.4, STEEL_D, 0.96, 0.8, 0.2).disc(10.6, -11, 1.5, STEEL_D, 0.96, 0.6, 0.16);
    s.box(1, 4, 4, 3, 0.5, '#23262a', 0.92, 0.7, 0.2).paint((c) => { c.fillStyle = '#7fc7e8'; c.fillRect(4, 4.6, 0.9, 1.8); });
    s.rivets([[2, -7.4], [2, 7.4], [-10.6, 0], [4, 0]], 0.6);
  },
  longbow(s, g, col, skin, seed) {
    s.poly(mirrorY([[-15, -5], [-12, -8.4], [2, -8], [12.6, -3]]), col, 0.68, 2.2, 0.32);
    s.poly(mirrorY([[1, -6.6], [11.6, -2.2]]), shade(col, 0.08), 0.68, 0.6, 0.1, { slope: [0, 0, 13, 0, 0.8, 0.46] });
    skinOver(s, skin, shade(col, 0.04), 34, 24, seed + 7);
    s.box(8.6, -2.6, 7.4, 5.2, 1, shade(col, -0.32), 0.66, 1.4, 0.32);
    // wide rangefinder across the roof
    s.box(-4.4, -11.4, 3.8, 22.8, 1, '#2d3033', 0.92, 1, 0.26); for (const k of [-1, 1]) s.disc(-2.5, k * 10.6, 2.2, '#22252a', 1, 0.8, 0.2).paint((c) => { c.fillStyle = '#8fe0ff'; c.fillRect(-1.2, k * 10.6 - 1.2, 1.2, 2.4); });
    hatch(s, -9, 2.6, 2.6, col, 0.8); s.tube(-14, -4.4, 5, 1.4, '#56613a', 0.8, 'x', { r: 1 });
    s.rivets([[2, 5.4], [2, -5.4], [-12, -5], [-12, 5]], 0.5);
  },
  howitzer(s, g, col, skin, seed) {
    // gun shield, open at the back
    s.box(-15, -12.6, 24, 4, 1, col, 0.78, 1.6, 0.34).box(-15, 8.6, 24, 4, 1, col, 0.78, 1.6, 0.34);
    s.poly([[4, -14], [10, -11], [12.4, -6], [12.4, 6], [10, 11], [4, 14], [4, 7], [6, 0], [4, -7]], shade(col, 0.05), 0.86, 1.8, 0.36);
    skinOver(s, skin, shade(col, 0.04), 40, 34, seed + 7);
    s.box(-13, -8, 17, 16, 1, '#3a3b36', 0.5, 1, 0.1);
    s.box(-9, -5, 17, 10, 1.4, STEEL_D, 0.76, 1.8, 0.34).tube(-14, 0, 9, 3.6, '#6b6c64', 0.84, 'x'); s.groove([[-4, -4.6], [-4, 4.6]], 0.9, 0.3);
    for (const k of [-1, 1]) s.tube(-6, k * 3.4, 13, 1.1, '#a9aaa0', 0.94, 'x');
    s.disc(-11.6, -6.4, 1.8, '#c9a24a', 0.7, 0.8, 0.2).disc(-7.4, -6.6, 1.8, '#c9a24a', 0.7, 0.8, 0.2).disc(-11.6, 6.4, 1.8, '#c9a24a', 0.7, 0.8, 0.2);
    s.rivets([[8, -10.4], [8, 10.4], [-12, -10.6], [-12, 10.6], [-2, -10.6], [-2, 10.6]], 0.65);
  },
});
// the engineer's deployable gun wears its side's paint
MACHINE_GEOM.turret = { L: 40, W: 40, tw: 0, tr: 11, bl: 25, bw: 3.6, brake: 5.6, brakeL: 4, guns: [-3.6, 3.6] };
MACHINE_HULL.turret = (s, g, col) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; for (const c of [s.a, s.h]) { c.save(); c.rotate(a); } s.tube(2, 0, 15, 2, '#5b5c55', 0.5, 'x').box(14, -4, 5.4, 8, 1, '#c9992a', 0.42, 1, 0.24); for (const c of [s.a, s.h]) c.restore(); } s.disc(0, 0, 9.4, shade(col, -0.25), 0.6, 2, 0.3); };
MACHINE_TURRET.turret = (s, g, col) => { s.poly(mirrorY([[-9.4, -5], [-5, -9], [5, -8.4], [9.6, -4.4]]), col, 0.84, 2.2, 0.34); s.box(-9, -3.4, 6.4, 6.8, 1, '#c9992a', 0.94, 1, 0.2); eye(s, 5, 0, 1.7, '#7fe8ff'); };
