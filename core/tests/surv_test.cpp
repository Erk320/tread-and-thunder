// Checks of the Survival rules and of the random events of a run.
//   surv_test <data folder>
#include "common.hpp"
using namespace tt;

static int passed = 0, failed = 0;
static void ok(const char *name, bool v, double shown = NAN) {
	(v ? passed : failed)++;
	if (std::isnan(shown)) std::printf("%s %s\n", v ? "ok  " : "FAIL", name); else std::printf("%s %s  %.3f\n", v ? "ok  " : "FAIL", name, shown);
}
static Files f;
static Json map_json;

struct Lab : Survival {
	using Survival::hurt;
	using Survival::start_wave;
	using Survival::pick_gate;
	using Survival::proto;
	using Survival::recalc;
	using Survival::drop_item;
	using Survival::use_ability;
	using Survival::explode;
	using Survival::flow_;
	using Survival::flow_big_;
	using Survival::blow_skitter;
	explicit Lab(int event = -2, uint32_t seed = 5, int wave = 0, int level = 1, int cls = 1) : Survival(f.data) {
		run.event = event; run.event_wave = wave;
		Config c; c.seed = seed; c.difficulty = level; c.player_class = cls;
		const std::string err = start(c, map_json);
		if (!err.empty()) { std::printf("%s\n", err.c_str()); std::exit(2); }
	}
	Unit &p() { return tanks[0]; }
	void step(double s) { for (int i = 0; i < int(s * 60 + 0.5); i++) { quiet(); update(1 / 60.0); } }
	bool calm = false;                       // no wave comes on its own
	void quiet() { if (calm && phase == PH_REST) rest_t = 30; if (dialog.type != DLG_NONE && calm) act(dialog.type == DLG_DRAFT ? ACT_SKIP : ACT_CLOSE, 0); }
	void god() { tanks[0].max_hp = tanks[0].hp = 1e7; }
	void at(double tx, double ty) { p().x = tx * TILE; p().y = ty * TILE; p().vx = p().vy = 0; }
	int count(int type) const { int n = 0; for (const Event &e : events) n += int(e.type) == type; return n; }
	int alive(int m) const { int n = 0; for (int i : mobs) n += tanks[size_t(i)].alive && machine(tanks[size_t(i)]) == m; return n; }
	void kill_all() { for (int i : std::vector<int>(mobs)) if (tanks[size_t(i)].alive) { tanks[size_t(i)].ghost = false; tanks[size_t(i)].hp = 0.01; hurt(tanks[size_t(i)], 50, 0, K_STRIKE); } }
	// can a tank drive from the depot to every landmark, cell, cache and open gate?
	int shown = 0;
	int cut_off() {
		FlowField h(false);
		h.build(world, depot_yard.x, depot_yard.y, {});
		int bad = 0;
		auto see = [&](const char *what, double x, double y) { if (h.reaches(world, x, y)) return; bad++; if (shown++ < 6) std::printf("     cut off: %s at %.1f, %.1f\n", what, x / TILE, y / TILE); };
		for (const Landmark &q : pois) see(POI_IDS[q.id], q.x, q.y);
		for (const Cell &c : cells) see("cell", c.x, c.y);
		for (const Cache &c : caches) if (c.on) see("cache", c.x, c.y);
		for (const Gate &g : gates) if (!g.closed) see("gate", g.x, g.y);
		for (const Unit &t : tanks) if (t.alive && !t.ghost && !t.flying && !t.decor && t.id != engine && !h.reaches(world, t.x + 20, t.y) && !h.reaches(world, t.x - 20, t.y) && !h.reaches(world, t.x, t.y + 20) && !h.reaches(world, t.x, t.y - 20)) see(t.team ? MACHINE_IDS[machine(t)] : "tank", t.x, t.y);
		return bad;
	}
	// drives the player with the path finder, returns seconds or -1
	double drive_to(double x, double y, double limit) {
		std::vector<PathPoint> path; size_t i = 0; int ver = -1; double t = 0;
		for (; t < limit; t += 1 / 60.0) {
			if (dist(p().x, p().y, x, y) < 40) { input.mx = input.my = 0; return t; }
			if (ver != world.version) { if (!world.find_path(p().x, p().y, x, y, path)) return -1; i = 0; ver = world.version; }
			while (i + 1 < path.size() && dist(p().x, p().y, path[i].x, path[i].y) < 24) i++;
			if (i < path.size()) { const double dx = path[i].x - p().x, dy = path[i].y - p().y, l = std::max(1.0, std::hypot(dx, dy)); input.mx = dx / l; input.my = dy / l; }
			step(1 / 60.0);
		}
		input.mx = input.my = 0;
		return -1;
	}
};

static void basics() {
	Lab g; g.calm = true;
	ok("a run starts with the player at the depot", g.p().alive && g.near_depot());
	ok("everything can be reached at the start", g.cut_off() == 0, g.cut_off());
	int bad = 0;
	for (const Cache &c : g.caches) bad += !g.world.walkable(g.world.index_at(c.x, c.y));
	ok("caches lie on open ground", bad <= 1, bad); // one stands in a tree, as in the web version
	ok("ten caches, four cells, six landmarks", std::count_if(g.caches.begin(), g.caches.end(), [](const Cache &c) { return c.on; }) == 10 && g.cells.size() == 4 && g.pois.size() == 6);
	// landmarks
	for (int k = 0; k < POI_COUNT; k++) if (k != POI_VAULT) { g.at(g.pois[size_t(k)].x / TILE, g.pois[size_t(k)].y / TILE); g.step(3.6); ok(POI_IDS[k], g.on(k)); }
	g.at(g.pois[POI_VAULT].x / TILE, g.pois[POI_VAULT].y / TILE); g.step(4);
	ok("the vault stays shut without cells", !g.on(POI_VAULT));
	for (const Cell &c : std::vector<Cell>(g.cells)) { g.at(c.x / TILE, c.y / TILE); g.step(0.1); }
	ok("power cells are picked up", g.cells_held == 4, g.cells_held);
	const int before = g.scrap;
	g.at(g.pois[POI_VAULT].x / TILE, g.pois[POI_VAULT].y / TILE); g.step(3.4);
	ok("three cells open the vault", g.on(POI_VAULT) && g.scrap >= before + 140);
	int off = 0; for (const Lamp &l : g.lamps) off += l.off;
	ok("the power station lights every lamp", off == 0 && g.lamps.size() > 12, double(g.lamps.size()));
	int posts = 0; for (int i = 3; i < 11; i++) posts += g.tanks[size_t(i)].alive;
	ok("depot guns are up", posts == 2, posts);
	g.step(6);
	ok("vault and bomber offer modules", g.count(EV_POI_ON) == 6);
}
static void modules() {
	Lab g; g.calm = true;
	const double hp = g.p().max_hp;
	g.fit(MO_PLATE); ok("armor plating", g.p().max_hp == hp + 25 && g.p().hp == hp + 25);
	g.fit(MO_HEAVY); ok("heavy shells", std::fabs(g.p().mods.dmg - 1.18) < 1e-9);
	g.fit(MO_FIRE); g.fit(MO_FRAG); ok("combination", g.syn[SY_FIRESTORM]);
	g.fit(MO_CARGO); ok("cargo rack", g.slots.size() == 5 && g.slot_max == 4);
	g.fit(MO_DRONE); g.step(0.2); ok("escort drone", g.tanks[1].alive && g.tanks[1].ghost);
	g.fit(MO_BARRIER); g.step(8); ok("barrier charges", g.barrier == 22, g.barrier);
	g.hurt(g.p(), 10, -1, K_BARREL); ok("barrier takes the hit", g.barrier == 12 && g.p().hp == g.p().max_hp);
	const int k = g.spawn_mob(M_BRUTE, g.p().x + 200, g.p().y);
	Unit &b = g.tanks[size_t(k)];
	b.angle = PI; const double front = g.hurt(b, 10, 0, K_SHELL); b.angle = 0; const double back = g.hurt(b, 10, 0, K_SHELL);
	ok("a Brute is armored in front", front < back * 0.3, front / back);
	g.proto[PR_DRILL] = true; g.recalc(false); b.angle = PI;
	ok("drill shells ignore that", std::fabs(g.hurt(b, 10, 0, K_SHELL) - back) < 1e-6);
	// survives one deadly hit
	Lab h; h.calm = true; h.fit(MO_WIND); h.p().spawn_prot = 0;
	h.hurt(h.p(), 1e5, -1, K_BARREL); ok("second wind", h.p().alive && h.lives == 0 && h.p().hp == h.p().max_hp * 0.6);
	h.p().spawn_prot = 0; h.barrier = 0; h.hurt(h.p(), 1e5, -1, K_BARREL); ok("then the run is over", !h.p().alive && h.state == ENDED && h.result.done);
	// drafts
	Lab d; int worst = 0, wrong = 0;
	for (int i = 0; i < 300; i++) { d.dialog.choices.clear(); }
	d.dialog = Dialog(); d.step(0.1);
	for (int i = 0; i < 60; i++) { Lab q(-2, uint32_t(i + 1)); q.calm = false; q.rest_t = 0.01; q.god(); q.step(0.2); for (int s = 0; s < 6000 && q.dialog.type == DLG_NONE; s++) { q.kill_all(); q.update(1 / 60.0); } worst = std::max(worst, int(q.dialog.choices.size() != 3)); std::vector<int> c = q.dialog.choices; std::sort(c.begin(), c.end()); wrong += std::unique(c.begin(), c.end()) != c.end(); }
	ok("after each wave three different modules", worst == 0 && wrong == 0);
}
static void gear() {
	Lab g; g.calm = true; g.god();
	g.act(ACT_SHOP, 0); ok("the workshop opens at the depot", g.dialog.type == DLG_SHOP);
	const double t = g.time; g.calm = false; for (int i = 0; i < 60; i++) g.update(1 / 60.0); ok("the battle waits meanwhile", g.time == t);
	g.scrap = 500; for (int k = 2; k < 10; k++) g.act(ACT_BUY, k);
	ok("four slots, four different things", g.slots.size() == 4 && g.held(P_REPAIR) == 1 && g.held(G_EMP) == 1 && g.held(G_SENTRY) == 0);
	g.act(ACT_CLOSE, 0); g.calm = true;
	const int k = g.spawn_mob(M_RAIDER, g.p().x + 200, g.p().y);
	int slot = 0; for (int i = 0; i < 4; i++) if (g.slots[size_t(i)].type == G_EMP) slot = i;
	g.act(ACT_SLOT, slot); ok("an EMP stuns", g.tanks[size_t(k)].stun_t > 3 && g.held(G_EMP) == 0);
	for (int i = 0; i < 4; i++) if (g.slots[size_t(i)].type == G_MINES) slot = i;
	g.act(ACT_SLOT, slot); ok("six mines", g.mines.size() == 6, double(g.mines.size()));
	g.slots[0] = { G_AIRSTRIKE, 1 }; g.act(ACT_SLOT, 0); ok("an airstrike has seven bombs", g.strikes.size() == 7, double(g.strikes.size()));
	g.slots[0] = { G_SENTRY, 1 }; g.act(ACT_SLOT, 0); g.step(0.1); int n = 0; for (int i = 3; i < 11; i++) n += g.tanks[size_t(i)].alive; ok("a sentry gun stands", n == 1, n);
	g.step(46); n = 0; for (int i = 3; i < 11; i++) n += g.tanks[size_t(i)].alive; ok("and is gone after 45 seconds", n == 0, n);
}
static void machines() {
	// every machine, alone, against a player who stands still in the open: it has to do something
	for (int m : { M_SKITTER, M_RAIDER, M_LANCER, M_BRUTE, M_MORTAR, M_CARRIER, M_JUGG, M_OVERSEER, M_GOLIATH, M_STOWAWAY, M_STORMCALLER, M_LURKER, M_BURROWER }) {
		Lab g; g.calm = true; g.god(); g.wave = 1; g.at(32.5, 33); g.p().spawn_prot = 0;
		g.spawn_mob(m, g.p().x + 380, g.p().y - 60);
		g.p().turret = g.p().input.aim = PI; g.input.aim = PI; g.input.aiming = true;
		const double hp = g.p().max_hp; double low = hp;
		for (int i = 0; i < 1200; i++) { g.step(1 / 60.0); low = std::min(low, g.p().hp); }
		char name[64]; std::snprintf(name, sizeof name, "%s does damage in 20 s", MACHINE_IDS[m]);
		ok(name, low < hp, hp - low);
	}
	{ // the light stops a Lurker
		Lab g; g.calm = true; g.god(); g.at(30, 26);
		const int k = g.spawn_mob(M_LURKER, g.p().x + 330, g.p().y);
		g.input.aiming = true; g.input.aim = 0; g.p().turret = 0; g.step(1);
		const double x = g.tanks[size_t(k)].x; g.step(3);
		ok("a Lurker stands still in the headlight", std::fabs(g.tanks[size_t(k)].x - x) < 6 && g.tanks[size_t(k)].veil < 0.05, std::fabs(g.tanks[size_t(k)].x - x));
	}
	{ // a Stowaway without its plate
		Lab g; g.calm = true; g.god(); g.at(30, 26);
		const int k = g.spawn_mob(M_STOWAWAY, g.p().x + 260, g.p().y);
		Unit &t = g.tanks[size_t(k)]; g.step(0.3);
		const double shut = g.hurt(t, 5, 0, K_SHELL); bool open = false; double most = 0;
		for (int i = 0; i < 900 && !open; i++) { g.step(1 / 60.0); if (g.minds[size_t(k)].plate >= 0) { open = true; most = g.hurt(t, 5, 0, K_SHELL); } }
		ok("a Stowaway is open after its throw", open && most > shut * 5, most);
		g.step(12); ok("and gets the plate back", g.minds[size_t(k)].plate < 0 || g.plates.size() == 1);
	}
	{ // Stormcaller
		Lab g; g.calm = true; g.god(); g.at(30, 26);
		const int k = g.spawn_mob(M_STORMCALLER, g.p().x + 400, g.p().y), a = g.spawn_mob(M_RAIDER, g.p().x + 330, g.p().y + 40);
		g.step(0.5); ok("a Stormcaller speeds up its neighbours", g.tanks[size_t(a)].bonus_k > 1.2, g.tanks[size_t(a)].bonus_k);
		g.step(1 / 60.0); g.hurt(g.tanks[size_t(k)], 1e5, 0, K_STRIKE); ok("they are stunned when it is destroyed", g.tanks[size_t(a)].stun_t > 2);
	}
	{ // boss smashes, stalls at a wall, kill gives cores
		Lab g; g.calm = true; g.god(); g.wave = 5; const int k = g.spawn_mob(M_JUGG, 40 * TILE, 26 * TILE);
		g.step(12); g.hurt(g.tanks[size_t(k)], 1e6, 0, K_STRIKE); ok("a boss gives cores", g.cores == 6 && g.count(EV_BOSS_DOWN) == 1, g.cores);
	}
}
static void gates() { // big machines find their way from every gate to every corner of the valley
	const double places[3][2] = { { 32.5, 27 }, { 54.5, 38 }, { 12, 12 } };
	for (int m : { M_BRUTE, M_CARRIER, M_JUGG, M_OVERSEER, M_GOLIATH }) {
		int bad = 0;
		for (const auto &to : places) for (int k = 0; k < 6; k++) {
			Lab g(-2, uint32_t(k + 1)); g.calm = true; g.god(); g.wave = 5; g.at(to[0], to[1]);
			const int i = g.spawn_mob(m, g.gates[size_t(k)].x, g.gates[size_t(k)].y);
			double t = 0, d = 1e9;
			for (; t < 90 && d > 480; t += 0.5) { g.step(0.5); g.at(to[0], to[1]); d = dist(g.tanks[size_t(i)].x, g.tanks[size_t(i)].y, g.p().x, g.p().y); g.minds[size_t(i)].far_t = 0; }
			if (d > 480) { bad++; std::printf("     %s from gate %d to %.0f, %.0f hangs at %.1f, %.1f\n", MACHINE_IDS[m], k, to[0], to[1], g.tanks[size_t(i)].x / TILE, g.tanks[size_t(i)].y / TILE); }
		}
		char name[64]; std::snprintf(name, sizeof name, "%s comes from every gate", MACHINE_IDS[m]); ok(name, bad == 0, bad);
	}
}
static void bridges() { // the owner found an undrivable bridge once: every bridge, both ways, with the widest and the narrowest tank
	struct B { const char *name; double x0, y0, x1, y1; };
	for (int cls : { 0, 2 }) for (const B &b : { B{ "west", 7.5, 17.5, 7.5, 25.5 }, B{ "north", 19, 14.5, 27, 14.5 }, B{ "east", 45.5, 31.5, 45.5, 39.5 }, B{ "railway", 14.5, 16, 22.5, 16 } }) for (int way = 0; way < 2; way++) {
		Lab g(-2, 5, 0, 1, cls); g.calm = true; g.god();
		g.at(way ? b.x1 : b.x0, way ? b.y1 : b.y0); g.step(0.2);
		const double tx = (way ? b.x0 : b.x1) * TILE, ty = (way ? b.y0 : b.y1) * TILE;
		const double a = std::atan2(ty - g.p().y, tx - g.p().x);
		double t = 0;
		for (; t < 9 && dist(g.p().x, g.p().y, tx, ty) > 60; t += 1 / 60.0) { g.input.mx = std::cos(a); g.input.my = std::sin(a); g.step(1 / 60.0); }
		char name[96]; std::snprintf(name, sizeof name, "%s crosses the %s bridge %s", CLASS_IDS[cls], b.name, way ? "back" : "over");
		ok(name, t < 9, t);
	}
}
static void drawing() {
	int none = 0, one = 0, two = 0, bad = 0, seen[RE_COUNT] = {};
	for (int i = 0; i < 1500; i++) {
		Lab g(-1, uint32_t(i * 77 + 1));
		(g.plan.empty() ? none : g.plan.size() == 1 ? one : two)++;
		for (size_t k = 0; k < g.plan.size(); k++) {
			const Plan &p = g.plan[k]; const RunEventDef &d = f.data.surv.event[p.which];
			seen[p.which]++;
			if (p.wave < 4 || p.wave < d.first || p.wave > d.last) bad++;
			for (int w = p.wave; w < p.wave + d.lasts; w++) bad += w % 5 == 0;
			if (k) { const Plan &q = g.plan[k - 1]; bad += p.wave - (q.wave + f.data.surv.event[q.which].lasts - 1) < 3; }
		}
	}
	ok("about one run in five has no event", none > 230 && none < 370, none / 15.0);
	ok("about half have one", one > 660 && one < 840, one / 15.0);
	ok("about a third have two", two > 350 && two < 550, two / 15.0);
	ok("never before wave 4, never on a boss wave, at least 3 waves apart", bad == 0, bad);
	bool all = true; for (int s : seen) all = all && s > 120;
	ok("all six come up", all);
	Lab g(-1, 3); g.run.deck = 1 << RE_FOG; bool only = true;
	for (int i = 0; i < 100; i++) { Lab h(-1, uint32_t(i)); Survival q(f.data); q.run.deck = 1 << RE_FOG; Config c; c.seed = uint32_t(i); q.start(c, map_json); for (const Plan &p : q.plan) only = only && p.which == RE_FOG; }
	ok("only what is left in the deck is drawn", only);
}
static void events() {
	const char *names[RE_COUNT] = { "thunderstorm", "plane crash", "tornado", "black fog", "sinkhole", "supply train" };
	for (int which = 0; which < RE_COUNT; which++) for (int seed = 1; seed <= 3; seed++) {
		Lab g(which, uint32_t(seed), 6); g.god(); g.wave = 5; g.rest_t = 0.01;
		g.at(seed == 1 ? 32.5 : seed == 2 ? 20 : 48, seed == 1 ? 26 : seed == 2 ? 24 : 24);
		int cut = 0, waves = 0, met = 0; double alarm = -1, go = -1, end = -1;
		const int enemy = f.data.surv.event[which].enemy;
		for (int i = 0; i < 60 * 330 && !(end >= 0 && g.time > end + 14); i++) {
			if (g.dialog.type != DLG_NONE) g.act(g.dialog.type == DLG_DRAFT ? ACT_SKIP : ACT_CLOSE, 0);
			g.p().hp = g.p().max_hp;
			g.update(1 / 60.0);
			if (i % 30 == 0) { cut = std::max(cut, g.cut_off()); met += g.alive(enemy); if (g.wave_t > 40 || which == RE_CRASH) for (int k : std::vector<int>(g.mobs)) if (g.tanks[size_t(k)].alive && g.time - g.minds[size_t(k)].look_t > 0 && g.rng.chance(0.08)) { g.tanks[size_t(k)].ghost = false; g.hurt(g.tanks[size_t(k)], 1e5, 0, K_STRIKE); } }
			for (const Event &e : g.events) {
				if (e.type == EV_RUN_ALARM && alarm < 0) alarm = g.time;
				if (e.type == EV_RUN_GO && go < 0) go = g.time;
				if (e.type == EV_RUN_END && end < 0) end = g.time;
				if (e.type == EV_WAVE_CLEAR) waves++;
			}
			g.events.clear();
			if (which == RE_CRASH && go >= 0 && g.ev < 0 && end < 0) end = g.time;
		}
		char name[128];
		std::snprintf(name, sizeof name, "%s %d: warning, start, end", names[which], seed);
		ok(name, alarm >= 0 && go - alarm >= 10 && go - alarm <= 20 && end > go, end - go);
		std::snprintf(name, sizeof name, "%s %d: nobody and nothing cut off", names[which], seed); ok(name, cut == 0, cut);
		std::snprintf(name, sizeof name, "%s %d: its own machine shows up", names[which], seed); ok(name, met > 0, met);
		bool prize = g.count(EV_LANDED) > 0;
		for (const Cache &c : g.caches) prize = prize || (c.on && c.kind == CA_PRIZE);
		std::snprintf(name, sizeof name, "%s %d: something is left", names[which], seed);
		ok(name, which == RE_TRAIN ? g.wagon_shop || g.bigger > 0 || g.train_gone : prize);
	}
	{ // full health survives everything that an event does by itself
		for (int which : { RE_STORM, RE_CRASH, RE_TORNADO, RE_SINKHOLE, RE_TRAIN }) {
			Lab g(-2, 2); g.calm = true; g.wave = 6; g.force_event(which);
			double low = 1;
			for (int i = 0; i < 60 * 26 && g.p().alive; i++) { // parks on the worst spot
				if (which == RE_CRASH && g.ev_t < 1 && g.ev_stage == ST_ALARM) { g.p().x = (g.ev_line[0].x + g.ev_line[1].x) / 2; g.p().y = (g.ev_line[0].y + g.ev_line[1].y) / 2; }
				if (which == RE_SINKHOLE && g.ev_stage == ST_ALARM && g.ev_t < 1) { g.p().x = g.ev_line[1].x; g.p().y = g.ev_line[1].y; }
				if (which == RE_TORNADO && g.ev_stage == ST_GOING && g.ev_t > 8 && low == 1) { g.p().x = g.tx; g.p().y = g.ty; }
				if (which == RE_STORM && !g.strikes.empty()) { g.p().x = g.strikes[0].x; g.p().y = g.strikes[0].y; }
				if (which == RE_TRAIN && g.ev_stage == ST_GOING && g.train_x < 1200) { g.p().x = 1300; g.p().y = g.track_y; }
				g.step(1 / 60.0); low = std::min(low, g.p().hp / g.p().max_hp);
				if (low < 1 && which != RE_TORNADO && which != RE_STORM) break;
			}
			char name[96]; std::snprintf(name, sizeof name, "%s hurts but does not kill from full health", names[which]);
			ok(name, g.p().alive && low < 1, low);
		}
	}
	{ // the new road
		Lab g(-2, 1); g.calm = true; g.god(); g.wave = 6; g.force_event(RE_CRASH); g.step(16);
		ok("the wreck lies there", !g.wreck_tiles.empty() && g.count(EV_WALL_GONE) >= 3, g.count(EV_WALL_GONE));
		ok("cargo to choose from", std::any_of(g.caches.begin(), g.caches.end(), [](const Cache &c) { return c.on && c.kind == CA_PRIZE; }));
	}
	{ // tunnel
		Lab g(-2, 1); g.calm = true; g.god(); g.wave = 8; g.force_event(RE_SINKHOLE); g.step(16);
		int open = 0; for (const Gate &q : g.gates) open += !q.closed;
		ok("one gate is closed", open == 5, open);
		g.at(11.5, 2.5); const double t = g.drive_to(9.5 * TILE, 2.5 * TILE, 4); (void)t; g.step(0.5);
		ok("the tunnel leads to the other corner", g.p().x > 50 * TILE && g.p().y > 38 * TILE, g.p().x / TILE);
		bool used = false; for (int i = 0; i < 200; i++) { const int q = g.pick_gate(); used = used || (q >= 0 && g.gates[size_t(q)].closed); }
		ok("no machine comes through the closed gate", !used);
	}
	{ // train: engine shot, lever pulled, or gone
		Lab g(-2, 1); g.calm = true; g.god(); g.wave = 6; g.at(30, 20); g.force_event(RE_TRAIN); g.step(20);
		ok("the engine drives", g.engine >= 0 && g.train_x > 600, g.train_x);
		g.hurt(g.tanks[size_t(g.engine)], 1e5, 0, K_STRIKE); g.step(4);
		ok("destroyed engine: wagons stay as walls and shop", g.train_stopped && !g.cars.empty() && g.wagon_shop, double(g.cars.size()));
		g.at((g.cars[0] % 1000 + 1), 17.6); g.act(ACT_SHOP, 0); const int half = g.price(4); g.scrap = 100; g.act(ACT_BUY, 4); ok("half price, once", g.dialog.wagon && half == f.data.surv.shop[2].second / 2 && g.price(4) == -1, half);
		Lab h(-2, 1); h.calm = true; h.god(); h.wave = 6; h.at(34.6, 14.3); h.force_event(RE_TRAIN); h.step(4.5); ok("the lever moves while you stand there", h.lever >= 1, h.lever); h.step(35); ok("points: the train stops there", h.train_stopped && h.wagon_shop, h.train_x / TILE);
		Lab n(-2, 1); n.calm = true; n.god(); n.wave = 6; n.at(30, 38); n.force_event(RE_TRAIN); n.step(65); ok("nobody stops it: the next wave is bigger", n.train_gone && n.bigger > 0.3, n.bigger);
	}
	{ // prototypes
		Lab g; g.calm = true; g.god(); g.at(30, 26); for (bool &b : g.proto) b = true; g.rod_ready = true; g.recalc(false);
		const int k = g.spawn_mob(M_CARRIER, g.p().x + 160, g.p().y); g.p().turret = 0; g.input.aiming = true; g.input.aim = 0; const double hp = g.tanks[size_t(k)].hp;
		ok("lightning rod", g.act(ACT_ROD, 0) && !g.act(ACT_ROD, 0)); g.step(0.8); ok("it hits", g.tanks[size_t(k)].hp < hp - 60, hp - g.tanks[size_t(k)].hp);
		const int s = g.spawn_mob(M_RAIDER, g.p().x, g.p().y + 110); g.use_ability(g.p()); ok("turbine throws machines back", g.tanks[size_t(s)].vy > 200 && g.tanks[size_t(s)].stun_t > 0.5, g.tanks[size_t(s)].vy);
	}
}
static void repeatable() {
	double a[2] = {};
	for (int k = 0; k < 2; k++) { Lab g(-1, 42); g.autopilot(f.data.skill_at(0.6)); for (int i = 0; i < 60 * 150; i++) { if (g.dialog.type != DLG_NONE) g.act(g.dialog.type == DLG_DRAFT ? ACT_CHOOSE : ACT_CLOSE, 0); g.update(1 / 60.0); } a[k] = g.p().x + g.p().y * 3 + g.kills * 1000 + g.scrap; }
	ok("same seed, same run", a[0] == a[1], a[0]);
}

int main(int argc, char **argv) {
	if (argc < 2 || !f.load(argv[1])) return 2;
	map_json = f.map("blackout");
	const std::string only = argc > 2 ? argv[2] : "";
	struct Part { const char *name; void (*go)(); };
	for (const Part &p : { Part{ "basics", basics }, Part{ "modules", modules }, Part{ "gear", gear }, Part{ "machines", machines }, Part{ "gates", gates }, Part{ "bridges", bridges }, Part{ "drawing", drawing }, Part{ "events", events }, Part{ "repeatable", repeatable } }) if (only.empty() || only == p.name) p.go();
	std::printf("%d checks passed, %d failed\n", passed, failed);
	return failed ? 1 : 0;
}
