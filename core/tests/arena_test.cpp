// Checks the maps of free for all and team deathmatch and the things on them that can be used.
//   arena_test <data folder>
// For every map: nobody is ever cut off, whatever is switched on; everything warns first; nothing kills from full health; everything can be used again.
#include "common.hpp"
#include <functional>
using namespace tt;
static int bad = 0, good = 0;
static void check(bool ok, const std::string &what) { if (ok) good++; else { bad++; std::printf("  WRONG: %s\n", what.c_str()); } }
constexpr double DT = 1 / 60.0;

struct Yard : Arena { // a quiet match with tanks that do nothing
	using Arena::Arena;
	void begin(const Json &map, int mode, bool night) {
		Config c; c.mode = mode; c.bots = 7; c.seed = 5; c.night = night; c.time_limit = 1e6; c.score_limit = 1 << 28;
		check(start(c, map).empty(), "map starts");
		state = PLAYING;
		for (Unit &t : tanks) { t.bot = t.player = false; }
		player = -1;
	}
	void run(double seconds, const std::function<void()> &each = {}) { for (int i = 0; i < int(seconds / DT); i++) { for (Unit &t : tanks) t.spawn_prot = 0; update(DT); if (each) each(); } }
	void put(int id, double x, double y) { Unit &t = tanks[size_t(id)]; t.alive = true; t.x = x; t.y = y; t.vx = t.vy = 0; t.hp = t.max_hp; t.slide_t = 0; t.input = Input(); t.input.aim = 0; }
	void away() { for (Unit &t : tanks) { t.alive = false; t.respawn_t = 1e9; } }
};
static std::vector<char> flood(const World &w, int from) {
	std::vector<char> seen(w.tiles.size(), 0);
	std::vector<int> open = { from };
	seen[size_t(from)] = 1;
	while (!open.empty()) {
		const int c = open.back(); open.pop_back();
		for (int d : { 1, -1, w.w, -w.w }) if (!seen[size_t(c + d)] && w.walkable(c + d)) { seen[size_t(c + d)] = 1; open.push_back(c + d); }
		if (w.tele_to[size_t(c)] >= 0 && !seen[size_t(w.tele_to[size_t(c)])]) { seen[size_t(w.tele_to[size_t(c)])] = 1; open.push_back(w.tele_to[size_t(c)]); }
	}
	return seen;
}

int main(int argc, char **argv) {
	Files f;
	if (!f.load(argc > 1 ? argv[1] : "../game/data")) return 2;
	for (const char *id : FFA_MAPS) {
		const Json map = f.map(id);
		const bool night = f.night(map);
		const std::string name = id;
		std::printf("%s\n", id);
		Yard g(f.data);
		g.begin(map, FFA, night);
		g.away();
		Features &F = g.features;
		// ---------- every combination of what can be switched: all places stay connected ----------
		std::vector<int> movable;
		for (const Feature &q : F.list) if (q.kind == FX_LEDGE || q.kind == FX_ICE || q.kind == FX_LAVA || q.kind == FX_SLUICE || q.kind == FX_CRANE) movable.push_back(q.id);
		const World clean = g.world;
		auto paint = [](World &w, const Box &b, uint8_t t) { for (int y = b.y; y < b.y + b.h; y++) for (int x = b.x; x < b.x + b.w; x++) w.tiles[size_t(y * w.w + x)] = t; };
		int cut = 0, where = -1, combo = 0;
		for (int bits = 0; bits < 1 << movable.size(); bits++) {
			World w = clean;
			for (size_t k = 0; k < movable.size(); k++) {
				const Feature &q = F.list[size_t(movable[k])];
				const int on = bits >> k & 1;
				if (q.kind == FX_LEDGE && on) paint(w, q.zones[0], BRICK);
				if (q.kind == FX_ICE && on) paint(w, q.zones[0], WATER);
				if (q.kind == FX_LAVA || q.kind == FX_SLUICE) { paint(w, q.zones[size_t(1 - on)], FLOOR); paint(w, q.zones[size_t(on)], q.kind == FX_LAVA ? LAVA : WATER); }
				if (q.kind == FX_CRANE) { paint(w, q.zones[size_t(1 - on)], FLOOR); paint(w, q.zones[size_t(on)], OBJECT); }
			}
			const std::vector<char> seen = flood(w, w.index_at(g.team_spawns(2)[0].x, g.team_spawns(2)[0].y));
			for (int i = 0; i < w.w * w.h; i++) if (w.walkable(i) && !seen[size_t(i)]) { cut++; where = i; combo = bits; }
		}
		check(cut == 0, name + ": " + std::to_string(cut) + " tiles cut off, for example " + std::to_string(where % clean.w) + "," + std::to_string(where / clean.w) + " in combination " + std::to_string(combo));
		for (int s = 0; s < 3; s++) for (const Point &p : g.team_spawns(s)) check(clean.walkable(clean.index_at(p.x, p.y)) && clean.tiles[size_t(clean.index_at(p.x, p.y))] == FLOOR, name + ": a start stands on something");
		for (const Spot &p : g.spots) check(clean.walkable(clean.index_at(p.x, p.y)), name + ": a power-up lies in something");
		// ---------- no dead ends for bots, and no place that sees everything ----------
		int most = 0, at = 0, walk = 0, dead = 0, dead_at = 0;
		for (int i = 0; i < clean.w * clean.h; i++) walk += clean.walkable(i);
		for (int i = 0; i < clean.w * clean.h; i++) {
			if (!clean.walkable(i)) continue;
			int n = 0, ways = 0;
			const double x = (i % clean.w + 0.5) * TILE, y = (i / clean.w + 0.5) * TILE;
			for (int j = 0; j < clean.w * clean.h; j++) if (clean.walkable(j)) { const double X = (j % clean.w + 0.5) * TILE, Y = (j / clean.w + 0.5) * TILE; if (dist(x, y, X, Y) < 1150 && clean.los(x, y, X, Y)) n++; }
			if (n > most) { most = n; at = i; }
			for (int d : { 1, -1, clean.w, -clean.w }) ways += clean.walkable(i + d);
			if (ways < 2) { dead++; dead_at = i; }
		}
		std::printf("  walkable %d, the best place sees %.0f%% of it (%d,%d), dead ends %d (%d,%d), things %d\n", walk, 100.0 * most / walk, at % clean.w, at / clean.w, dead, dead_at % clean.w, dead_at / clean.w, int(F.list.size()));
		// ---------- each thing once: warning, a tank in the way, the way back ----------
		for (size_t k = 0; k < F.list.size(); k++) {
			for (int mode : { FFA, TDM }) for (int cls = 0; cls < 2; cls++) {
				Yard h(f.data);
				h.begin(map, mode, night);
				h.away();
				Features &G = h.features;
				Feature &q = G.list[k];
				const std::string what = name + " " + FEATURE_IDS[q.kind] + " " + std::to_string(k);
				if (q.kind == FX_BEAM || q.kind == FX_PLATE || q.kind == FX_LEVER) continue;
				Unit &t = h.tanks[0];
				const double full = t.max_hp;
				const Box z = q.zones.empty() ? Box{} : q.zones[size_t(q.kind == FX_LAVA || q.kind == FX_SLUICE || q.kind == FX_CRANE ? 1 : 0)];
				const bool boxed = z.w > 0 && q.kind != FX_GLASS;
				double x = boxed ? (z.x + z.w * 0.5) * TILE : q.x + 90, y = boxed ? (z.y + z.h * 0.5) * TILE + (cls ? 8 : -8) : q.y;
				if (q.kind == FX_TRAIN) x = (cls ? 9.5 : 25.5) * TILE;
				if (!h.world.walkable(h.world.index_at(x, y))) { const int n = h.world.nearest_walkable(h.world.index_at(x, y)); x = (n % h.world.w + 0.5) * TILE; y = (n / h.world.w + 0.5) * TILE; }
				h.put(0, x, y);
				if (q.kind == FX_LAVA || q.kind == FX_SLUICE || q.kind == FX_CRANE) { for (Feature &p : G.list) if (p.link == q.link && (p.kind == FX_PLATE || p.kind == FX_LEVER)) { G.set_off(p.id); break; } }
				else G.set_off(int(k));
				if (q.kind == FX_GLASS) { check(h.world.walkable(q.tiles[0]), what + ": breaks"); h.away(); h.run(q.rest + 1); check(h.world.tiles[size_t(q.tiles[0])] == GLASS, what + ": is back"); continue; }
				if (q.kind == FX_TRAIN) h.run(0.05);
				check(q.state == FS_ALARM || (q.state == FS_ON && q.kind == FX_GONG), what + ": alarm");
				if (q.kind != FX_STEAM && q.kind != FX_GONG) check(q.t > 0.95, what + ": warns at least one second");
				double hurt_at = -1, lowest = full, t0 = h.time;
				h.run(q.kind == FX_TRAIN ? 14 : q.warn + std::max(0.5, q.time) + 0.3, [&] { if (t.hp < lowest - 0.01) { if (hurt_at < 0) hurt_at = h.time - t0; lowest = t.hp; } });
				check(t.alive, what + ": a tank with full health survives it");
				if (hurt_at >= 0) check(hurt_at > 0.9, what + ": nobody is hurt before the warning is over, hurt after " + std::to_string(hurt_at));
				std::vector<PathPoint> path;
				const Point home = h.team_spawns(mode == FFA ? 2 : 0)[0];
				check(h.world.walkable(h.world.index_at(t.x, t.y)) && h.world.find_path(t.x, t.y, home.x, home.y, path, nullptr, false), what + ": the tank is not stuck afterwards");
				t.alive = false;
				h.run(q.kind == FX_TRAIN ? 1 : q.time + q.rest + 2);
				check(q.state == FS_READY, what + ": can be used again");
				check(h.world.movers.empty() && h.hazards.empty(), what + ": nothing is left behind");
				if (q.kind == FX_LEDGE || q.kind == FX_ICE) check(h.world.tiles == clean.tiles, what + ": the ground is as before");
			}
		}
		// ---------- shots, floor switches, the train ----------
		for (size_t k = 0; k < F.list.size(); k++) {
			Yard h(f.data);
			h.begin(map, FFA, night);
			h.away();
			Feature &q = h.features.list[k];
			const std::string what = name + " " + FEATURE_IDS[q.kind] + " " + std::to_string(k);
			if (q.kind == FX_PLATE) { h.put(0, q.x, q.y); h.run(0.1); check(q.state == FS_REST, what + ": works when a tank drives over it"); const int uses = int(h.features.uses.size()); h.run(q.rest - 1); check(int(h.features.uses.size()) == uses, what + ": rests"); }
			if (q.kind == FX_PUMP || q.kind == FX_LEDGE || q.kind == FX_LEVER || q.kind == FX_GONG || q.kind == FX_STEAM) {
				bool worked = false;
				for (int dir = 0; dir < 16 && !worked; dir++) { // from any side where a tank can stand
					const double a = dir / 16.0 * TAU, x = q.x + std::cos(a) * 190, y = q.y + std::sin(a) * 190;
					if (!h.world.walkable(h.world.index_at(x, y))) continue;
					const Hit hit = h.world.raycast(x, y, q.x, q.y);
					if (!hit.hit || std::find(q.tiles.begin(), q.tiles.end(), hit.ty * h.world.w + hit.tx) == q.tiles.end()) continue;
					h.put(0, x, y); h.tanks[0].turret = h.tanks[0].input.aim = a + PI; h.tanks[0].input.fire = true;
					h.run(4, [&] { h.tanks[0].input.fire = q.state == FS_READY; h.tanks[0].input.aim = a + PI; worked = worked || q.state != FS_READY; });
				}
				check(worked, what + ": can be set off with shells");
				check(!h.features.uses.empty() && h.features.uses[0].by == 0, what + ": knows who did it");
			}
			if (q.kind == FX_PUMP) {
				Yard u(f.data);
				u.begin(map, FFA, night);
				u.away();
				Feature &p = u.features.list[k];
				u.features.set_off(int(k)); u.run(3);
				check(p.state == FS_ON && !u.features.burning(p), what + ": oil lies there");
				u.put(0, q.x - 120, q.y); u.run(0.1); check(u.tanks[0].grip < 0.5, what + ": the oil is slippery");
				u.explode(p.x - 150, p.y, 60, 1, -1, K_BARREL); const double hp = u.tanks[0].hp;
				u.run(0.6); check(u.tanks[0].hp >= hp - 0.01, what + ": time to leave before it burns");
				u.run(4.5); check(u.tanks[0].alive && u.tanks[0].hp < hp - 40, what + ": burning oil hurts but does not kill: " + std::to_string(u.tanks[0].hp));
			}
			if (q.kind == FX_GONG || q.kind == FX_STEAM) { h.begin(map, FFA, night); h.away(); }
			if (q.kind == FX_GONG) { h.put(0, 100, 100); h.put(1, 600, 600); h.features.set_off(int(k)); h.run(q.warn + 0.1); check(h.tanks[1].reveal_t > 2 && h.tanks[0].reveal_t > 2 && h.features.gong_t > 2, what + ": shows everybody, the ringer too"); }
			if (q.kind == FX_STEAM) { h.features.set_off(int(k)); h.put(0, q.x - 330, q.y); h.put(1, q.x + 20, q.y); h.run(1); check(h.smokes.size() == 1 && !h.can_see(h.tanks[0], h.tanks[1], 350), what + ": steam hides"); }
			if (q.kind == FX_TRAIN) {
				const Json &tr = f.data.arena["train"];
				for (const Box &z : q.zones) for (int x = z.x; x < z.x + z.w; x++) {
					for (int y = z.y; y < z.y + z.h; y++) check(clean.walkable(y * clean.w + x), what + ": the track is free at " + std::to_string(x));
					check(clean.walkable((z.y - 1) * clean.w + x) || clean.walkable((z.y + z.h) * clean.w + x), what + ": you can leave the track at " + std::to_string(x));
				}
				int track = -1, times = 0;
				h.run(tr["first"].n() + 5, [&] { if (q.state == FS_ON && track < 0) track = q.pos; });
				check(track == 0, what + ": comes by itself on the first track");
				h.run(12);
				const int was = q.next;
				for (Feature &l : h.features.list) if (l.kind == FX_LEVER) { h.features.set_off(l.id); break; }
				check(q.next == 1 - was, what + ": the switch changes the track");
				h.run(tr["every"].n() + 12, [&] { if (q.state == FS_ON && !times) { times = 1; track = q.pos; } });
				check(track == 1 - was, what + ": and the train takes it");
				h.features.set_off(int(k)); h.run(5); // a shell stops at a wagon
				check(!h.world.movers.empty() && !h.world.los(1000, q.y - 200, 1000, q.y + 200), what + ": you cannot shoot through it");
			}
		}
	}
	std::printf("%d right, %d wrong\n", good, bad);
	return bad ? 1 : 0;
}
