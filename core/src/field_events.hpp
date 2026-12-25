// Battle core, part 5: battlefield events. Things on the map that somebody can set off, and that change the map for the rest of the match.
// Rules for all of them (docs/DESIGN.md): warn first, trap nobody, never destroy a tank with full health, bots react in the same step,
// leave something behind. Every place exists twice, turned by 180 degrees, so both sides get the same.
#pragma once
#include "battle.hpp"

namespace tt {
enum SiteState { SITE_READY, SITE_ALARM, SITE_MOVING, SITE_DONE };
struct Site {
	int id, kind, side;                       // side 1 = the turned copy in the east
	Box box, after;                           // tiles it covers now, and tiles it will cover
	double x, y, hp, max_hp;
	int state = SITE_READY, by = -1;          // by = who set it off
	double t = 0, warn = 0, dir = 0;          // t = seconds until it happens, or since it happened; dir = way the logs roll or the tower falls
	double front = 0, reach[5] = {}, work[2] = { 0, 0 }; // logs: how far they are and how far each row can go; bridge: seconds each side worked on it
	bool working[2] = { false, false };
	std::bitset<MAX_TANKS> hit;
	std::vector<int> tiles;
};

class FieldEvents : public Battle {
public:
	std::vector<Site> sites;
	bool weather_on = false, drawn[FE_COUNT] = {};
	double weather = 0;                       // 0 clear to 1 full
	struct Trigger { int kind; double time; int by; };
	std::vector<Trigger> triggers;            // what happened when, for the simulations

	using Battle::Battle;
	double middle(int tile, int n) const { return (tile + n * 0.5) * TILE; }
	const EventDef &def(int kind) const { return data.events.kind[kind]; }
	// the two ends of a bridge, where tanks have to stand to finish it: 0 = west end
	Point bridge_head(const Site &s, int end) const { return { end ? (s.box.x + s.box.w + 0.7) * TILE : (s.box.x - 0.7) * TILE, s.y }; }

	// By hand, for the test menu and simulations. -1 = everything that was drawn.
	void set_off(int kind) { for (Site &s : sites) if ((kind < 0 || s.kind == kind) && s.state == SITE_READY) alarm(s, data.events.auto_warn, -1); if ((kind < 0 || kind == FE_WEATHER) && drawn[FE_WEATHER] && !weather_on && weather_wait_ <= 0) start_weather(); }

protected:
	double weather_wait_ = 0;
	struct Planned { int kind; double t; };
	std::vector<Planned> planned_;

	Box turned(const Box &b) const { return { world.w - b.x - b.w, world.h - b.y - b.h, b.w, b.h }; }
	std::vector<int> tiles_of(const Box &b) const { std::vector<int> v; for (int y = b.y; y < b.y + b.h; y++) for (int x = b.x; x < b.x + b.w; x++) v.push_back(y * world.w + x); return v; }

	void draw_events() {
		sites.clear(); triggers.clear(); planned_.clear(); weather_on = false; weather = 0; weather_wait_ = 0;
		for (bool &d : drawn) d = false;
		if (cfg.events >= 0) for (int k = 0; k < FE_COUNT; k++) drawn[k] = cfg.events >> k & 1;
		else {
			const std::vector<int> order = shuffled(FE_COUNT);
			const int n = data.events.draw_min + rng.below(data.events.draw_max - data.events.draw_min + 1);
			for (int i = 0; i < n; i++) drawn[order[size_t(i)]] = true;
		}
		const int spot = cfg.truck_spot >= 0 ? cfg.truck_spot % int(def(FE_TRUCK).spots.size()) : rng.below(int(def(FE_TRUCK).spots.size()));
		for (int k = 0; k < FE_WEATHER; k++) {
			if (!drawn[k]) continue;
			const EventDef &d = def(k);
			for (int side = 0; side < 2; side++) {
				Site s{ int(sites.size()), k, side, {}, {}, 0, 0, d.hp, d.hp };
				if (!d.tiles.empty()) { // a few single tiles, for example the two silos
					double x = 0, y = 0;
					for (const auto &t : d.tiles) { const int tx = side ? world.w - 1 - t.first : t.first, ty = side ? world.h - 1 - t.second : t.second; s.tiles.push_back(ty * world.w + tx); x += tx + 0.5; y += ty + 0.5; }
					s.x = x / double(d.tiles.size()) * TILE; s.y = y / double(d.tiles.size()) * TILE;
				} else {
					const Box b = d.spots[k == FE_TRUCK ? size_t(spot) : 0];
					s.box = side ? turned(b) : b; s.tiles = tiles_of(s.box);
					s.x = middle(s.box.x, s.box.w); s.y = middle(s.box.y, s.box.h);
				}
				if (d.after.w) { s.after = side ? turned(d.after) : d.after; s.dir = std::atan2(middle(s.after.y, s.after.h) - s.y, middle(s.after.x, s.after.w) - s.x); }
				if (k != FE_BRIDGE) for (int i : s.tiles) world.tiles[size_t(i)] = OBJECT;
				sites.push_back(s);
			}
		}
		world.terrain_changed();
	}
	void alarm(Site &s, double seconds, int by) {
		if (s.state != SITE_READY) return;
		s.state = SITE_ALARM; s.t = s.warn = seconds; s.by = by;
		if (s.kind == FE_LOGS) { // they roll away from the shooter, or by themselves towards the enemy's half
			const double from = by >= 0 ? tanks[by].x : s.side ? world.w * TILE : 0;
			s.dir = s.x >= from ? 0 : PI;
			for (int row = 0; row < s.box.h && row < 5; row++) {
				const int step = s.dir == 0 ? 1 : -1; double free = 0;
				for (int k = 1; free < def(FE_LOGS).reach; k++) { const uint8_t t = world.tile(s.box.x + step * k, s.box.y + row); if (t == WALL || t == WATER || t == OBJECT) break; free += TILE; }
				s.reach[row] = std::min(free, def(FE_LOGS).reach);
			}
		}
		emit(EV_SITE_ALARM, s.x, s.y, s.kind, seconds, by < 0, s.id, by);
	}
	void start_weather() { weather_wait_ = data.events.auto_warn; emit(EV_SITE_ALARM, 0, 0, FE_WEATHER, weather_wait_, 1); }
	// the fallback: whatever nobody has set off by now happens one after the other
	void plan_rest() {
		double t = 0;
		for (int k : shuffled(FE_COUNT)) if (drawn[k]) { planned_.push_back({ k, t }); t += data.events.auto_gap; }
	}

	void hit_object(int tx, int ty, double dmg, int by) override {
		const int i = ty * world.w + tx;
		for (Site &s : sites) if (s.state == SITE_READY && std::find(s.tiles.begin(), s.tiles.end(), i) != s.tiles.end()) { hit_site(s, dmg, by); return; }
	}
	void blast_object(double x, double y, double radius, double dmg, int by) override {
		for (Site &s : sites) {
			if (s.state != SITE_READY || s.kind == FE_BRIDGE) continue;
			for (int i : s.tiles) if (dist(x, y, (i % world.w + 0.5) * TILE, (i / world.w + 0.5) * TILE) < radius + 32) { hit_site(s, dmg, by); break; }
		}
	}
	void hit_site(Site &s, double dmg, int by) {
		if (time < data.events.quiet) dmg *= 0.25; // the first seconds belong to the fight over the sectors
		s.hp = std::max(0.0, s.hp - dmg);
		emit(EV_SITE_HIT, s.x, s.y, s.hp / s.max_hp, s.kind, 0, s.id);
		if (s.hp <= 0) alarm(s, def(s.kind).warn, by >= 0 && tanks[by].turret_of >= 0 ? tanks[by].turret_of : by);
	}

	void update_events(double dt) {
		for (size_t i = planned_.size(); i-- > 0;) if ((planned_[i].t -= dt) <= 0) { const int k = planned_[i].kind; planned_.erase(planned_.begin() + std::ptrdiff_t(i)); set_off(k); }
		if (weather_wait_ > 0 && (weather_wait_ -= dt) <= 0) { weather_on = true; triggers.push_back({ FE_WEATHER, time, -1 }); emit(EV_SITE_GO, 0, 0, FE_WEATHER); }
		if (weather_on && weather < 1) { weather = std::min(1.0, weather + dt / def(FE_WEATHER).time); sight = 1 - (1 - def(FE_WEATHER).sight) * weather; }
		hazards.clear();
		for (Site &s : sites) {
			if (s.state == SITE_READY) { if (s.kind == FE_BRIDGE) work_on_bridge(s, dt); continue; }
			if (s.state == SITE_ALARM) { if ((s.t -= dt) <= 0) go(s); else add_hazard(s); continue; }
			s.t += dt;
			if (s.state == SITE_MOVING) { roll_logs(s, dt); if (s.state == SITE_MOVING) add_hazard(s); }
		}
	}
	void add_hazard(const Site &s) {
		if (s.kind == FE_TRUCK) hazards.push_back({ s.x, s.y, s.x, s.y, def(FE_TRUCK).r });
		else if (s.kind == FE_TOWER) { const double r = std::min(s.after.w, s.after.h) * TILE / 2; const double cx = middle(s.after.x, s.after.w), cy = middle(s.after.y, s.after.h), l = std::max(0.0, std::max(s.after.w, s.after.h) * TILE / 2 - r); const bool tall = s.after.h > s.after.w; hazards.push_back({ cx - (tall ? 0 : l), cy - (tall ? l : 0), cx + (tall ? 0 : l), cy + (tall ? l : 0), r }); }
		else if (s.kind == FE_LOGS) { // a line along the logs, a bit ahead of them
			const double x = s.x + std::cos(s.dir) * (s.state == SITE_MOVING ? s.front + 60 : 120), h = s.box.h * TILE / 2 - 32;
			hazards.push_back({ x, s.y - h, x, s.y + h, s.state == SITE_MOVING ? 90.0 : 150.0 });
		}
	}
	void go(Site &s) {
		triggers.push_back({ s.kind, time, s.by });
		s.state = SITE_DONE; s.t = 0;
		emit(EV_SITE_GO, s.x, s.y, s.kind, 0, 0, s.id, s.by);
		if (s.kind == FE_TRUCK) { world.set_tiles(s.tiles, FLOOR); explode(s.x, s.y, def(FE_TRUCK).r, def(FE_TRUCK).dmg, s.by, K_EVENT); }
		else if (s.kind == FE_SILO) { world.set_tiles(s.tiles, FLOOR); smokes.push_back({ s.x, s.y, def(FE_SILO).r, def(FE_SILO).time, def(FE_SILO).time, -1, double(s.id * 17) }); }
		else if (s.kind == FE_BRIDGE) world.set_tiles(s.tiles, FLOOR);
		else if (s.kind == FE_LOGS) { world.set_tiles(s.tiles, FLOOR); s.state = SITE_MOVING; s.front = 0; s.hit.reset(); }
		else if (s.kind == FE_TOWER) fall(s);
	}
	void fall(Site &s) {
		const double x0 = s.after.x * TILE, y0 = s.after.y * TILE, x1 = x0 + s.after.w * TILE, y1 = y0 + s.after.h * TILE;
		std::vector<int> under;
		for (const Unit &t : tanks) if (t.alive && t.x > x0 - t.r() * 0.6 && t.x < x1 + t.r() * 0.6 && t.y > y0 - t.r() * 0.6 && t.y < y1 + t.r() * 0.6) under.push_back(t.id);
		for (int id : under) event_hit(tanks[id], def(FE_TOWER).dmg, s);
		const std::vector<int> rubble = tiles_of(s.after);
		for (int i : rubble) { const int p = world.prop_at[size_t(i)]; if (p >= 0) { world.props[size_t(p)].alive = false; world.props[size_t(p)].respawn_t = FOREVER; world.prop_at[size_t(i)] = -1; emit(EV_PROP_GONE, world.props[size_t(p)].x, world.props[size_t(p)].y, world.props[size_t(p)].type, 0, 0, p); } }
		world.set_tiles(rubble, OBJECT);
		auto inside = [&](double x, double y) { return x > x0 && x < x1 && y > y0 && y < y1; };
		for (int id : under) if (tanks[id].alive) push_out(tanks[id]);
		for (Mine &m : mines) if (inside(m.x, m.y)) m.alive = false;
		for (Scrap &c : scraps) if (inside(c.x, c.y)) c.life = 0;
		for (Item &i : items) if (inside(i.x, i.y)) { const Point p = open_place(i.x, i.y, x0, y0); i.x = p.x; i.y = p.y; }
	}
	void event_hit(Unit &t, double dmg, const Site &s) {
		const bool own_side = s.by >= 0 && s.by != t.id && !tanks[s.by].enemy_of(t); // like barrels: does not hurt the side that set it off
		if (own_side) return;
		const int by = s.by == t.id ? -1 : s.by;
		hurt_event(t, hurt(t, dmg, by, K_EVENT), by, s.x, s.y, K_EVENT);
	}
	void roll_logs(Site &s, double dt) {
		const EventDef &d = def(FE_LOGS);
		const double sign = s.dir == 0 ? 1 : -1;
		s.front += d.speed * dt;
		double furthest = 0;
		for (int row = 0; row < s.box.h && row < 5; row++) {
			const int ty = s.box.y + row;
			const double at = std::min(s.front, s.reach[row]), x = s.x + sign * at;
			furthest = std::max(furthest, s.reach[row]);
			if (s.front > s.reach[row]) continue;
			const int tx = int(std::floor(x / TILE)), i = ty * world.w + tx;
			if (world.tile(tx, ty) == BRICK) { s.reach[row] = at; hit_brick(tx, ty, 999); continue; }
			if (world.prop_at[size_t(i)] >= 0) { const int p = world.prop_at[size_t(i)]; s.reach[row] = at; if (world.props[size_t(p)].type != TREE) damage_prop(p, 999, s.by); continue; }
			for (Unit &t : tanks) {
				if (!t.alive || s.hit[size_t(t.id)] || std::fabs(t.x - x) > 34 + t.r() || std::fabs(t.y - (ty + 0.5) * TILE) > 32 + t.r() * 0.5) continue;
				s.hit.set(size_t(t.id));
				t.vx += sign * 300 / t.def->mass; t.slide_t = std::max(t.slide_t, 0.35);
				event_hit(t, d.dmg, s);
			}
		}
		if (s.front >= furthest) { s.state = SITE_DONE; s.t = 0; }
	}
	// Either side finishes the bridge by standing at one of its ends. Both sides there: nobody gets on.
	void work_on_bridge(Site &s, double dt) {
		const double r = def(FE_BRIDGE).r;
		int n[2] = { 0, 0 };
		for (const Unit &t : tanks) if (t.alive && t.turret_of < 0 && t.team >= 0) for (int end = 0; end < 2; end++) { const Point h = bridge_head(s, end); if (dist2(t.x, t.y, h.x, h.y) < r * r) { n[t.team]++; break; } }
		for (int team = 0; team < 2; team++) {
			const bool on = n[team] > 0 && n[1 - team] == 0;
			if (on && !s.working[team] && s.work[team] <= 0) emit(EV_SITE_WORK, s.x, s.y, 0, 0, 0, s.id, team);
			s.working[team] = on;
			s.work[team] = on ? s.work[team] + dt * (n[team] > 1 ? 1.4 : 1) : std::max(0.0, s.work[team] - (n[team] ? 0 : dt * 0.5));
			if (s.work[team] < def(FE_BRIDGE).hold) continue;
			for (const Unit &t : tanks) if (t.alive && t.team == team && t.turret_of < 0) for (int end = 0; end < 2; end++) { const Point h = bridge_head(s, end); if (dist2(t.x, t.y, h.x, h.y) < r * r) { s.by = t.id; bridge_built(t.id); break; } }
			go(s);
			return;
		}
	}
	virtual void bridge_built(int) {}

	// the closest open tile from where the own base can be reached
	Point open_place(double x, double y, double home_x, double home_y) {
		const int cx = int(std::floor(x / TILE)), cy = int(std::floor(y / TILE));
		std::vector<std::pair<double, int>> near;
		for (int ty = cy - 7; ty <= cy + 7; ty++) for (int tx = cx - 7; tx <= cx + 7; tx++) {
			if (tx < 1 || ty < 1 || tx >= world.w - 1 || ty >= world.h - 1 || !world.walkable(ty * world.w + tx)) continue;
			near.push_back({ dist2(x, y, (tx + 0.5) * TILE, (ty + 0.5) * TILE), ty * world.w + tx });
		}
		std::sort(near.begin(), near.end());
		std::vector<PathPoint> path;
		for (const auto &n : near) {
			const Point p{ (n.second % world.w + 0.5) * TILE, (n.second / world.w + 0.5) * TILE };
			if (world.find_path(p.x, p.y, home_x, home_y, path)) return p;
		}
		return { x, y };
	}
	void push_out(Unit &t) {
		const std::vector<Point> &home = team_spawns(t.team);
		const Point p = open_place(t.x, t.y, home[0].x, home[0].y);
		const double d = std::max(1.0, dist(t.x, t.y, p.x, p.y));
		t.vx = (p.x - t.x) / d * 160; t.vy = (p.y - t.y) / d * 160; t.slide_t = 0.3;
		t.x = p.x; t.y = p.y;
		if (t.bot) bots[t.id].has_path = false;
	}

public:
	// Bots shoot at the truck or the logs when an enemy stands in the wrong place and they themselves do not.
	bool object_shot(const Bot &b, Point &out) const override {
		if (time < data.events.quiet) return false;
		const Unit &t = tanks[b.me];
		for (const Site &s : sites) {
			if (s.state != SITE_READY || (s.kind != FE_TRUCK && s.kind != FE_LOGS)) continue;
			const double d = dist(t.x, t.y, s.x, s.y), r = s.kind == FE_TRUCK ? def(FE_TRUCK).r : 150;
			if (d > 700 || d < r + 60) continue;
			bool victim = false;
			for (const Unit &o : tanks) {
				const Memory &m = b.mem[o.id];
				if (!m.known || !m.visible || !o.alive) continue;
				if (s.kind == FE_TRUCK ? dist(m.x, m.y, s.x, s.y) < r * 0.8 : std::fabs(m.y - s.y) < 170 && (m.x - s.x) * (s.x - t.x) > 0 && std::fabs(m.x - s.x) < 260) { victim = true; break; }
			}
			if (!victim) continue;
			const Hit h = world.raycast(t.x, t.y, s.x, s.y);
			if (h.hit && h.tile == OBJECT && std::find(s.tiles.begin(), s.tiles.end(), h.ty * world.w + h.tx) != s.tiles.end()) { out = { s.x, s.y }; return true; }
		}
		return false;
	}
};
} // namespace tt
