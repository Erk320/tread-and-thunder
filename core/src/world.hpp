// Battle core, part 1: map, collision, line of sight, driving, path finding.
// Plain C++ on purpose: no Godot in here, so rules can be tested and simulated without the engine.
// Ported from web-version/src/03_world.js and 06_entities.js; keep the numbers identical to those files.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace tt {
constexpr double TILE = 64.0, PI = 3.14159265358979323846, TAU = PI * 2;
enum Tile : uint8_t { FLOOR, WALL, BRICK, WATER, LAVA, ICE, BUSH, BOOST, TELE, OBJECT, GLASS }; // OBJECT = part of something on the map that can be used or set off, solid like a wall; GLASS = solid, but you can see through it

inline double clampd(double v, double a, double b) { return v < a ? a : v > b ? b : v; }
inline double ang_norm(double a) { a = std::fmod(a + PI, TAU); if (a < 0) a += TAU; return a - PI; }
inline double ang_diff(double a, double b) { return ang_norm(b - a); }
inline double rotate_toward(double a, double target, double step) {
	const double d = ang_diff(a, target);
	return std::fabs(d) <= step ? target : ang_norm(a + (d > 0 ? step : -step));
}

enum PropType : uint8_t { TREE, CRATE, BARREL };
struct Prop {
	double x, y, size; bool box, alive;                              // size = half width of a box, radius of a round prop
	PropType type = TREE;
	double hp = 0, respawn_t = 0, fuse = 0;
	int last_hit_by = -1;
};
struct TankClass { double speed, accel, turn, radius; };
struct Input { double mx = 0, my = 0, aim = 0; bool fire = false, ability = false; };
struct Tank {
	TankClass cls{};
	Input input;
	double x = 0, y = 0, vx = 0, vy = 0, angle = 0, turret = 0, turret_speed = 16;
	double tread_l = 0, tread_r = 0, ang_vel = 0, slide_t = 0, half_w = 20;
	bool reverse = false;
	int tele_lock = -1;
	// set by the battle rules before each step; the defaults are a tank with nothing special going on
	bool frozen = false;
	double speed_k = 1, turn_k = 1, dash_t = 0, dash_dir = 0, dash_speed = 0, grip = 1; // grip under 1 = wet ground
	bool flying = false;                                             // over walls and water
	// filled in by drive(), so the rules can tell the outside world
	bool boosted = false, teleported = false;
	int last_tile = -1;
};
struct Hit { bool hit = false; double t = 1, nx = 0, ny = 0; int tx = 0, ty = 0, prop = -1; uint8_t tile = FLOOR; };
struct PathPoint { double x, y; int i; bool tp; };
struct Mover { double x0, y0, x1, y1; };                              // something big that drives through: tanks, shells and eyes do not get past it

class World {
public:
	int w = 0, h = 0;
	std::vector<uint8_t> tiles;
	std::vector<int> prop_at, tele_to;
	std::vector<double> boost_dir;
	std::vector<Prop> props;
	std::vector<double> brick_hp, extra_cost;
	int version = 0;                                                 // goes up whenever a tile or prop changes; bots plan again when it does
	double full_brick_hp = 80, full_glass_hp = 24;
	std::vector<Mover> movers;

	void load(int w_, int h_, const uint8_t *data) {
		w = w_; h = h_;
		tiles.assign(data, data + w * h);
		prop_at.assign(w * h, -1); tele_to.assign(w * h, -1); boost_dir.assign(w * h, 0.0);
		props.clear();
		brick_hp.assign(w * h, 0.0);
		for (int i = 0; i < w * h; i++) if (tiles[i] == BRICK) brick_hp[i] = full_brick_hp;
		extra_cost.assign(w * h, 0.0);
		g_.assign(w * h, 0.0f); f_.assign(w * h, 0.0f); came_.assign(w * h, 0); stamp_.assign(w * h, 0); closed_.assign(w * h, 0);
		cur_stamp_ = 0; version = 0; movers.clear();
		for (int i = 0; i < w * h; i++) if (tiles[i] == GLASS) brick_hp[i] = full_glass_hp;
	}
	static double prop_hp(int type) { return type == CRATE ? 30 : type == BARREL ? 1 : 1e9; }
	int add_prop(int tx, int ty, int type) {
		const double size[3] = { 22, 22, 17 };
		Prop p{ tx * TILE + TILE / 2, ty * TILE + TILE / 2, size[type], type == CRATE, true };
		p.type = PropType(type); p.hp = prop_hp(type);
		props.push_back(p);
		prop_at[ty * w + tx] = int(props.size()) - 1;
		return int(props.size()) - 1;
	}
	// ---------- changes to the map: everything goes through terrain_changed() ----------
	void terrain_changed() {
		version++;
		tele_tiles_.clear();
		for (int i = 0; i < w * h; i++) if (tele_to[i] >= 0) tele_tiles_.push_back(i);
		for (int ty = 0; ty < h; ty++) for (int tx = 0; tx < w; tx++) { // hugging walls costs a little, so paths keep some distance
			double c = 0;
			for (int k = 0; k < 8; k++) {
				const int nx = tx + DX[k], ny = ty + DY[k];
				if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
				if (!walkable(ny * w + nx)) c += k < 4 ? 0.3 : 0.12;
			}
			extra_cost[ty * w + tx] = std::min(c, 0.8);
		}
	}
	bool damage_brick(int tx, int ty, double dmg) { // true when the brick is gone
		const int i = ty * w + tx;
		if (tile(tx, ty) != BRICK && tile(tx, ty) != GLASS) return false;
		if ((brick_hp[i] -= dmg) > 0) return false;
		tiles[i] = FLOOR;
		terrain_changed();
		return true;
	}
	// several tiles at once, so bots only plan again once
	void set_tiles(const std::vector<int> &list, uint8_t t) { for (int i : list) tiles[size_t(i)] = t; terrain_changed(); }
	void set_prop_alive(int idx, bool alive) {
		Prop &p = props[idx];
		p.alive = alive;
		prop_at[index_at(p.x, p.y)] = alive ? idx : -1;
		terrain_changed();
	}
	bool walkable(int i) const { const uint8_t t = tiles[i]; return t != WALL && t != BRICK && t != WATER && t != OBJECT && t != GLASS && prop_at[i] < 0; }
	uint8_t tile(int tx, int ty) const { return tx < 0 || ty < 0 || tx >= w || ty >= h ? uint8_t(WALL) : tiles[ty * w + tx]; }
	int index_at(double x, double y) const {
		return int(clampd(std::floor(y / TILE), 0, h - 1)) * w + int(clampd(std::floor(x / TILE), 0, w - 1));
	}

	// ---------- collision ----------
	static bool push_out_box(Tank &e, double r, double x0, double y0, double x1, double y1) {
		const double cx = clampd(e.x, x0, x1), cy = clampd(e.y, y0, y1), dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
		if (d2 >= r * r) return false;
		double nx, ny, pen;
		if (d2 > 1e-8) { const double d = std::sqrt(d2); nx = dx / d; ny = dy / d; pen = r - d; }
		else {
			const double l = e.x - x0, rr = x1 - e.x, t = e.y - y0, b = y1 - e.y, m = std::min({ l, rr, t, b });
			if (m == l) { nx = -1; ny = 0; pen = l + r; } else if (m == rr) { nx = 1; ny = 0; pen = rr + r; }
			else if (m == t) { nx = 0; ny = -1; pen = t + r; } else { nx = 0; ny = 1; pen = b + r; }
		}
		slide(e, nx, ny, e.x + nx * pen, e.y + ny * pen);
		return true;
	}
	static bool push_out_circle(Tank &e, double r, double cx, double cy, double cr) {
		const double dx = e.x - cx, dy = e.y - cy, rr = r + cr, d2 = dx * dx + dy * dy;
		if (d2 >= rr * rr) return false;
		const double d = d2 > 0 ? std::sqrt(d2) : 0.001, nx = dx / d, ny = dy / d;
		slide(e, nx, ny, cx + nx * rr, cy + ny * rr);
		return true;
	}
	bool collide(Tank &e, double r) const {
		bool hit = false;
		for (int pass = 0; pass < 2; pass++) {
			const int x0 = int(std::floor((e.x - r) / TILE)), x1 = int(std::floor((e.x + r) / TILE));
			const int y0 = int(std::floor((e.y - r) / TILE)), y1 = int(std::floor((e.y + r) / TILE));
			for (int ty = y0; ty <= y1; ty++) for (int tx = x0; tx <= x1; tx++) {
				const uint8_t t = tile(tx, ty);
				if (t == WALL || t == BRICK || t == WATER || t == OBJECT || t == GLASS) hit |= push_out_box(e, r, tx * TILE, ty * TILE, tx * TILE + TILE, ty * TILE + TILE);
				else if (tx >= 0 && ty >= 0 && tx < w && ty < h && prop_at[ty * w + tx] >= 0) {
					const Prop &p = props[prop_at[ty * w + tx]];
					hit |= p.box ? push_out_box(e, r, p.x - p.size, p.y - p.size, p.x + p.size, p.y + p.size) : push_out_circle(e, r, p.x, p.y, p.size);
				}
			}
			for (const Mover &m : movers) hit |= push_out_box(e, r, m.x0, m.y0, m.x1, m.y1);
		}
		e.x = clampd(e.x, r + 1, w * TILE - r - 1); e.y = clampd(e.y, r + 1, h * TILE - r - 1);
		return hit;
	}

	// ---------- line of sight ----------
	// walks the grid cell by cell; walls, bricks and props stop it, water does not.
	// walk = true asks "could a tank go here" instead: water, teleporters and lava stop it too
	// see = true looks through glass
	Hit raycast(double x0, double y0, double x1, double y1, bool walk = false, bool avoid_lava = true, bool see = false) const {
		const Hit h = cast(x0, y0, x1, y1, walk, avoid_lava, see);
		if (movers.empty()) return h;
		Hit best = h;
		for (const Mover &m : movers) {
			double at = 0, nx = 0, ny = 0;
			if (!seg_rect(x0, y0, x1 - x0, y1 - y0, m, at, nx, ny) || (best.hit && at >= best.t)) continue;
			best = Hit(); best.hit = true; best.t = at; best.nx = nx; best.ny = ny; best.tx = best.ty = -9; best.tile = OBJECT;
		}
		return best;
	}
	Hit cast(double x0, double y0, double x1, double y1, bool walk, bool avoid_lava, bool see) const {
		const double dx = x1 - x0, dy = y1 - y0, adx = std::fabs(dx), ady = std::fabs(dy), INF = 1e300;
		int tx = int(std::floor(x0 / TILE)), ty = int(std::floor(y0 / TILE));
		const int sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
		const double step_x = adx > 1e-9 ? TILE / adx : INF, step_y = ady > 1e-9 ? TILE / ady : INF;
		double next_x = adx > 1e-9 ? (sx > 0 ? (tx + 1) * TILE - x0 : x0 - tx * TILE) / adx : INF;
		double next_y = ady > 1e-9 ? (sy > 0 ? (ty + 1) * TILE - y0 : y0 - ty * TILE) / ady : INF;
		Hit r;
		for (int guard = 0; guard < 300; guard++) {
			r.tx = tx; r.ty = ty;
			const uint8_t t = tile(tx, ty);
			if (t == WALL || t == BRICK || t == OBJECT || (t == GLASS && !see) || (walk && (t == WATER || t == TELE || (avoid_lava && t == LAVA)))) { r.hit = true; r.tile = t; if (!guard) r.t = 0; return r; }
			if (tx >= 0 && ty >= 0 && tx < w && ty < h && prop_at[ty * w + tx] >= 0) {
				const Prop &p = props[prop_at[ty * w + tx]];
				double at, nx = 0, ny = 0;
				if (p.box ? seg_box(x0, y0, dx, dy, p, at, nx, ny) : seg_circle(x0, y0, dx, dy, p, at)) {
					if (!p.box) { const double hx = x0 + dx * at - p.x, hy = y0 + dy * at - p.y, d = std::max(1e-9, std::hypot(hx, hy)); nx = hx / d; ny = hy / d; }
					r.hit = true; r.t = at; r.nx = nx; r.ny = ny; r.prop = prop_at[ty * w + tx]; r.tile = t;
					return r;
				}
			}
			if (next_x < next_y) { r.t = next_x; next_x += step_x; tx += sx; r.nx = -sx; r.ny = 0; }
			else { r.t = next_y; next_y += step_y; ty += sy; r.nx = 0; r.ny = -sy; }
			if (r.t > 1) break;
		}
		return Hit{};
	}

	bool los(double x0, double y0, double x1, double y1) const { return !raycast(x0, y0, x1, y1, false, true, true).hit; }
	// can something this wide drive straight there? three parallel rays
	bool walk_line(double x0, double y0, double x1, double y1, double r, bool avoid_lava = true) const {
		const double dx = x1 - x0, dy = y1 - y0, l = std::hypot(dx, dy), len = l > 0 ? l : 1, px = -dy / len * r, py = dx / len * r;
		return !raycast(x0, y0, x1, y1, true, avoid_lava).hit && !raycast(x0 + px, y0 + py, x1 + px, y1 + py, true, avoid_lava).hit &&
				!raycast(x0 - px, y0 - py, x1 - px, y1 - py, true, avoid_lava).hit;
	}

	// ---------- path finding ----------
	int nearest_walkable(int i, int max_r = 6) const {
		if (walkable(i) && tiles[i] != TELE) return i;
		const int cx = i % w, cy = i / w;
		for (int r = 1; r <= max_r; r++) {
			int best = -1, bd = 1 << 30;
			for (int y = cy - r; y <= cy + r; y++) for (int x = cx - r; x <= cx + r; x++) {
				if (x < 0 || y < 0 || x >= w || y >= h || std::max(std::abs(x - cx), std::abs(y - cy)) != r) continue;
				const int ni = y * w + x, d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
				if (walkable(ni) && tiles[ni] != TELE && tiles[ni] != LAVA && d < bd) { bd = d; best = ni; }
			}
			if (best >= 0) return best;
		}
		return -1;
	}
	// A* over the tiles; teleporters are shortcuts. danger = extra cost per tile (mines), may be null. False = no way there.
	bool find_path(double sx, double sy, double gx, double gy, std::vector<PathPoint> &out, const std::vector<float> *danger = nullptr, bool avoid_lava = true) {
		out.clear();
		int s = index_at(sx, sy), g = index_at(gx, gy);
		if (!walkable(s)) s = nearest_walkable(s);
		if (g >= 0 && (!walkable(g) || tiles[g] == TELE)) g = nearest_walkable(g);
		if (s < 0 || g < 0) return false;
		if (s == g) { out.push_back({ gx, gy, g, false }); return true; }
		const uint32_t stamp = ++cur_stamp_;
		heap_.clear();
		auto relax = [&](int cur, int ni, double cost) {
			if (closed_[ni] == stamp) return;
			const float ng = float(g_[cur] + cost);
			if (stamp_[ni] != stamp || ng < g_[ni]) { stamp_[ni] = stamp; g_[ni] = ng; f_[ni] = float(ng + heuristic(ni, g)); came_[ni] = cur; heap_push(ni); }
		};
		stamp_[s] = stamp; g_[s] = 0; f_[s] = float(heuristic(s, g)); came_[s] = -1; heap_push(s);
		bool found = false;
		for (int iter = 0; !heap_.empty() && iter < 8000; iter++) {
			const int cur = heap_pop();
			if (closed_[cur] == stamp) continue;
			closed_[cur] = stamp;
			if (cur == g) { found = true; break; }
			const bool is_tele = tele_to[cur] >= 0;
			if (is_tele && !(cur == s || came_[cur] == tele_to[cur])) { relax(cur, tele_to[cur], 1); continue; }
			const int cx = cur % w, cy = cur / w;
			for (int k = 0; k < 8; k++) {
				const int nx = cx + DX[k], ny = cy + DY[k];
				if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
				const int ni = ny * w + nx;
				if (!walkable(ni)) continue;
				if (k >= 4 && (!walkable(cy * w + nx) || !walkable(ny * w + cx))) continue; // no cutting corners
				if (is_tele && ni == tele_to[cur]) continue;
				double cost = (k >= 4 ? 1.4142 : 1) * tile_cost(ni, avoid_lava) + extra_cost[ni];
				if (danger) cost += (*danger)[ni];
				relax(cur, ni, cost);
			}
		}
		if (!found) return false;
		for (int c = g; c != s && c >= 0; c = came_[c]) out.push_back({ (c % w) * TILE + TILE / 2, (c / w) * TILE + TILE / 2, c, false });
		std::reverse(out.begin(), out.end());
		for (size_t k = 0; k + 1 < out.size(); k++) if (tele_to[out[k].i] == out[k + 1].i) out[k].tp = true;
		if (!out.empty() && out.back().i == index_at(gx, gy)) { out.back().x = gx; out.back().y = gy; }
		return true;
	}

	// ---------- driving ----------
	void drive(Tank &t, double dt) const {
		const int ti = index_at(t.x, t.y);
		const uint8_t under = tiles[ti];
		const bool ice = under == ICE;
		const double mx = t.frozen ? 0 : t.input.mx, my = t.frozen ? 0 : t.input.my;
		const double mag = std::min(1.0, std::hypot(mx, my)), turn = t.cls.turn * t.turn_k * (ice ? 0.85 : 1), before = t.angle;
		double throttle = 0;
		t.boosted = t.teleported = false;
		if (mag > 0.08 && t.dash_t <= 0) {
			const double want = std::atan2(my, mx), off = std::fabs(ang_diff(t.angle, want));
			if (!t.reverse && off > 2.05) t.reverse = true;                // a tank backs up instead of turning all the way round
			else if (t.reverse && off < 1.05) t.reverse = false;
			const double target = t.reverse ? ang_norm(want + PI) : want;
			t.angle = rotate_toward(t.angle, target, turn * dt);
			const double align = std::cos(std::min(std::fabs(ang_diff(t.angle, target)), PI / 2));
			throttle = mag * align * align * (t.reverse ? -0.82 : 1);
		} else if (mag <= 0.08) t.reverse = false;
		t.ang_vel = ang_diff(before, t.angle) / std::max(dt, 1e-4);

		const double top = t.cls.speed * t.speed_k * (under == LAVA ? 0.85 : 1);
		double accel = ice ? 1.15 : t.cls.accel * t.grip, tvx = std::cos(t.angle) * top * throttle, tvy = std::sin(t.angle) * top * throttle;
		if (t.slide_t > 0) { t.slide_t -= dt; accel = std::min(accel, 1.4); }
		if (t.dash_t > 0) {
			t.dash_t -= dt;
			tvx = std::cos(t.dash_dir) * t.dash_speed; tvy = std::sin(t.dash_dir) * t.dash_speed; accel = 30;
			t.angle = rotate_toward(t.angle, t.dash_dir, 12 * dt);
			if (t.dash_t <= 0) t.slide_t = 0.18;
		}
		const double k = 1 - std::exp(-accel * dt);
		t.vx += (tvx - t.vx) * k;
		t.vy += (tvy - t.vy) * k;
		if (under == BOOST && !t.frozen) {
			const double a = boost_dir[ti], along = t.vx * std::cos(a) + t.vy * std::sin(a);
			if (along < 560) { t.vx += std::cos(a) * (560 - along) * 0.6; t.vy += std::sin(a) * (560 - along) * 0.6; }
			t.slide_t = 0.5;
			t.boosted = ti != t.last_tile;
		}
		t.x += t.vx * dt; t.y += t.vy * dt;
		if (!t.flying) collide(t, t.cls.radius);
		else { t.x = clampd(t.x, 40, w * TILE - 40); t.y = clampd(t.y, 40, h * TILE - 40); }

		const int now = index_at(t.x, t.y);
		if (tiles[now] == TELE) {
			if (t.tele_lock != now && tele_to[now] >= 0) {
				const int to = tele_to[now];
				t.x = (to % w) * TILE + TILE / 2; t.y = (to / w) * TILE + TILE / 2; t.tele_lock = to; t.teleported = true;
			}
		} else t.tele_lock = -1;
		t.last_tile = now;

		const double fwd = t.vx * std::cos(t.angle) + t.vy * std::sin(t.angle);
		t.tread_l += (fwd + t.ang_vel * t.half_w) * dt; t.tread_r += (fwd - t.ang_vel * t.half_w) * dt;
		t.turret = rotate_toward(t.turret, t.input.aim, t.turret_speed * dt);
	}

private:
	static constexpr int DX[8] = { 1, -1, 0, 0, 1, 1, -1, -1 }, DY[8] = { 0, 0, 1, -1, 1, -1, 1, -1 };
	std::vector<float> g_, f_;
	std::vector<int> came_, heap_, tele_tiles_;
	std::vector<uint32_t> stamp_, closed_;
	uint32_t cur_stamp_ = 0;

	double tile_cost(int i, bool avoid_lava) const { const uint8_t t = tiles[i]; return t == LAVA ? (avoid_lava ? 16 : 2.5) : t == ICE ? 1.25 : t == BOOST ? 0.85 : 1; }
	double octile(int a, int b) const { const double dx = std::abs(a % w - b % w), dy = std::abs(a / w - b / w); return dx + dy + (1.4142 - 2) * std::min(dx, dy); }
	double heuristic(int n, int g) const {
		double best = octile(n, g);
		for (int t : tele_tiles_) best = std::min(best, octile(n, t) + 1 + octile(tele_to[t], g));
		return best;
	}
	void heap_push(int v) {
		size_t i = heap_.size();
		heap_.push_back(v);
		while (i > 0) { const size_t p = (i - 1) / 2; if (f_[heap_[p]] <= f_[heap_[i]]) break; std::swap(heap_[p], heap_[i]); i = p; }
	}
	int heap_pop() {
		const int top = heap_[0], last = heap_.back();
		heap_.pop_back();
		if (heap_.empty()) return top;
		heap_[0] = last;
		for (size_t i = 0, n = heap_.size();;) {
			size_t m = i;
			for (size_t c = i * 2 + 1; c <= i * 2 + 2 && c < n; c++) if (f_[heap_[c]] < f_[heap_[m]]) m = c;
			if (m == i) return top;
			std::swap(heap_[m], heap_[i]); i = m;
		}
	}
	static void slide(Tank &e, double nx, double ny, double x, double y) {
		e.x = x; e.y = y;
		const double vn = e.vx * nx + e.vy * ny;
		if (vn < 0) { e.vx -= vn * nx; e.vy -= vn * ny; }
	}
	static bool seg_circle(double x0, double y0, double dx, double dy, const Prop &p, double &t) {
		const double fx = x0 - p.x, fy = y0 - p.y, c = fx * fx + fy * fy - p.size * p.size;
		if (c <= 0) { t = 0; return true; }
		const double a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), disc = b * b - 4 * a * c;
		if (a < 1e-12 || disc < 0) return false;
		t = (-b - std::sqrt(disc)) / (2 * a);
		return t >= 0 && t <= 1;
	}
	static bool seg_rect(double x0, double y0, double dx, double dy, const Mover &m, double &t, double &nx, double &ny) {
		double lo = 0, hi = 1;
		const double o[2] = { x0, y0 }, d[2] = { dx, dy }, mn[2] = { m.x0, m.y0 }, mx[2] = { m.x1, m.y1 };
		for (int k = 0; k < 2; k++) {
			if (std::fabs(d[k]) < 1e-9) { if (o[k] < mn[k] || o[k] > mx[k]) return false; continue; }
			double a = (mn[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k], n = -1;
			if (a > b) { std::swap(a, b); n = 1; }
			if (a > lo) { lo = a; nx = k ? 0 : n; ny = k ? n : 0; }
			hi = std::min(hi, b);
			if (lo > hi) return false;
		}
		t = lo;
		return true;
	}
	static bool seg_box(double x0, double y0, double dx, double dy, const Prop &p, double &t, double &nx, double &ny) {
		double lo = 0, hi = 1;
		const double o[2] = { x0, y0 }, d[2] = { dx, dy }, c[2] = { p.x, p.y };
		for (int k = 0; k < 2; k++) {
			const double mn = c[k] - p.size, mx = c[k] + p.size;
			if (std::fabs(d[k]) < 1e-9) { if (o[k] < mn || o[k] > mx) return false; continue; }
			double a = (mn - o[k]) / d[k], b = (mx - o[k]) / d[k], n = -1;
			if (a > b) { std::swap(a, b); n = 1; }
			if (a > lo) { lo = a; nx = k ? 0 : n; ny = k ? n : 0; }
			hi = std::min(hi, b);
			if (lo > hi) return false;
		}
		t = lo;
		return true;
	}
};
} // namespace tt
