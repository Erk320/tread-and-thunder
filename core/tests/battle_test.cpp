// Checks the battle rules without the engine.
//   cl /std:c++17 /O2 /EHsc /Isrc tests\battle_test.cpp && battle_test ..\game\data
#include "common.hpp"
using namespace tt;

static int failed = 0, passed = 0;
static void check(bool ok, const std::string &what) { ok ? passed++ : failed++; if (!ok) std::printf("FAIL %s\n", what.c_str()); }

// An empty walled field with two or more tanks that only do what the test says.
static Json field(const char *extra_row = nullptr, const char *props = "") {
	std::string rows;
	for (int y = 0; y < 12; y++) {
		std::string r = y == 0 || y == 11 ? "111111111111111111111111" : "100000000000000000000001";
		if (extra_row && y == 5) r = extra_row;
		rows += (y ? ",\"" : "\"") + r + "\"";
	}
	const std::string spawns = "[{\"x\":160,\"y\":160},{\"x\":1300,\"y\":600},{\"x\":160,\"y\":600},{\"x\":1300,\"y\":160}]";
	return Json::parse("{\"id\":\"t\",\"w\":24,\"h\":12,\"brick_hp\":80,\"tiles\":[" + rows + "],\"props\":[" + props + "],\"spawns\":{\"ffa\":" + spawns + ",\"red\":" + spawns + ",\"blue\":" + spawns + "}}");
}
struct TestField {
	Battle g;
	TestField(const Files &f, int cls, const Json &map, int tanks = 2, int mode = FFA) : g(f.data) {
		Config c;
		c.mode = mode; c.bots = tanks - 1; c.player_class = cls; c.time_limit = 600; c.score_limit = 100; c.seed = 7;
		const std::string err = g.start(c, map);
		check(err.empty(), "test map loads: " + err);
		g.state = PLAYING;
		for (Unit &t : g.tanks) { t.bot = false; t.spawn_prot = 0; t.fire_t = 0; t.ability_t = 0; }
	}
	void put(int i, double x, double y, double a = 0) { Unit &t = g.tanks[size_t(i)]; t.x = x; t.y = y; t.vx = t.vy = 0; t.angle = t.turret = t.input.aim = a; if (i == 0) g.input.aim = a; }
	void run(double seconds) { for (int i = 0; i < int(seconds * 60 + 0.5); i++) g.update(1 / 60.0); }
	void shoot(double a) { g.input.aiming = true; g.input.assist = false; g.input.aim = a; g.input.fire = true; g.tanks[0].turret = a; g.update(1 / 60.0); g.input.fire = false; }
	int count(int type) const { int n = 0; for (const Event &e : g.events) if (int(e.type) == type) n++; return n; }
};

static void rules(const Files &f) {
	const int SCOUT = 0, STRIKER = 1, TITAN = 2;
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 600, 300); Unit &t = a.g.tanks[1]; const double before = t.hp; a.shoot(0); a.run(1);
		check(std::fabs(before - t.hp - 21) < 0.01, "a striker shell does 21"); check(a.count(EV_SHOT) == 1 && a.count(EV_HIT) == 1 && a.count(EV_HURT) == 1, "shot, hit and damage are reported once each"); }
	{ TestField a(f, TITAN, field(), 3); a.put(0, 200, 300); a.put(1, 600, 300); a.put(2, 575, 352); const double b = a.g.tanks[2].hp; a.shoot(0); a.run(1.2); check(a.g.tanks[2].hp < b, "titan shells splash the tank next to the target"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 600, 300); a.g.tanks[1].spawn_prot = 9; const double b = a.g.tanks[1].hp; a.shoot(0); a.run(1); check(a.g.tanks[1].hp == b, "a tank that just arrived cannot be hurt"); }
	{ TestField a(f, STRIKER, field(), 4, TDM); int mate = -1; for (const Unit &t : a.g.tanks) if (t.id && t.team == a.g.tanks[0].team) mate = t.id; check(mate > 0, "team mode has a team mate"); if (mate > 0) { for (Unit &t : a.g.tanks) if (t.id) a.put(t.id, 1300, 600); a.put(mate, 600, 300); a.put(0, 200, 300); const double b = a.g.tanks[size_t(mate)].hp; a.shoot(0); a.run(1); check(a.g.tanks[size_t(mate)].hp == b, "no damage to team mates"); } }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 1300, 600); a.g.give(a.g.tanks[0], P_RICOCHET); a.shoot(-1.2); a.run(0.8); check(a.count(EV_BOUNCE) >= 1, "ricochet shells bounce off walls"); check(a.count(EV_WALL_HIT) == 0, "and are still flying after the first wall"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 650, 480); a.g.give(a.g.tanks[0], P_HOMING); const double b = a.g.tanks[1].hp; a.shoot(0); a.run(2.2); check(a.g.tanks[1].hp < b, "homing shells turn towards an enemy"); }
	{ TestField a(f, STRIKER, field(), 3); a.put(0, 200, 300); a.put(1, 600, 300); a.put(2, 900, 300); a.g.give(a.g.tanks[0], P_RAILGUN); const double p = a.g.tanks[1].hp, q = a.g.tanks[2].hp; a.shoot(0); check(a.g.tanks[1].hp < p - 50 && a.g.tanks[2].hp < q - 50, "the railgun goes through every tank in line"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 1300, 600); a.g.give(a.g.tanks[0], P_TRIPLE); a.shoot(0); check(a.g.bullets.size() == 3, "triple shot fires three shells"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 1300, 600); a.g.give(a.g.tanks[0], P_SHIELD); a.g.hurt(a.g.tanks[0], 40, 1, K_SHELL); check(a.g.tanks[0].hp == 100 && std::fabs(a.g.tanks[0].shield - 20) < 0.01, "a shield takes the damage first"); a.run(15.1); check(a.g.tanks[0].shield == 0, "a shield runs out after 15 seconds"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 1300, 600); a.g.tanks[0].hp = 20; a.g.give(a.g.tanks[0], P_REPAIR); check(a.g.tanks[0].hp == 75, "a repair kit gives 55"); a.g.give(a.g.tanks[0], P_RAPID); a.shoot(0); check(std::fabs(a.g.tanks[0].reload - 0.26) < 1e-9, "rapid fire halves the reload"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 1300, 600); a.g.input.ability = true; a.run(0.05); check(a.g.bullets.size() == 5, "barrage fires five shells"); check(a.g.tanks[0].ability_t > 7.8, "and then needs 8 seconds"); }
	{ TestField a(f, SCOUT, field()); a.put(0, 200, 300); a.put(1, 1300, 600); a.g.input.ability = true; a.run(0.3); check(a.g.tanks[0].x > 330, "dash carries the scout forward"); }
	{ TestField a(f, TITAN, field()); a.put(0, 400, 300); a.put(1, 1300, 600); a.g.input.ability = true; a.run(1.2); check(a.g.mines.size() == 1, "titan drops a mine"); a.put(0, 1200, 160); if (!a.g.mines.empty()) a.put(1, a.g.mines[0].x + 20, a.g.mines[0].y); const double b = a.g.tanks[1].hp; a.run(0.1); check(a.g.tanks[1].hp < b, "a mine hurts the enemy that drives over it"); check(a.g.mines.empty() || !a.g.mines[0].alive, "and is used up"); }
	{ TestField a(f, TITAN, field()); a.put(1, 1300, 600); for (int i = 0; i < 5; i++) { a.put(0, 200 + i * 150, 300); a.g.tanks[0].ability_t = 0; a.g.input.ability = true; a.run(0.05); } int n = 0; for (const Mine &m : a.g.mines) n += m.alive; check(n == 3, "never more than three mines each"); }
	{ TestField a(f, STRIKER, field(nullptr, "{\"type\":\"barrel\",\"tx\":8,\"ty\":4},{\"type\":\"barrel\",\"tx\":9,\"ty\":4}")); a.put(0, 200, 288); a.put(1, 600, 220); const double b = a.g.tanks[1].hp; a.shoot(0); a.run(1.5); check(a.count(EV_EXPLOSION) == 2, "one barrel sets off the next"); check(a.g.tanks[1].hp < b, "barrels hurt"); check(!a.g.world.props[0].alive, "barrels are gone afterwards"); a.put(0, 200, 160); a.put(1, 1300, 600); a.run(36); check(a.g.world.props[0].alive, "and come back after 35 seconds"); }
	{ TestField a(f, STRIKER, field(nullptr, "{\"type\":\"crate\",\"tx\":8,\"ty\":4}")); a.put(0, 200, 288); a.put(1, 1300, 600); const int v = a.g.world.version; a.shoot(0); a.run(0.6); check(a.g.world.props[0].alive, "a crate survives one striker shell"); a.g.tanks[0].fire_t = 0; a.shoot(0); a.run(0.6); check(!a.g.world.props[0].alive && a.g.world.version > v, "the second breaks it, and bots are told the map changed"); }
	{ TestField a(f, STRIKER, field("100000000200000000000001")); a.put(0, 200, 352); a.put(1, 1300, 600); for (int i = 0; i < 4; i++) { a.g.tanks[0].fire_t = 0; a.shoot(0); a.run(0.7); } check(a.g.world.tile(9, 5) == FLOOR && a.count(EV_BRICK) == 1, "four shells break a brick"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 600, 300); a.g.hurt(a.g.tanks[1], 999, 0, K_SHELL); check(!a.g.tanks[1].alive && a.g.tanks[0].stats.kills == 1 && a.g.scraps.size() == 1, "a kill counts and leaves scrap"); a.run(3.3); check(a.g.tanks[1].alive && a.g.tanks[1].hp == a.g.tanks[1].max_hp, "back after 3.2 seconds"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 600, 300); a.g.hurt(a.g.tanks[1], 10, 0, K_SHELL); a.g.hurt(a.g.tanks[1], 999, -1, K_LAVA); check(a.g.tanks[0].stats.kills == 1, "chased into lava counts as a kill"); a.run(4); a.g.hurt(a.g.tanks[1], 999, -1, K_LAVA); a.run(7); a.g.hurt(a.g.tanks[1], 999, -1, K_LAVA); check(a.g.tanks[1].stats.suicides >= 1 && a.g.frags(a.g.tanks[1]) < 0, "an accident costs a point"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 400, 300); a.put(1, 430, 300); a.run(0.05); check(dist(a.g.tanks[0].x, a.g.tanks[0].y, a.g.tanks[1].x, a.g.tanks[1].y) > 34, "tanks push each other apart"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 600, 380); a.run(0.2); a.g.input.tap = true; const double b = a.g.tanks[1].hp; a.run(1.2); check(a.g.tanks[1].hp < b, "a tap turns the gun and hits the nearest enemy"); }
	{ TestField a(f, STRIKER, field()); a.put(0, 200, 300); a.put(1, 700, 345); a.run(0.2); a.g.input.aiming = true; a.g.input.aim = 0; a.run(0.1); check(a.g.tanks[0].turret > 0.04, "aim help pulls towards a visible enemy"); a.g.input.assist = false; a.run(0.2); check(std::fabs(a.g.tanks[0].turret) < 0.01, "and can be switched off"); }
	{ TestField a(f, STRIKER, field()); a.g.cfg.score_limit = 1; a.g.hurt(a.g.tanks[1], 999, 0, K_SHELL); check(a.g.state == ENDED && !a.g.time_up && a.count(EV_END) == 1, "the kill limit ends the match"); }
	{ TestField a(f, STRIKER, field()); a.g.time_left = 0.5; a.run(1); check(a.g.state == ENDED && a.g.time_up, "the clock ends the match"); }
}

// every lane of every bridge, both ways, with each tank
static void bridges(const Files &f) {
	for (const char *id : { "dunes", "frost", "foundry", "monsoon", "blackout", "frontline" }) {
		const Json map = f.map(id);
		if (!map["bridges"].size()) continue;
		int ok = 0, n = 0;
		for (int cls = 0; cls < int(f.data.classes.size()); cls++) {
			Battle g(f.data);
			Config c;
			c.bots = 0; c.player_class = cls; c.time_limit = 1e6;
			Json m = map;
			// the tank is put on each bridge by hand, so any starting place will do for the maps of the big modes
			const Json any = Json::parse("[{\"x\":200,\"y\":200}]");
			for (auto &e : m.obj) if (e.first == "spawns") { e.second.kind = Json::OBJ; e.second.arr.clear(); e.second.obj = { { "ffa", any }, { "red", any }, { "blue", any } }; }
			const std::string err = g.start(c, m);
			if (!err.empty()) { check(false, std::string(id) + ": " + err); break; }
			g.state = PLAYING; g.record = false;
			for (const Json &b : map["bridges"].arr) {
				const int bx = b[0].i(), by = b[1].i(), bw = b[2].i(), bh = b[3].i();
				const bool along = b.size() > 4 ? b[4].n() > 0 : bh > bw;
				for (int lane = 0; lane < (along ? bw : bh); lane++) for (int dir : { 1, -1 }) {
					Unit &p = g.tanks[0];
					const double edge = p.r() + 2, first = (along ? bx : by) * TILE, last = (along ? bx + bw : by + bh) * TILE;
					const double cc = std::max(first + edge, std::min(last - edge, first + (lane + 0.5) * TILE));
					const double lo = ((along ? by : bx) - 0.5) * TILE, hi = ((along ? by + bh : bx + bw) + 0.5) * TILE, from = dir > 0 ? lo : hi, to = dir > 0 ? hi : lo;
					p.alive = true; p.hp = p.max_hp; p.vx = p.vy = 0; p.x = along ? cc : from; p.y = along ? from : cc; p.angle = along ? dir * PI / 2 : dir > 0 ? 0 : PI;
					bool done = false;
					for (int i = 0; i < 600 && !done; i++) { g.input.mx = along ? 0 : dir; g.input.my = along ? dir : 0; g.update(1 / 60.0); const double v = along ? p.y : p.x; done = dir > 0 ? v >= to - 6 : v <= to + 6; }
					n++; ok += done;
					if (!done) std::printf("  %s, %s: bridge %d,%d lane %d stopped at %.1f, %.1f\n", id, f.data.classes[size_t(cls)].id.c_str(), bx, by, lane, p.x / TILE, p.y / TILE);
				}
			}
		}
		std::printf("bridges on %s: %d of %d crossings\n", id, ok, n);
		check(ok == n && n > 0, std::string("bridges on ") + id);
	}
}

static double fingerprint(const Battle &g) { double h = 0; for (const Unit &t : g.tanks) h = h * 1.0001 + t.x * 3 + t.y * 7 + t.hp + t.stats.damage + t.turret; return h; }

static void matches(const Files &f) {
	double worst = 0;
	for (const char *id : FFA_MAPS) for (int mode : { FFA, TDM }) for (int diff : { 0, 2 }) {
		const Json map = f.map(id);
		Battle g(f.data);
		Config c;
		c.mode = mode; c.difficulty = diff; c.bots = 8; c.attract = false; c.score_limit = mode == FFA ? 15 : 30; c.night = f.night(map); c.seed = uint32_t(100 + mode * 10 + diff);
		check(g.start(c, map).empty(), "match starts");
		g.record = false;
		Unit &p = g.tanks[0]; p.bot = true; g.bots[0].init(g, 0, f.data.skills[1], f.data.personalities[1]);   // the player's seat is played by a bot too
		// stuck = wants to drive but stays inside a circle of 20 units for more than 5 seconds
		struct Watch { double x = 0, y = 0, t = 0; };
		std::vector<Watch> watch(g.tanks.size());
		double stuck = 0; int who = -1, steps = 0;
		for (; steps < 60 * 400 && g.state != ENDED; steps++) {
			g.update(1 / 60.0);
			for (const Unit &t : g.tanks) {
				Watch &w = watch[size_t(t.id)];
				if (!t.alive || g.state != PLAYING || dist(t.x, t.y, w.x, w.y) > 20) { w = { t.x, t.y, 0 }; continue; }
				if (std::hypot(t.input.mx, t.input.my) > 0.45) w.t += 1 / 60.0;
				if (w.t > stuck) { stuck = w.t; who = t.id; }
			}
			bool sane = true;
			for (const Unit &t : g.tanks) sane = sane && std::isfinite(t.x) && std::isfinite(t.y) && (!t.alive || (t.x > 0 && t.y > 0 && t.x < g.world.w * TILE && t.y < g.world.h * TILE && !(g.world.tile(int(t.x / TILE), int(t.y / TILE)) == WALL)));
			if (!sane) { check(false, std::string("a tank left the map on ") + id); break; }
		}
		int kills = 0; for (const Unit &t : g.tanks) kills += t.stats.kills;
		const std::string name = std::string(id) + (mode == FFA ? " FFA" : " TDM") + (diff ? " elite" : " recruit");
		std::printf("%-22s %s after %3.0f s, %3d kills, longest stuck %.1f s%s\n", name.c_str(), g.state == ENDED ? "ended" : "DID NOT END", g.time, kills, stuck, who >= 0 && stuck > 5 ? (" (" + g.tanks[size_t(who)].def->id + ")").c_str() : "");
		check(g.state == ENDED, name + " ends"); check(stuck <= 5, name + ": nobody stuck for more than 5 seconds"); check(kills > 10, name + " has a fight");
		worst = std::max(worst, stuck);
	}
	// same seed, same match
	const Json map = f.map("monsoon");
	double h[3];
	for (int i = 0; i < 3; i++) { Battle g(f.data); Config c; c.seed = i == 2 ? 6u : 5u; c.attract = true; g.start(c, map); for (int k = 0; k < 60 * 60; k++) { g.update(1 / 60.0); if (i) g.events.clear(); } h[i] = fingerprint(g); }
	check(h[0] == h[1], "the same seed plays the same match"); check(h[0] != h[2], "another seed plays another match");
}

int main(int argc, char **argv) {
	Files f;
	if (!f.load(argc > 1 ? argv[1] : "../game/data")) return 2;
	const std::string part = argc > 2 ? argv[2] : "all";
	if (part == "all" || part == "rules") rules(f);
	if (part == "all" || part == "bridges") bridges(f);
	if (part == "all" || part == "matches") matches(f);
	std::printf("%d checks passed, %d failed\n", passed, failed);
	return failed ? 1 : 0;
}
