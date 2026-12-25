// The campaign: missions built from a list of steps (game/data/missions.json). A mission is a Survival battle without waves, workshop and landmarks,
// on any map, with the things of that map that can be used, friends to protect, and steps to finish. Plain C++, no Godot.
#pragma once
#include "features.hpp"

namespace tt {
enum StepType { ST_GO, ST_KILL, ST_STAY, ST_GUARD, ST_CONVOY, ST_RACE, ST_DO, ST_TYPES };
inline const char *const STEP_IDS[ST_TYPES] = { "go", "kill", "stay", "guard", "convoy", "race", "do" };
enum BonusType { BO_NONE, BO_TIME, BO_CRATES, BO_BURN, BO_TRUCKS, BO_FAR, BO_POST, BO_EARLY, BO_TYPES };
inline const char *const BONUS_IDS[BO_TYPES] = { "none", "time", "crates", "burn", "trucks", "far", "post", "early" };
enum DoType { DO_DRIVE, DO_SHOOT, DO_ABILITY, DO_ITEM, DO_THING, DO_TYPES };
inline const char *const DO_IDS[DO_TYPES] = { "drive", "shoot", "ability", "item", "thing" };

struct MissionResult { bool done = false, won = false, bonus = false; int deaths = 0, kills = 0; double time = 0; };

class Mission : public Survival {
public:
	Features features{ *this };
	Json plan_;                              // this mission, from missions.json
	std::string error;
	int step = -1, type = ST_GO, deaths = 0, spare = 2, bonus = BO_NONE, bonus_now = 0, bonus_need = 0, trucks = 0, post = -1, heal_to = -1, what = 0;
	double x = 0, y = 0, r = 150, need = 0, prog = 0, limit = 0, step_t = 0, left = -1, heal_show = 0;
	bool halted = false, won = false;
	std::vector<int> convoy;
	std::vector<Pt> path;
	std::vector<Point> crates;
	Point camp{};                            // where a new tank starts
	MissionResult end;

	explicit Mission(const Data &d) : Survival(d) { features.own_clouds = false; }
	bool mission() const override { return true; }
	int steps() const { return int(plan_["steps"].size()); }
	const Json &now() const { return plan_["steps"][std::max(0, step)]; }
	bool target(const Unit &t) const { return t.alive && minds[size_t(t.id)].post2; }
	int targets() const { int n = 0; for (int i : mobs) n += target(tanks[size_t(i)]); for (const Warning &w : warnings) n += int(w.g.ids.size()); return n; }
	double post_part() const { return post >= 0 && tanks[size_t(post)].alive ? tanks[size_t(post)].hp / tanks[size_t(post)].max_hp : 0; }
	std::string start(const Config &c, const Json &map) override {
		if (steps() == 0) return "this mission has no steps";
		if (plan_["map"].str != map["id"].str) return "this mission is made for another map";
		const std::string wrong = Survival::start(c, map);
		return wrong.empty() ? error : wrong;
	}
	int spawn_at(int m, double tx, double ty, double sleep, bool must) {
		const int i = spawn_mob(m, tx * TILE, ty * TILE);
		if (i < 0) return i;
		minds[size_t(i)].sleep = sleep * TILE; minds[size_t(i)].post2 = must;
		return i;
	}

	// ---------- the shells of a Howitzer fly over walls ----------
	bool lob_point(const Unit &t, Point &out, int &target) const {
		const ClassDef &d = *t.def;
		target = -1;
		if (!t.bot && input.mouse) { const double l = clampd(input.reach, d.lob_min, d.lob_max); out = { t.x + std::cos(input.aim) * l, t.y + std::sin(input.aim) * l }; return true; }
		double bs = -1e9;
		for (int i : mobs) {
			const Unit &o = tanks[size_t(i)];
			const double l = dist(t.x, t.y, o.x, o.y), off = std::fabs(ang_diff(t.input.aim, std::atan2(o.y - t.y, o.x - t.x)));
			if (!o.alive || o.ghost || l < d.lob_min || l > d.lob_max || !(visible[size_t(i)] || minds[size_t(i)].marked) || (!t.bot && off > 0.45)) continue;
			double s = t.bot ? 100 - l * 0.03 - std::hypot(o.vx, o.vy) * 0.18 : -off * 900 - l * 0.15;
			for (int k : mobs) { const Unit &q = tanks[size_t(k)]; if (t.bot && q.alive && k != i && dist2(q.x, q.y, o.x, o.y) < 130 * 130) s += 40; }
			if (s > bs) { bs = s; target = i; const double w = 0.7 + l / 1500; out = { o.x + o.vx * w * 0.8, o.y + o.vy * w * 0.8 }; }
		}
		if (target < 0 && !t.bot) { const double l = 560; out = { t.x + std::cos(t.input.aim) * l, t.y + std::sin(t.input.aim) * l }; return true; }
		return target >= 0;
	}
	bool uses_objects(const Bot &) const override { return true; }
	bool object_shot(const Bot &b, Point &out) const override { return features.shot_for(b, out); }

protected:
	bool by_night() const override { return plan_["night"].n() > 0; }
	double want_dark() const override { return plan_["night"].n() + rain * 0.1; }
	void compute_lights(const Json &m) override {
		if (m["id"].str != "blackout") { Battle::compute_lights(m); return; }
		Survival::compute_lights(m);
		for (size_t i = 0; i < lamps.size(); i += 2) lamps[i].off = false; // somebody left every second one on
	}
	std::string prepare(const Json &map) override { return features.load(map); }
	void hit_object(int tx, int ty, double dmg, int by) override { features.shot(tx, ty, dmg, by); if (type == ST_DO && what == DO_THING && by == player) prog = 1; }
	void blast_object(double bx, double by, double br, double dmg, int who) override { features.blast(bx, by, br, dmg, who); }
	void heavy_hit(double bx, double by, double dmg, int who) override { features.blast(bx, by, 40, dmg, who); }
	void steam(double sx, double sy, double sr, double seconds) override { screens.push_back({ sx, sy, sr, seconds, seconds, -2, sx }); }
	void collect(Unit &t, int kind) override { Battle::collect(t, kind); if (type == ST_DO && what == DO_ITEM) prog = 1; }
	void crate_loot(const Prop &p) override { if (rng.chance(0.3)) drop(P_REPAIR, p.x, p.y); }
	void loot(Unit &v) override { if (!v.minion && rng.chance(v.def->cost > 3 ? 0.22 : 0.07)) drop(rng.chance(0.75) ? P_REPAIR : P_DAMAGE, v.x, v.y); }
	void boss_loot(Unit &v, int m) override { time_scale = 0.35; slow_mo_ = 0.9; emit(EV_BOSS_DOWN, v.x, v.y, m, 0, 0, v.id); }
	void drop(int kind, double px, double py) {
		if (!world.walkable(world.index_at(px, py))) { const int n = world.nearest_walkable(world.index_at(px, py), 4); if (n >= 0) { px = n % world.w * TILE + 32; py = n / world.w * TILE + 32; } }
		items.push_back({ next_uid_++, kind, px, py, -1, 0, 1e9 });
		emit(EV_ITEM, px, py, kind);
	}
	static int machine_id(const std::string &id) { for (int k = 0; k < M_COUNT; k++) if (id == MACHINE_IDS[k]) return k; return -1; }

	void start_mission() override {
		error.clear();
		step = -1; deaths = 0; spare = plan_["spare"].i(2); bonus_now = 0; trucks = 0; post = heal_to = -1; prog = step_t = heal_show = 0; left = -1; halted = won = false;
		convoy.clear(); path.clear(); crates.clear(); end = MissionResult();
		phase = PH_WAVE; wave = std::max(1, plan_["strength"].i(1)); darkness = want_dark();
		const Json &b = plan_["bonus"];
		bonus = BO_NONE;
		for (int k = 0; k < BO_TYPES; k++) if (b["type"].str == BONUS_IDS[k]) bonus = k;
		bonus_need = b["n"].i(1);
		for (const Json &c : plan_["crates"].arr) crates.push_back({ c[0].n() * TILE, c[1].n() * TILE });
		const Json &s = plan_["start"];
		tanks[0].max_hp *= plan_["armor"].n(1.4); // one crew against many: more armor than in a match
		camp = { s[0].n() * TILE, s[1].n() * TILE };
		place(tanks[0], camp.x, camp.y, s[2].n() * PI / 180, true);
		for (const Json &q : plan_["guards"].arr) place_sentry(q[0].n() * TILE, q[1].n() * TILE, 1e9, true); // friendly guns that stay
		for (const Json &q : plan_["extra"].arr) for (int k = 0; k < A_COUNT && kits < KITS; k++) if (q.str == ABILITY_IDS[k]) { kit[kits] = Kit(); kit[kits++].a = k; }
		spots.clear();
		for (const Json &q : map_->operator[]("item_spots").arr) if (plan_["pickups"].n() > 0) spots.push_back({ q["x"].n(), q["y"].n(), rng.range(1, 4) });
		for (int k = 0; k < steps() && error.empty(); k++) { // a mistake in the file shows up at once, not after ten minutes
			const Json &q = plan_["steps"][k];
			bool known = false;
			for (const char *id : STEP_IDS) known = known || q["type"].str == id;
			if (!known) error = "unknown step " + q["type"].str;
			for (const char *list : { "spawn", "waves" }) for (const Json &g : q[list].arr) if (machine_id(g[list[0] == 'w' ? 1 : 0].str) < 0) error = "unknown machine in step " + std::to_string(k);
		}
		if (error.empty()) next_step();
	}
	void next_step() {
		if (step + 1 >= steps()) { finish(true); return; }
		if (type == ST_RACE && step >= 0) { if (bonus == BO_EARLY) bonus_now = int(left); }
		step++;
		const Json &q = now();
		type = ST_GO;
		for (int k = 0; k < ST_TYPES; k++) if (q["type"].str == STEP_IDS[k]) type = k;
		x = q["at"][0].n() * TILE; y = q["at"][1].n() * TILE; r = q["r"].n(2.6) * TILE; need = q["time"].n(20); prog = step_t = 0; left = type == ST_RACE ? need : -1; limit = q["limit"].n(0); what = 0;
		for (int k = 0; k < DO_TYPES; k++) if (q["do"].str == DO_IDS[k]) what = k;
		if (what == DO_ABILITY && player >= 0) tanks[size_t(player)].ability_t = 0; // ready at once in the lesson about it
		if (q.has("camp")) camp = { q["camp"][0].n() * TILE, q["camp"][1].n() * TILE };
		for (Mind &m : minds) m.post2 = m.marked = false;
		for (const Json &g : q["spawn"].arr) for (int k = 0, n = g[1].i(1); k < n; k++) { // which, how many, x, y, sleeps until you are this near
			const double a = k * 2.4 + 0.4, d = k ? 0.75 + 0.35 * k : 0;
			const int i = spawn_at(machine_id(g[0].str), g[2].n() + std::cos(a) * d * 0.8, g[3].n() + std::sin(a) * d * 0.8, g[4].n(0), type == ST_KILL);
			if (i >= 0 && q["marked"].n() > 0) minds[size_t(i)].marked = true;
		}
		for (const Json &i : q["items"].arr) for (int k = 0; k < P_COUNT; k++) if (i[0].str == POWER_IDS[k]) drop(k, i[1].n() * TILE, i[2].n() * TILE);
		waves_.assign(q["waves"].size(), 0);
		if (type == ST_CONVOY) {
			path.clear();
			for (const Json &p : q["path"].arr) path.push_back({ p[0].n() * TILE, p[1].n() * TILE });
			if (convoy.empty()) for (int k = 0, n = q["trucks"].i(3); k < n; k++) if (const int i = friend_unit(M_TRUCK, path[0].x - k * 100, path[0].y); i >= 0) { convoy.push_back(i); minds[size_t(i)].seq = 1; }
			trucks = int(convoy.size());
		}
		if (type == ST_GUARD && post < 0) post = friend_unit(M_POST, x, y);
		emit(EV_MISSION, x, y, 0, step);
	}
	int friend_unit(int m, double fx, double fy) {
		const int i = free_slot(M_SENTRY);
		if (i < 0) return i;
		Unit &t = tanks[size_t(i)];
		t = make_machine(m, i);
		t.team = 0; t.color = cfg.player_color; t.regen = 0;
		minds[size_t(i)] = Mind(); minds[size_t(i)].post = true; minds[size_t(i)].life = 1e9; minds[size_t(i)].hx = fx; minds[size_t(i)].hy = fy;
		place(t, fx, fy, 0, true);
		t.spawn_prot = 0;
		return i;
	}
	void finish(bool good) {
		if (state == ENDED) return;
		won = good;
		if (bonus == BO_TIME) bonus_now = int(time);
		if (bonus == BO_TRUCKS) for (int i : convoy) bonus_now += tanks[size_t(i)].alive;
		if (bonus == BO_POST) bonus_now = int(post_part() * 100);
		end = { true, good, good && bonus != BO_NONE && (bonus == BO_TIME ? bonus_now <= bonus_need : bonus_now >= bonus_need), deaths, kills, time };
		end_match(false);
		emit(EV_MISSION, me().x, me().y, 4, good);
	}
	void count_bonus() { bonus_now++; if (bonus_now <= bonus_need) emit(EV_MISSION, me().x, me().y, 3, bonus_now); }

	// ---------- the player's tank ----------
	void after_kill(Unit &v) override {
		if (!v.player) return;
		v.respawn_t = 3; deaths++;
		if (spare <= 0) { finish(false); return; }
		spare--;
		emit(EV_MISSION, v.x, v.y, 1, spare);
	}
	void ready_to_respawn(Unit &t) override {
		if (!t.player || state != PLAYING) { t.respawn_t = 1e9; return; }
		Point at = camp;
		if (type == ST_CONVOY) for (int i : convoy) if (tanks[size_t(i)].alive) { at = { tanks[size_t(i)].x - 90, tanks[size_t(i)].y }; break; }
		if (!world.walkable(world.index_at(at.x, at.y))) { const int n = world.nearest_walkable(world.index_at(at.x, at.y), 5); if (n >= 0) at = { n % world.w * TILE + 32, n / world.w * TILE + 32 }; }
		place(t, at.x, at.y, t.angle, false);
		t.spawn_prot = 3.5; t.ability_t = 0;
	}
	double mod_damage(const Unit &t, double dmg, int src, int kind) override {
		dmg = Survival::mod_damage(t, dmg, src, kind);
		if (t.player && t.cls_i == TITAN && src >= 0 && src != player) { // its thick front, like in Frontline
			const double a = std::atan2(tanks[size_t(src)].y - t.y, tanks[size_t(src)].x - t.x);
			if (std::fabs(ang_diff(t.angle, a)) < data.front.front_arc) { dmg *= data.front.front_damage; emit(EV_ARMOR, t.x + std::cos(a) * t.r(), t.y + std::sin(a) * t.r(), a, 0, 0, t.id); }
		}
		return dmg;
	}
	bool before_kill(Unit &v, int &killer) override {
		const bool mine = !v.player && v.team == 1 && !v.fake;
		if (mine && bonus == BO_BURN && kill_kind_ == K_EVENT) count_bonus();
		if (mine && bonus == BO_FAR && killer == player && dist(v.x, v.y, me().x, me().y) > 7 * TILE) count_bonus();
		const bool truck = machine(v) == M_TRUCK;
		const bool out = Survival::before_kill(v, killer);
		if (truck && !v.alive) { emit(EV_MISSION, v.x, v.y, 2); explode(v.x, v.y, 80, 0, -1, K_BOOM); }
		return out;
	}
	void use_ability(Unit &t) override { Survival::use_ability(t); if (type == ST_DO && what == DO_ABILITY && t.player) prog = 1; }
	bool special_fire(Unit &t) override {
		if (t.def->lob_r <= 0) return false;
		Point at{ 0, 0 }; int target = -1;
		if (!lob_point(t, at, target)) { t.fire_t = 0.2; return true; }
		const Point m = safe_muzzle(t);
		const double d = dist(t.x, t.y, at.x, at.y), fly = 0.7 + d / 1500;
		for (int i = 0; i < (t.weapon == W_TRIPLE ? 3 : 1); i++) {
			const double b = rng.range(0, TAU), o = i ? 80 : 0;
			strikes.push_back({ at.x + std::cos(b) * o, at.y + std::sin(b) * o, t.def->lob_r, t.def->dmg * t.mods.dmg * (t.p_damage > 0 ? 1.75 : 1), fly + i * 0.16, fly + i * 0.16, t.id, SL_HOWITZER, m.x, m.y });
		}
		t.fire_t = t.reload; t.recoil = t.def->recoil; t.stats.shots++; t.reveal_t = 1.2;
		emit(EV_LOB, m.x, m.y, t.turret, 0, 0, t.id);
		return true;
	}

	// ---------- friends ----------
	bool precious(const Unit &o) const { return machine(o) == M_TRUCK || machine(o) == M_POST; }
	double lure(const Unit &o, double player_d) const override { return precious(o) ? std::min(760.0, player_d * 1.05) : std::min(380.0, player_d * 0.6); }
	const Unit *ward() const { // what the machines are after in this step
		if (type == ST_GUARD && post >= 0 && tanks[size_t(post)].alive) return &tanks[size_t(post)];
		if (type == ST_CONVOY) for (int i : convoy) if (tanks[size_t(i)].alive) return &tanks[size_t(i)];
		return nullptr;
	}
	Point flow_to() const override { const Unit *w = ward(); return w ? Point{ w->x, w->y } : Point{ me().x, me().y }; }
	void think_ally(Unit &t, double dt) override {
		if (machine(t) == M_POST) { t.x = minds[size_t(t.id)].hx; t.y = minds[size_t(t.id)].hy; t.vx = t.vy = 0; t.input.mx = t.input.my = 0; t.input.aim = t.turret + 0.01; return; }
		if (machine(t) != M_TRUCK) { think_sentry(t, dt); return; }
		Mind &m = minds[size_t(t.id)];
		t.input.fire = false; t.input.mx = t.input.my = 0;
		if (type != ST_CONVOY || halted) return;
		for (int i : convoy) if (i != t.id && tanks[size_t(i)].alive && minds[size_t(i)].seq * 1e5 + tanks[size_t(i)].x > m.seq * 1e5 + t.x && dist(t.x, t.y, tanks[size_t(i)].x, tanks[size_t(i)].y) < 88) return; // keeps its distance
		if (m.seq >= int(path.size())) return;
		const Pt &p = path[size_t(m.seq)];
		const double d = dist(t.x, t.y, p.x, p.y);
		if (d < 26) { m.seq++; return; }
		t.input.mx = (p.x - t.x) / d; t.input.my = (p.y - t.y) / d; t.input.aim = t.angle;
	}

	// ---------- every step ----------
	void think_extra(double dt) override {
		features.update(dt);
		Survival::think_extra(dt);
	}
	void explore(double dt) override {
		Unit &p = tanks[size_t(player)];
		if (!p.alive) return;
		for (size_t i = 0; i < crates.size(); i++) if (dist(p.x, p.y, crates[i].x, crates[i].y) < p.r() + 28) {
			emit(EV_CACHE, crates[i].x, crates[i].y, CA_SUPPLY);
			p.hp = std::min(p.max_hp, p.hp + p.max_hp * 0.35);
			crates.erase(crates.begin() + long(i--));
			if (bonus == BO_CRATES) count_bonus();
		}
		heal_to = -1;
		double bd = data.front.heal_range;
		for (int i = SENTRIES; i < MACHINES; i++) { const Unit &o = tanks[size_t(i)]; const double d = dist(o.x, o.y, p.x, p.y); if (o.alive && o.hp < o.max_hp - 0.5 && d < bd) { bd = d; heal_to = i; } }
		if (heal_to >= 0) { Unit &o = tanks[size_t(heal_to)]; o.hp = std::min(o.max_hp, o.hp + (p.cls_i == GUARDIAN ? 22 : 9) * dt); }
	}
	void run_battle(double dt) override {
		const Unit &p = me();
		step_t += dt;
		const Json &q = now();
		// groups that come later: seconds after the step began, or how many tiles the convoy has gone
		double clock = step_t;
		if (type == ST_CONVOY) { clock = 0; for (int i : convoy) if (tanks[size_t(i)].alive) clock = std::max(clock, gone(i) / TILE); }
		if (type == ST_STAY) clock = prog;
		bool more = false;
		for (size_t k = 0; k < waves_.size(); k++) {
			if (waves_[k]) continue;
			const Json &w = q["waves"][int(k)];
			if (clock < w[0].n()) { more = true; continue; }
			waves_[k] = 1;
			const int id = machine_id(w[1].str);
			for (int left_ = w[2].i(1); left_ > 0; left_ -= 4) { Group g; g.ids.assign(size_t(std::min(4, left_)), id); g.boss = S.machines[size_t(id)].boss; warnings.push_back({ w[3].n() * TILE + (w[2].i(1) - left_) * 20, w[4].n() * TILE, 1.9, 1.9, g, -1 }); }
		}
		if (type == ST_KILL) for (int i : mobs) minds[size_t(i)].post2 = !tanks[size_t(i)].minion; // everything that came with this step
		if (type == ST_KILL && mobs.size() <= 3) for (int i : mobs) minds[size_t(i)].marked = true;
		if (type == ST_KILL) { // the way to the next one
			double bd = 1e9;
			for (int i : mobs) { const Unit &o = tanks[size_t(i)]; const double e = dist(o.x, o.y, p.x, p.y) - (machine(o) == M_GENERATOR ? 1e5 : 0); if (o.alive && !o.minion && !minds[size_t(i)].shut && e < bd) { bd = e; x = o.x; y = o.y; } }
		}
		int near = 0;
		for (int i : mobs) near += tanks[size_t(i)].alive && !tanks[size_t(i)].ghost && minds[size_t(i)].sleep == 0 && dist(tanks[size_t(i)].x, tanks[size_t(i)].y, x, y) < r;
		const double d = dist(p.x, p.y, x, y);
		switch (type) {
			case ST_GO: if (p.alive && d < r) next_step(); break;
			case ST_RACE:
				left -= dt;
				if (p.alive && d < r) next_step();
				else if (left <= 0) finish(false);
				break;
			case ST_KILL: if (!more && targets() == 0 && step_t > 0.5) next_step(); break;
			case ST_STAY:
				if (p.alive && d < r && near == 0) prog += dt; else if (near > 0 && !(p.alive && d < r)) prog = std::max(0.0, prog - dt * 0.5);
				if (prog >= need) next_step();
				break;
			case ST_GUARD:
				if (post < 0 || !tanks[size_t(post)].alive) { finish(false); break; }
				prog = step_t;
				if (prog >= need) { for (int i : std::vector<int>(mobs)) hurt(tanks[size_t(i)], 1e6, player, K_BLAST); next_step(); }
				break;
			case ST_CONVOY: {
				halted = !p.alive;
				int alive = 0, there = 0; bool close = false;
				for (int i : convoy) {
					const Unit &t = tanks[size_t(i)];
					if (!t.alive) continue;
					alive++; there += minds[size_t(i)].seq >= int(path.size());
					close = close || dist(t.x, t.y, p.x, p.y) < 9 * TILE;
					for (int k : mobs) if (tanks[size_t(k)].alive && minds[size_t(k)].sleep == 0 && dist(tanks[size_t(k)].x, tanks[size_t(k)].y, t.x, t.y) < 330) halted = true;
				}
				halted = halted || !close;
				if (alive == 0) { finish(false); break; }
				x = path.back().x; y = path.back().y;
				double all = 0; for (size_t k = 1; k < path.size(); k++) all += dist(path[k - 1].x, path[k - 1].y, path[k].x, path[k].y);
				prog = all > 0 ? clock * TILE / all : 0;
				if (there > 0) next_step();
				break;
			}
			case ST_DO:
				if (what == DO_DRIVE) prog += std::hypot(p.x - last_.x, p.y - last_.y) < 60 ? std::hypot(p.x - last_.x, p.y - last_.y) / (need * TILE) : 0;
				if (what == DO_SHOOT) prog = p.stats.shots >= shots_ + int(need) ? 1 : double(p.stats.shots - shots_) / need;
				if (prog >= 1) next_step();
				break;
			default: break;
		}
		if (type != ST_DO || what != DO_SHOOT || prog == 0) shots_ = p.stats.shots;
		last_ = { p.x, p.y };
	}
	double gone(int i) const { // how far along the road
		const int s = std::min(int(path.size()) - 1, minds[size_t(i)].seq);
		double d = 0;
		for (int k = 1; k <= s; k++) d += dist(path[size_t(k) - 1].x, path[size_t(k) - 1].y, path[size_t(k)].x, path[size_t(k)].y);
		return minds[size_t(i)].seq >= int(path.size()) ? d : std::max(0.0, d - dist(tanks[size_t(i)].x, tanks[size_t(i)].y, path[size_t(s)].x, path[size_t(s)].y));
	}
	std::vector<char> waves_;
	int shots_ = 0;
	Point last_{};

	// ---------- a bot in the player's tank, to prove that a mission can be finished ----------
	void mode_goals(Bot &b, std::vector<Goal> &out, int) override {
		if (b.me != player) return;
		auto offer = [&](double gx, double gy, double score) { Goal g; g.type = G_WORK; g.x = gx; g.y = gy; g.score = score; out.push_back(g); };
		const Unit &p = me();
		if (type == ST_GO || type == ST_RACE) offer(x, y, type == ST_RACE ? 190 : 120);
		if (type == ST_STAY) offer(x, y, 150);
		if (type == ST_DO) offer(x > 0 ? x : p.x + 300, y > 0 ? y : p.y, 90);
		if (type == ST_GUARD) offer(x + 110, y + 40, dist(p.x, p.y, x, y) > 420 ? 190 : 70);
		if (type == ST_CONVOY) if (const Unit *w = ward()) offer(w->x + 60, w->y, dist(p.x, p.y, w->x, w->y) > 330 ? 190 : 80);
		for (int i : mobs) if (machine(tanks[size_t(i)]) == M_GENERATOR) offer(tanks[size_t(i)].x, tanks[size_t(i)].y, 185 - dist(tanks[size_t(i)].x, tanks[size_t(i)].y, p.x, p.y) * 0.03);
		if (type == ST_KILL) { const Unit *best = nullptr; double bd = 1e9; for (int i : mobs) { const Unit &o = tanks[size_t(i)]; const double d = dist(o.x, o.y, p.x, p.y); if (target(o) && !minds[size_t(i)].shut && d < bd) { bd = d; best = &o; } } if (best) offer(best->x, best->y, 110); }
		for (const Item &i : items) if (i.type == P_REPAIR && p.hp < p.max_hp * 0.6) offer(i.x, i.y, 130 - dist(i.x, i.y, p.x, p.y) * 0.03);
		if (p.hp < p.max_hp * 0.35 && type != ST_RACE) offer(camp.x, camp.y, 100);
		for (const Point &c : crates) if (dist(c.x, c.y, p.x, p.y) < 1100) offer(c.x, c.y, 128);
	}
	bool bot_lob(const Unit &t, const Skill &, Point &out) override { int k; return lob_point(t, out, k); }
};

// ---------- the machines of the campaign ----------
// Nest: an old assembly plant. It cannot move; while you are near, it keeps sending small machines.
inline void Survival::mind_nest(Unit &t, Mind &m, Unit &, double d, double) {
	t.x = m.hx; t.y = m.hy; t.vx = t.vy = 0; t.input.mx = t.input.my = 0; t.input.aim = t.turret + 0.03;
	m.tell = m.cd < 1.2 && d < 1000 ? clampd(1 - m.cd / 1.2, 0, 1) : -1;
	if (m.cd > 0 || d > 1000) return;
	int mine = 0;
	for (int i : mobs) mine += tanks[size_t(i)].alive && tanks[size_t(i)].minion && dist(tanks[size_t(i)].x, tanks[size_t(i)].y, t.x, t.y) < 900;
	m.cd = 7.5;
	if (mine >= 5) return;
	const int what = m.seq++ % 3 == 2 ? M_RAIDER : M_SKITTER;
	for (int k = 0; k < (what == M_RAIDER ? 1 : 2); k++) { const double a = m.seq * 1.9 + k * 2.6; if (const int i = spawn_mob(what, t.x + std::cos(a) * 66, t.y + std::sin(a) * 66, true); i >= 0) tanks[size_t(i)].stun_t = 0.5; }
	emit(EV_BLAST, t.x, t.y, 60, 3);
}
// Bastion: a gun in concrete. Long reach, slow turret, and a laser line half a second before it fires.
inline void Survival::mind_bastion(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	t.x = m.hx; t.y = m.hy; t.vx = t.vy = 0; t.input.mx = t.input.my = 0;
	if (m.shots > 0) { t.input.aim = m.aim; if ((m.sh_t -= dt) <= 0) { m.sh_t = 0.16; m.shots--; volley(t, 1, 0, t.turret); } return; }
	if (m.ph == 1) {
		m.ph_t -= dt; t.input.aim = m.aim; m.laser = clampd(1 - m.ph_t / 0.7, 0, 1); m.fan = 0;
		if (m.ph_t <= 0) { m.ph = 0; m.laser = -1; m.shots = 3; m.sh_t = 0; m.cd = 2.4; }
		return;
	}
	if (!m.los || d > 760) { m.laser = -1; return; }
	const double lead = std::atan2(tg.y + tg.vy * d / t.def->bullet_speed * 0.6 - t.y, tg.x + tg.vx * d / t.def->bullet_speed * 0.6 - t.x);
	t.input.aim = lead;
	if (m.cd <= 0 && std::fabs(ang_diff(t.turret, lead)) < 0.1) { m.ph = 1; m.ph_t = 0.7; m.aim = lead; }
}
// The Machine: generators feed its armor three times. In between it is open, and it answers with rings of shells that always leave one way through.
inline Pt Survival::mind_colossus(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	if (m.stage == 0) { m.stage = 1; m.move = 3; raise_generators(t, m, 3); }
	if (m.shut && parts_left() == 0) { set_armor(t, m, false, 0); t.stun_t = 3.2; m.shots = 0; m.ph_t = 0; m.move = 1; return {}; }
	const double at[4] = { 1, 0.68, 0.36, -1 };
	if (!m.shut && t.hp < t.max_hp * at[std::min(3, m.stage)]) {
		m.stage++; m.move = 2; m.shots = 0;
		raise_generators(t, m, m.stage);
		emit(EV_BLAST, t.x, t.y, 260, 3);
		if (tg.player && d < 300) { tg.vx += m.ux * 420; tg.vy += m.uy * 420; tg.slide_t = 0.4; }
	}
	const int hot = m.stage; // 1 to 3
	if (m.shots > 0) {
		if ((m.sh_t -= dt) > 0) return {};
		m.shots--; m.sh_t = 0.62;
		const int n = 26; // a ring with one gap that moves along
		m.aim += 0.42 * m.side;
		for (int k = 0; k < n; k++) { const double a = k * TAU / n; if (std::fabs(ang_diff(a, m.aim)) < 0.42) continue; bullet(t, t.x + std::cos(a) * 60, t.y + std::sin(a) * 60, a, t.def->dmg * t.mods.dmg, 215, 3.4, 6.5); }
		emit(EV_BARRAGE, t.x, t.y, 0, 1, 0, t.id);
		return {};
	}
	if (m.burst > 0) { if ((m.sh_t -= dt) <= 0) { m.sh_t = 0.3; m.burst--; volley(t, 5, 0.8, t.turret); } return { m.ux * 0.3, m.uy * 0.3 }; }
	if (m.ph_t > 0) { m.ph_t -= dt; return {}; }
	if ((m.move -= dt) <= 0) {
		m.move = (m.shut ? 3.6 : 2.7) - 0.25 * hot; m.seq = (m.seq + 1) % 4;
		if (d < 240) { strikes.push_back({ t.x, t.y, 230, 28 * t.mods.dmg, 1.2, 1.2, t.id, SL_BLAST, t.x, t.y }); emit(EV_CHARGE, t.x, t.y, 2, 0, 0, t.id); m.ph_t = 1.2; }
		else if (m.seq == 0 && !m.shut) { m.shots = 2 + hot; m.sh_t = 0.7; m.aim = std::atan2(m.uy, m.ux) + 0.5 * m.side; emit(EV_CHARGE, t.x, t.y, 0, 0, 0, t.id); }
		else if (m.seq == 1) rockets(t, tg, 4 + hot);
		else if (m.seq == 2 && hot > 1) summon(t, hot > 2 ? int(M_RAIDER) : int(M_SKITTER), 2 + hot);
		else if (m.los) { m.burst = 2 + hot; m.sh_t = 0.2; }
		else rockets(t, tg, 3 + hot);
	}
	return m.shut ? go(t, m, d) : hold(t, m, d, 260, 420);
}
} // namespace tt
