// Plays many Survival runs with a bot in the player's tank and prints how far it gets.
//   run_sim <data folder> <runs> [level=1] [skill=0.75] [class=mix|0|1|2] [each=1 (a row per event, next to none)] [only=0-5 (this event)] [show=1 (where something is stuck or cut off)] [waves=25 (stop there)] [seed=1] [bosses=1 (boss practice, one row per boss)]
// Watches the promises of docs/PLAN.md: no event on a boss wave, never two at once, every landmark can be reached, no enemy gets stuck.
#include "common.hpp"
#include <atomic>
#include <chrono>
#include <map>
#include <thread>
using namespace tt;

static bool show_stuck = false;
struct Row { std::string name; int event = -1; int practice = -1; };
struct Sum { double n = 0, wave = 0, time = 0, kills = 0, scrap = 0, bosses = 0, found = 0, modules = 0, events = 0, on_boss = 0, twice = 0, cut = 0, stuck = 0, moved = 0, hit = 0, prizes = 0, stopped = 0, worst = 0, many = 0, won = 0, fight = 0, opened = 0, learned = 0; double first[RE_COUNT] = {}; std::vector<int> waves; };
static double value(const Survival &g, int m) { // what a sensible player picks
	const ModuleDef &d = g.data.surv.modules[m];
	double v = 1 + d.rarity * 0.5;
	for (int k = 0; k < SY_COUNT; k++) { const auto &s = g.data.surv.synergy[k]; if ((s.first == m && g.lv(s.second)) || (s.second == m && g.lv(s.first))) v += 0.8; }
	return v;
}
static void learn(Survival &g) { // the best new card in place of the weakest ability, or an improvement
	int best = 0, slot = 0; double bv = -1;
	for (size_t k = 0; k < g.dialog.choices.size(); k++) { const int c = g.dialog.choices[k]; const double v = c >= UPGRADE ? 1.9 : g.data.surv.abil[c].tier; if (v > bv) { bv = v; best = int(k); } }
	for (int k = 1; k < g.kits; k++) if (g.data.surv.abil[g.kit[k].a].tier < g.data.surv.abil[g.kit[slot].a].tier) slot = k;
	if (g.kits >= Survival::KITS && bv < g.data.surv.abil[g.kit[slot].a].tier) g.act(ACT_SKIP, 0); else g.act(ACT_LEARN, best + slot * 10);
}
static Sum play(const Files &f, const Json &map, int event, int i, int seed, int level, double skill, int cls, int stop, int practice) {
	Survival g(f.data);
	Config c; c.seed = uint32_t(seed * 7919 + i * 104729 + 13); c.difficulty = level; c.player_class = cls < 0 ? i % 3 : cls;
	g.run.event = event; g.run.practice = practice;
	const std::string wrong = g.start(c, map);
	if (!wrong.empty()) { std::printf("%s\n", wrong.c_str()); std::exit(2); }
	g.autopilot(f.data.skill_at(skill)); g.record = true;
	Sum s; s.n = 1;
	double boss_from = 0;
	int was = -1, last_ver = g.world.version; double still[MAX_TANKS] = {}, foe[MAX_TANKS] = {}; Pt from[MAX_TANKS];
	for (int tick = 0; tick < 60 * 60 * 40 && g.state != ENDED && g.wave < stop; tick++) {
		if (g.dialog.type == DLG_DRAFT) {
			int best = 0; double bv = -1;
			for (size_t k = 0; k < g.dialog.choices.size(); k++) { const double v = value(g, g.dialog.choices[k]); if (v > bv) { bv = v; best = int(k); } }
			g.act(ACT_CHOOSE, best);
		} else if (g.dialog.type == DLG_ABILITY) learn(g);
		else if (g.dialog.type == DLG_SHOP) {
			if (g.me().hp < g.me().max_hp * 0.7) g.act(ACT_BUY, 0);
			g.act(ACT_BUY, 1);
			for (int k = 2; k < 8; k++) if (g.scrap > 160) g.act(ACT_BUY, k);
			if (g.dialog.type == DLG_SHOP) g.act(ACT_CLOSE, 0);
		} else if (g.dialog.type == DLG_EVAC) g.act(ACT_CLOSE, 0);
		if (tick % 60 == 0) {
			if ((g.near_depot() || g.near_wagon()) && g.phase == PH_REST && g.scrap > 130 && tick % 600 == 0) g.act(ACT_SHOP, 0);
			for (size_t k = 0; k < g.slots.size(); k++) {
				const Slot q = g.slots[k];
				if (q.n <= 0) continue;
				if (q.type == P_REPAIR ? g.me().hp < g.me().max_hp * 0.45 : g.intensity > 0.75) { g.act(ACT_SLOT, int(k)); break; }
			}
			if (g.rod_ready && g.intensity > 0.6) g.act(ACT_ROD, 0);
			// the promises
			if (g.ev >= 0 && g.ev_stage >= ST_GOING && g.phase == PH_WAVE && g.wave % 5 == 0) s.on_boss = 1;
			if (g.ev >= 0 && was >= 0 && g.ev != was) s.twice = 1;
			was = g.ev;
			if (g.world.version != last_ver || tick % 1800 == 0) {
				last_ver = g.world.version;
				FlowField h(false); h.build(g.world, g.depot_yard.x, g.depot_yard.y, {});
				auto check = [&](const char *what, double x, double y) { if (h.reaches(g.world, x, y)) return; s.cut++; if (show_stuck) std::printf("  cut off: run %d wave %d %s at %.1f %.1f, event %d stage %d, %.0f s\n", i, g.wave, what, x / TILE, y / TILE, g.ev, g.ev_stage, g.time); };
				for (const Landmark &q : g.pois) check("landmark", q.x, q.y);
				for (const Cell &q : g.cells) if (!q.taken) check("cell", q.x, q.y);
				for (const Cache &q : g.caches) if (q.on) check("cache", q.x, q.y);
			}
			for (int k : g.mobs) { // an enemy that stands still far away for half a minute, and is not wearing down a gun or a drone
				const Unit &t = g.tanks[size_t(k)];
				if (t.def->move.speed <= 0 || (g.machine(t) == M_MENDER && g.parts_left() > 0)) continue; // a Mender stays with a generator
				const int tg = g.minds[size_t(k)].tg; const double hp = tg > 0 && tg != g.player ? g.tanks[size_t(tg)].hp : 0;
				if (hp < foe[k]) still[k] = 0;
				foe[k] = hp;
				if (dist(t.x, t.y, from[k].x, from[k].y) > 50 || dist(t.x, t.y, g.me().x, g.me().y) < 760 || t.stun_t > 0) { from[k] = { t.x, t.y }; still[k] = 0; } else if (++still[k] == 30) { s.stuck++; if (show_stuck) std::printf("  stuck: run %d wave %d %s at %.1f %.1f, player %.1f %.1f, event %d, target %d (%.0f units, hp %.0f), waits %.0f s, wants to move %d\n", i, g.wave, MACHINE_IDS[g.machine(t)], t.x / TILE, t.y / TILE, g.me().x / TILE, g.me().y / TILE, g.ev, g.minds[size_t(k)].tg, g.minds[size_t(k)].tg >= 0 ? dist(t.x, t.y, g.tanks[size_t(g.minds[size_t(k)].tg)].x, g.tanks[size_t(g.minds[size_t(k)].tg)].y) : 0, g.minds[size_t(k)].tg >= 0 ? g.tanks[size_t(g.minds[size_t(k)].tg)].hp : 0, g.minds[size_t(k)].far_t, int(std::hypot(t.vx, t.vy))); }
			}
			s.many = std::max(s.many, double(g.mobs.size()));
		}
		g.update(1 / 60.0);
		for (const Event &e : g.events) {
			if (e.type == EV_RUN_GO) { s.events++; if (!s.first[int(e.a)]) s.first[int(e.a)] = g.wave; }
			if (e.type == EV_BOSS) boss_from = g.time;
			if (e.type == EV_BOSS_DOWN) { s.won++; s.fight += g.time - boss_from; }
			if (e.type == EV_BOSS_ARMOR && e.a == 0) s.opened++;
			if (e.type == EV_LEARNED) s.learned++;
			if (e.type == EV_RUN_PRIZE) s.prizes++;
			if (e.type == EV_RUN_END && int(e.a) == RE_TRAIN && e.b == 1) s.stopped++;
			if (e.type == EV_HURT && int(e.id) == 0 && int(e.c) == K_EVENT) s.hit += e.b;
		}
		g.events.clear();
	}
	s.wave = g.wave; s.waves.push_back(g.wave); s.time = g.time; s.kills = g.kills; s.scrap = g.scrap_earned; s.bosses = g.bosses_down; s.moved = g.regrouped;
	for (const Landmark &q : g.pois) s.found += q.on;
	for (int m = 0; m < MO_COUNT; m++) s.modules += g.lv(m);
	return s;
}
int main(int argc, char **argv) {
	Files f;
	if (argc < 3 || !f.load(argv[1])) return 2;
	const int runs = std::atoi(argv[2]);
	std::map<std::string, std::string> o;
	for (int i = 3; i < argc; i++) { const std::string s = argv[i]; const size_t e = s.find('='); if (e != std::string::npos) o[s.substr(0, e)] = s.substr(e + 1); }
	auto num = [&](const char *k, double d) { return o.count(k) ? std::atof(o[k].c_str()) : d; };
	std::vector<Row> rows = { { "no events", -2 }, { "drawn events", -1 } };
	if (o.count("only")) rows = { { std::string("only ") + RUN_EVENT_IDS[int(num("only", 0))], int(num("only", 0)) } };
	if (num("each", 0)) for (int k = 0; k < RE_COUNT; k++) rows.push_back({ std::string("only ") + RUN_EVENT_IDS[k], k });
	if (num("bosses", 0)) { rows.clear(); for (int k = 0; k < 10; k++) rows.push_back({ std::string(k > 4 ? "revenge " : "") + MACHINE_IDS[f.data.surv.bosses[k % 5]], -2, k }); }
	show_stuck = num("show", 0) > 0;
	const Json map = f.map("blackout");
	const int cls = !o.count("class") || o["class"] == "mix" ? -1 : std::atoi(o["class"].c_str());
	const auto t0 = std::chrono::steady_clock::now();
	std::vector<Sum> done(rows.size() * size_t(runs));
	std::atomic<size_t> next{ 0 };
	auto work = [&] { for (size_t j; (j = next++) < done.size();) done[j] = play(f, map, rows[j / size_t(runs)].event, int(j % size_t(runs)), int(num("seed", 1)), int(num("level", 1)), num("skill", 0.75), cls, int(num("waves", num("bosses", 0) ? 99 : 30)), rows[j / size_t(runs)].practice); };
	std::vector<std::thread> pool;
	for (unsigned i = 0, n = std::max(1u, std::thread::hardware_concurrency() * 3 / 4); i < n; i++) pool.emplace_back(work);
	for (std::thread &t : pool) t.join();
	for (size_t r = 0; r < rows.size(); r++) {
		Sum s; std::vector<int> w;
		for (int i = 0; i < runs; i++) {
			const Sum &q = done[r * size_t(runs) + size_t(i)];
			s.n += q.n; s.wave += q.wave; s.time += q.time; s.kills += q.kills; s.scrap += q.scrap; s.bosses += q.bosses; s.found += q.found; s.modules += q.modules; s.events += q.events; s.on_boss += q.on_boss; s.twice += q.twice; s.cut += q.cut; s.stuck += q.stuck; s.moved += q.moved; s.hit += q.hit; s.prizes += q.prizes; s.stopped += q.stopped; s.many = std::max(s.many, q.many);
			w.push_back(q.waves[0]);
		}
		double won = 0, fight = 0, opened = 0, learned = 0;
		for (int i = 0; i < runs; i++) { const Sum &q = done[r * size_t(runs) + size_t(i)]; won += q.won; fight += q.fight; opened += q.opened; learned += q.learned; }
		if (num("bosses", 0)) { std::printf("%-18s beaten %3.0f%% of %d, %3.0f s, armor opened %.1f times, stuck %.0f\n", rows[r].name.c_str(), 100 * won / runs, runs, fight / std::max(1.0, won), opened / runs, s.stuck); continue; }
		std::sort(w.begin(), w.end());
		std::printf("%-16s runs %3.0f  wave %5.2f (half reach %2d, best %2d)  %4.1f min  kills %4.0f  scrap %4.0f  landmarks %.1f  modules %4.1f  events %.2f prizes %.2f stopped trains %.2f  event damage %3.0f  most enemies %2.0f | on a boss wave %.0f  two at once %.0f  cut off %.0f  stuck %.0f  sent round %.1f\n",
			rows[r].name.c_str(), s.n, s.wave / s.n, w[w.size() / 2], w.back(), s.time / s.n / 60, s.kills / s.n, s.scrap / s.n, s.found / s.n, s.modules / s.n, s.events / s.n, s.prizes / s.n, s.stopped / s.n, s.hit / s.n, s.many, s.on_boss, s.twice, s.cut, s.stuck, s.moved / s.n);
	}
	std::printf("%.0f runs in %.1f s\n", double(done.size()), std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count());
}
