// Battle core, part 1: map, collision, line of sight, driving.
// Plain C++ on purpose: no Godot in here, so rules can be tested and simulated without the engine.
// Ported from web-version/src/03_world.js and 06_entities.js; keep the numbers identical to those files.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace tt {
constexpr double TILE = 64.0, PI = 3.14159265358979323846, TAU = PI * 2;
enum Tile : uint8_t { FLOOR, WALL, BRICK, WATER, LAVA, ICE, BUSH, BOOST, TELE };

inline double clampd(double v, double a, double b) { return v < a ? a : v > b ? b : v; }
inline double ang_norm(double a) { a = std::fmod(a + PI, TAU); if (a < 0) a += TAU; return a - PI; }
inline double ang_diff(double a, double b) { return ang_norm(b - a); }
inline double rotate_toward(double a, double target, double step) {
	const double d = ang_diff(a, target);
	return std::fabs(d) <= step ? target : ang_norm(a + (d > 0 ? step : -step));
}

struct Prop { double x, y, size; bool box, alive; };                 // size = half width of a box, radius of a round prop
struct TankClass { double speed, accel, turn, radius; };
struct Input { double mx = 0, my = 0, aim = 0; };
struct Tank {
	TankClass cls{};
	Input input;
	double x = 0, y = 0, vx = 0, vy = 0, angle = 0, turret = 0, turret_speed = 16;
	double tread_l = 0, tread_r = 0, ang_vel = 0, slide_t = 0, half_w = 20;
	bool reverse = false;
	int tele_lock = -1;
};
struct Hit { bool hit = false; double t = 1, nx = 0, ny = 0; int tx = 0, ty = 0, prop = -1; };

class World {
public:
	int w = 0, h = 0;
	std::vector<uint8_t> tiles;
	std::vector<int> prop_at, tele_to;
	std::vector<double> boost_dir;
	std::vector<Prop> props;

	void load(int w_, int h_, const uint8_t *data) {
		w = w_; h = h_;
		tiles.assign(data, data + w * h);
		prop_at.assign(w * h, -1); tele_to.assign(w * h, -1); boost_dir.assign(w * h, 0.0);
		props.clear();
	}
	// type: 0 tree, 1 crate, 2 barrel
	int add_prop(int tx, int ty, int type) {
		const double size[3] = { 22, 22, 17 };
		props.push_back({ tx * TILE + TILE / 2, ty * TILE + TILE / 2, size[type], type == 1, true });
		prop_at[ty * w + tx] = int(props.size()) - 1;
		return int(props.size()) - 1;
	}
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
				if (t == WALL || t == BRICK || t == WATER) hit |= push_out_box(e, r, tx * TILE, ty * TILE, tx * TILE + TILE, ty * TILE + TILE);
				else if (tx >= 0 && ty >= 0 && tx < w && ty < h && prop_at[ty * w + tx] >= 0) {
					const Prop &p = props[prop_at[ty * w + tx]];
					hit |= p.box ? push_out_box(e, r, p.x - p.size, p.y - p.size, p.x + p.size, p.y + p.size) : push_out_circle(e, r, p.x, p.y, p.size);
				}
			}
		}
		e.x = clampd(e.x, r + 1, w * TILE - r - 1); e.y = clampd(e.y, r + 1, h * TILE - r - 1);
		return hit;
	}

	// ---------- line of sight ----------
	// walks the grid cell by cell; walls, bricks and props stop it, water does not
	Hit raycast(double x0, double y0, double x1, double y1) const {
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
			if (t == WALL || t == BRICK) { r.hit = true; if (!guard) r.t = 0; return r; }
			if (tx >= 0 && ty >= 0 && tx < w && ty < h && prop_at[ty * w + tx] >= 0) {
				const Prop &p = props[prop_at[ty * w + tx]];
				double at, nx = 0, ny = 0;
				if (p.box ? seg_box(x0, y0, dx, dy, p, at, nx, ny) : seg_circle(x0, y0, dx, dy, p, at)) {
					if (!p.box) { const double hx = x0 + dx * at - p.x, hy = y0 + dy * at - p.y, d = std::max(1e-9, std::hypot(hx, hy)); nx = hx / d; ny = hy / d; }
					r.hit = true; r.t = at; r.nx = nx; r.ny = ny; r.prop = prop_at[ty * w + tx];
					return r;
				}
			}
			if (next_x < next_y) { r.t = next_x; next_x += step_x; tx += sx; r.nx = -sx; r.ny = 0; }
			else { r.t = next_y; next_y += step_y; ty += sy; r.nx = 0; r.ny = -sy; }
			if (r.t > 1) break;
		}
		return Hit{};
	}

	// ---------- driving ----------
	void drive(Tank &t, double dt) const {
		const int ti = index_at(t.x, t.y);
		const uint8_t under = tiles[ti];
		const bool ice = under == ICE;
		const double mag = std::min(1.0, std::hypot(t.input.mx, t.input.my)), turn = t.cls.turn * (ice ? 0.85 : 1), before = t.angle;
		double throttle = 0;
		if (mag > 0.08) {
			const double want = std::atan2(t.input.my, t.input.mx), off = std::fabs(ang_diff(t.angle, want));
			if (!t.reverse && off > 2.05) t.reverse = true;                // a tank backs up instead of turning all the way round
			else if (t.reverse && off < 1.05) t.reverse = false;
			const double target = t.reverse ? ang_norm(want + PI) : want;
			t.angle = rotate_toward(t.angle, target, turn * dt);
			const double align = std::cos(std::min(std::fabs(ang_diff(t.angle, target)), PI / 2));
			throttle = mag * align * align * (t.reverse ? -0.82 : 1);
		} else t.reverse = false;
		t.ang_vel = ang_diff(before, t.angle) / std::max(dt, 1e-4);

		const double top = t.cls.speed * (under == LAVA ? 0.85 : 1);
		double accel = ice ? 1.15 : t.cls.accel;
		if (t.slide_t > 0) { t.slide_t -= dt; accel = std::min(accel, 1.4); }
		const double k = 1 - std::exp(-accel * dt);
		t.vx += (std::cos(t.angle) * top * throttle - t.vx) * k;
		t.vy += (std::sin(t.angle) * top * throttle - t.vy) * k;
		if (under == BOOST) {
			const double a = boost_dir[ti], along = t.vx * std::cos(a) + t.vy * std::sin(a);
			if (along < 560) { t.vx += std::cos(a) * (560 - along) * 0.6; t.vy += std::sin(a) * (560 - along) * 0.6; }
			t.slide_t = 0.5;
		}
		t.x += t.vx * dt; t.y += t.vy * dt;
		collide(t, t.cls.radius);

		const int now = index_at(t.x, t.y);
		if (tiles[now] == TELE) {
			if (t.tele_lock != now && tele_to[now] >= 0) {
				const int to = tele_to[now];
				t.x = (to % w) * TILE + TILE / 2; t.y = (to / w) * TILE + TILE / 2; t.tele_lock = to;
			}
		} else t.tele_lock = -1;

		const double fwd = t.vx * std::cos(t.angle) + t.vy * std::sin(t.angle);
		t.tread_l += (fwd + t.ang_vel * t.half_w) * dt; t.tread_r += (fwd - t.ang_vel * t.half_w) * dt;
		t.turret = rotate_toward(t.turret, t.input.aim, t.turret_speed * dt);
	}

private:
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
