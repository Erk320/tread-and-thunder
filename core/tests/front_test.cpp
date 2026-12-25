// Checks of the Frontline rules. The first part is web-version/tests/rules.js: two or three tanks on open ground, everyone else parked.
//   front_test <data folder>
#include "common.hpp"
#include <array>
using namespace tt;

static int passed = 0, failed = 0;
static void ok(const char *name, bool v, double shown = NAN) {
	(v ? passed : failed)++;
	if (std::isnan(shown)) std::printf("%s %s\n", v ? "ok  " : "FAIL", name); else std::printf("%s %s  %.3f\n", v ? "ok  " : "FAIL", name, shown);
}
static Files f;
static Json map_json;

struct Lab : Frontline {
	using Frontline::Frontline;
	using Frontline::use_ability;
	using Frontline::fire;
	std::vector<char> used;
	explicit Lab(int size = 12) : Frontline(f.data) {
		Config c;
		c.size = size; c.tickets = 300; c.time_limit = 1500; c.fixed_classes = true; c.seed = 7;
		const std::string err = start(c, map_json);
		if (!err.empty()) { std::printf("%s\n", err.c_str()); std::exit(2); }
		while (state != PLAYING) update(1 / 60.0);
		for (Unit &t : tanks) { t.bot = false; t.player = false; t.input = Input(); t.alive = false; t.respawn_t = FOREVER; }
		player = -1; lobs.clear();
		used.assign(tanks.size(), 0);
	}
	Zone &town() { return zones[TOWN]; }
	int put(int team, int cls, double dx, double dy, double a = 0) {
		for (int i = 0; i < count(); i++) {
			Unit &t = tanks[i];
			if (used[size_t(i)] || t.team != team) continue;
			used[size_t(i)] = 1;
			set_class(t, cls);
			place(t, town().x + dx, town().y + dy, a, true);
			t.spawn_prot = 0; t.regen = 0; t.input.aim = a;
			return i;
		}
		return -1;
	}
	template <class F> void run(double s, F each) { for (int i = 0; i < int(s * 60 + 0.5); i++) { each(); update(1 / 60.0); } }
	void run(double s) { run(s, [] {}); }
	void ability(int i) { tanks[i].ability_t = 0; use_ability(tanks[i]); }
	bool sees(int a, int b) const { return can_see(tanks[a], tanks[b], dist(tanks[a].x, tanks[a].y, tanks[b].x, tanks[b].y)); }
};

static double capture(int owner, const std::vector<std::array<int, 3>> &who) {
	Lab g;
	Zone &c = g.town();
	c.owner = owner; c.prog = owner == 0 ? 1 : owner == 1 ? -1 : 0;
	int i = 0;
	for (const auto &w : who) g.put(w[0], w[1], w[2], -90 + 5 * i++);
	const double p = c.prog;
	g.run(1.5);
	return std::fabs(g.town().prog - p);
}

static void roles() {
	{
		Lab g;
		const int a = g.put(0, GUARDIAN, -60, -90), o = g.put(0, TITAN, 60, -90);
		Unit &A = g.tanks[a], &O = g.tanks[o];
		O.hp = 50; g.run(4); ok("Guardian repairs an ally", O.hp > 95 && O.hp < 112, O.hp);
		A.hp = 40; O.hp = O.max_hp; A.last_damage_t = g.time; g.run(1); ok("Guardian does not repair itself", A.hp < 41, A.hp);
		O.hp = 50; g.run(1, [&] { O.last_damage_t = g.time; }); ok("repairs run at half speed under fire", O.hp - 50 < 8 && O.hp - 50 > 5, O.hp - 50);
		const int b = g.put(0, GUARDIAN, 0, -150);
		O.hp = 50; O.last_damage_t = g.time - 1.7; g.tanks[b].heal_target = o; g.tanks[b].heal_check = 0; A.heal_target = o;
		g.run(1, [&] { g.town().owner = -1; g.town().prog = 0; }); ok("two beams do not stack", O.hp - 50 < 16.5 && O.hp - 50 > 13, O.hp - 50);
		g.ability(a); ok("Shield wave covers allies", O.shield > 20, O.shield);
		const int e = g.put(1, STRIKER, 60, 60); const double hp = O.hp;
		g.hurt(O, 20, e, K_SHELL); ok("shield absorbs the hit", O.hp == hp && A.stats.shielded >= 14, A.stats.shielded);
	}
	{
		Lab g;
		const int t = g.put(0, TITAN, 0, -90), front = g.put(1, STRIKER, 150, -90, PI), back = g.put(1, STRIKER, -150, -90);
		auto hit = [&](int s, int kind) { Unit &T = g.tanks[t]; T.hp = 150; T.shield = 0; T.mark_t = 0; g.hurt(T, 40, s, kind); return 150 - T.hp; };
		ok("Titan front armor", std::fabs(hit(front, K_SHELL) - 22) < 0.1); ok("less armor from behind", std::fabs(hit(back, K_SHELL) - 32) < 0.1); ok("Lance ignores front armor", std::fabs(hit(front, K_RAIL) - 40) < 0.1);
	}
	{
		Lab g;
		const int s = g.put(0, SCOUT, -100, -90), e = g.put(1, STRIKER, 100, -90);
		Unit &E = g.tanks[e];
		g.run(0.5); ok("Scout marks what it sees", E.mark_t > 0 && E.mark_by == s);
		const double h = E.hp; g.hurt(E, 10, s, K_SHELL); ok("mark gives the Scout itself nothing", std::fabs(h - E.hp - 10) < 0.1);
		const double h2 = E.hp; g.hurt(E, 10, g.put(0, STRIKER, -200, -90), K_SHELL); ok("marked tanks take more from others", std::fabs(h2 - E.hp - 11.5) < 0.1, h2 - E.hp);
	}
	{
		const double a = capture(0, { { 1, TITAN, 100 } }), b = capture(0, { { 1, STRIKER, 100 } });
		ok("Striker captures faster", b > a * 1.05, b / a);
		const double s2 = capture(0, { { 1, TITAN, 100 }, { 1, TITAN, 60 }, { 0, SAPPER, -100 } }), s3 = capture(0, { { 1, TITAN, 100 }, { 1, TITAN, 60 }, { 0, TITAN, -100 } });
		ok("Sapper slows a capture", s2 < s3 * 0.7, s2 / s3);
	}
	{
		Lab g;
		const int s = g.put(0, SAPPER, -60, -90);
		auto turrets = [&] { int n = 0; for (const Unit &t : g.tanks) n += t.turret_of >= 0 && t.alive; return n; };
		g.ability(s); ok("Sapper builds a turret", turrets() == 1); g.ability(s); g.run(0.1); ok("only one turret at a time", turrets() == 1);
		bool listed = false; for (int i : g.standings()) listed = listed || g.tanks[i].turret_of >= 0; ok("turret not on the scoreboard", !listed);
		const int e = g.put(1, STRIKER, 160, -90); g.tanks[e].hp = 12;
		g.run(3); ok("turret kill counts for the Sapper", !g.tanks[e].alive && g.tanks[s].stats.kills == 1);
		const int q = g.put(1, STRIKER, 900, -90), t0 = g.tickets[0], d0 = g.tanks[s].stats.deaths;
		g.hurt(g.tanks[s + g.count()], 999, q, K_SHELL); ok("losing a turret costs no ticket or death", g.tickets[0] == t0 && g.tanks[s].stats.deaths == d0 && g.tanks[q].stats.score >= 40, g.tanks[q].stats.score);
		g.ability(s); ok("a new turret can be built", turrets() == 1); g.run(46); ok("a turret disappears after its time", turrets() == 0); ok("24 tanks on the scoreboard", g.standings().size() == 24);
	}
	{
		Lab g;
		const int l = g.put(0, LONGBOW, -110, -90), e = g.put(1, TITAN, 60, -90, PI), e2 = g.put(1, STRIKER, 125, -90, PI);
		g.ability(l); g.run(0.3); ok("Lance waits while charging", g.tanks[e].hp == 150); g.run(0.5); ok("Lance pierces two tanks", g.tanks[e].hp < 90 && g.tanks[e2].hp < 60, g.tanks[e2].hp);
	}
	{
		Lab g;
		const int h = g.put(0, HOWITZER, -420, -90), e = g.put(1, TITAN, 0, -90, PI);
		Unit &H = g.tanks[h], &E = g.tanks[e];
		H.has_lob_aim = true; H.lob_x = E.x; H.lob_y = E.y; g.fire(H); const double y = E.hp;
		g.run(0.4); ok("shell is in the air", g.lobs.size() == 1 && E.hp == y); g.run(1.2); ok("shell lands and slows", E.hp < y && E.slow_t > 0 && H.stats.damage > 0, y - E.hp);
		const int v = g.put(0, STRIKER, -200, -90); ok("sees across open ground", g.sees(v, e));
		H.has_smoke_aim = true; H.smoke_x = g.town().x - 100; H.smoke_y = g.town().y - 90; g.ability(h); g.run(1.6); ok("smoke blocks sight", g.smokes.size() == 1 && !g.sees(v, e)); g.run(8.5); ok("smoke clears", g.smokes.empty() && g.sees(v, e));
	}
	for (int size : { 8, 12 }) {
		Frontline g(f.data); Config c; c.size = size; c.player_class = LONGBOW; g.start(c, map_json);
		bool all = true; int n = 0;
		for (const auto &side : g.squads) for (const Squad &s : side) { bool has = false; for (int m : s.members) { has = has || g.tanks[m].cls_i == GUARDIAN; n++; } all = all && has; }
		ok(size == 8 ? "8v8: every squad has a Guardian" : "12v12: every squad has a Guardian", all && n == size * 2);
	}
}

// things around the player that the web version had no checks for
static void player_side() {
	Frontline g(f.data); Config c; c.size = 8; c.player_class = TITAN; c.seed = 3; c.time_limit = 1500; g.start(c, map_json);
	while (g.state != PLAYING) g.update(1 / 60.0);
	Unit &p = g.tanks[g.player];
	ok("the player starts in the west with the blue side", p.team == 0 && p.x < g.world.w * TILE * 0.3);
	g.order_squad(3); ok("an order sends the squad", g.squad_of(p).zone == 3 && g.squad_of(p).order == 3);
	for (int i = 0; i < 60 * 8; i++) g.update(1 / 60.0);
	ok("the squad keeps the order", g.squad_of(p).zone == 3); g.order_squad(3); ok("the same order again sets it free", g.squad_of(p).order == -1);
	p.spawn_prot = 0; g.hurt(p, 9999, 1, K_SHELL); ok("losing the tank opens the deploy screen", !p.alive && g.deploy.open && g.deploy.cls == TITAN);
	for (int i = 0; i < 60 * 5; i++) g.update(1 / 60.0);
	ok("nobody comes back without choosing", !p.alive);
	int z = -1; for (const Zone &q : g.zones) if (g.can_deploy(q, 0)) z = q.i;
	g.choose_deploy(z, HOWITZER, true); g.update(1 / 60.0);
	ok("deploys in the chosen tank", p.alive && p.cls_i == HOWITZER && p.max_hp == 90);
	ok("deploys at the chosen sector", z < 0 || dist(p.x, p.y, g.zones[size_t(z)].x, g.zones[size_t(z)].y) < 330);
	p.spawn_prot = 0; g.hurt(p, 9999, 1, K_SHELL); for (int i = 0; i < 60 * 13; i++) g.update(1 / 60.0);
	ok("comes back alone after 12 seconds", p.alive);
}

static void whole_matches() {
	for (int size : { 8, 12 }) for (int kills_rule = 0; kills_rule < 2; kills_rule++) {
		Frontline g(f.data); Config c; c.size = size; c.attract = true; c.kills_rule = kills_rule; c.tickets = 250; c.score_limit = 100; c.seed = uint32_t(size + kills_rule);
		g.start(c, map_json); g.record = false;
		int n = 0; double worst = 0;
		std::vector<double> still(size_t(size) * 2, 0); std::vector<Point> last(size_t(size) * 2);
		for (; n < 60 * 60 * 25 && g.state != ENDED; n++) {
			g.update(1 / 60.0);
			for (int i = 0; i < size * 2; i++) { // a bot that wants to drive but does not get anywhere
				const Unit &t = g.tanks[i];
				if (!t.alive || std::hypot(t.input.mx, t.input.my) < 0.45 || dist(t.x, t.y, last[size_t(i)].x, last[size_t(i)].y) > 40) { last[size_t(i)] = { t.x, t.y }; still[size_t(i)] = 0; }
				else worst = std::max(worst, still[size_t(i)] += 1 / 60.0);
			}
		}
		int used = 0; for (int i = 0; i < size * 2; i++) used |= 1 << g.tanks[i].cls_i;
		std::printf("     %dv%d %s: %.1f min, %d:%d, sectors changed hands %d times, longest stuck %.1f s\n", size, size, kills_rule ? "kills" : "sectors", g.time / 60, g.score[0], g.score[1], g.flips, worst);
		ok("a whole match ends by itself", g.state == ENDED && n > 60 * 60); ok("nobody stays stuck", worst < 6, worst);
	}
	// same seed, same match
	double sum[2];
	for (double &s : sum) { Frontline g(f.data); Config c; c.size = 12; c.attract = true; c.seed = 99; g.start(c, map_json); for (int i = 0; i < 60 * 60; i++) g.update(1 / 60.0); s = 0; for (const Unit &t : g.tanks) s += t.x * 3 + t.y + t.hp; }
	ok("same seed, same match", sum[0] == sum[1]);
}

int main(int argc, char **argv) {
	if (!f.load(argc > 1 ? argv[1] : "../../game/data")) return 2;
	map_json = f.map("frontline");
	roles();
	player_side();
	whole_matches();
	std::printf("%d checks passed, %d failed\n", passed, failed);
	return failed ? 1 : 0;
}
