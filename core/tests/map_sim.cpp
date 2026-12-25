// Bot matches on every map of free for all and team deathmatch: do both sides win equally often, do bots use the things on the map, where do tanks die?
//   map_sim <data folder> <matches per map and mode> [map=id] [seed=1] [diff=2] [heat=folder]   heat writes one text file per map with the deaths per tile
#include "common.hpp"
#include <atomic>
#include <cstring>
#include <thread>
using namespace tt;
struct Cell2 { double n = 0, blue = 0, even = 0, time = 0, clock = 0, kills = 0, accidents = 0, event = 0, stuck = 0, uses[FX_COUNT] = {}, bots[FX_COUNT] = {}; std::vector<int> heat; };
int main(int argc, char **argv) {
	Files f;
	if (!f.load(argc > 1 ? argv[1] : "../game/data")) return 2;
	const int per = argc > 2 ? std::atoi(argv[2]) : 20;
	int first = 1, diff = 2; std::string only, heat;
	for (int i = 3; i < argc; i++) { if (!std::strncmp(argv[i], "map=", 4)) only = argv[i] + 4; if (!std::strncmp(argv[i], "seed=", 5)) first = std::atoi(argv[i] + 5); if (!std::strncmp(argv[i], "diff=", 5)) diff = std::atoi(argv[i] + 5); if (!std::strncmp(argv[i], "heat=", 5)) heat = argv[i] + 5; }
	std::vector<Json> maps; std::vector<std::string> ids;
	for (const char *id : FFA_MAPS) if (only.empty() || only == id) { maps.push_back(f.map(id)); ids.push_back(id); }
	const int n = int(maps.size());
	std::vector<std::vector<Cell2>> done(size_t(n * 2 * per), std::vector<Cell2>(1));
	std::atomic<int> next{ 0 };
	auto work = [&] {
		for (int j; (j = next++) < n * 2 * per;) {
			const int m = j % n, mode = j / n % 2, i = j / n / 2;
			const Json &map = maps[size_t(m)];
			Arena g(f.data);
			Config c;
			c.mode = mode; c.difficulty = diff; c.bots = mode == FFA ? 7 : 9; c.score_limit = mode == FFA ? 15 : 30; c.time_limit = 300; c.night = f.night(map); c.player_class = i % 3; c.seed = uint32_t(first * 7919 + i * 104729 + m * 31 + mode);
			g.start(c, map);
			g.state = PLAYING;
			Unit &p = g.tanks[0]; p.bot = true; p.player = false; g.player = -1;
			g.bots[0].init(g, 0, f.data.skills[size_t(diff)], f.data.personalities[size_t(i) % f.data.personalities.size()]);
			Cell2 &r = done[size_t(j)][0];
			r.heat.assign(size_t(g.world.w * g.world.h), 0);
			for (int s = 0; s < 60 * 310 && g.state != ENDED; s++) {
				g.update(1 / 60.0);
				for (const Event &e : g.events) if (int(e.type) == EV_KILL) { r.heat[size_t(g.world.index_at(e.x, e.y))]++; r.event += int(e.a) == K_EVENT; }
				g.events.clear();
				if (s % 60 == 0) for (const Unit &t : g.tanks) if (t.alive && !g.world.walkable(g.world.index_at(t.x, t.y)) && g.world.prop_at[size_t(g.world.index_at(t.x, t.y))] < 0) r.stuck++;
			}
			r.n = 1; r.time = g.time; r.clock = g.time_up; r.blue = g.score[0] > g.score[1]; r.even = g.score[0] == g.score[1];
			for (const Unit &t : g.tanks) { r.kills += t.stats.kills; r.accidents += t.stats.suicides; }
			for (const Features::Use &u : g.features.uses) { r.uses[u.kind]++; r.bots[u.kind] += u.by >= 0; }
		}
	};
	std::vector<std::thread> pool;
	for (unsigned i = 0; i < std::max(1u, std::thread::hardware_concurrency() * 5 / 8); i++) pool.emplace_back(work);
	for (std::thread &t : pool) t.join();
	std::printf("map         mode  matches  west wins  length  by clock  kills/min  accidents  by things  in walls   used per match\n");
	for (int m = 0; m < n; m++) {
		std::vector<int> all;
		for (int mode : { FFA, TDM }) {
			Cell2 s;
			for (int i = 0; i < per; i++) {
				const Cell2 &r = done[size_t((i * 2 + mode) * n + m)][0];
				s.n++; s.time += r.time; s.clock += r.clock; s.blue += r.blue; s.even += r.even; s.kills += r.kills; s.accidents += r.accidents; s.event += r.event; s.stuck += r.stuck;
				for (int k = 0; k < FX_COUNT; k++) { s.uses[k] += r.uses[k]; s.bots[k] += r.bots[k]; }
				all.resize(r.heat.size());
				for (size_t q = 0; q < all.size(); q++) all[q] += r.heat[q];
			}
			std::printf("%-11s %s   %4.0f      %4.0f%%     %4.0f     %3.0f%%      %5.1f      %4.2f       %4.2f      %4.2f    ", ids[size_t(m)].c_str(), mode ? "TDM" : "FFA", s.n, mode ? 100 - 100 * (s.blue + s.even * 0.5) / s.n : 0, s.time / s.n, 100 * s.clock / s.n, s.kills / s.time * 60, s.accidents / s.n, s.event / s.n, s.stuck / s.n);
			for (int k = 0; k < FX_COUNT; k++) if (s.uses[k] > 0) std::printf("%s %.1f (%.1f)  ", FEATURE_IDS[k], s.uses[k] / s.n, s.bots[k] / s.n);
			std::printf("\n");
		}
		if (heat.empty()) continue;
		std::ofstream o(heat + "/" + ids[size_t(m)] + ".txt");
		const int w = maps[size_t(m)]["w"].i();
		for (size_t q = 0; q < all.size(); q++) o << all[q] << (int(q) % w == w - 1 ? '\n' : ' ');
	}
}
