// The things on a map that a player can use: oil pumps, snow ledges, levers, cranes, trains, glass and so on.
// A map lists them under "features"; the numbers are in game/data/arena.json. FFA, TDM and the campaign share this file.
// Rules for all of them (docs/DESIGN.md): warn first, trap nobody, never destroy a tank with full health, bots react in the same step.
#pragma once
#include "battle.hpp"

namespace tt {
enum FeatureKind { FX_PUMP, FX_LEDGE, FX_ICE, FX_PLATE, FX_LEVER, FX_LAVA, FX_SLUICE, FX_CRANE, FX_TRAIN, FX_GONG, FX_BEAM, FX_GLASS, FX_STEAM, FX_COUNT };
inline const char *const FEATURE_IDS[FX_COUNT] = { "pump", "ledge", "ice", "plate", "lever", "lava", "sluice", "crane", "train", "gong", "beam", "glass", "steam" };
enum FeatureState { FS_READY, FS_ALARM, FS_ON, FS_REST };

struct Feature {
	int id = 0, kind = 0, link = 0, state = FS_READY, by = -1;
	int pos = 0, next = 0;                    // which channel is full, which place the container is on, which track comes next
	Box box;                                  // the thing itself
	std::vector<Box> zones;                   // what it changes: channels, places, tracks (y and height)
	std::vector<int> tiles;                   // its own solid tiles
	double x = 0, y = 0, hp = 1, max_hp = 1;
	double t = 0, max = 1;                    // seconds left in this state, and how long the state lasts
	double r = 0, warn = 0, time = 0, rest = 0, dmg = 0, every = 0;
	double lit = -1, front = 0, tick = 0;     // pump: seconds since the oil was lit; train: how far its nose is
	std::vector<double> back;                 // glass: seconds until each pane is back, 0 = it is there
	std::bitset<MAX_TANKS> hit;
	int next_pos() const { return zones.size() > 1 ? (pos + 1) % int(zones.size()) : 0; }
};

class Features {
public:
	std::vector<Feature> list;
	double gong_t = 0;                        // seconds everybody stays visible
	struct Use { int kind; double time; int by; };
	std::vector<Use> uses;                    // for the simulations
	bool own_clouds = true;                   // Survival lets smoke fade by itself

	explicit Features(Battle &battle) : g(battle) {}

	// before the lamps are placed: features may change tiles
	std::string load(const Json &map) {
		list.clear(); uses.clear(); gong_t = 0; slick_ = false;
		const Json &all = g.data.arena;
		for (const Json &j : map["features"].arr) {
			Feature f;
			f.id = int(list.size()); f.kind = -1;
			for (int k = 0; k < FX_COUNT; k++) if (j["type"].str == FEATURE_IDS[k]) f.kind = k;
			if (f.kind < 0) return "unknown feature " + j["type"].str;
			const Json &d = all[FEATURE_IDS[f.kind]];
			auto v = [&](const char *key) { return j.has(key) ? j[key].n() : d[key].n(); };
			f.link = j["link"].i(); f.max_hp = f.hp = std::max(1.0, v("hp")); f.r = v("r"); f.warn = v("warn"); f.time = v("time"); f.rest = v("rest"); f.dmg = v("dmg"); f.every = v("every");
			if (j.has("box")) f.box = box(j["box"]);
			for (const Json &z : j["zones"].arr) f.zones.push_back(box(z));
			const Box &at = f.box.w ? f.box : f.zones.empty() ? f.box : f.zones[0];
			f.x = (at.x + at.w * 0.5) * TILE; f.y = (at.y + at.h * 0.5) * TILE;
			if (f.kind == FX_PUMP || f.kind == FX_LEDGE || f.kind == FX_LEVER || f.kind == FX_GONG || f.kind == FX_STEAM || f.kind == FX_BEAM) { f.tiles = tiles_of(f.box); for (int i : f.tiles) g.world.tiles[size_t(i)] = OBJECT; }
			if (f.kind == FX_CRANE) { f.tiles = tiles_of(f.zones[0]); for (int i : f.tiles) g.world.tiles[size_t(i)] = OBJECT; }
			if (f.kind == FX_LAVA || f.kind == FX_SLUICE) { fill(f.zones[0], f.kind == FX_LAVA ? LAVA : WATER); fill(f.zones[1], FLOOR); }
			if (f.kind == FX_ICE) fill(f.zones[0], ICE);
			if (f.kind == FX_GLASS) { for (const Box &z : f.zones) for (int i : tiles_of(z)) f.tiles.push_back(i); for (int i : f.tiles) { g.world.tiles[size_t(i)] = GLASS; g.world.brick_hp[size_t(i)] = f.max_hp; } f.back.assign(f.tiles.size(), 0); }
			if (f.kind == FX_TRAIN) { f.t = f.max = v("first"); f.dmg = v("dmg"); speed_ = v("speed"); len_ = v("len"); half_ = v("half"); }
			list.push_back(f);
		}
		oil_ = { all["pump"]["grip"].n(0.2), all["pump"]["light"].n(0.8), all["pump"]["fire"].n(3.5) };
		snow_ = all["ledge"]["snow"].n(45); beam_width_ = all["beam"]["width"].n(0.2);
		g.world.terrain_changed();
		return "";
	}

	// By hand, for the test menu and simulations.
	void set_off(int id) {
		if (id < 0 || id >= int(list.size())) return;
		Feature &f = list[size_t(id)];
		if (f.state != FS_READY) return;
		if (f.kind == FX_PLATE || f.kind == FX_LEVER) pull(f, -1);
		else if (f.kind == FX_TRAIN) f.t = 0.01;
		else if (f.kind == FX_GLASS) { for (int i : f.tiles) if (g.world.tiles[size_t(i)] == GLASS) g.hit_brick(i % g.world.w, i / g.world.w, 1e4); }
		else if (f.kind != FX_BEAM) alarm(f, -1);
	}
	double beam_angle(const Feature &f, double ahead = 0) const { return (g.time + ahead) / std::max(0.1, f.every) * TAU; }
	double train_length() const { return len_; }
	double train_half() const { return half_; }
	double oil_radius(const Feature &f) const { return f.state == FS_ON ? f.r * clampd((f.max - f.t) / 1.4, 0.15, 1) * clampd(f.t / 0.8, 0, 1) : 0; }
	bool burning(const Feature &f) const { return f.kind == FX_PUMP && f.lit >= oil_.light; }

	// ---------- called by the rules ----------
	void shot(int tx, int ty, double dmg, int by) {
		const int i = ty * g.world.w + tx;
		for (Feature &f : list) {
			if (f.kind == FX_GLASS || f.kind == FX_CRANE || f.kind == FX_BEAM || f.tiles.empty() || std::find(f.tiles.begin(), f.tiles.end(), i) == f.tiles.end()) continue;
			hit(f, dmg, g.owner_of(by));
			return;
		}
	}
	void blast(double x, double y, double radius, double dmg, int by) {
		for (Feature &f : list) {
			if (f.kind == FX_ICE && f.state == FS_READY && dmg >= 20 && near_box(f.zones[0], x, y) < 24) alarm(f, g.owner_of(by));
			if (f.kind == FX_PUMP && f.state == FS_ON && dist(x, y, f.x, f.y) < oil_radius(f) + radius * 0.6) light(f, g.owner_of(by));
			if (f.state == FS_READY && (f.kind == FX_PUMP || f.kind == FX_LEDGE) && near_box(f.box, x, y) < radius) hit(f, dmg, g.owner_of(by));
		}
	}
	void update(double dt) {
		if (gong_t > 0) gong_t -= dt;
		if (own_clouds) { for (Smoke &s : g.smokes) s.t -= dt; g.smokes.erase(std::remove_if(g.smokes.begin(), g.smokes.end(), [](const Smoke &s) { return s.t <= 0; }), g.smokes.end()); }
		if (own_clouds) g.hazards.clear();
		if (slick_) for (Unit &t : g.tanks) t.grip = 1;
		slick_ = false;
		for (Feature &f : list) {
			switch (f.kind) {
				case FX_PUMP: run_pump(f, dt); break;
				case FX_PLATE: if (f.state == FS_READY) { for (const Unit &t : g.tanks) if (t.alive && !t.flying && t.turret_of < 0 && inside(f.box, t.x, t.y, 6)) { pull(f, t.id); break; } } else rest(f, dt); break;
				case FX_LEVER: if (f.state == FS_REST) rest(f, dt); break;
				case FX_TRAIN: run_train(f, dt); break;
				case FX_BEAM: for (Unit &t : g.tanks) if (t.alive && dist(t.x, t.y, f.x, f.y) < f.r && std::fabs(ang_diff(beam_angle(f), std::atan2(t.y - f.y, t.x - f.x))) < beam_width_) t.reveal_t = std::max(t.reveal_t, f.time); break;
				case FX_GLASS: run_glass(f, dt); break;
				default: run(f, dt); break;
			}
			if (f.kind == FX_LEDGE || f.kind == FX_ICE || f.kind == FX_LAVA || f.kind == FX_SLUICE || f.kind == FX_CRANE) add_hazard(f);
		}
	}

	// ---------- bots ----------
	bool wants(const Bot &b, int salt, int percent) const { return (b.me * 31 + salt * 17 + int(g.time / 5) * 13) % 100 < percent; } // no dice: this must not change the match for others
	bool shot_for(const Bot &b, Point &out) const {
		const Unit &t = g.tanks[size_t(b.me)];
		for (const Feature &f : list) {
			if (f.tiles.empty() || f.kind == FX_GLASS || f.kind == FX_CRANE || f.kind == FX_BEAM) continue;
			const double d = dist(t.x, t.y, f.x, f.y);
			if (d > 640 || d < 40 || !worth_it(b, t, f, d)) continue;
			const Hit h = g.world.raycast(t.x, t.y, f.x, f.y);
			if (h.hit && h.tile == OBJECT && std::find(f.tiles.begin(), f.tiles.end(), h.ty * g.world.w + h.tx) != f.tiles.end()) { out = { f.x, f.y }; return true; }
		}
		return false;
	}
	void goals(const Bot &b, std::vector<Goal> &out) const { // drive over a floor switch
		const Unit &t = g.tanks[size_t(b.me)];
		for (const Feature &f : list) {
			if (f.kind != FX_PLATE || f.state != FS_READY || !free(f.link)) continue;
			const double d = dist(t.x, t.y, f.x, f.y);
			if (d > 900) continue;
			double s = wants(b, f.id, 35) ? 24 : 0;
			for (const Feature &q : list) if (q.link == f.link && (q.kind == FX_LAVA || q.kind == FX_CRANE)) if (foe_in(b, q.zones[size_t(q.next_pos())], 0.8)) s = 105;
			if (s <= 0) continue;
			Goal o; o.type = G_WORK; o.x = f.x; o.y = f.y; o.score = s * clampd(1.2 - d / 1100, 0.3, 1);
			out.push_back(o);
		}
	}

private:
	Battle &g;
	struct Oil { double grip, light, fire; } oil_{ 0.2, 0.8, 3.5 };
	double speed_ = 640, len_ = 900, half_ = 46, snow_ = 45, beam_width_ = 0.2;
	bool slick_ = false;

	static Box box(const Json &b) { return { b[0].i(), b[1].i(), b[2].i(), b[3].i() }; }
	std::vector<int> tiles_of(const Box &b) const { std::vector<int> v; for (int y = b.y; y < b.y + b.h; y++) for (int x = b.x; x < b.x + b.w; x++) v.push_back(y * g.world.w + x); return v; }
	void fill(const Box &b, uint8_t t) { for (int i : tiles_of(b)) g.world.tiles[size_t(i)] = t; }
	static bool inside(const Box &b, double x, double y, double grow = 0) { return x > b.x * TILE - grow && y > b.y * TILE - grow && x < (b.x + b.w) * TILE + grow && y < (b.y + b.h) * TILE + grow; }
	static double near_box(const Box &b, double x, double y) { return dist(x, y, clampd(x, b.x * TILE, (b.x + b.w) * TILE), clampd(y, b.y * TILE, (b.y + b.h) * TILE)); }
	bool free(int link) const { for (const Feature &f : list) if (f.link == link && (f.kind == FX_LAVA || f.kind == FX_SLUICE || f.kind == FX_CRANE || f.kind == FX_TRAIN) && f.state != FS_READY) return false; return true; }

	void hit(Feature &f, double dmg, int by) {
		if (f.kind == FX_PUMP && f.state == FS_ON) { if ((f.tick -= dmg) <= 0) light(f, by); g.emit(EV_FEATURE_HIT, f.x, f.y, f.kind, 0, 0, f.id); return; } // sparks: shoot it again and the oil burns
		if (f.state != FS_READY) { g.emit(EV_FEATURE_HIT, f.x, f.y, f.kind, -1, 0, f.id); return; }
		if (f.kind == FX_LEVER && !free(f.link)) return;
		f.hp = std::max(0.0, f.hp - dmg);
		g.emit(EV_FEATURE_HIT, f.x, f.y, f.kind, f.hp / f.max_hp, 0, f.id);
		if (f.hp > 0) return;
		if (f.kind == FX_LEVER) pull(f, by); else alarm(f, by);
	}
	void pull(Feature &f, int by) { // a lever or a floor switch: everything with the same number moves
		if (!free(f.link)) return;
		f.state = FS_REST; f.t = f.max = f.rest; f.by = by; f.pos = 1 - f.pos;
		uses.push_back({ f.kind, g.time, by });
		g.emit(EV_FEATURE_GO, f.x, f.y, f.kind, f.pos, 0, f.id, by);
		for (Feature &q : list) {
			if (q.link != f.link || q.id == f.id) continue;
			if (q.kind == FX_LEVER || q.kind == FX_PLATE) { q.state = FS_REST; q.t = q.max = q.rest; q.pos = f.pos; }
			else if (q.kind == FX_TRAIN) { q.next = (q.next + 1) % int(q.zones.size()); q.by = by; g.emit(EV_FEATURE_END, f.x, f.y, q.kind, q.next, 0, q.id); }
			else alarm(q, by);
		}
	}
	void rest(Feature &f, double dt) { if ((f.t -= dt) <= 0) { f.state = FS_READY; f.hp = f.max_hp; f.t = 0; g.emit(EV_FEATURE_READY, f.x, f.y, f.kind, 0, 0, f.id); } }
	void alarm(Feature &f, int by) {
		if (f.state != FS_READY) return;
		f.state = FS_ALARM; f.t = f.max = f.warn; f.by = by;
		f.next = f.kind == FX_CRANE ? (f.pos + 1) % int(f.zones.size()) : f.next_pos();
		if (f.kind != FX_LAVA && f.kind != FX_SLUICE && f.kind != FX_CRANE) uses.push_back({ f.kind, g.time, by });
		double x = f.x, y = f.y;
		if (!f.zones.empty()) { const Box &z = f.zones[size_t(f.next) % f.zones.size()]; x = (z.x + z.w * 0.5) * TILE; y = (z.y + z.h * 0.5) * TILE; }
		g.emit(EV_FEATURE_ALARM, x, y, f.kind, f.warn, f.next, f.id, by);
		if (f.warn <= 0) go(f);
	}
	void run(Feature &f, double dt) {
		if (f.state == FS_READY || (f.t -= dt) > 0) return;
		if (f.state == FS_ALARM) go(f);
		else if (f.state == FS_ON) over(f);
		else { f.state = FS_READY; f.hp = f.max_hp; f.t = 0; g.emit(EV_FEATURE_READY, f.x, f.y, f.kind, 0, 0, f.id); }
	}
	void go(Feature &f) {
		f.state = FS_ON; f.t = f.max = std::max(0.001, f.time);
		g.emit(EV_FEATURE_GO, f.x, f.y, f.kind, f.next, 0, f.id, f.by);
		switch (f.kind) {
			case FX_LEDGE: {
				clear_box(f.zones[0]);
				std::vector<int> under = tiles_of(f.zones[0]), now;
				for (int i : under) if (g.world.walkable(i)) now.push_back(i);
				const std::vector<int> who = inside_box(f.zones[0]);
				f.back.assign(under.size(), 0);
				for (size_t k = 0; k < under.size(); k++) f.back[k] = std::find(now.begin(), now.end(), under[k]) != now.end() ? 1.0 + g.world.tiles[size_t(under[k])] : 0; // what was there before
				for (int i : now) g.world.brick_hp[size_t(i)] = snow_;
				g.world.set_tiles(now, BRICK);
				hit_all(f, who);
				break;
			}
			case FX_ICE: {
				const std::vector<int> who = inside_box(f.zones[0]);
				g.world.set_tiles(tiles_of(f.zones[0]), WATER);
				hit_all(f, who);
				break;
			}
			case FX_LAVA: case FX_SLUICE: {
				const std::vector<int> who = inside_box(f.zones[size_t(f.next)]);
				clear_box(f.zones[size_t(f.next)]);
				fill(f.zones[size_t(1 - f.next)], FLOOR);
				g.world.set_tiles(tiles_of(f.zones[size_t(f.next)]), f.kind == FX_LAVA ? LAVA : WATER);
				if (f.kind == FX_SLUICE) hit_all(f, who); else if (g.cfg.night) g.light_tiles();
				f.pos = f.next; f.state = FS_READY; f.t = 0;
				break;
			}
			case FX_CRANE: g.world.set_tiles(f.tiles, FLOOR); break;
			case FX_GONG: ring(f); break;
			case FX_STEAM: g.steam(f.x + 0, f.y + 0, f.r, f.time); break;
			default: break;
		}
	}
	void over(Feature &f) {
		const int was = f.pos;
		f.state = FS_REST; f.t = f.max = f.rest;
		if (f.kind == FX_LEDGE) {
			const std::vector<int> under = tiles_of(f.zones[0]);
			for (size_t k = 0; k < under.size(); k++) if (f.back[k] > 0) g.world.tiles[size_t(under[k])] = uint8_t(f.back[k] - 1);
			g.world.terrain_changed();
		} else if (f.kind == FX_ICE) g.world.set_tiles(tiles_of(f.zones[0]), ICE);
		else if (f.kind == FX_CRANE) {
			f.pos = f.next;
			const Box &z = f.zones[size_t(f.pos)];
			const std::vector<int> who = inside_box(z);
			clear_box(z);
			f.tiles = tiles_of(z);
			g.world.set_tiles(f.tiles, OBJECT);
			f.x = (z.x + z.w * 0.5) * TILE; f.y = (z.y + z.h * 0.5) * TILE;
			hit_all(f, who);
			f.state = FS_READY; f.t = 0;
		}
		g.emit(EV_FEATURE_END, f.x, f.y, f.kind, was, 0, f.id);
	}

	void run_pump(Feature &f, double dt) {
		if (f.state != FS_ON) { const bool before = f.state == FS_ALARM; run(f, dt); if (before && f.state == FS_ON) { f.lit = -1; f.tick = 30; } return; }
		if (f.lit >= 0) {
			const bool was = burning(f);
			f.lit += dt;
			if (!was && burning(f)) { f.t = f.max = oil_.fire + 1.4; f.t = oil_.fire; f.tick = 0; g.emit(EV_FEATURE_GO, f.x, f.y, f.kind, 1, 0, f.id, f.by); }
		}
		const double r = burning(f) ? f.r : oil_radius(f);
		const bool hot = burning(f), bite = hot && (f.tick -= dt) <= 0;
		if (bite) f.tick = 0.25;
		for (size_t i = 0; i < g.tanks.size(); i++) {
			Unit &t = g.tanks[i];
			if (!t.alive || t.flying || t.ghost || dist(t.x, t.y, f.x, f.y) > r) continue;
			t.grip = std::min(t.grip, oil_.grip); slick_ = true;
			if (bite) damage(t, f.dmg * 0.25, f);
		}
		if (f.lit >= 0) g.hazards.push_back({ f.x, f.y, f.x, f.y, f.r });
		if ((f.t -= dt) <= 0) { f.lit = -1; over(f); }
	}
	void light(Feature &f, int by) {
		if (f.lit >= 0 || f.state != FS_ON) return;
		f.lit = 0; f.by = by;
		f.t = std::max(f.t, oil_.light + 0.1);
		g.emit(EV_FEATURE_ALARM, f.x, f.y, f.kind, oil_.light, 1, f.id, by);
	}
	void ring(Feature &f) {
		gong_t = f.time;
		for (Unit &t : g.tanks) if (t.alive) t.reveal_t = std::max(t.reveal_t, f.time);
		for (Bot &b : g.bots) for (const Unit &o : g.tanks) { // bots hear it too: everybody knows where everybody is
			if (size_t(o.id) >= b.mem.size() || !o.alive || b.me == o.id || !g.tanks[size_t(b.me)].bot || !g.tanks[size_t(b.me)].enemy_of(o)) continue;
			Memory &m = b.mem[size_t(o.id)];
			if (!m.known) m.first_seen = g.time;
			m.known = true; m.seen = g.time; m.x = o.x; m.y = o.y; m.vx = o.vx; m.vy = o.vy;
		}
	}
	void run_train(Feature &f, double dt) {
		const double width = g.world.w * TILE;
		if (f.state == FS_READY) { if ((f.t -= dt) <= 0) { f.state = FS_ALARM; f.t = f.max = f.warn; f.pos = f.next; const Box &z = f.zones[size_t(f.pos)]; f.y = (z.y + z.h * 0.5) * TILE; g.emit(EV_FEATURE_ALARM, width / 2, f.y, f.kind, f.warn, f.pos, f.id, f.by); } return; }
		const double sign = f.pos % 2 ? -1 : 1, start = sign > 0 ? 0 : width;
		if (f.state == FS_ALARM) {
			if ((f.t -= dt) < 2) g.hazards.push_back({ 0, f.y, width, f.y, half_ });
			if (f.t > 0) return;
			f.state = FS_ON; f.front = 0; f.hit.reset(); f.t = f.max = (width + len_) / speed_;
			g.emit(EV_FEATURE_GO, start, f.y, f.kind, f.pos, 0, f.id, f.by);
		}
		f.t -= dt; f.front += speed_ * dt;
		const double nose = start + sign * f.front, tail = nose - sign * len_, x0 = clampd(std::min(nose, tail), 0, width), x1 = clampd(std::max(nose, tail), 0, width);
		const bool there = x1 - x0 > 1;
		if (there) for (size_t i = 0; i < g.tanks.size(); i++) {
			Unit &t = g.tanks[i];
			if (!t.alive || t.flying || t.ghost || f.hit[i] || t.x < x0 - t.r() || t.x > x1 + t.r() || std::fabs(t.y - f.y) > half_ + t.r() - 2 || std::fabs(t.x - nose) > 110) continue;
			f.hit.set(i); // the nose throws you off the rails; the side of a wagon only stops you
			const double side = t.y >= f.y ? 1 : -1;
			double y = f.y + side * (half_ + t.r() + 3);
			if (!g.world.walkable(g.world.index_at(t.x, y))) y = f.y - side * (half_ + t.r() + 3);
			t.y = y; t.vx = sign * 260 / t.def->mass; t.vy = (y > f.y ? 1 : -1) * 320 / t.def->mass; t.slide_t = std::max(t.slide_t, 0.4);
			damage(t, f.dmg, f);
		}
		for (Mine &m : g.mines) if (there && m.x > x0 && m.x < x1 && std::fabs(m.y - f.y) < half_) m.alive = false;
		g.world.movers.clear();
		if (there) g.world.movers.push_back({ x0, f.y - half_, x1, f.y + half_ });
		if (there) g.hazards.push_back({ nose, f.y, clampd(nose + sign * speed_ * 1.6, 0, width), f.y, half_ });
		if (f.t > 0) return;
		g.world.movers.clear();
		f.state = FS_READY; f.t = f.max = f.every; f.by = -1; f.next = (f.pos + 1) % int(f.zones.size());
		g.emit(EV_FEATURE_END, width / 2, f.y, f.kind, f.pos, 0, f.id);
	}
	void run_glass(Feature &f, double dt) {
		World &w = g.world;
		for (const Unit &t : g.tanks) { // a dash goes through a pane
			if (!t.alive || t.dash_t <= 0) continue;
			const int tx = int((t.x + std::cos(t.dash_dir) * (t.r() + 10)) / TILE), ty = int((t.y + std::sin(t.dash_dir) * (t.r() + 10)) / TILE);
			if (w.tile(tx, ty) == GLASS) g.hit_brick(tx, ty, 1e4);
		}
		for (size_t k = 0; k < f.tiles.size(); k++) {
			const int i = f.tiles[k];
			if (w.tiles[size_t(i)] == GLASS) continue;
			if (f.back[k] <= 0) { f.back[k] = f.rest; uses.push_back({ f.kind, g.time, -1 }); }
			if ((f.back[k] -= dt) > 0) continue;
			const double x = (i % w.w + 0.5) * TILE, y = (i / w.w + 0.5) * TILE;
			bool taken = false;
			for (const Unit &t : g.tanks) taken = taken || (t.alive && dist(t.x, t.y, x, y) < t.r() + 50);
			if (taken) { f.back[k] = 1; continue; }
			f.back[k] = 0; w.brick_hp[size_t(i)] = f.max_hp; w.tiles[size_t(i)] = GLASS; w.terrain_changed();
			g.emit(EV_GLASS, x, y, 0, i);
		}
	}

	// ---------- helpers ----------
	void damage(Unit &t, double dmg, const Feature &f) { // like barrels: does not hurt the side that set it off, but does hurt yourself
		if (f.by >= 0 && f.by != t.id && !g.tanks[size_t(f.by)].enemy_of(t)) return;
		const int by = f.by == t.id ? -1 : f.by;
		g.hurt_event(t, g.hurt(t, dmg, by, K_EVENT), by, f.x, f.y, K_EVENT);
	}
	std::vector<int> inside_box(const Box &z) const { std::vector<int> v; for (const Unit &t : g.tanks) if (t.alive && !t.flying && inside(z, t.x, t.y, t.r() * 0.6)) v.push_back(t.id); return v; }
	void hit_all(Feature &f, const std::vector<int> &who) {
		for (int id : who) {
			Unit &t = g.tanks[size_t(id)];
			push_out(t);
			if (f.dmg > 0) damage(t, f.dmg, f);
			if (t.alive && f.kind != FX_CRANE) { t.slow_t = std::max(t.slow_t, 1.2); t.slow_k = 0.6; }
		}
	}
	void clear_box(const Box &z) { // whatever lies there is moved or gone
		for (Mine &m : g.mines) if (inside(z, m.x, m.y)) m.alive = false;
		for (Scrap &c : g.scraps) if (inside(z, c.x, c.y)) c.life = 0;
		for (Item &i : g.items) if (inside(z, i.x, i.y) && i.spot < 0) { i.life = std::min(i.life, 0.01); }
	}
	Point home(const Unit &t) const { for (int s : { t.team == 1 ? 1 : t.team == 0 ? 0 : 2, 2, 0 }) if (!g.spawns_[s].empty()) return g.spawns_[s][0]; return { t.x, t.y }; }
	void push_out(Unit &t) { // to the closest open tile that is not cut off
		const Point h = home(t);
		const int cx = int(std::floor(t.x / TILE)), cy = int(std::floor(t.y / TILE));
		std::vector<std::pair<double, int>> near;
		for (int ty = cy - 7; ty <= cy + 7; ty++) for (int tx = cx - 7; tx <= cx + 7; tx++) {
			if (tx < 1 || ty < 1 || tx >= g.world.w - 1 || ty >= g.world.h - 1) continue;
			const int i = ty * g.world.w + tx;
			if (g.world.walkable(i) && g.world.tiles[size_t(i)] != LAVA && g.world.tiles[size_t(i)] != TELE) near.push_back({ dist2(t.x, t.y, (tx + 0.5) * TILE, (ty + 0.5) * TILE), i });
		}
		std::sort(near.begin(), near.end());
		std::vector<PathPoint> path;
		for (const auto &n : near) {
			const Point p{ (n.second % g.world.w + 0.5) * TILE, (n.second / g.world.w + 0.5) * TILE };
			if (!g.world.find_path(p.x, p.y, h.x, h.y, path)) continue;
			const double d = std::max(1.0, dist(t.x, t.y, p.x, p.y));
			t.vx = (p.x - t.x) / d * 160; t.vy = (p.y - t.y) / d * 160; t.slide_t = 0.3;
			t.x = p.x; t.y = p.y;
			if (t.bot) g.bots[size_t(t.id)].has_path = false;
			return;
		}
	}
	void add_hazard(const Feature &f) {
		if (f.state != FS_ALARM && !(f.kind == FX_CRANE && f.state == FS_ON)) return;
		const Box &z = f.zones[size_t(f.next) % f.zones.size()];
		const double r = std::min(z.w, z.h) * TILE / 2, cx = (z.x + z.w * 0.5) * TILE, cy = (z.y + z.h * 0.5) * TILE, l = std::max(0.0, std::max(z.w, z.h) * TILE / 2 - r);
		if (z.w >= z.h) g.hazards.push_back({ cx - l, cy, cx + l, cy, r }); else g.hazards.push_back({ cx, cy - l, cx, cy + l, r });
	}
	bool foe_in(const Bot &b, const Box &z, double ahead) const {
		for (const Unit &o : g.tanks) {
			if (size_t(o.id) >= b.mem.size() || !o.alive) continue;
			const Memory &m = b.mem[size_t(o.id)];
			if (m.known && m.visible && inside(z, m.x + m.vx * ahead, m.y + m.vy * ahead, 10)) return true;
		}
		return false;
	}
	bool worth_it(const Bot &b, const Unit &t, const Feature &f, double d) const {
		if (f.kind == FX_PUMP) {
			if (d < f.r + 60 || (f.state != FS_READY && (f.state != FS_ON || f.lit >= 0))) return false;
			for (const Unit &o : g.tanks) { const Memory &m = b.mem[size_t(o.id)]; if (o.alive && m.known && m.visible && dist(m.x, m.y, f.x, f.y) < f.r * 0.85) return true; }
			return false;
		}
		if (f.state != FS_READY) return false;
		if (f.kind == FX_LEDGE) return !inside(f.zones[0], t.x, t.y, 40) && foe_in(b, f.zones[0], f.warn * 0.7);
		if (f.kind == FX_GONG) return b.target < 0 && wants(b, f.id, 60);
		if (f.kind == FX_STEAM) return d < f.r && t.hp < t.max_hp * 0.5 && b.target >= 0;
		if (f.kind != FX_LEVER || !free(f.link)) return false;
		for (const Feature &q : list) {
			if (q.link != f.link || q.id == f.id || q.zones.empty() || q.kind == FX_LEVER) continue;
			if (q.kind == FX_TRAIN) { if (q.t < 6 && q.t > 0.5 && std::fabs(t.y - (q.zones[size_t(q.next)].y + 1) * TILE) < 130) return true; continue; }
			const Box &z = q.zones[size_t(q.kind == FX_CRANE ? (q.pos + 1) % int(q.zones.size()) : q.next_pos())];
			if (!inside(z, t.x, t.y, 50) && foe_in(b, z, 1)) return true;
		}
		return b.target < 0 && d < 420 && wants(b, f.id, 14);
	}
};
} // namespace tt
