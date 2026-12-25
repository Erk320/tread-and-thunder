// ============================================================
//  World: tiles, props, collision, raycasts, A* pathfinding
// ============================================================
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1];
const DY8 = [0, 0, 1, -1, 1, -1, 1, -1];
const BRICK_HP = 80;

class World {
  constructor(parsed) {
    this.map = parsed;
    this.def = parsed.def;
    this.theme = THEMES[parsed.def.theme];
    const w = (this.w = parsed.w), h = (this.h = parsed.h);
    this.pxW = w * TILE; this.pxH = h * TILE;
    this.tiles = parsed.tiles.slice();
    this.structs = parsed.structs; this.noDraw = parsed.noDraw;
    this.boostDir = parsed.boostDir;
    this.teleLink = parsed.teleLink;
    this.telePairs = parsed.telePairs;
    this.teleTiles = [];
    for (let i = 0; i < w * h; i++) if (this.teleLink[i] >= 0) this.teleTiles.push(i);
    const N = w * h;
    this.brickHp = new Float32Array(N);
    for (let i = 0; i < N; i++) if (this.tiles[i] === T_BRICK) this.brickHp[i] = BRICK_HP;
    this.propGrid = new Int16Array(N).fill(-1);
    const rng = mulberry32(hashStr(parsed.def.id + 'props'));
    this.props = parsed.props.map((p, idx) => {
      const x = p.tx * TILE + TILE / 2, y = p.ty * TILE + TILE / 2;
      const base = { idx, type: p.type, tx: p.tx, ty: p.ty, x, y, alive: true, respawnT: 0, hitFlash: 0, variant: (rng() * 1000) | 0, lastHitBy: null, fuse: 0 };
      if (p.type === 'tree') return Object.assign(base, { r: 22, hp: 1e9, maxHp: 1e9, box: false });
      if (p.type === 'crate') return Object.assign(base, { half: 22, hp: 30, maxHp: 30, box: true });
      return Object.assign(base, { r: 17, hp: 1, maxHp: 1, box: false });
    });
    this.props.forEach((p) => { this.propGrid[p.ty * w + p.tx] = p.idx; });
    // A* buffers
    this.G = new Float32Array(N); this.F = new Float32Array(N);
    this.came = new Int32Array(N); this.stamp = new Uint32Array(N); this.closed = new Uint32Array(N);
    this.curStamp = 0;
    this.heap = new MinHeap(N * 10 + 32);
    this.extraCost = new Float32Array(N);
    this.version = 0;
    this.onTerrainChange = null;
    this.computeStaticCosts();
  }

  idx(tx, ty) { return ty * this.w + tx; }
  tileAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return T_WALL; return this.tiles[ty * this.w + tx]; }
  tileAtPos(x, y) { return this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE)); }
  indexAt(x, y) { const tx = clamp(Math.floor(x / TILE), 0, this.w - 1), ty = clamp(Math.floor(y / TILE), 0, this.h - 1); return ty * this.w + tx; }
  static blocksTank(t) { return t === T_WALL || t === T_BRICK || t === T_WATER; }
  static blocksShot(t) { return t === T_WALL || t === T_BRICK; }
  solidWall(tx, ty) { const t = this.tileAt(tx, ty); return t === T_WALL || t === T_BRICK; }

  walkable(i) {
    const t = this.tiles[i];
    if (t === T_WALL || t === T_BRICK || t === T_WATER) return false;
    return this.propGrid[i] < 0;
  }

  computeStaticCosts() {
    const w = this.w, h = this.h;
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const i = ty * w + tx;
      let c = 0;
      for (let k = 0; k < 8; k++) {
        const nx = tx + DX8[k], ny = ty + DY8[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (!this.walkable(ni)) c += k < 4 ? 0.3 : 0.12;
      }
      this.extraCost[i] = Math.min(c, 0.8);
    }
  }

  tileCost(i, avoidLava) {
    switch (this.tiles[i]) {
      case T_LAVA: return avoidLava ? 16 : 2.5;
      case T_ICE: return 1.25;
      case T_BOOST: return 0.85;
      default: return 1;
    }
  }

  terrainChanged() {
    this.version++;
    this.computeStaticCosts();
    if (this.onTerrainChange) this.onTerrainChange();
  }

  damageBrick(tx, ty, dmg) {
    const i = ty * this.w + tx;
    if (this.tiles[i] !== T_BRICK) return false;
    this.brickHp[i] -= dmg;
    if (this.brickHp[i] <= 0) {
      this.tiles[i] = T_FLOOR;
      this.terrainChanged();
      return true;
    }
    return false;
  }

  setPropAlive(p, alive) {
    p.alive = alive;
    this.propGrid[p.ty * this.w + p.tx] = alive ? p.idx : -1;
    this.terrainChanged();
  }

  // ---------- collision ----------
  resolveAABB(e, r, x0, y0, x1, y1) {
    const cx = clamp(e.x, x0, x1), cy = clamp(e.y, y0, y1);
    const dx = e.x - cx, dy = e.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return false;
    let nx, ny, pen;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; pen = r - d;
    } else {
      const l = e.x - x0, rr = x1 - e.x, t = e.y - y0, b = y1 - e.y;
      const m = Math.min(l, rr, t, b);
      if (m === l) { nx = -1; ny = 0; pen = l + r; } else if (m === rr) { nx = 1; ny = 0; pen = rr + r; } else if (m === t) { nx = 0; ny = -1; pen = t + r; } else { nx = 0; ny = 1; pen = b + r; }
    }
    e.x += nx * pen; e.y += ny * pen;
    const vn = e.vx * nx + e.vy * ny;
    if (vn < 0) { e.vx -= vn * nx; e.vy -= vn * ny; }
    return true;
  }
  resolveCircle(e, r, cx, cy, cr) {
    const dx = e.x - cx, dy = e.y - cy;
    const rr = r + cr;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return false;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, ny = dy / d;
    e.x = cx + nx * rr; e.y = cy + ny * rr;
    const vn = e.vx * nx + e.vy * ny;
    if (vn < 0) { e.vx -= vn * nx; e.vy -= vn * ny; }
    return true;
  }
  collideCircle(e, r) {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      const minX = Math.floor((e.x - r) / TILE), maxX = Math.floor((e.x + r) / TILE);
      const minY = Math.floor((e.y - r) / TILE), maxY = Math.floor((e.y + r) / TILE);
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          const t = this.tileAt(tx, ty);
          if (t === T_WALL || t === T_BRICK || t === T_WATER) {
            if (this.resolveAABB(e, r, tx * TILE, ty * TILE, tx * TILE + TILE, ty * TILE + TILE)) hit = true;
          } else if (tx >= 0 && ty >= 0 && tx < this.w && ty < this.h) {
            const pi = this.propGrid[ty * this.w + tx];
            if (pi >= 0) {
              const p = this.props[pi];
              if (p.box) { if (this.resolveAABB(e, r, p.x - p.half, p.y - p.half, p.x + p.half, p.y + p.half)) hit = true; }
              else if (this.resolveCircle(e, r, p.x, p.y, p.r)) hit = true;
            }
          }
        }
      }
    }
    e.x = clamp(e.x, r + 1, this.pxW - r - 1);
    e.y = clamp(e.y, r + 1, this.pxH - r - 1);
    return hit;
  }

  // ---------- raycasts ----------
  // mode: 0 = shot (walls, bricks, props), 1 = walk (also water, props, teleporters, lava if avoidLava)
  raycast(x0, y0, x1, y1, mode = 0, avoidLava = true) {
    const dx = x1 - x0, dy = y1 - y0;
    let tx = Math.floor(x0 / TILE), ty = Math.floor(y0 / TILE);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
    const adx = Math.abs(dx), ady = Math.abs(dy);
    const tDX = adx > 1e-9 ? TILE / adx : Infinity;
    const tDY = ady > 1e-9 ? TILE / ady : Infinity;
    let tMaxX = adx > 1e-9 ? (stepX > 0 ? (tx + 1) * TILE - x0 : x0 - tx * TILE) / adx : Infinity;
    let tMaxY = ady > 1e-9 ? (stepY > 0 ? (ty + 1) * TILE - y0 : y0 - ty * TILE) / ady : Infinity;
    let t = 0, nx = 0, ny = 0;
    for (let guard = 0; guard < 300; guard++) {
      const res = this.testCell(tx, ty, x0, y0, dx, dy, t, nx, ny, mode, avoidLava);
      if (res) return res;
      if (tMaxX < tMaxY) { t = tMaxX; tMaxX += tDX; tx += stepX; nx = -stepX; ny = 0; }
      else { t = tMaxY; tMaxY += tDY; ty += stepY; nx = 0; ny = -stepY; }
      if (t > 1) break;
    }
    return null;
  }
  testCell(tx, ty, x0, y0, dx, dy, t, nx, ny, mode, avoidLava) {
    const tile = this.tileAt(tx, ty);
    let block = tile === T_WALL || tile === T_BRICK;
    if (mode === 1 && !block) block = tile === T_WATER || tile === T_TELE || (avoidLava && tile === T_LAVA);
    if (block) return { t, x: x0 + dx * t, y: y0 + dy * t, nx, ny, tx, ty, tile, prop: null };
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return null;
    const pi = this.propGrid[ty * this.w + tx];
    if (pi < 0) return null;
    const p = this.props[pi];
    if (p.box) {
      const r = segAABB(x0, y0, dx, dy, p.x - p.half, p.y - p.half, p.x + p.half, p.y + p.half);
      if (r) return { t: r.t, x: x0 + dx * r.t, y: y0 + dy * r.t, nx: r.nx, ny: r.ny, tx, ty, tile, prop: p };
    } else {
      const ct = segCircleT(x0, y0, dx, dy, p.x, p.y, p.r);
      if (ct >= 0) {
        const hx = x0 + dx * ct, hy = y0 + dy * ct;
        const d = Math.hypot(hx - p.x, hy - p.y) || 1;
        return { t: ct, x: hx, y: hy, nx: (hx - p.x) / d, ny: (hy - p.y) / d, tx, ty, tile, prop: p };
      }
    }
    return null;
  }
  los(x0, y0, x1, y1) { return !this.raycast(x0, y0, x1, y1, 0); }
  // swept walkability check for a circle of radius r (three parallel rays)
  walkLine(x0, y0, x1, y1, r, avoidLava = true) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * r, py = (dx / len) * r;
    return !this.raycast(x0, y0, x1, y1, 1, avoidLava) &&
      !this.raycast(x0 + px, y0 + py, x1 + px, y1 + py, 1, avoidLava) &&
      !this.raycast(x0 - px, y0 - py, x1 - px, y1 - py, 1, avoidLava);
  }

  // ---------- pathfinding ----------
  octile(a, b) {
    const w = this.w;
    const dx = Math.abs((a % w) - (b % w)), dy = Math.abs(((a / w) | 0) - ((b / w) | 0));
    return dx + dy + (1.4142 - 2) * Math.min(dx, dy);
  }
  heur(n, g) {
    let h = this.octile(n, g);
    for (let k = 0; k < this.teleTiles.length; k++) {
      const t = this.teleTiles[k];
      const via = this.octile(n, t) + 1 + this.octile(this.teleLink[t], g);
      if (via < h) h = via;
    }
    return h;
  }
  nearestWalkable(i, maxR = 6) {
    if (this.walkable(i) && this.tiles[i] !== T_TELE) return i;
    const w = this.w, cx = i % w, cy = (i / w) | 0;
    for (let r = 1; r <= maxR; r++) {
      let best = -1, bd = 1e9;
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= w || y >= this.h) continue;
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
        const ni = y * w + x;
        if (this.walkable(ni) && this.tiles[ni] !== T_TELE && this.tiles[ni] !== T_LAVA) {
          const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
          if (d < bd) { bd = d; best = ni; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  findPath(sx, sy, gx, gy, opts = {}) {
    const w = this.w, h = this.h;
    let s = this.indexAt(sx, sy), g = this.indexAt(gx, gy);
    if (!this.walkable(s)) s = this.nearestWalkable(s);
    if (!this.walkable(g) || this.tiles[g] === T_TELE) g = this.nearestWalkable(g);
    if (s < 0 || g < 0) return null;
    if (s === g) return [{ x: gx, y: gy, i: g, tp: false }];
    const avoidLava = opts.avoidLava !== false;
    const danger = opts.danger || null;
    const stamp = ++this.curStamp;
    const G = this.G, F = this.F, came = this.came, st = this.stamp, cl = this.closed, heap = this.heap, link = this.teleLink;
    heap.clear(F);
    st[s] = stamp; G[s] = 0; F[s] = this.heur(s, g); came[s] = -1; heap.push(s);
    let found = false, iter = 0;
    const relax = (cur, ni, cost) => {
      if (cl[ni] === stamp) return;
      const ng = G[cur] + cost;
      if (st[ni] !== stamp || ng < G[ni]) {
        st[ni] = stamp; G[ni] = ng; F[ni] = ng + this.heur(ni, g); came[ni] = cur;
        heap.push(ni);
      }
    };
    while (heap.size > 0 && iter++ < 8000) {
      const cur = heap.pop();
      if (cl[cur] === stamp) continue;
      cl[cur] = stamp;
      if (cur === g) { found = true; break; }
      const isTele = link[cur] >= 0;
      const arrivedByTele = isTele && (cur === s || came[cur] === link[cur]);
      if (isTele && !arrivedByTele) { relax(cur, link[cur], 1); continue; }
      const cx = cur % w, cy = (cur / w) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX8[k], ny = cy + DY8[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (!this.walkable(ni)) continue;
        if (k >= 4 && (!this.walkable(cy * w + nx) || !this.walkable(ny * w + cx))) continue;
        if (isTele && ni === link[cur]) continue;
        let cost = (k >= 4 ? 1.4142 : 1) * this.tileCost(ni, avoidLava) + this.extraCost[ni];
        if (danger) cost += danger[ni];
        relax(cur, ni, cost);
      }
    }
    if (!found) return null;
    const out = [];
    let c = g;
    while (c !== s && c >= 0) { out.push(c); c = came[c]; }
    out.reverse();
    const path = out.map((i) => ({ x: (i % w) * TILE + TILE / 2, y: ((i / w) | 0) * TILE + TILE / 2, i, tp: false }));
    for (let k = 0; k < path.length - 1; k++) if (link[path[k].i] === path[k + 1].i) path[k].tp = true;
    if (path.length && path[path.length - 1].i === this.indexAt(gx, gy)) { path[path.length - 1].x = gx; path[path.length - 1].y = gy; }
    return path;
  }

  randomOpenPoint(rng = Math.random) {
    for (let k = 0; k < 200; k++) {
      const tx = 1 + Math.floor(rng() * (this.w - 2)), ty = 1 + Math.floor(rng() * (this.h - 2));
      const i = ty * this.w + tx;
      const t = this.tiles[i];
      if (this.walkable(i) && t !== T_LAVA && t !== T_TELE) return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
    }
    return { x: this.pxW / 2, y: this.pxH / 2 };
  }
}

function segCircleT(x0, y0, dx, dy, cx, cy, r) {
  const fx = x0 - cx, fy = y0 - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return -1;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : -1;
}
function segAABB(x0, y0, dx, dy, minX, minY, maxX, maxY) {
  let tmin = 0, tmax = 1, nx = 0, ny = 0;
  if (Math.abs(dx) < 1e-9) { if (x0 < minX || x0 > maxX) return null; }
  else {
    let t1 = (minX - x0) / dx, t2 = (maxX - x0) / dx, n = -1;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; }
    if (t1 > tmin) { tmin = t1; nx = n; ny = 0; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (Math.abs(dy) < 1e-9) { if (y0 < minY || y0 > maxY) return null; }
  else {
    let t1 = (minY - y0) / dy, t2 = (maxY - y0) / dy, n = -1;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; }
    if (t1 > tmin) { tmin = t1; nx = 0; ny = n; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return { t: tmin, nx, ny };
}
