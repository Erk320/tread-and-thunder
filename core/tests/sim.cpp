// Plays many bot-only matches at once and prints averages, to compare with the web version and to check balance.
//   sim <data folder> <matches per line> [first seed]
// Tank 0 is always a Veteran Striker with the "tactician" character; everybody else has the difficulty of the line.
#include "common.hpp"
#include <atomic>
#include <thread>
using namespace tt;

struct Sum { double n = 0, time = 0, by_time = 0, kills = 0, k0 = 0, d0 = 0, win = 0, shots = 0, hits = 0, suicides = 0, dmg = 0, ck[3] = {}, cd[3] = {}; };
static void add(Sum &a, const Sum &b) { double *x = &a.n; const double *y = &b.n; for (size_t i = 0; i < sizeof(Sum) / sizeof(double); i++) x[i] += y[i]; }

int main(int argc, char **argv) {
	Files f;
	if (!f.load(argc > 1 ? argv[1] : "../game/data")) return 2;
	const int per = argc > 2 ? std::atoi(argv[2]) : 40, first = argc > 3 ? std::atoi(argv[3]) : 1;
	struct Job { int map, mode, diff; Sum sum; };
	std::vector<Job> jobs;
	for (int mode : { FFA, TDM }) for (int diff = 0; diff < 4; diff++) for (int m = 0; m < 4; m++) jobs.push_back({ m, mode, diff, Sum() });
	std::vector<Json> maps;
	for (const char *id : FFA_MAPS) maps.push_back(f.map(id));
	std::atomic<size_t> next{ 0 };
	auto work = [&] {
		for (size_t j; (j = next++) < jobs.size();) {
			Job &job = jobs[j];
			for (int i = 0; i < per; i++) {
				Battle g(f.data);
				Config c;
				c.mode = job.mode; c.difficulty = job.diff; c.bots = 7; c.score_limit = job.mode == FFA ? 15 : 30; c.time_limit = 300; c.night = f.night(maps[size_t(job.map)]); c.seed = uint32_t(first * 7919 + i * 104729 + int(j) * 31);
				g.start(c, maps[size_t(job.map)]);
				g.record = false; g.state = PLAYING;
				Unit &p = g.tanks[0]; p.bot = true; p.player = false; g.bots[0].init(g, 0, f.data.skills[1], f.data.personalities[1]);
				for (int s = 0; s < 60 * 310 && g.state != ENDED; s++) g.update(1 / 60.0);
				Sum r;
				r.n = 1; r.time = g.time; r.by_time = g.time_up; r.k0 = p.stats.kills; r.d0 = p.stats.deaths;
				r.win = job.mode == FFA ? g.standings()[0] == 0 : g.score[0] > g.score[1];
				for (const Unit &t : g.tanks) { r.kills += t.stats.kills; r.shots += t.stats.shots; r.hits += t.stats.hits; r.suicides += t.stats.suicides; r.dmg += t.stats.damage; if (t.id) { r.ck[t.cls_i] += t.stats.kills; r.cd[t.cls_i] += t.stats.deaths; } }
				add(job.sum, r);
			}
		}
	};
	std::vector<std::thread> pool;
	const unsigned cores = std::max(1u, std::thread::hardware_concurrency() / 2);
	for (unsigned i = 0; i < cores; i++) pool.emplace_back(work);
	for (std::thread &t : pool) t.join();
	std::printf("mode difficulty  matches  length  by clock  kills/min  accuracy  dmg/min  accidents  tank 0: wins  K/D   K/D scout striker titan\n");
	for (int mode : { FFA, TDM }) for (int diff = 0; diff < 4; diff++) {
		Sum s;
		for (const Job &j : jobs) if (j.mode == mode && j.diff == diff) add(s, j.sum);
		const double min = s.time / 60;
		std::printf("%s  %d           %5.0f    %5.0f    %4.0f%%     %6.1f     %4.1f%%    %6.0f     %5.2f           %4.0f%%  %4.2f       %4.2f  %4.2f  %4.2f\n", mode == FFA ? "FFA" : "TDM", diff, s.n, s.time / s.n, 100 * s.by_time / s.n, s.kills / min, 100 * s.hits / s.shots, s.dmg / min, s.suicides / s.n, 100 * s.win / s.n, s.k0 / std::max(1.0, s.d0),
				s.ck[0] / s.cd[0], s.ck[1] / s.cd[1], s.ck[2] / s.cd[2]);
	}
}
