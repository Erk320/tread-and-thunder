// ============================================================
//  Maps & themes
//  Legend:  .floor  #wall  =brick(destructible)  ~water  L lava
//           I ice   g bush  T tree  C crate  X barrel  P power-up
//           r red spawn  b blue spawn  s free-for-all spawn
//           @ teleporter (paired)  > < ^ v boost pads
// ============================================================
const T_FLOOR = 0, T_WALL = 1, T_BRICK = 2, T_WATER = 3, T_LAVA = 4, T_ICE = 5, T_BUSH = 6, T_BOOST = 7, T_TELE = 8;

// material layers: f.nA / f.nB are world noise (0..1), f.dWall distance to walls (cells),
// f.sW signed distance to water (world units, negative inside), f.dR to roads
const nearWall = (f, r) => clamp(1 - f.dWall[f.i] / r, 0, 1);
const nearWater = (f, r) => (f.sW ? clamp(1 - f.sW[f.i] / r, 0, 1) : 0);
const patch = (v, c, k) => clamp((v - c) * k, 0, 1);

const THEMES = {
  desert: {
    id: 'desert', void: '#3a2814',
    ground: '#d4b27a', groundHi: '#f0d39c', groundLo: '#a97f48', speck: '#a37f4c',
    wallStyle: 'sandstone', brickStyle: 'mudbrick', bushStyle: 'scrub', treeStyle: 'palm', wallRound: 7,
    wallTop: '#d2a466', wallHi: '#fbe2ae', wallLo: '#a97e45', wallSide: '#84592c', wallLine: '#a27843', wallEdge: '#4d3216',
    brickTop: '#c0704a', brickHi: '#f0aa7e', brickSide: '#7c3d23', brickLine: '#8c4829',
    mats: { base: ['sand', ['#c79a5c', '#e9c88f', '#a27a45']], layers: [
      ['dirt', ['#a57a47', '#c49a62', '#8a6842'], (f) => patch(f.nA(1.1), 0.56, 7) * 0.9],
      ['dirt', ['#9c7446', '#bb9460', '#7d5d39'], (f) => nearWall(f, 13) * 1.5 - 0.5 + (f.nB(1.4) - 0.5) * 1.8],
    ] },
    road: ['dirt', ['#b08a56', '#cda671', '#937049']], rock: '#b98d57', rocks: 95, shadowCol: [58, 26, 34], shadowA: 0.5,
    scatter(g, rng, open, k) { SCATTER.cracks(g, rng, open, 26 * k, 'rgba(90,58,24,0.4)'); SCATTER.craters(g, rng, open, 9 * k, 0.34); SCATTER.tufts(g, rng, open, 66 * k, ['#8f8a3a', '#a99f4b', '#6d6b2b', '#c0ae5e'], 12); },
    water: '#1f93a8', waterDeep: '#0f6379', waterHi: '#7fdcd6', shore: '#a9824c', foam: '#f4f6e4',
    bush: ['#7d8a35', '#a3ae4c', '#4c5a20'], tree: ['#5f8a2c', '#8fb043', '#33511a'],
    crate: '#b98445', crateDark: '#734a22', crateLight: '#dca866',
    barrel: '#cf3f2b', barrelDark: '#7f2617', barrelBand: '#2f2a26',
    ice: '#bfe3f2', iceLine: '#ffffff', lava: '#ff6a00',
    track: [70, 45, 20], trackAlpha: 0.17, scorch: [42, 26, 12], dustColor: '#e7cf9a', ambient: 'dust', night: false, clouds: 0.12, sunTint: 'rgba(255,196,110,0.09)',
  },
  snow: {
    id: 'snow', void: '#1c2733',
    ground: '#e4ecf4', groundHi: '#ffffff', groundLo: '#b4c6d9', speck: '#aebdcc',
    wallStyle: 'snowrock', brickStyle: 'iceblock', bushStyle: 'snowbush', treeStyle: 'pine', wallRound: 14,
    wallTop: '#dfe9f2', wallHi: '#ffffff', wallLo: '#c9d6e2', wallSide: '#5a6c80', wallLine: '#7b8ea1', wallEdge: '#33404e',
    brickTop: '#a9d2e8', brickHi: '#f4fcff', brickSide: '#4f86a6', brickLine: '#9fb8cc',
    mats: { base: ['snow', ['#c6d5e4', '#fafcff']], layers: [
      ['dirt', ['#8794a1', '#b3bfca', '#5e6a76'], (f) => patch(f.nB(0.9, 30), 0.63, 9) * 0.75],
      ['dirt', ['#7d8a97', '#a3b0bc', '#56626e'], (f) => nearWall(f, 7) * 1.1 - 0.6 + (f.nB(1.6) - 0.5) * 1.5],
    ] },
    road: ['dirt', ['#93a0ad', '#c1ccd6', '#6d7985']], rock: '#7c8995', rocks: 80, shadowCol: [28, 44, 96], shadowA: 0.42,
    scatter(g, rng, open, k) { SCATTER.stains(g, rng, open, 26 * k, '#ffffff', 0.4); SCATTER.craters(g, rng, open, 7 * k, 0.24); SCATTER.tufts(g, rng, open, 40 * k, ['#8c8a63', '#a9a57c', '#6e6c4c'], 10); },
    water: '#1d5f86', waterDeep: '#0e3a57', waterHi: '#79bede', shore: '#cfdde9', foam: '#ffffff',
    bush: ['#33604a', '#4a7f60', '#1c3a2b'], tree: ['#28583c', '#3f7a56', '#143222'],
    crate: '#9b6a3a', crateDark: '#62401f', crateLight: '#c89158',
    barrel: '#d0442f', barrelDark: '#842a1b', barrelBand: '#2a2d33',
    ice: '#9fd3ee', iceLine: '#f2fbff', lava: '#ff6a00',
    track: [84, 108, 138], trackAlpha: 0.17, scorch: [40, 44, 52], dustColor: '#ffffff', ambient: 'snow', night: false, clouds: 0.1, sunTint: 'rgba(150,196,255,0.07)',
  },
  foundry: {
    id: 'foundry', void: '#0d0f13',
    ground: '#3b4049', groundHi: '#59606c', groundLo: '#22262d', speck: '#23272e',
    wallStyle: 'steel', brickStyle: 'rustplate', bushStyle: 'leafy', treeStyle: 'round', wallRound: 4,
    wallTop: '#6c7787', wallHi: '#b4c0d2', wallLo: '#4a525e', wallSide: '#2c323c', wallLine: '#3d4550', wallEdge: '#0f1216',
    brickTop: '#a35d35', brickHi: '#e09a66', brickSide: '#5a3119', brickLine: '#6b3a20',
    mats: { base: ['plates', ['#3f454f', '#5b636f', '#14171b']], layers: [
      ['dirt', ['#2b2a2b', '#454141', '#5c5450'], (f) => patch(f.nA(1.3, 20), 0.6, 8) * 0.8],
    ] },
    rock: '#565b63', rocks: 40, shadowCol: [4, 6, 16], shadowA: 0.5,
    scatter(g, rng, open, k) { SCATTER.stains(g, rng, open, 30 * k, '#08080a', 0.42); SCATTER.stains(g, rng, open, 12 * k, '#6b3d1f', 0.22); SCATTER.cables(g, rng, open, 15 * k); },
    water: '#1b3b4f', waterDeep: '#10283a', waterHi: '#3f7a96', shore: '#2a3038', foam: '#6f8796',
    bush: ['#35552f', '#4c7343', '#1b2f1a'], tree: ['#2e4a2b', '#3d5f37', '#1f341d'],
    crate: '#86623b', crateDark: '#4b351d', crateLight: '#ab7f4f',
    barrel: '#dca61e', barrelDark: '#7a5a0a', barrelBand: '#1d1d1d',
    ice: '#9cc9dd', iceLine: '#e8f6ff', lava: '#ff6a00', lavaWob: 0,
    track: [8, 8, 10], trackAlpha: 0.2, scorch: [8, 8, 10], dustColor: '#b08a6a', ambient: 'embers', night: true, darkness: 0.68, clouds: 0,
  },
  jungle: {
    id: 'jungle', void: '#0e1a10',
    ground: '#5c6b36', groundHi: '#8c9a4a', groundLo: '#2f3c1f', speck: '#3d4826',
    wallStyle: 'mossruin', brickStyle: 'logs', bushStyle: 'fern', treeStyle: 'jungle', wallRound: 6,
    wallTop: '#9b9a86', wallHi: '#e3e2c4', wallLo: '#7a7967', wallSide: '#55563f', wallLine: '#6c6d57', wallEdge: '#20240f',
    brickTop: '#8a5d33', brickHi: '#d3a066', brickSide: '#4e3219', brickLine: '#6a4524',
    mats: { base: ['litter', ['#5b4a2c', '#7a6640', '#8d6b34']], layers: [
      ['grass', ['#4c6a2a', '#76963d', '#a9bd58'], (f) => patch(f.nA(1.2), 0.43, 8)],
      ['mud', ['#4a3a24', '#69543a', '#2c3c38'], (f) => nearWater(f, 80) * 1.3 - 0.35 + (f.nB(1.4) - 0.5) * 0.9],
      ['cobble', ['#7d7c69', '#a3a28a', '#4a4b33'], (f) => clamp((1 - Math.hypot(f.x - 320, f.y - 208) / 92) * 5 + (f.nB(1.5) - 0.5) * 3.4, 0, 1)],
    ] },
    road: ['cobble', ['#77765f', '#a09f86', '#45482f']], rock: '#83836f', rocks: 90, shadowCol: [10, 26, 30], shadowA: 0.5,
    scatter(g, rng, open, k) { SCATTER.tufts(g, rng, open, 130 * k, ['#5f7f2f', '#86a544', '#3f5a20', '#a6bd57'], 13); SCATTER.flowers(g, rng, open, 11 * k, ['#e86f9d', '#f2a13c', '#d7e36a']); SCATTER.craters(g, rng, open, 7 * k, 0.4); },
    water: '#2f7d6c', waterDeep: '#174f4a', waterHi: '#8fd0a4', shore: '#6d5b39', foam: '#dcebd0',
    bush: ['#4f8a35', '#85b84a', '#1f4a1f'], tree: ['#3f7a30', '#7aae44', '#173d1c'],
    crate: '#94693a', crateDark: '#583a1c', crateLight: '#bd8d52',
    barrel: '#d0502b', barrelDark: '#7a2c14', barrelBand: '#2a2621',
    ice: '#bfe3f2', iceLine: '#ffffff', lava: '#ff6a00',
    track: [38, 28, 14], trackAlpha: 0.17, scorch: [22, 18, 12], dustColor: '#8f8258', ambient: 'rain', night: false, clouds: 0.2, sunTint: 'rgba(36,80,84,0.17)', wet: true,
  },
  valley: {
    id: 'valley', void: '#0b0f14',
    ground: '#556040', groundHi: '#84905a', groundLo: '#2c3426', speck: '#3a4029',
    wallStyle: 'rock', brickStyle: 'planks', bushStyle: 'tallgrass', treeStyle: 'mixed', wallRound: 14, wallGrass: ['#41552c', '#6f8544'],
    wallTop: '#81807a', wallHi: '#d6dbd6', wallLo: '#66665f', wallSide: '#4b4a49', wallLine: '#5c5c58', wallEdge: '#17191a',
    brickTop: '#8d6a48', brickHi: '#d8b286', brickSide: '#50381f', brickLine: '#6b4c2d',
    mats: { base: ['grass', ['#485a2f', '#6c8142', '#93a35a']], layers: [
      ['dirt', ['#5d4f38', '#7d6b4c', '#8d8068'], (f) => patch(f.nA(1.15, 60), 0.54, 7) * 0.95],
      ['dirt', ['#565048', '#7a7265', '#8b857a'], (f) => nearWall(f, 9) * 1.3 - 0.5 + (f.nB(1.5) - 0.5) * 1.5],
      ['mud', ['#453a29', '#60523b', '#2b3a3a'], (f) => nearWater(f, 70) * 1.2 - 0.35 + (f.nB(1.4) - 0.5) * 0.9],
    ] },
    road: ['dirt', ['#73624a', '#93805f', '#5a4d3a']], rock: '#7a7a74', rocks: 85, shadowCol: [8, 10, 32], shadowA: 0.52,
    scatter(g, rng, open, k) { SCATTER.tufts(g, rng, open, 110 * k, ['#5d7434', '#829a4b', '#3e5124', '#9aa15a'], 12); SCATTER.craters(g, rng, open, 20 * k, 0.5); SCATTER.flowers(g, rng, open, 5 * k, ['#e7d8f2', '#f0c95a']); },
    water: '#26566b', waterDeep: '#122f42', waterHi: '#6fa3ad', shore: '#5d5138', foam: '#c9dcdc',
    bush: ['#5f7c38', '#8fa850', '#2c421e'], tree: ['#33592f', '#54803f', '#162f1a'],
    crate: '#94693a', crateDark: '#583a1c', crateLight: '#bd8d52',
    barrel: '#d0502b', barrelDark: '#7a2c14', barrelBand: '#2a2621',
    ice: '#bfe3f2', iceLine: '#ffffff', lava: '#ff6a00',
    track: [34, 26, 16], trackAlpha: 0.2, scorch: [20, 16, 12], dustColor: '#9c8c68', ambient: 'fireflies', night: true, darkness: 0.5, clouds: 0.1,
  },
  steppe: {
    id: 'steppe', void: '#2b2c18',
    ground: '#93954f', groundHi: '#c9c272', groundLo: '#5d6a34', speck: '#6c6f38',
    wallStyle: 'rock', brickStyle: 'planks', bushStyle: 'wheat', treeStyle: 'round', wallRound: 14, wallGrass: ['#66803a', '#a0ab55'],
    wallTop: '#a59c86', wallHi: '#f2ead0', wallLo: '#7f7765', wallSide: '#665d4b', wallLine: '#7b7260', wallEdge: '#2c2718',
    brickTop: '#b07b4a', brickHi: '#f0c795', brickSide: '#6b4526', brickLine: '#8a5d35',
    mats: { base: ['grass', ['#76863a', '#a3a852', '#cdc574']], layers: [
      ['grass', ['#5f7a34', '#83994a', '#b1bd62'], (f) => patch(f.nA(0.8, 90), 0.52, 6)],
      ['farm', ['#7a5a38', '#a07a4e', '#a9a552'], (f) => (f.fld ? f.fld(f.x * 4, f.y * 4) : 0)],
      ['dirt', ['#8b7449', '#ab9262', '#8f8366'], (f) => patch(f.nB(0.8, 14), 0.62, 9) * 0.85],
      ['dirt', ['#7f7257', '#a0927a', '#8c8573'], (f) => nearWall(f, 8) * 1.3 - 0.6 + (f.nB(1.5) - 0.5) * 1.4],
      ['mud', ['#64543a', '#83704f', '#3e4c42'], (f) => nearWater(f, 66) * 1.2 - 0.35 + (f.nB(1.4) - 0.5) * 0.9],
    ] },
    road: ['dirt', ['#9a8258', '#bba275', '#7d6a48']], rock: '#96907f', rocks: 60, shadowCol: [30, 24, 56], shadowA: 0.48,
    scatter(g, rng, open, k) { SCATTER.tufts(g, rng, open, 95 * k, ['#8d9a44', '#b9b85c', '#66772f', '#d3c878'], 12); SCATTER.craters(g, rng, open, 17 * k, 0.45); SCATTER.flowers(g, rng, open, 12 * k, ['#d9432f', '#f2f0e4', '#5d7fd6', '#f0c63a']); },
    water: '#3b8098', waterDeep: '#1f5570', waterHi: '#a3d0ce', shore: '#8a7549', foam: '#eef4e6',
    bush: ['#d2ab4a', '#efcf74', '#8f6c26'], tree: ['#55803a', '#8bab4c', '#29481f'],
    crate: '#a8753f', crateDark: '#694321', crateLight: '#d09c5d',
    barrel: '#d0442f', barrelDark: '#842a1b', barrelBand: '#2a2621',
    ice: '#bfe3f2', iceLine: '#ffffff', lava: '#ff6a00',
    track: [58, 44, 22], trackAlpha: 0.18, scorch: [30, 22, 12], dustColor: '#d8c890', ambient: 'pollen', night: false, clouds: 0.17, sunTint: 'rgba(255,214,130,0.08)',
  },
};

const MAPS = [
  {
    id: 'dunes', name: 'Dune Outpost', theme: 'desert', sym: 'quad',
    blurb: 'Sandstone ruins around a desert oasis. Shoot the red barrels for chain explosions.',
    tags: ['Oasis', 'Explosive barrels', 'Ruins'],
    roads: [{ w: 96, pts: [[1, 13], [9, 13], [13, 9], [20, 7.5], [27, 9], [31, 13], [39, 13]] }, { w: 96, pts: [[9, 13], [13, 17], [20, 18.5], [27, 17], [31, 13]] }],
    data: [
      '####################',
      '#...................',
      '#.r....C.....#=#....',
      '#.....###.......#...',
      '#.....#....X....#.s.',
      '#.r...#..gg.........',
      '#.........gP...C=...',
      '#..##...........=...',
      '#...#....##X........',
      '#.r.#....#......C..P',
      '#...#....#.......ggg',
      '#.........C...g.gg~~',
      '#......#.......gg~~~',
    ],
  },
  {
    id: 'frost', name: 'Frostbite Pass', theme: 'snow', sym: 'rot',
    blurb: 'A frozen lake splits the pass. Treads slide on ice and pine forests hide ambushes.',
    tags: ['Slippery ice', 'Pine forest', 'Snowfall'],
    roads: [{ w: 90, pts: [[3, 4], [10, 5], [16, 8], [24, 4], [36, 8]] }, { w: 90, pts: [[37, 22], [30, 21], [24, 18], [16, 22], [4, 18]] }],
    data: [
      '########################################',
      '#...........T............T..........T..#',
      '#.r..r...T.T......gg........####.s.....#',
      '#........T......C..gg.......#..........#',
      '#......==.....#..........X..#.P...TT...#',
      '#.r..r..=.....#.........s..........T...#',
      '####....P.....###...........C...gg.....#',
      '#.........TT..........==........ggg....#',
      '#...T........IIIIIIIIIIIIII.......X....#',
      '#.r......ggIIIIIIIIPIIIIIIIII...T......#',
      '#........gIIIIIIIIIIIIIIIIIIII..TT.....#',
      '#...r.....IIIIIIII~~~~IIIIIIII......C..#',
      '#......#..IIIIIIII~~~~IIIIIIII.==......#',
    ],
  },
  {
    id: 'foundry', name: 'Ember Foundry', theme: 'foundry', sym: 'mirror',
    blurb: 'A night shift in a burning foundry. Cross the lava by bridge, boost pad or teleporter.',
    tags: ['Night', 'Lava river', 'Teleporters', 'Boost pads'],
    data: [
      '####################',
      '#...........C....###',
      '#.r.....P.....@..###',
      '#...........#....###',
      '#.r....###..#...X.LL',
      '#......#..........LL',
      '####...#..g...=...LL',
      '#.........g...=...LL',
      '#.r....g......#...LL',
      '#.....C....P..#...LL',
      '#...####..........LL',
      '#......#......#.>...',
      '#.r....=..X.s...>..P',
      '#.r....=..X.s...>...',
      '#......#......#.>...',
      '#...####..........LL',
      '#.....C....P..#...LL',
      '#.r....g......#...LL',
      '#.........g...=...LL',
      '####...#..g...=...LL',
      '#......#..........LL',
      '#.r....###..#...X.LL',
      '#...........#....###',
      '#.......P.....@..###',
      '#...........C....###',
      '####################',
    ],
  },
  {
    id: 'monsoon', name: 'Monsoon Ruins', theme: 'jungle', sym: 'rot', isNew: true,
    blurb: 'A drowned temple in the rain. Hold the island bridges or flank through the ferns.',
    tags: ['Temple island', 'Bridges', 'Rainstorm'],
    structs: [{ type: 'temple', tx: 18, ty: 11, w: 4, h: 4 }],
    bridges: [[13, 4, 4, 2], [23, 20, 4, 2], [19, 6, 2, 3], [19, 17, 2, 3], [13, 11, 3, 4], [24, 11, 3, 4]],
    roads: [{ w: 88, pts: [[5, 5], [15, 5], [19, 5], [20, 8]] }, { w: 88, pts: [[35, 21], [25, 21], [21, 21], [20, 18]] }, { w: 80, pts: [[4, 12], [14, 13]] }, { w: 80, pts: [[36, 14], [26, 13]] }],
    data: [
      '########################################',
      '#......T......~~.....ggg...T........T..#',
      '#.r..r...==...~~..P..ggg......C....s...#',
      '#........=....~~.....g....##......##...#',
      '#..T....C...........=.....#..T....#....#',
      '#.r...##............=........gg........#',
      '#.....#....T..~~....=..T.......gg...C..#',
      '#..r..#..gg...~~~~~..~~~~~..........P..#',
      '###......gg...~..........~....##...T...#',
      '#....X........~..C.......~.....#....####',
      '#.r.....##....~..........~...=.........#',
      '#...P...#.....................X...gg...#',
      '#.............s..............=....gg...#',
    ],
  },
];

const MIRROR_H = { r: 'b', b: 'r', '>': '<', '<': '>' };
const MIRROR_V = { '^': 'v', v: '^' };
const ROT_180 = { r: 'b', b: 'r', '>': '<', '<': '>', '^': 'v', v: '^' };

// ---------- painted maps for the two campaign-scale modes ----------
class MapPainter {
  constructor(w, h) { this.w = w; this.h = h; this.g = Array.from({ length: h }, () => new Array(w).fill('.')); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.in(x, y) ? this.g[y][x] : '#'; }
  set(x, y, c, on) { x = Math.round(x); y = Math.round(y); if (this.in(x, y) && (!on || on.includes(this.g[y][x]))) this.g[y][x] = c; return this; }
  rect(x, y, w, h, c, on) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, on); return this; }
  frame(x, y, w, h, c) { for (let i = 0; i < w; i++) this.set(x + i, y, c).set(x + i, y + h - 1, c); for (let j = 0; j < h; j++) this.set(x, y + j, c).set(x + w - 1, y + j, c); return this; }
  blob(cx, cy, rx, ry, c, seed, on) { const r = mulberry32(seed || 1), k = [r() * 6, r() * 6, r() * 6]; for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) { const dx = (x - cx) / rx, dy = (y - cy) / ry, a = Math.atan2(dy, dx), m = 1 + 0.16 * Math.sin(a * 2 + k[0]) + 0.1 * Math.sin(a * 3 + k[1]); if (dx * dx + dy * dy <= m * m) this.set(x, y, c, on); } return this; }
  path(pts, w, c, on) { for (let i = 0; i + 1 < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2); for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), y = lerp(y0, y1, k / n), r = (w - 1) / 2; for (let j = -r; j <= r; j++) for (let q = -r; q <= r; q++) this.set(x + q, y + j, c, on); } } return this; }
  scatter(x, y, w, h, c, n, rng, gap = 0) { for (let k = 0, t = 0; k < n && t < n * 14; t++) { const px = x + Math.floor(rng() * w), py = y + Math.floor(rng() * h); if (this.get(px, py) !== '.') continue; let ok = true; if (gap) for (let j = -gap; j <= gap && ok; j++) for (let i = -gap; i <= gap; i++) if ((i || j) && 'T#=~CXS'.includes(this.get(px + i, py + j))) { ok = false; break; } if (ok) { this.set(px, py, c); k++; } } return this; }
  many(list, c) { for (const [x, y] of list) this.set(x, y, c); return this; }
  clear(x, y, r) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) this.set(x + i, y + j, '.', '#=TCXg~'); return this; }
  rows() { return this.g.map((r) => r.join('')); }
}

const SURVIVAL_MAP = {
  id: 'blackout', name: 'Blackout Valley', theme: 'valley', exclusive: 'survival',
  blurb: 'The machines come at dusk. Explore the valley, bring its old war gear back to life, and hold the depot.',
  tags: ['Exploration', 'Landmarks', 'Day and night'],
  depot: { x: 32.5, y: 23.5 },
  gates: [{ x: 32, y: 1.6, n: 'North' }, { x: 62.4, y: 22, n: 'East' }, { x: 33, y: 44.4, n: 'South' }, { x: 1.6, y: 24, n: 'West' }, { x: 60.6, y: 3.4, n: 'Northeast' }, { x: 3.4, y: 42.6, n: 'Southwest' }],
  structs: [
    { type: 'depot', tx: 31, ty: 22, w: 3, h: 3 },
    { type: 'mast', tx: 10, ty: 7, w: 2, h: 2 }, { type: 'windmill', tx: 51, ty: 8, w: 2, h: 2 },
    { type: 'battery', tx: 53, ty: 36, w: 2, h: 2 }, { type: 'repairbay', tx: 9, ty: 34, w: 3, h: 2 },
    { type: 'bomber', tx: 19, ty: 36, w: 5, h: 4 }, { type: 'vault', tx: 40, ty: 5, w: 3, h: 2 },
    { type: 'house', tx: 46, ty: 27, w: 3, h: 2, v: 1 }, { type: 'house', tx: 50, ty: 23, w: 2, h: 2, v: 2 }, { type: 'house', tx: 46, ty: 21, w: 2, h: 2, v: 0 },
    { type: 'barn', tx: 14, ty: 24, w: 3, h: 3 }, { type: 'silo', tx: 18, ty: 24, w: 1, h: 1 }, { type: 'silo', tx: 18, ty: 26, w: 1, h: 1 },
    { type: 'traincar', tx: 26, ty: 11, w: 3, h: 1, v: 0 }, { type: 'traincar', tx: 30, ty: 11, w: 3, h: 1, v: 1 }, { type: 'traincar', tx: 36, ty: 11, w: 3, h: 1, v: 2 },
    { type: 'bunker', tx: 24, ty: 30, w: 2, h: 2 }, { type: 'bunker', tx: 40, ty: 31, w: 2, h: 2 }, { type: 'fueltank', tx: 57, ty: 14, w: 2, h: 2 },
    { type: 'container', tx: 42, ty: 17, w: 2, h: 1, v: 0 }, { type: 'container', tx: 21, ty: 18, w: 2, h: 1, v: 1 },
    { type: 'shack', tx: 5, ty: 15, w: 2, h: 1 }, { type: 'shack', tx: 38, ty: 40, w: 2, h: 1 },
  ],
  bridges: [[6, 19, 3, 5], [20, 13, 6, 3], [44, 33, 3, 5]],
  pois: [
    { id: 'mast', name: 'Radio mast', x: 11, y: 9.9, look: [11, 8] }, { id: 'power', name: 'Windmill', x: 52, y: 10.9, look: [52, 9] },
    { id: 'battery', name: 'Old battery', x: 54, y: 38.9, look: [54, 37] }, { id: 'repair', name: 'Repair bay', x: 10.5, y: 37.0, look: [10.5, 35] },
    { id: 'bomber', name: 'Crashed bomber', x: 21.5, y: 40.9, look: [21.5, 38] }, { id: 'vault', name: 'Sealed vault', x: 41.5, y: 7.9, look: [41.5, 6] },
  ],
  cells: [[4.5, 13.5], [60.5, 31.5], [42.5, 42.5], [58.5, 11.5], [27.5, 42.5], [5.5, 29.5]],
  caches: [[17.5, 4.5], [27.5, 7.5], [57.5, 6.5], [60.5, 18.5], [48.5, 30.5], [58.5, 41.5], [47.5, 41.5], [32.5, 39.5], [14.5, 41.5], [4.5, 38.5], [7.5, 26.5], [13.5, 17.5], [24.5, 26.5], [40.5, 15.5], [50.5, 15.5]],
  roads: [
    { w: 118, pts: [[32.5, 1], [33, 8], [32, 15], [32.5, 20], [32.5, 27], [33, 36], [33, 45]] },
    { w: 118, pts: [[1, 24], [8, 22], [14, 21.5], [24, 23], [32, 24], [41, 24], [50, 25.6], [63, 22]] },
    { w: 84, pts: [[11, 10.5], [14, 14], [22, 14.5], [28, 15], [32, 17]] }, { w: 84, pts: [[52, 11], [49, 14], [42, 19], [36, 22]] },
    { w: 84, pts: [[54, 39.4], [48, 36], [45, 35], [38, 29], [34, 26]] }, { w: 84, pts: [[10.5, 37.5], [16, 33], [24, 28], [30, 25]] },
  ],
  build() {
    const m = new MapPainter(64, 46), rng = mulberry32(90210);
    m.frame(0, 0, 64, 46, '#');
    // ragged cliffs around the edge
    for (const [x, y, a, b, s] of [[3, 3, 4, 3, 5], [22, 1, 5, 2, 6], [46, 1, 6, 2, 7], [63, 11, 2, 3, 8], [63, 34, 2, 4, 9], [62, 45, 4, 3, 10], [46, 45, 5, 2, 11], [20, 45, 5, 2, 12], [1, 33, 2, 3, 13], [1, 16, 2, 2, 14]]) m.blob(x, y, a, b, '#', s);
    // river: north-west lake down to the south-east marsh
    m.path([[1, 21], [12, 19], [18, 16], [23, 13], [23, 8]], 2, '~').blob(23, 6, 3, 2, '~', 21);
    m.path([[40, 37], [45, 36], [50, 32], [56, 30], [63, 28]], 2, '~').blob(38, 37, 2.6, 1.8, '~', 22);
    // ridges
    for (const [x, y, a, b, s] of [[16, 10, 2.4, 1.6, 31], [6, 8, 1.6, 1.4, 32], [28, 5, 1.6, 1.2, 33], [46, 7, 1.8, 2.4, 34], [44, 13, 2, 1.2, 35], [55, 19, 1.8, 1.4, 36], [26, 19, 1.6, 1.2, 37], [38, 19, 1.4, 1, 38], [27, 34, 1.8, 1.4, 39], [36, 32, 1.4, 1, 40], [16, 30, 2, 1.2, 41], [49, 40, 1.8, 1.6, 42], [58, 36, 1.5, 1.6, 43], [57, 25, 1.4, 1.2, 44], [9, 29, 1.6, 1, 45], [14, 38, 1.4, 1.6, 46], [37, 8, 1, 1.8, 47], [29, 40, 1.4, 1.2, 48]]) m.blob(x, y, a, b, '#', s);
    // walls you can break: shortcuts and vault yard
    m.rect(38, 4, 1, 4, '=').rect(44, 4, 1, 4, '=').rect(27, 21, 1, 2, '=').rect(27, 26, 1, 2, '=').rect(37, 21, 1, 2, '=').rect(37, 26, 1, 2, '=').rect(30, 18, 2, 1, '=').rect(34, 18, 2, 1, '=').rect(30, 29, 2, 1, '=').rect(34, 29, 2, 1, '=');
    m.rect(49, 27, 1, 2, '=').rect(12, 27, 3, 1, '=').rect(55, 40, 3, 1, '=').rect(8, 11, 1, 2, '=').rect(3, 12, 1, 3, '=').rect(6, 12, 1, 2, '=').rect(59, 30, 1, 3, '=').rect(41, 41, 1, 3, '=').rect(26, 41, 1, 3, '=');
    // meadows and woods
    for (const [x, y, a, b, s] of [[20, 21, 2, 1.2, 51], [47, 17, 2, 1.4, 52], [35, 41, 2, 1.4, 53], [6, 26, 2, 1.4, 54], [60, 16, 1.4, 2, 55], [28, 31, 1.4, 1.6, 56], [44, 29, 1.2, 1.4, 57], [13, 13, 1.6, 1.4, 58], [57, 9, 1.6, 1.2, 59], [8, 41, 2, 1.2, 60], [51, 42, 1.4, 1.2, 61]]) m.blob(x, y, a, b, 'g', s, '.');
    m.scatter(8, 2, 12, 8, 'T', 11, rng, 1).scatter(47, 2, 14, 12, 'T', 15, rng, 1).scatter(46, 36, 15, 8, 'T', 12, rng, 1).scatter(3, 26, 12, 16, 'T', 13, rng, 1).scatter(17, 31, 14, 12, 'T', 9, rng, 1).scatter(18, 14, 12, 8, 'T', 6, rng, 1).scatter(38, 9, 12, 12, 'T', 6, rng, 1);
    m.many([[25, 17], [39, 27], [43, 24], [21, 29], [55, 33], [12, 33], [8, 17], [36, 14], [30, 37], [54, 12], [47, 12]], 'C').many([[41, 20], [22, 25], [35, 34], [56, 17], [12, 11], [49, 34], [29, 12], [17, 40]], 'X');
    // keep key approaches open
    for (const [x, y, r] of [[32, 23, 5], [32, 2, 2], [33, 43, 2], [61, 22, 2], [2, 24, 2], [60, 4, 2], [4, 42, 2], [11, 10, 2], [52, 11, 2], [54, 39, 2], [10, 37, 2], [21, 41, 2], [41, 8, 2]]) m.clear(x, y, r);
    m.many([[29, 25], [35, 25], [30, 26], [34, 26], [32, 27]], 'r');
    return m.rows();
  },
};

const FRONT_MAP = {
  id: 'frontline', name: 'Kestrel Crossing', theme: 'steppe', exclusive: 'front', sym: 'paint',
  blurb: 'Five sectors, one river, two armies. Forest to the north, open wheat to the south, a shattered town between.',
  tags: ['Five sectors', 'River town', 'Three lanes'],
  zones: [{ id: 'A', x: 18.5, y: 35.5, n: 'Farm' }, { id: 'B', x: 29.5, y: 10.5, n: 'Sawmill' }, { id: 'C', x: 42, y: 26, n: 'Old town' }, { id: 'D', x: 54.5, y: 41.5, n: 'Depot' }, { id: 'E', x: 65.5, y: 16.5, n: 'Orchard' }],
  structHalf: [
    { type: 'bunker', tx: 3, ty: 17, w: 3, h: 2 }, { type: 'bunker', tx: 3, ty: 33, w: 3, h: 2 }, { type: 'mast', tx: 2, ty: 25, w: 1, h: 1, noPoi: true },
    { type: 'barn', tx: 14, ty: 31, w: 3, h: 3 }, { type: 'silo', tx: 21, ty: 32, w: 1, h: 1 }, { type: 'silo', tx: 22, ty: 33, w: 1, h: 1 }, { type: 'house', tx: 21, ty: 38, w: 3, h: 2, v: 2 },
    { type: 'shack', tx: 26, ty: 7, w: 2, h: 1 }, { type: 'logpile', tx: 32, ty: 8, w: 2, h: 1 }, { type: 'logpile', tx: 26, ty: 13, w: 2, h: 1 }, { type: 'house', tx: 31, ty: 13, w: 2, h: 2, v: 0 },
    { type: 'house', tx: 35, ty: 20, w: 3, h: 2, v: 0 }, { type: 'house', tx: 34, ty: 29, w: 2, h: 2, v: 1 }, { type: 'house', tx: 30, ty: 24, w: 2, h: 3, v: 2 }, { type: 'church', tx: 36, ty: 32, w: 2, h: 3 },
    { type: 'traincar', tx: 8, ty: 11, w: 3, h: 1, v: 0 }, { type: 'traincar', tx: 12, ty: 11, w: 3, h: 1, v: 1 }, { type: 'fueltank', tx: 10, ty: 44, w: 2, h: 2 }, { type: 'container', tx: 31, ty: 44, w: 2, h: 1, v: 0 }, { type: 'container', tx: 31, ty: 46, w: 2, h: 1, v: 2 },
  ],
  bridgeHalf: [[33, 9, 5, 4], [38, 23, 8, 6]],
  roadHalf: [
    { w: 130, pts: [[2, 26], [12, 26], [22, 26], [30, 27.6], [38, 26], [42, 26]] }, { w: 96, pts: [[6, 24], [12, 17], [20, 12], [29, 11], [36, 11]] },
    { w: 96, pts: [[6, 28], [12, 33], [18, 36], [26, 42], [38, 42.6], [48, 41]] }, { w: 80, pts: [[29, 12], [30, 18], [33, 23.4], [34, 26.4]] }, { w: 80, pts: [[18, 35], [25, 31], [31, 28]] },
  ],
  fields: [[8, 38, 9, 6], [24, 33, 8, 4], [22, 45, 8, 5]],
  build() {
    const W = 84, H = 52, m = new MapPainter(W, H), rng = mulberry32(5150);
    // river with a point-symmetric S-bend
    for (let y = 0; y <= H / 2; y++) { const d = y - 25.5, x = 41.5 + 6.2 * Math.sin((d / 26) * Math.PI * 1.06); for (let k = -1; k <= 1; k++) m.set(Math.round(x + k), y, '~'); if (y % 2) m.set(Math.round(x - 2), y, '~'); }
    m.rect(33, 9, 6, 4, '.', '~').rect(38, 23, 8, 6, '.', '~');
    for (const [x, y, a, b, s] of [[14, 20, 3, 1.4, 1], [22, 19, 2.4, 1.6, 2], [16, 14, 1.4, 1.2, 3], [27, 17, 1.8, 1.2, 4], [11, 38, 1, 1.4, 5], [28, 30, 1.4, 1, 6], [27, 38, 2.2, 1, 7], [36, 38, 1.6, 1, 8], [18, 42, 1.6, 1.2, 9], [16, 28, 1.2, 0.9, 10], [21, 6, 1.6, 1.4, 11], [35, 5, 1, 1.4, 12], [9, 5, 2.2, 1.4, 13], [37, 47, 1.6, 1.4, 14], [36, 15.5, 1.2, 0.8, 15], [16, 48, 2, 1, 16]]) m.blob(x, y, a, b, '#', s);
    m.rect(9, 22, 1, 3, '=').rect(9, 28, 1, 3, '=').rect(12, 24, 1, 1, '=').rect(12, 28, 1, 1, '=').rect(33, 19, 1, 2, '=').rect(38, 21, 1, 1, '=').rect(33, 31, 1, 2, '=').rect(37, 29, 1, 2, '=').rect(34, 23, 2, 1, '=').rect(17, 32, 1, 2, '=').rect(24, 9, 1, 3, '=').rect(29, 6, 3, 1, '=').rect(20, 40, 1, 1, '=').rect(38, 31, 2, 1, '=');
    for (const [x, y, a, b, s] of [[12, 40, 2.6, 1.6, 21], [25, 35, 1.6, 1.2, 22], [25, 47, 3, 1.6, 23], [33, 40, 1.6, 1, 24], [15, 23, 1.6, 0.9, 25], [25, 22, 1.6, 1, 26], [18, 9, 1.4, 1.2, 27], [31, 4, 1.4, 1.2, 28], [8, 47, 1.6, 1.2, 29]]) m.blob(x, y, a, b, 'g', s, '.');
    m.scatter(12, 2, 24, 8, 'T', 26, rng, 1).scatter(3, 7, 8, 8, 'T', 5, rng, 1).scatter(18, 12, 12, 8, 'T', 7, rng, 1).scatter(6, 40, 30, 10, 'T', 8, rng, 1).scatter(3, 37, 8, 8, 'T', 3, rng, 1);
    m.many([[19, 32], [26, 11], [33, 26], [14, 36], [24, 28], [37, 24], [30, 42], [20, 24]], 'C').many([[28, 7], [22, 31], [35, 23], [32, 47], [11, 13], [36, 30]], 'X').many([[18, 26], [22, 15], [30, 21], [24, 41], [38, 27]], 'P');
    m.clear(18, 35, 3).clear(29, 10, 3); m.set(18, 26, 'P');
    m.rect(2, 21, 6, 11, '.', '#=TCXg');
    m.many([[4, 22], [6, 22], [4, 24], [6, 24], [4, 26], [6, 26], [4, 28], [6, 28], [4, 30], [6, 30], [7, 23], [7, 29]], 'r');
    m.many([[20, 36], [16, 36]], '.');
    m.frame(0, 0, W, H, '#');
    // rotate the western half onto the eastern half
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x > W / 2 - 1 && !(x === 41 && y < 26)) { const c = m.g[H - 1 - y][W - 1 - x]; if (x >= 42) m.g[y][x] = ROT_180[c] || c; }
    // river pixels that spill over the middle must match on both sides
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = m.g[H - 1 - y][W - 1 - x]; if (c === '~' && m.g[y][x] !== '~') m.g[y][x] = '~'; }
    return m.rows();
  },
  get structs() { return this.structHalf.concat(this.structHalf.map((s) => Object.assign({}, s, { tx: 84 - s.tx - s.w, ty: 52 - s.ty - s.h, v: ((s.v || 0) + 1) % 3 }))); },
  get bridges() { return [this.bridgeHalf[0], [84 - 33 - 5, 52 - 9 - 4, 5, 4], this.bridgeHalf[1]]; },
  get roads() { const f = ([x, y]) => [84 - x, 52 - y]; return this.roadHalf.concat(this.roadHalf.map((r) => ({ w: r.w, pts: r.pts.map(f) }))); },
};
const ALL_MAPS = () => MAPS.concat([SURVIVAL_MAP, FRONT_MAP]);
const mapById = (id) => ALL_MAPS().find((m) => m.id === id) || MAPS[0];

function expandMapRows(def) {
  const mapCh = (s, table) => s.split('').map((c) => table[c] || c).join('');
  const rev = (s) => s.split('').reverse().join('');
  if (def.build) return def.build();
  let rows = def.data.slice();
  if (def.sym === 'quad') {
    const top = rows.map((r) => r + mapCh(rev(r), MIRROR_H));
    const bottom = top.slice().reverse().map((r) => mapCh(r, MIRROR_V));
    rows = top.concat(bottom);
  } else if (def.sym === 'rot') {
    const bottom = rows.slice().reverse().map((r) => mapCh(rev(r), ROT_180));
    rows = rows.concat(bottom);
  } else if (def.sym === 'mirror') {
    rows = rows.map((r) => r + mapCh(rev(r), MIRROR_H));
  }
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.padEnd(w, '.'));
}

function parseMap(def) {
  const rows = expandMapRows(def);
  const h = rows.length, w = rows[0].length;
  const tiles = new Uint8Array(w * h);
  const boostDir = new Float32Array(w * h);
  const props = [], items = [], teles = [];
  const spawns = { red: [], blue: [], ffa: [] };
  const center = (tx, ty) => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const ch = rows[ty][tx];
      const i = ty * w + tx;
      let t = T_FLOOR;
      switch (ch) {
        case '#': t = T_WALL; break;
        case '=': t = T_BRICK; break;
        case '~': t = T_WATER; break;
        case 'L': t = T_LAVA; break;
        case 'I': t = T_ICE; break;
        case 'g': t = T_BUSH; break;
        case 'T': props.push({ type: 'tree', tx, ty }); break;
        case 'C': props.push({ type: 'crate', tx, ty }); break;
        case 'X': props.push({ type: 'barrel', tx, ty }); break;
        case 'P': items.push({ tx, ty }); break;
        case 'r': spawns.red.push(center(tx, ty)); spawns.ffa.push(center(tx, ty)); break;
        case 'b': spawns.blue.push(center(tx, ty)); spawns.ffa.push(center(tx, ty)); break;
        case 's': spawns.ffa.push(center(tx, ty)); break;
        case '@': t = T_TELE; teles.push({ tx, ty }); break;
        case '>': t = T_BOOST; boostDir[i] = 0; break;
        case '<': t = T_BOOST; boostDir[i] = Math.PI; break;
        case '^': t = T_BOOST; boostDir[i] = -Math.PI / 2; break;
        case 'v': t = T_BOOST; boostDir[i] = Math.PI / 2; break;
        default: break;
      }
      if (tx === 0 || ty === 0 || tx === w - 1 || ty === h - 1) t = T_WALL;
      tiles[i] = t;
    }
  }
  // Bridges are always drivable: the deck and one tile past each end are cleared of river, walls and props.
  const bridges = (def.bridges || []).map(([bx, by, bw, bh]) => {
    const wet = (x, y) => tiles[y * w + x] === T_WATER || tiles[y * w + x] === T_LAVA ? 1 : 0; let side = 0;
    for (let i = 0; i < bw; i++) side -= wet(bx + i, by - 1) + wet(bx + i, by + bh);
    for (let j = 0; j < bh; j++) side += wet(bx - 1, by + j) + wet(bx + bw, by + j);
    const along = side > 0, ex = along ? 0 : 1, ey = along ? 1 : 0; // along: you drive north-south, the river is left and right
    for (let y = Math.max(1, by - ey); y < Math.min(h - 1, by + bh + ey); y++) for (let x = Math.max(1, bx - ex); x < Math.min(w - 1, bx + bw + ex); x++) {
      const i = y * w + x, deck = x >= bx && x < bx + bw && y >= by && y < by + bh;
      if (deck || tiles[i] !== T_BUSH) tiles[i] = T_FLOOR;
      for (let k = props.length - 1; k >= 0; k--) if (props[k].tx === x && props[k].ty === y) props.splice(k, 1);
    }
    return [bx, by, bw, bh, along];
  });
  // markers sitting on ice keep the ice underneath
  const markerTiles = items.map((p) => [p.tx, p.ty]);
  for (let ty = 1; ty < h - 1; ty++) for (let tx = 1; tx < w - 1; tx++) {
    if ('Prbs'.includes(rows[ty][tx])) markerTiles.push([tx, ty]);
  }
  for (const [tx, ty] of markerTiles) {
    let ice = 0;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { if (tiles[(ty + dy) * w + tx + dx] === T_ICE) ice++; });
    if (ice >= 2) tiles[ty * w + tx] = T_ICE;
  }
  // structures stand on solid tiles that the wall renderer skips
  const structs = (def.structs || []).map((s, k) => Object.assign({ v: 0, idx: k }, s)), noDraw = new Uint8Array(w * h);
  for (const s of structs) {
    const mask = STRUCTS[s.type] && STRUCTS[s.type].mask;
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const q = (s.ty + j) * w + s.tx + i, solid = !mask || mask[j][i] === '#';
      const pk = props.findIndex((p) => p.tx === s.tx + i && p.ty === s.ty + j); if (pk >= 0) props.splice(pk, 1);
      tiles[q] = solid ? T_WALL : T_FLOOR; if (solid) noDraw[q] = 1;
    }
  }
  // merge adjacent power-up markers (symmetry creates pairs in the middle)
  const used = new Array(items.length).fill(false);
  const itemSpots = [];
  for (let i = 0; i < items.length; i++) {
    if (used[i]) continue;
    const cluster = [items[i]]; used[i] = true;
    for (let k = 0; k < cluster.length; k++) {
      for (let j = 0; j < items.length; j++) {
        if (!used[j] && Math.abs(items[j].tx - cluster[k].tx) <= 1 && Math.abs(items[j].ty - cluster[k].ty) <= 1) { used[j] = true; cluster.push(items[j]); }
      }
    }
    let sx = 0, sy = 0;
    cluster.forEach((c) => { const p = center(c.tx, c.ty); sx += p.x; sy += p.y; });
    itemSpots.push({ x: sx / cluster.length, y: sy / cluster.length });
  }
  // teleporters pair in reading order
  const telePairs = [];
  for (let i = 0; i + 1 < teles.length; i += 2) {
    const a = teles[i], b = teles[i + 1];
    telePairs.push([a, b]);
  }
  const teleLink = new Int32Array(w * h).fill(-1);
  telePairs.forEach(([a, b]) => { teleLink[a.ty * w + a.tx] = b.ty * w + b.tx; teleLink[b.ty * w + b.tx] = a.ty * w + a.tx; });
  return { def, rows, w, h, tiles, boostDir, props, itemSpots, spawns, telePairs, teleLink, structs, noDraw, roads: def.roads || [], bridges };
}
