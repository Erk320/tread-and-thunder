// Checks of the battlefield events: every combination leaves every place reachable, nobody is trapped or destroyed from full health.
//   event_test <data folder>
#include "common.hpp"
using namespace tt;

static int passed = 0, failed = 0;
static void ok(const std::string &name, bool v, double shown = NAN) {
	(v ? passed : failed)++;
	if (std::isnan(shown)) std::printf("%s %s\n", v ? "ok  " : "FAIL", name.c_str()); else std::printf("%s %s  %.2f\n", v ? "ok  " : "FAIL", name.c_str(), shown);
}
static Files f;
static Json map_json;

struct Lab : Frontline {
	using Frontline::Frontline;
	using FieldEvents::alarm;
	using FieldEvents::go;
	using FieldEvents::hit_object;
	using Frontline::place;
	Lab(int events, int spot, bool parked) : Frontline(f.data) {
		Config c;
		c.size = 12; c.attract = true; c.tickets = 100000; c.fixed_classes = true; c.seed = 7; c.events = events; c.truck_spot = spot;
		const std::string err = start(c, map_json);
		if (!err.empty()) { std::printf("%s\n", err.c_str()); std::exit(2); }
		if (parked) for (Unit &t : tanks) { t.bot = false; t.input = Input(); t.alive = false; t.respawn_t = FOREVER; }
	}
	void run(double s) { for (int i = 0; i < int(s * 60 + 0.5); i++) update(1 / 60.0); }
	int put(int team, int cls, double x, double y) { for (int i = 0; i < count(); i++) if (!tanks[i].alive && tanks[i].team == team) { set_class(tanks[i], cls); place(tanks[i], x, y, 0, true); tanks[i].spawn_prot = 0; tanks[i].regen = 0; return i; } return -1; }
	// which places can be reached from the first starting place of blue, driving over tiles
	int unreachable() const {
		std::vector<char> seen(world.tiles.size(), 0);
		std::vector<int> q{ world.index_at(team_spawns(0)[0].x, team_spawns(0)[0].y) };
		seen[size_t(q[0])] = 1;
		for (size_t k = 0; k < q.size(); k++) for (int d : { 1, -1, world.w, -world.w }) { const int n = q[k] + d; if (n >= 0 && n < int(seen.size()) && !seen[size_t(n)] && world.walkable(n)) { seen[size_t(n)] = 1; q.push_back(n); } }
		int bad = 0;
		for (int team = 0; team < 2; team++) for (const Point &p : team_spawns(team)) bad += !seen[size_t(world.index_at(p.x, p.y))];
		for (const Zone &z : zones) bad += !seen[size_t(world.index_at(z.x, z.y))];
		for (const Spot &s : spots) bad += !seen[size_t(world.index_at(s.x, s.y))];
		return bad;
	}
	bool mirrored() const { for (size_t i = 0; i < world.tiles.size(); i++) if (world.tiles[i] != world.tiles[world.tiles.size() - 1 - i]) return false; return true; }
};

int main(int argc, char **argv) {
	if (!f.load(argc > 1 ? argv[1] : "../../game/data")) return 2;
	map_json = f.map("frontline");
	// every set of events, before, with only the west or east copies done, and after
	int states = 0, bad = 0, uneven = 0;
	for (int mask = 0; mask < 32; mask++) for (int spot = 0; spot < (mask & 1 ? 6 : 1); spot++) for (int done = 0; done < 1 << 10; done += done ? 1 : 1) {
		Lab g(mask, spot, true);
		const int n = int(g.sites.size());
		if (done >= 1 << n) break;
		if (n > 6 && done != (1 << n) - 1 && done % 7) continue; // all combinations of three events, a part of the bigger ones
		for (int i = 0; i < n; i++) if (done >> i & 1) { g.sites[size_t(i)].by = -1; g.go(g.sites[size_t(i)]); }
		g.run(0.05);
		states++; bad += g.unreachable() > 0;
		if (done == 0 || done == (1 << n) - 1) uneven += !g.mirrored();
	}
	ok("every spawn, sector and item spot reachable in every state of the map", bad == 0, states); ok("the map stays the same for both sides", uneven == 0);

	for (int kind = 0; kind < FE_BRIDGE; kind++) { // shooting sets it off, after the warning time
		Lab g(1 << kind, 0, true);
		g.time = 60;
		Site &s = g.sites[0];
		const int shooter = g.put(0, STRIKER, s.x - 500, s.y);
		const int i = s.tiles[0]; int shots = 0;
		while (s.state == SITE_READY && shots < 100) { g.hit_object(i % g.world.w, i / g.world.w, 21, shooter); shots++; }
		ok(std::string(EVENT_IDS[kind]) + ": Striker shells to set it off", shots > 4 && shots < 25, shots);
		const double warn = s.t; g.run(warn - 0.2); const bool waited = s.state == SITE_ALARM; g.run(0.4);
		ok(std::string(EVENT_IDS[kind]) + ": warns first", waited && warn >= (kind == FE_TRUCK ? 3 : 5) && s.state != SITE_ALARM, warn);
	}
	for (int kind = 0; kind < FE_BRIDGE; kind++) for (int cls : { SCOUT, HOWITZER, TITAN }) { // nobody is destroyed from full health, nobody ends up inside something solid
		Lab g(1 << kind, 1, true);
		g.time = 60;
		Site &s = g.sites[0];
		std::vector<int> ids;
		const Box b = kind == FE_TOWER ? s.after : s.box;
		const double r = 24;
		if (kind == FE_TOWER) for (int k = 0; k < 6; k++) ids.push_back(g.put(1, cls, (b.x + 0.5 + k % 2) * TILE, (b.y + 0.5 + k / 2) * TILE));
		else if (kind == FE_LOGS) for (int k = 0; k < 5; k++) ids.push_back(g.put(1, cls, (b.x + 1.6) * TILE, (b.y + 0.5 + k) * TILE));
		else for (int k = 0; k < 4; k++) { const double x = s.x + (k - 1.5) * 50, y = s.y + (kind == FE_SILO ? 110 : 64 + r); if (g.world.walkable(g.world.index_at(x, y))) ids.push_back(g.put(1, cls, x, y)); }
		for (int id : ids) { g.tanks[id].mark_t = 99; g.tanks[id].mark_by = 0; g.world.collide(g.tanks[id], g.tanks[id].r()); }
		const int shooter = g.put(0, STRIKER, s.x - 900, s.y);
		g.alarm(s, 0.1, shooter); g.run(3);
		int dead = 0, stuck = 0; double least = 1;
		std::vector<PathPoint> path;
		for (int id : ids) { const Unit &t = g.tanks[id]; dead += !t.alive; least = std::min(least, t.hp / t.max_hp); if (t.alive) stuck += !g.world.walkable(g.world.index_at(t.x, t.y)) || !g.world.find_path(t.x, t.y, g.team_spawns(1)[0].x, g.team_spawns(1)[0].y, path); }
		if (ids.size() < 3) dead = 99;
		ok(std::string(EVENT_IDS[kind]) + " on top of " + CLASS_IDS[cls] + "s: none destroyed, none trapped, health left", !dead && !stuck, least);
	}
	{ // the bridge
		Lab g(1 << FE_BRIDGE, 0, true);
		Site &s = g.sites[0];
		const Point w = g.bridge_head(s, 0), e = g.bridge_head(s, 1);
		std::vector<PathPoint> path;
		g.world.find_path(w.x, w.y, e.x, e.y, path); const size_t before = path.size();
		const int a = g.put(0, SCOUT, w.x, w.y), b = g.put(1, SCOUT, e.x, e.y);
		g.run(3); ok("bridge: nobody gets on while both sides are there", s.work[0] == 0 && s.work[1] == 0);
		g.tanks[b].alive = false; g.tanks[b].respawn_t = FOREVER;
		g.run(11.5); const bool open = s.state != SITE_READY; g.run(1); ok("bridge: finished after 12 seconds", !open && s.state == SITE_DONE, s.work[0]);
		g.world.find_path(w.x, w.y, e.x, e.y, path); ok("bridge: a shorter way across", path.size() * 2 < before, double(before) - double(path.size()));
		(void)a;
		// every tank drives over both new bridges, both ways
		int crossed = 0, tried = 0;
		for (Site &q : g.sites) { if (q.state == SITE_READY) g.go(q); g.run(0.02); for (int cls = 0; cls < CLASS_COUNT; cls++) for (int dir = 0; dir < 2; dir++) for (int lane = -1; lane <= 1; lane++) {
			Unit t = g.tanks[a]; const ClassDef &d = f.data.classes[size_t(cls)];
			t.cls = d.move; t.half_w = d.half_w; t.speed_k = t.turn_k = 1; t.frozen = false; t.vx = t.vy = 0; t.dash_t = t.slide_t = 0; t.reverse = false;
			const Point from = g.bridge_head(q, dir), to = g.bridge_head(q, 1 - dir);
			t.x = from.x; t.y = from.y + lane * 44; t.angle = dir ? PI : 0; t.input = Input(); t.input.mx = dir ? -1 : 1; tried++;
			for (int k = 0; k < 60 * 8; k++) { g.world.drive(t, 1 / 60.0); if ((t.x - to.x) * (dir ? -1 : 1) > 0) { crossed++; break; } }
		} }
		ok("bridge: every tank gets across, both ways", crossed == tried, crossed);
	}
	{ // weather
		Lab g(1 << FE_WEATHER, 0, true);
		g.set_off(-1); g.run(9); const bool early = g.weather_on; g.run(12); ok("weather: sight 25% shorter after the warning", !early && std::fabs(g.sight - 0.75) < 1e-9, g.sight);
	}
	{ // bots leave the area: whole matches, events set off by hand again and again
		int near_go = 0, near_alarm = 0;
		for (int seed = 0; seed < 12; seed++) {
			Lab g(1 << FE_TOWER | 1 << FE_TRUCK, seed % 6, false);
			g.run(30 + seed);
			for (Site &s : g.sites) if (s.kind == FE_TRUCK) { for (int i = 0; i < g.count(); i++) if (i % 5 == 0) { g.place(g.tanks[i], s.x + (i - 12) * 6, s.y + 100, 0, true); g.world.collide(g.tanks[i], g.tanks[i].r()); } break; }
			for (Site &s : g.sites) g.alarm(s, 5, -1);
			auto count = [&] { int n = 0; for (const Unit &t : g.tanks) if (t.alive && t.turret_of < 0) for (const Site &s : g.sites) if (s.kind == FE_TRUCK && dist(t.x, t.y, s.x, s.y) < 170) n++; return n; };
			near_alarm += count(); g.run(4.9); near_go += count();
		}
		ok("bots leave the marked area in time (how many stayed)", near_alarm > 20 && near_go <= near_alarm / 6, near_go);
	}
	{ // a drawn match: two or three events, all done at the end
		int n2 = 0, n3 = 0, other = 0; int seen[FE_COUNT] = {};
		for (int seed = 0; seed < 300; seed++) { Frontline g(f.data); Config c; c.attract = true; c.seed = uint32_t(seed * 31 + 5); g.start(c, map_json); int n = 0; for (int k = 0; k < FE_COUNT; k++) { n += g.drawn[k]; seen[k] += g.drawn[k]; } (n == 2 ? n2 : n == 3 ? n3 : other)++; }
		int least = 999; for (int k : seen) least = std::min(least, k);
		ok("a match draws two or three events, all kinds come up", !other && n2 > 100 && n3 > 100 && least > 80, least);
	}
	std::printf("%d checks passed, %d failed\n", passed, failed);
	return failed ? 1 : 0;
}
