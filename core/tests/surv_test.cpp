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
	using Survival::roll_abilities;
	using Survival::ability_round;
	using Survival::bosses_of;
	using Survival::S;
	using Survival::build_wave;


	explicit Lab(int event = -2, uint32_t seed = 5, int wave = 0, int level = 1, int cls = 1) : Survival(f.data) {
		run.event = event; run.event_wave = wave;
		Config c; c.seed = seed; c.difficulty = level; c.player_class = cls;
		const std::string err = start(c, map_json);
		if (!err.empty()) { std::printf("%s\n", err.c_str()); std::exit(2); }
	}
	Unit &p() { return tanks[0]; }
	void step(double s) { for (int i = 0; i < int(s * 60 + 0.5); i++) { quiet(); update(1 / 60.0); } }
	bool calm = false;                       // no wave comes on its own
	void quiet() { if (calm && phase == PH_REST) rest_t = 30; if (dialog.type != DLG_NONE && calm) act(dialog.type == DLG_DRAFT || dialog.type == DLG_ABILITY ? ACT_SKIP : ACT_CLOSE, 0); }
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
		while (!g.plan.empty() && g.plan.back().wave >= f.data.surv.late_from) g.plan.pop_back(); // later ones: see bosses()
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
	for (int i = 0; i < 100; i++) { Lab h(-1, uint32_t(i)); Survival q(f.data); q.run.deck = 1 << RE_FOG; Config c; c.seed = uint32_t(i); q.start(c, map_json); for (const Plan &p : q.plan) only = only && (p.which == RE_FOG || p.wave >= 16); }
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

static void kits() {
	// when they come, and that three always fit
	Lab g; g.calm = true; g.god();
	std::string when; for (int w = 1; w <= 30; w++) if (g.ability_round(w) >= 0) when += std::to_string(w) + " ";
	ok("offers after waves 3 8 13 18 23 28", when == "3 8 13 18 23 28 ");
	ok("you start with the ability of your tank", g.kits == 1 && g.kit[0].a == A_BARRAGE);
	int wrong = 0;
	for (int r = 0; r < 8; r++) for (int k = 0; k < 200; k++) {
		const std::vector<int> c = g.roll_abilities(r);
		if (c.size() != 3 || c[0] == c[1] || c[1] == c[2] || c[0] == c[2]) wrong++;
		for (int a : c) if (a < UPGRADE && (a == A_BARRAGE || (r < 2 && g.S.abil[a].tier != 1) || (r > 1 && g.S.abil[a].tier < 2))) wrong++;
	}
	ok("three different cards, never one you have, better ones later", wrong == 0, wrong);
	auto offer = [&](std::vector<int> c) { g.dialog = Dialog(); g.dialog.type = DLG_ABILITY; g.dialog.choices = c; };
	offer({ A_SHOCK, A_BEAM, A_DASH }); g.act(ACT_LEARN, 0); ok("the second gets its own button", g.kits == 2 && g.kit[1].a == A_SHOCK && g.dialog.type == DLG_NONE);
	offer({ A_BEAM, A_WELL, A_DASH }); g.act(ACT_LEARN, 1); ok("the third too", g.kits == 3 && g.kit[2].a == A_WELL);
	offer({ A_BEAM, A_SALVO, A_DASH }); g.act(ACT_LEARN, 0 + 10); ok("then you replace one", g.kits == 3 && g.kit[1].a == A_BEAM && g.kit[0].a == A_BARRAGE && g.kit[2].a == A_WELL);
	offer({ UPGRADE + A_BEAM, A_SALVO, A_DASH }); g.act(ACT_LEARN, 0); ok("or improve one", g.kit[1].a == A_BEAM && g.kit[1].level == 2);
	const int before = g.scrap; offer({ A_BRAKE, A_SALVO, A_DASH }); g.act(ACT_SKIP, 0); ok("or keep them for scrap", g.scrap > before && g.kit[0].a == A_BARRAGE);
	// own cooldowns
	g.input.ability = true; g.input.extra = 2; g.step(0.1);
	ok("each has its own cooldown", g.p().ability_t > 6 && g.kit[1].t > 12 && g.kit[2].t == 0 && g.beam_t > 0);
	// every ability does what its text says
	for (int a = A_DASH; a < A_COUNT; a++) {
		Lab h; h.calm = true; h.god(); h.p().hp = 1e6;
		for (int k = 0; k < 4000; k++) { const Point q = h.random_open_point(); if (dist(q.x, q.y, h.depot_yard.x, h.depot_yard.y) > 400 && h.world.walk_line(q.x - 80, q.y, q.x + 480, q.y, 40)) { h.at(q.x / TILE, q.y / TILE); break; } }
		h.p().angle = h.p().turret = h.p().input.aim = 0; h.input.aim = 0; h.input.aiming = true; h.give_ability(a, 1);
		const int m = h.spawn_mob(M_RAIDER, h.p().x + 170, h.p().y); Unit &o = h.tanks[size_t(m)];
		o.max_hp = o.hp = 1e5; o.stun_t = 99; if (a == A_SMOKE) o.x -= 40; h.step(0.3);
		const double x0 = h.p().x, y0 = h.p().y, d0 = dist(o.x, o.y, x0, y0); h.p().hp = 5e6;
		h.input.extra = 2; h.input.mx = a == A_DASH ? 1 : 0; h.step(0.25);
		bool good = h.kit[1].t > 0;
		const double lost = [&] { h.step(1.2); return 1e5 - o.hp; }();
		switch (a) {
			case A_DASH: good = good && dist(h.p().x, h.p().y, x0, y0) > 60; break;
			case A_MINE: good = good && h.count(EV_MINE_DROP) == 1 && h.mines.size() == 2; break;
			case A_SHIELD_WAVE: good = good && h.p().shield > 20 && dist(o.x, o.y, x0, y0) > d0 + 5; break;
			case A_TURRET: good = good && h.count(EV_SENTRY) + h.count(EV_TURRET_UP) > 0; break;
			case A_SMOKE: good = good && h.screens.size() == 1 && o.slow_t > 0; break;
			case A_REPAIR: h.step(2); good = good && h.p().hp > 9e6; break;
			case A_OVERDRIVE: good = good && h.p().p_rapid > 3 && h.p().p_speed > 3; break;
			case A_WELL: h.step(2); good = good && 1e5 - o.hp > 20 && h.wells.empty(); break;
			case A_BRAKE: good = good && h.brake_t > 2; break;
			case A_IRONCLAD: { h.p().spawn_prot = 0; const double hp = h.p().hp; h.hurt(h.p(), 500, m, K_SHELL); good = good && h.p().hp == hp; break; }
			default: good = good && lost > 25;
		}
		ok(ABILITY_IDS[a], good, lost);
	}
	// time brake: the same shell needs longer
	Lab b; b.calm = true; b.god(); const int s = b.spawn_mob(M_RAIDER, b.p().x + 300, b.p().y); b.tanks[size_t(s)].stun_t = 99;
	b.bullets.push_back({ s, b.p().x + 900, b.p().y - 500, -100, 0, 5, 4, 5 }); b.step(1); const double free_way = b.p().x + 900 - b.bullets[0].x;
	b.bullets.clear(); b.brake_t = 3; b.bullets.push_back({ s, b.p().x + 900, b.p().y - 500, -100, 0, 5, 4, 5 }); b.step(1);
	ok("time brake slows their shells", b.p().x + 900 - b.bullets[0].x < free_way * 0.4, free_way);
}
static void bosses() {
	{
		Lab g; const int want[] = { M_JUGG, M_OVERSEER, M_WARDEN, M_GOLIATH, M_BASILISK };
		bool good = true;
		for (int k = 0; k < 10; k++) { const auto b = g.bosses_of((k + 1) * 5); good = good && b.size() == 1 && b[0].m == want[k % 5] && b[0].revenge == (k > 4); }
		ok("five bosses, and the same five again from wave 30", good && g.bosses_of(55).size() == 2 && g.bosses_of(12).empty());
		int bad = 0, late = 0;
		for (uint32_t s = 1; s < 400; s++) { Lab q(-1, s); int end = -9; for (const auto &p : q.plan) { const int l = q.S.event[p.which].lasts; for (int k = 0; k < l; k++) bad += (p.wave + k) % 5 == 0; bad += p.wave <= end; end = p.wave + l - 1; late += p.wave >= 16 && p.wave < 31; } }
		ok("later events: never on a boss wave, never two at once", bad == 0 && late > 400, late / 399.0);
	}
	for (int rev = 0; rev < 2; rev++) for (uint32_t seed = 1; seed < 4; seed++) { // Warden
		Lab g(-2, seed); g.calm = true; g.god();
		const int i = g.spawn_mob(M_WARDEN, 32 * TILE, 8 * TILE, false, rev); Unit &w = g.tanks[size_t(i)];
		g.step(0.2);
		const int n = g.parts_left();
		int off = 0; for (int k : g.mobs) if (g.machine(g.tanks[size_t(k)]) == M_GENERATOR && !g.flow_.reaches(g.world, g.tanks[size_t(k)].x, g.tanks[size_t(k)].y)) off++;
		const double little = g.hurt(w, 100, 0, K_SHELL);
		if (seed == 1) { ok(rev ? "returned Warden: four generators" : "Warden: three generators", n == 3 + rev && off == 0, n); ok("its armor is closed", little < 5, little); }
		else ok("generators in another run", n == 3 + rev && off == 0, n);
		for (int k : std::vector<int>(g.mobs)) if (g.machine(g.tanks[size_t(k)]) == M_GENERATOR) g.hurt(g.tanks[size_t(k)], 1e5, 0, K_SHELL);
		g.step(0.1);
		const double much = g.hurt(w, 100, 0, K_SHELL);
		if (seed == 1) ok("without them it is open and stalls", much > 90 && w.stun_t > 2, much);
		w.hp = w.max_hp * 0.45; g.step(5);
		if (seed == 1) ok("at half health it raises new ones, once", g.parts_left() == 2 + rev, g.parts_left());
		for (int k : std::vector<int>(g.mobs)) if (g.machine(g.tanks[size_t(k)]) == M_GENERATOR) g.hurt(g.tanks[size_t(k)], 1e5, 0, K_SHELL);
		g.step(9); if (seed == 1) ok("then stays open", g.parts_left() == 0 && !g.minds[size_t(i)].shut);
		g.hurt(w, 1e6, 0, K_SHELL); if (seed == 1) ok("and falls", !w.alive && g.bosses_down == 1);
	}
	for (int rev = 0; rev < 2; rev++) { // Basilisk
		Lab g; g.calm = true; g.god(); g.at(32, 21);
		const int i = g.spawn_mob(M_BASILISK, 32 * TILE, 14 * TILE, false, rev); Unit &b = g.tanks[size_t(i)];
		g.step(3);
		int up = 0; for (const Unit &o : g.tanks) up += o.alive && g.machine(o) == M_MIRROR;
		ok(rev ? "returned Basilisk: four mirrors" : "Basilisk: five mirrors", up == 5 - rev, up);
		ok("its armor is closed", g.hurt(b, 100, 0, K_SHELL) < 5);
		ok("mirrors cannot be shot", [&] { for (Unit &o : g.tanks) if (o.alive && g.machine(o) == M_MIRROR) return g.hurt(o, 1e6, 0, K_SHELL) == 0; return false; }());
		double open = -1;
		for (int t = 0; t < 60 * 90 && open < 0; t++) { // stand behind the closest mirror
			const Unit *m = nullptr; double md = 1e9;
			for (const Unit &o : g.tanks) if (o.alive && g.machine(o) == M_MIRROR) { const double d = dist(o.x, o.y, b.x, b.y); if (d < md && d > 150) { md = d; m = &o; } }
			if (m && t % 30 == 0) { const double a = std::atan2(m->y - b.y, m->x - b.x); const int n = g.world.nearest_walkable(g.world.index_at(m->x + std::cos(a) * 75, m->y + std::sin(a) * 75), 2); if (n >= 0) { g.p().x = n % g.world.w * TILE + 32; g.p().y = n / g.world.w * TILE + 32; } }
			g.step(1 / 60.0); if (g.count(EV_GAZE)) open = t / 60.0;
		}
		ok("a mirror throws the gaze back", open > 0 && !g.minds[size_t(i)].shut && b.stun_t > 1, open);
		ok("then it is open", g.hurt(b, 100, 0, K_SHELL) > 90);
		g.at(32, 38); g.step(14); ok("and closes again", g.count(EV_BOSS_ARMOR) >= 3);
		g.minds[size_t(i)].shut = false; g.hurt(b, 1e6, 0, K_SHELL); g.step(0.1); up = 0; for (const Unit &o : g.tanks) up += o.alive && g.machine(o) == M_MIRROR;
		ok("its mirrors go with it", !b.alive && up == 0);
	}
	{ // Juggernaut
		Lab g; g.calm = true; g.god(); g.at(32, 22); const int i = g.spawn_mob(M_JUGG, 32 * TILE, 18 * TILE, false, true); g.minds[size_t(i)].cd = 0;
		int most = 0; for (int t = 0; t < 60 * 30; t++) { g.p().hp = g.p().max_hp; g.step(1 / 60.0); most = std::max(most, g.minds[size_t(i)].combo); }
		ok("returned Juggernaut: three charges in a row", most == 2, most); ok("on burning ground", g.fires.size() > 0 || g.count(EV_CHARGE) > 3, double(g.fires.size()));
		g.kill_all(); g.step(6); ok("the fire goes out", g.fires.empty());
	}
	{ // Overseer
		Lab g; g.calm = true; g.god(); g.at(32, 22); const int i = g.spawn_mob(M_OVERSEER, 32 * TILE, 16 * TILE, false, true); Unit &o = g.tanks[size_t(i)];
		g.step(0.5); o.hp = o.max_hp * 0.6; g.step(0.2); ok("returned Overseer: three of them", g.alive(M_OVERSEER) == 3, g.alive(M_OVERSEER));
		const int score = g.kills; for (int k : std::vector<int>(g.mobs)) if (g.tanks[size_t(k)].fake) g.hurt(g.tanks[size_t(k)], 1e4, 0, K_SHELL);
		ok("mirages burst and count for nothing", g.alive(M_OVERSEER) == 1 && g.kills == score && g.bosses_down == 0);
		o.hp = o.max_hp * 0.3; g.step(0.2); ok("again at one third", g.alive(M_OVERSEER) == 3); g.hurt(o, 1e6, 0, K_SHELL); g.step(0.1); ok("with the real one all are gone", g.alive(M_OVERSEER) == 0 && g.bosses_down == 1, g.alive(M_OVERSEER));
	}
	{ // Goliath
		Lab g; g.calm = true; g.god(); g.at(32, 24); const int i = g.spawn_mob(M_GOLIATH, 32 * TILE, 12 * TILE, false, true); Unit &o = g.tanks[size_t(i)];
		o.angle = PI / 2; const double front = g.hurt(o, 100, 0, K_SHELL); o.hp = o.max_hp * 0.45; const double v = o.mods.speed; g.step(0.3); o.stun_t = 0; o.angle = PI / 2;
		ok("returned Goliath: throws off its armor and gets fast", front < 70 && o.loose && o.mods.speed > v * 1.5 && g.hurt(o, 100, 0, K_SHELL) > 90, front);
	}
	for (int k = 0; k < 10; k++) { // boss practice
		Lab g(-2, uint32_t(k + 3)); g.run.practice = k; Config c; c.seed = uint32_t(k + 3); g.start(c, map_json); g.god();
		const int kits = g.kits, w = g.wave; g.calm = false; g.step(26);
		int chief = -1; for (int m : g.mobs) if (g.tanks[size_t(m)].def->boss) chief = g.machine(g.tanks[size_t(m)]);
		ok("boss practice", w == k * 5 + 4 && g.wave == w + 1 && chief == g.S.bosses[k % 5] && kits == std::min(3, 1 + (w + 2) / 5) && g.dialog.type == DLG_NONE, kits);
		while (g.state != ENDED && g.time < 400) { g.kill_all(); g.update(1 / 60.0); } if (k == 0) ok("ends without cores", g.state == ENDED && g.result.cores == 0 && g.result.done);
	}
}
int main(int argc, char **argv) {
	if (argc < 2 || !f.load(argv[1])) return 2;
	map_json = f.map("blackout");
	const std::string only = argc > 2 ? argv[2] : "";
	struct Part { const char *name; void (*go)(); };
	for (const Part &p : { Part{ "basics", basics }, Part{ "modules", modules }, Part{ "gear", gear }, Part{ "machines", machines }, Part{ "gates", gates }, Part{ "bridges", bridges }, Part{ "drawing", drawing }, Part{ "events", events }, Part{ "repeatable", repeatable }, Part{ "kits", kits }, Part{ "bosses", bosses } }) if (only.empty() || only == p.name) p.go();
	std::printf("%d checks passed, %d failed\n", passed, failed);
	return failed ? 1 : 0;
}
