// Plays many Frontline matches and prints who wins, sides swapped every match.
//   front_sim <data folder> <matches> [options]
//   a=<tanks> b=<tanks>   line-up of a squad, for example a=mix b=scout,striker,titan,striker (mix = the game's own pick)
//   size=12 tickets=250 level=1 rule=zones|kills seed=1 roles=1 (numbers per role) table=1 (all rows of the table in docs/PLAN.md)
#include "common.hpp"
#include <atomic>
#include <chrono>
#include <map>
#include <thread>
using namespace tt;

struct Role { double n = 0, k = 0, d = 0, a = 0, dmg = 0, score = 0, alive = 0, in = 0, heal = 0, shield = 0; };
struct Sum { double n = 0, w = 0, draw = 0, margin = 0, time = 0, flips = 0; Role role[2][CLASS_COUNT]; };
template <class T> static void add(T &a, const T &b) { double *x = reinterpret_cast<double *>(&a); const double *y = reinterpret_cast<const double *>(&b); for (size_t i = 0; i < sizeof(T) / sizeof(double); i++) x[i] += y[i]; }
struct Row { std::string name; std::vector<int> a, b; int size = 12, tickets = 250, level = 1; bool kills = false; };

static std::vector<int> lineup(const Data &d, const std::string &s) {
	std::vector<int> v;
	if (s.empty() || s == "mix") return v;
	std::stringstream in(s);
	for (std::string id; std::getline(in, id, ',');) v.push_back(d.class_index(id));
	return v;
}
static Sum play(const Files &f, const Json &map, const Row &r, int i, int seed) {
	const int swap = i & 1;
	Frontline g(f.data);
	Config c;
	c.size = r.size; c.attract = true; c.fixed_classes = true; c.tickets = r.tickets; c.score_limit = 100; c.kills_rule = r.kills; c.difficulty = r.level; c.seed = uint32_t(seed * 7919 + (r.a == r.b ? i : i / 2) * 104729); // a pair with swapped sides uses the same seed
	g.start(c, map); g.record = false;
	for (int t = 0; t < g.count(); t++) {
		const std::vector<int> &l = g.tanks[t].team ^ swap ? r.b : r.a;
		if (l.empty()) continue;
		const std::vector<int> &m = g.squad_of(g.tanks[t]).members;
		g.set_class(g.tanks[t], l[size_t(g.tanks[t].squad * 4 + int(std::find(m.begin(), m.end(), t) - m.begin())) % l.size()]);
		g.tanks[t].hp = g.tanks[t].max_hp;
	}
	Sum s;
	for (int tick = 0; tick < 95000 && g.state != ENDED; tick++) {
		g.update(1 / 60.0);
		if (tick % 30 == 0) for (int t = 0; t < g.count(); t++) {
			const Unit &u = g.tanks[t];
			if (!u.alive) continue;
			Role &q = s.role[u.team ^ swap][u.cls_i];
			q.alive += 0.5;
			for (const Zone &z : g.zones) if (dist(u.x, u.y, z.x, z.y) < z.r) { q.in += 0.5; break; }
		}
	}
	const double mine = g.score[swap], theirs = g.score[1 - swap];
	s.n = 1; s.w = mine > theirs; s.draw = mine == theirs; s.margin = (mine - theirs) / (r.kills ? 100 : r.tickets); s.time = g.time; s.flips = g.flips;
	for (int t = 0; t < g.count(); t++) {
		const Unit &u = g.tanks[t];
		add(s.role[u.team ^ swap][u.cls_i], Role{ 1, double(u.stats.kills), double(u.stats.deaths), double(u.stats.assists), u.stats.damage, double(u.stats.score), 0, 0, u.stats.heal, u.stats.shielded });
	}
	return s;
}

int main(int argc, char **argv) {
	Files f;
	if (argc < 3) { std::printf("front_sim <data folder> <matches> [a=.. b=.. size=.. tickets=.. level=.. rule=.. seed=.. roles=1 table=1]\n"); return 2; }
	if (!f.load(argv[1])) return 2;
	const int matches = std::atoi(argv[2]);
	std::map<std::string, std::string> o;
	for (int i = 3; i < argc; i++) { const std::string s = argv[i]; const size_t e = s.find('='); if (e != std::string::npos) o[s.substr(0, e)] = s.substr(e + 1); }
	auto num = [&](const char *k, int d) { return o.count(k) ? std::atoi(o[k].c_str()) : d; };
	std::vector<Row> rows;
	auto row = [&](const std::string &name, const std::string &a, const std::string &b, int level) {
		Row r; r.name = name; r.a = lineup(f.data, a); r.b = lineup(f.data, b); r.level = level; r.size = num("size", 12); r.tickets = num("tickets", 250); r.kills = o["rule"] == "kills"; rows.push_back(r);
	};
	const std::string old = "scout,striker,titan,striker";
	if (num("table", 0)) {
		row("mix vs old line-up", "mix", old, 1); row("mix vs old line-up, Elite", "mix", old, 2);
		for (const char *c : CLASS_IDS) row(std::string("mix vs all ") + c, "mix", c, 1);
		row("mirror", "mix", "mix", 1);
	} else row((o.count("a") ? o["a"] : "mix") + " vs " + (o.count("b") ? o["b"] : "mix"), o["a"], o["b"], num("level", 1));
	const Json map = f.map("frontline");
	const auto t0 = std::chrono::steady_clock::now();
	std::vector<Sum> done(rows.size() * size_t(matches));
	std::atomic<size_t> next{ 0 };
	auto work = [&] { for (size_t j; (j = next++) < done.size();) done[j] = play(f, map, rows[j / size_t(matches)], int(j % size_t(matches)), num("seed", 1)); };
	std::vector<std::thread> pool;
	for (unsigned i = 0, n = std::max(1u, std::thread::hardware_concurrency() * 3 / 4); i < n; i++) pool.emplace_back(work);
	for (std::thread &t : pool) t.join();
	const double took = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
	for (size_t r = 0; r < rows.size(); r++) {
		Sum s; double blue = 0;
		for (int i = 0; i < matches; i++) { const Sum &q = done[r * size_t(matches) + size_t(i)]; add(s, q); blue += (i & 1) ? 1 - q.w - q.draw : q.w; }
		std::printf("%-28s matches %4.0f  A wins %3.0f%%  margin %+5.1f%%  length %4.1f min  captures %4.0f  blue side wins %3.0f%%\n", rows[r].name.c_str(), s.n, 100 * s.w / s.n, 100 * s.margin / s.n, s.time / s.n / 60, s.flips / s.n, 100 * blue / s.n);
		if (num("roles", 0)) for (int side = 0; side < 2; side++) for (int c = 0; c < CLASS_COUNT; c++) {
			const Role &q = s.role[side][c]; const double min = q.alive / 60;
			if (q.n) std::printf("    %s %-9s n%5.0f  K/D %.2f  per min: kills %.2f dmg %3.0f score %3.0f heal %3.0f shield %3.0f  in sector %3.0f%%  life %3.0fs\n", side ? "B" : "A", CLASS_IDS[c], q.n, q.k / std::max(1.0, q.d), q.k / min, q.dmg / min, q.score / min, q.heal / min, q.shield / min, 100 * q.in / q.alive, q.alive / (q.d + q.n));
		}
	}
	std::printf("%.0f matches in %.1f s = %.0f a minute\n", double(done.size()), took, double(done.size()) / took * 60);
}
