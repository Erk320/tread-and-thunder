// The campaign, played by a bot in the player's tank.
//   mission_test <data folder> [runs=12] [only=<mission>] [skill=2] [diff=1] [log=1]
#include "common.hpp"
#include "mission.hpp"
#include <cstring>
#include <thread>
using namespace tt;
static Files f;
struct Out { bool won = false, bonus = false; int deaths = 0, kills = 0, step = 0, stuck = 0; double time = 0; std::vector<double> at; std::string err; };
struct Play : Mission { using Mission::Mission; using Mission::hurt; using Mission::use_ability; };

static Out play(const Json &plan, const Json &map, int cls, uint32_t seed, int level, int skill, bool log) {
	Play g(f.data);
	g.plan_ = plan;
	Config c; c.seed = seed; c.difficulty = level; c.player_class = cls;
	Out o; o.err = g.start(c, map);
	if (!o.err.empty()) return o;
	g.autopilot(f.data.skills[skill]);
	int step = -1; double x = 0, y = 0, still = 0;
	while (g.state != ENDED && g.time < 900) {
		g.update(1 / 60.0);
		if (log) for (const Event &e : g.events) if (e.type == EV_MISSION && int(e.a) == 1) std::printf("   lost a tank at %.0fs (%.1f,%.1f) step %d\n", g.time, g.me().x / 64, g.me().y / 64, g.step);
		g.events.clear();
		if (g.step != step) { step = g.step; o.at.push_back(g.time); if (log) std::printf("  %5.0fs step %d, %zu machines\n", g.time, step, g.mobs.size()); }
		const Unit &p = g.me();
		if (dist(p.x, p.y, x, y) > 60) { x = p.x; y = p.y; still = 0; } else if ((still += 1 / 60.0) > 30) { still = 0; o.stuck++; }
		if (!std::isfinite(p.x) || !std::isfinite(p.y)) { o.err = "lost its place"; break; }
		if (g.type == ST_DO) { // the lessons need hands
			Unit &q = g.tanks[0];
			if (g.what == DO_SHOOT) { q.fire_t = 0; q.stats.shots++; }
			if (g.what == DO_ABILITY && q.ability_t <= 0) g.use_ability(q);
			if (g.what == DO_THING) g.features.shot(12, 12, 30, 0), g.prog = 1;
		}
		if (log && g.time > 895) for (int i : g.mobs) std::printf("   left: %s %.1f,%.1f hp %.0f asleep %.0f must %d\n", MACHINE_IDS[g.machine(g.tanks[size_t(i)])], g.tanks[size_t(i)].x / 64, g.tanks[size_t(i)].y / 64, g.tanks[size_t(i)].hp, g.minds[size_t(i)].sleep, g.minds[size_t(i)].post2);
	}
	o.won = g.won; o.bonus = g.end.bonus; o.deaths = g.deaths; o.kills = g.kills; o.step = g.step; o.time = g.time;
	return o;
}
static int bad_rules = 0;
static void ok(const char *what, bool v) { if (!v) bad_rules++; std::printf("%s %s\n", v ? "ok  " : "FAIL", what); }
static void rules(const Json &all) {
	auto plan = [&](const char *id) { for (const Json &m : all["missions"].arr) if (m["id"].str == id) return m; return Json(); };
	auto begin = [&](Play &g, const char *id, int cls = 1) { g.plan_ = plan(id); Config c; c.seed = 9; c.player_class = cls; const std::string e = g.start(c, f.map(g.plan_["map"].str)); if (!e.empty()) std::printf("%s\n", e.c_str()); };
	auto run = [](Play &g, double s) { for (int i = 0; i < int(s * 60); i++) g.update(1 / 60.0); };
	// everything in the file can be driven to
	int lost = 0;
	for (const Json &m : all["missions"].arr) {
		Play g(f.data); begin(g, m["id"].str.c_str());
		FlowField h(false); h.build(g.world, m["start"][0].n() * TILE, m["start"][1].n() * TILE, {});
		auto see = [&](const char *what, double x, double y) { // a machine may stand against a wall, or be the wall itself
			bool can = h.reaches(g.world, x * TILE, y * TILE);
			if (what[0] == 'm' || what[0] == 'w' || what[0] == 'g') for (int k = 0; k < 8; k++) can = can || h.reaches(g.world, (x + std::cos(k * PI / 4) * 1.2) * TILE, (y + std::sin(k * PI / 4) * 1.2) * TILE);
			if (!can) { lost++; std::printf("     %s: %s at %.1f, %.1f cannot be reached\n", m["id"].str.c_str(), what, x, y); } };
		see("start", m["start"][0].n(), m["start"][1].n());
		for (const Json &c : m["crates"].arr) see("crate", c[0].n(), c[1].n());
		for (const Json &c : m["guards"].arr) see("gun", c[0].n(), c[1].n());
		for (const Json &s : m["steps"].arr) {
			if (s.has("at") && s["do"].str != "thing") see("place", s["at"][0].n(), s["at"][1].n());
			if (s.has("camp")) see("camp", s["camp"][0].n(), s["camp"][1].n());
			for (const Json &q : s["path"].arr) see("road", q[0].n(), q[1].n());
			for (const Json &q : s["spawn"].arr) see("machine", q[2].n(), q[3].n());
			for (const Json &q : s["waves"].arr) see("wave", q[3].n(), q[4].n());
			for (const Json &q : s["items"].arr) see("item", q[1].n(), q[2].n());
		}
	}
	ok("every place of every mission can be reached", lost == 0);
	{ Play g(f.data); begin(g, "falling_star", TITAN); run(g, 40); ok("the race goes on", g.state != ENDED); g.tanks[0].max_hp = g.tanks[0].hp = 1e7; run(g, 45); ok("too late = lost", g.state == ENDED && !g.won); }
	{ Play g(f.data); begin(g, "night_shift", SAPPER); g.tanks[0].x = 20 * TILE; g.tanks[0].y = 15 * TILE; run(g, 1); ok("the depot stands", g.post >= 0 && g.post_part() == 1); g.hurt(g.tanks[size_t(g.post)], 1e6, g.mobs.empty() ? -1 : g.mobs[0], K_SHELL); run(g, 0.2); ok("depot gone = lost", g.state == ENDED && !g.won); }
	{ Play g(f.data); begin(g, "dry_wells"); int n = 0; while (g.state != ENDED && n < 9) { g.tanks[0].spawn_prot = 0; g.hurt(g.tanks[0], 1e6, -1, K_BOOM); n++; run(g, 3.3); if (n == 1) ok("a new tank comes", g.me().alive); } ok("lost after the spare tanks", n == 4 && !g.won && g.deaths == 4); }
	{ Play g(f.data); begin(g, "dry_wells"); run(g, 1); Unit &a = g.tanks[size_t(g.mobs[0])]; const double x = a.x, y = a.y; ok("machines sleep until you come near", g.minds[size_t(a.id)].sleep > 0 && dist(a.x, a.y, x, y) < 1); g.hurt(a, 1, 0, K_SHELL); run(g, 1.5); ok("a hit wakes them all", g.minds[size_t(g.mobs[1])].sleep == 0);
		g.tanks[0].x = 5 * TILE; for (int k = 0; k < 600 && g.bonus_now == 0; k++) { if (k % 20 == 0) g.features.shot(11, 12, 40, 0); if (g.mobs.empty()) break; Unit &o = g.tanks[size_t(g.mobs[0])]; o.x = 12 * TILE; o.y = 14.7 * TILE; o.hp = std::min(o.hp, 5.0); g.update(1 / 60.0); } std::printf("     burned: %d\n", g.bonus_now); ok("burning oil counts for the bonus", g.bonus_now >= 1); }
	{ Play g(f.data); begin(g, "the_ford", GUARDIAN); run(g, 2); const int t = g.convoy[0]; g.tanks[size_t(t)].hp = 100; g.tanks[0].x = g.tanks[size_t(t)].x; g.tanks[0].y = g.tanks[size_t(t)].y + 60; run(g, 1); ok("you repair a truck next to you", g.tanks[size_t(t)].hp > 110); g.tanks[0].x = 36 * TILE; g.tanks[0].y = 22 * TILE; run(g, 1); const double x = g.tanks[size_t(t)].x; run(g, 1); ok("the trucks wait for you", std::fabs(g.tanks[size_t(t)].x - x) < 6); }
	{ Play g(f.data); begin(g, "the_machine"); ok("the last mission gives two more abilities", g.kits == 3); }
}
int main(int n, char **v) {
	if (n < 2 || !f.load(v[1])) return 2;
	int runs = 12, level = 1, skill = 2, log = 0, bad = 0; std::string only;
	for (int i = 2; i < n; i++) { if (!std::strncmp(v[i], "runs=", 5)) runs = std::atoi(v[i] + 5); if (!std::strncmp(v[i], "only=", 5)) only = v[i] + 5; if (!std::strncmp(v[i], "skill=", 6)) skill = std::atoi(v[i] + 6); if (!std::strncmp(v[i], "diff=", 5)) level = std::atoi(v[i] + 5); if (!std::strncmp(v[i], "log=", 4)) log = std::atoi(v[i] + 4); }
	const Json all = Json::parse(slurp(f.dir + "/missions.json"));
	if (all["missions"].size() != 9) { std::printf("FAIL missions.json\n"); return 1; }
	if (only.empty()) rules(all);
	for (const Json &m : all["missions"].arr) {
		if (!only.empty() && m["id"].str != only) continue;
		const Json map = f.map(m["map"].str);
		int cls = 1;
		for (int k = 0; k < CLASS_COUNT; k++) if (f.data.classes[k].id == m["tank"].str) cls = k;
		std::vector<Out> r; r.resize(size_t(runs));
		std::vector<std::thread> t;
		for (int w = 0; w < 12; w++) t.emplace_back([&, w] { for (int k = w; k < runs; k += 12) r[size_t(k)] = play(m, map, cls, uint32_t(100 + k * 17), level, skill, log && runs == 1); });
		for (std::thread &q : t) q.join();
		int won = 0, bonus = 0, deaths = 0, stuck = 0, steps[20] = {}; double time = 0, kills = 0;
		for (const Out &o : r) { if (!o.err.empty()) { std::printf("FAIL %s: %s\n", m["id"].str.c_str(), o.err.c_str()); bad++; break; } won += o.won; bonus += o.bonus; deaths += o.deaths; stuck += o.stuck; time += o.time; kills += o.kills; if (!o.won) steps[std::min(19, o.step)]++; }
		std::printf("%s %-13s won %2d/%d  bonus %2d  tanks lost %.1f  %4.0f s  %3.0f kills  still 30s: %d ", won ? "ok  " : "FAIL", m["id"].str.c_str(), won, runs, bonus, double(deaths) / runs, time / runs, kills / runs, stuck);
		for (int k = 0; k < 20; k++) if (steps[k]) std::printf(" lost in step %d: %d", k, steps[k]);
		std::printf("\n");
		bad += won == 0;
	}
	return bad + bad_rules ? 1 : 0;
}
