// Battle core, part 4: Frontline. Five sectors, two sides of 8 or 12 with squads, tickets, support fire and seven tank roles.
// Ported from web-version/src/08c_frontline.js and 08d_roles.js. No Godot in here.
// The list of tanks never grows during a match, so references stay valid: first the 2 x size tanks, then one place per tank
// for the gun turret it may build (turret of tank i = i + 2 x size), then one "Artillery" per side that only owns support shells.
#pragma once
#include "field_events.hpp"

namespace tt {
struct Zone {
	int i; double x, y, r; int owner; double prog;                       // prog: 1 = blue holds it fully, -1 = red
	int n[2] = { 0, 0 };
	double flash = 0; bool contested = false, dug = false; int moving = 0;
};
struct Squad { int team, i; std::vector<int> members; int zone = -1, order = -1; double order_t = 0; };
struct Strike { double x, y, r, dmg, t, max; int src, team; bool whistled = false; };
struct Drop { double x, y, fall; };
struct Plane { double x, y, a, t, v; };
struct Deploy { bool open = false, go = false; int zone = -1, cls = 0; double t = 0; };

class Frontline : public FieldEvents {
public:
	static constexpr int TOWN = 2, NAME_ARTILLERY = -2, NAME_TURRET = -3;
	static constexpr double ZONE_R = 190, STRIKE_SHOWN = 1.7;
	std::vector<Zone> zones;
	std::vector<Squad> squads[2];
	std::vector<Strike> strikes;
	std::vector<Drop> drops;
	std::vector<Plane> planes;
	Deploy deploy;
	int tickets[2] = { 0, 0 }, own[2] = { 0, 0 }, kills[2] = { 0, 0 }, bleed = -1; // bleed = the side that is losing tickets
	double radar_ping = 0;
	int flips = 0;                                                             // how often a sector was captured, for the simulations
	int player_objective = 0, player_help = 0;                                 // points of the player from sectors and from helping

	using FieldEvents::FieldEvents;

	int count() const { return cfg.size * 2; }
	bool holding() const { return !cfg.kills_rule; }
	bool is_person(const Unit &t) const { return t.player && !t.bot; }
	int owner_of(int id) const { return tanks[id].turret_of >= 0 ? tanks[id].turret_of : id; }
	// the middle of a side's starting places; the first place in the list would give one side an advantage
	Point base(int team) const { double x = 0, y = 0; for (const Point &p : team_spawns(team)) { x += p.x; y += p.y; } const double n = double(team_spawns(team).size()); return { x / n, y / n }; }
	const Squad &squad_of(const Unit &t) const { return squads[t.team][size_t(t.squad)]; }
	bool can_deploy(const Zone &z, int team) const { return z.owner == team && z.n[1 - team] == 0; }

	std::string start(const Config &c, const Json &map) override {
		Config f = c;
		f.mode = FRONT; f.size = c.size == 12 ? 12 : 8; f.bots = f.size * 2;
		zones.clear();
		for (const Json &z : map["zones"].arr) {
			const int i = int(zones.size()), owner = i < TOWN ? 0 : i > TOWN ? 1 : -1;
			zones.push_back({ i, z["x"].n() * TILE, z["y"].n() * TILE, ZONE_R, owner, owner == 0 ? 1.0 : owner == 1 ? -1.0 : 0.0 });
		}
		if (zones.size() != 5) return "the map has no five sectors";
		if (data.front.heal_range <= 0 || data.events.draw_max <= 0) return "frontline.json or events.json is not loaded";
		tickets[0] = tickets[1] = f.tickets; own[0] = own[1] = 2; kills[0] = kills[1] = 0; bleed = -1; radar_ping = 0; flips = player_objective = player_help = 0;
		bleed_t_ = command_t_ = 0; drop_t_ = 26; artillery_t_ = 60; radar_t_[0] = radar_t_[1] = 3; mark_tick_ = 0; lob_id_ = 0; hold_version_ = -1; hot_ = -1; hot_until_ = 0;
		strikes.clear(); drops.clear(); planes.clear(); deploy = Deploy();
		for (auto &w : warned_side_) w[0] = w[1] = w[2] = false;
		for (bool &b : tip_seen_) b = false;
		return Battle::start(f, map);
	}

	// ---------- what the player can do besides driving ----------
	void choose_deploy(int zone, int cls, bool go) {
		if (!deploy.open) return;
		deploy.zone = zone >= 0 && zone < int(zones.size()) && holding() ? zone : -1;
		deploy.cls = int(clampd(cls, 0, CLASS_COUNT - 1)); deploy.go = go;
	}
	// sends the player's squad to a sector; the same sector again sets it free
	void order_squad(int zone) {
		if (player < 0 || zone < 0 || zone >= int(zones.size()) || !holding() || state == ENDED) return;
		Squad &s = squads[tanks[player].team][size_t(tanks[player].squad)];
		const bool off = s.order == zone && s.order_t > 0;
		s.order = off ? -1 : zone; s.order_t = off ? 0 : 60;
		if (!off) s.zone = zone;
		emit(EV_ORDER, zones[size_t(zone)].x, zones[size_t(zone)].y, !off, 0, 0, zone);
		for (int m : s.members) if (tanks[m].alive && tanks[m].bot) { chat_t_ = 0; say(tanks[m], off ? L_FREE : L_GO, off ? 0 : zone * 10 + rng.below(3)); break; }
		for (int m : s.members) if (tanks[m].bot) bots[m].think_t = 0;
	}
	void set_class(Unit &t, int cls) {
		const ClassDef &d = data.classes[size_t(cls)];
		t.cls_i = cls; t.def = &d; t.cls = d.move; t.half_w = d.half_w; t.max_hp = d.hp; t.dash_speed = d.move.speed * 3.3;
		t.ability_t = 0; t.ability_max = d.ability_cd; t.reload = d.fire_cd;
	}
	bool squad_needs_guardian(int cls) const {
		if (player < 0 || cls == GUARDIAN) return false;
		for (int m : squad_of(tanks[player]).members) if (m != player && tanks[m].cls_i == GUARDIAN) return false;
		return true;
	}

	std::vector<int> standings() const override { // by points, so repairs and spotting count
		std::vector<int> o;
		for (int i = 0; i < count(); i++) o.push_back(i);
		std::stable_sort(o.begin(), o.end(), [&](int a, int b) { return tanks[a].stats.score > tanks[b].stats.score; });
		return o;
	}
	bool team_centre(int team, int except, Point &out) const override { // here a bot keeps to its squad, not to the whole side
		double x = 0, y = 0; int n = 0;
		if (tanks[except].squad < 0) return false;
		for (int m : squads[team][size_t(tanks[except].squad)].members) if (m != except && tanks[m].alive) { x += tanks[m].x; y += tanks[m].y; n++; }
		if (n) out = { x / n, y / n };
		return n > 0;
	}
	void end_match(bool by_time) override {
		if (state == ENDED) return;
		kills[0] = score[0]; kills[1] = score[1];
		if (holding()) { score[0] = tickets[0]; score[1] = tickets[1]; }
		deploy.open = false;
		Battle::end_match(by_time);
	}

	// Where a lobbed shell of this tank would come down. target = the enemy it is meant for, or -1. False = nothing worth shooting at.
	bool lob_point(const Unit &t, const Skill *skill, Point &out, int &target) {
		const ClassDef &d = *t.def;
		const bool person = is_person(t);
		target = -1;
		if (person && input.mouse) {
			const double l = clampd(input.reach, d.lob_min, d.lob_max);
			out = { t.x + std::cos(input.aim) * l, t.y + std::sin(input.aim) * l };
			return true;
		}
		double bs = -1e9;
		for (const Unit &o : tanks) {
			if (!o.alive || !t.enemy_of(o)) continue;
			const double l = dist(t.x, t.y, o.x, o.y);
			if (l < d.lob_min || l > d.lob_max || o.spawn_prot > 0.5 || !knows(t.team, o)) continue;
			double s;
			if (person) {
				const double off = std::fabs(ang_diff(t.input.aim, std::atan2(o.y - t.y, o.x - t.x)));
				if (off > 0.45) continue;
				s = -off * 900 - l * 0.15;
			} else {
				s = 100 + (o.turret_of >= 0 ? 45 : 0) - l * 0.03 - std::hypot(o.vx, o.vy) * 0.18;
				for (const Unit &q : tanks) if (q.alive && q.id != o.id && t.enemy_of(q) && dist2(q.x, q.y, o.x, o.y) < 130 * 130) s += 40;
			}
			if (s > bs) { bs = s; target = o.id; }
		}
		if (target >= 0) {
			const Unit &o = tanks[target];
			const double l = dist(t.x, t.y, o.x, o.y), fly = 0.7 + l / 1500, k = skill ? skill->lead * 0.85 : 0.8, e = skill ? skill->aim_err * l * 0.45 : 0;
			out = { o.x + o.vx * fly * k, o.y + o.vy * fly * k };
			if (e > 0) { out.x += rng.range(-e, e); out.y += rng.range(-e, e); }
			return true;
		}
		if (!person) return false;
		out = { t.x + std::cos(t.input.aim) * 560, t.y + std::sin(t.input.aim) * 560 };
		return true;
	}
	void barrage(int team, const Zone &z) {
		const Point c{ z.x, z.y };
		for (int i = 0; i < 12; i++) {
			const double a = rng.range(0, TAU), r = std::sqrt(rng.next()) * (z.r + 40), t = 2.2 + i * 0.26 + rng.range(0, 0.12);
			strikes.push_back({ c.x + std::cos(a) * r, c.y + std::sin(a) * r, 92, 46, t, STRIKE_SHOWN, count() * 2 + team, team });
		}
		emit(EV_ARTILLERY, c.x, c.y, 0, 0, 0, team, z.i);
	}
	void put_turret(Unit &t) {
		Unit &g = tanks[t.id + count()];
		if (g.alive) { g.alive = false; g.respawn_t = FOREVER; emit(EV_TURRET_GONE, g.x, g.y, 0, 0, 0, t.id); }
		double x = t.x + std::cos(t.turret) * 46, y = t.y + std::sin(t.turret) * 46;
		if (!open_line(t, x, y)) {
			x = t.x - std::cos(t.angle) * 40; y = t.y - std::sin(t.angle) * 40;
			if (!open_line(t, x, y)) { x = t.x + 1; y = t.y; }
		}
		place(g, x, y, t.turret, true);
		g.spawn_prot = 0; g.life = data.front.turret_life; g.target_i = -1; g.think_t = 0; g.lock_t = 0; g.vx = g.vy = 0;
		emit(EV_TURRET_UP, x, y, 0, 0, 0, t.id);
	}

protected:
	// ---------- setup ----------
	void start_tanks() override {
		draw_events();
		rest_planned_ = false; worker_t_ = 0; for (auto &w : worker_) w[0] = w[1] = -1;
		const int n = cfg.size;
		const std::vector<int> names = shuffled(data.bot_names);
		player = -1;
		for (int team = 0; team < 2; team++) { squads[team].clear(); for (int s = 0; s < n / 4; s++) squads[team].push_back({ team, s, {} }); }
		size_t k = 0;
		for (int i = 0; i < n * 2; i++) {
			const int team = i % 2, sq = i / 2 / 4;
			Squad &s = squads[team][size_t(sq)];
			const bool person = i == 0 && !cfg.attract;
			int cls = cfg.player_class, skin = cfg.player_skin;
			if (!person) { cls = plan_for(s, int(s.members.size())); skin = 0; if (!rng.chance(0.6)) skin = 1 + rng.below(4); }
			Unit t = make_unit(cls, team, team, skin);
			t.squad = sq; t.player = person; t.bot = !person; t.name = person ? -1 : names[k++ % names.size()];
			if (person) player = t.id;
			tanks.push_back(t);
			s.members.push_back(t.id);
		}
		for (int i = 0; i < n * 2; i++) { // places for the gun turrets
			Unit t = make_unit(SCOUT, i % 2, i % 2, 0);
			t.def = &data.turret; t.cls = data.turret.move; t.half_w = data.turret.half_w; t.hp = t.max_hp = data.turret.hp; t.reload = data.turret.fire_cd;
			t.cls_i = CLASS_COUNT; t.turret_of = i; t.name = NAME_TURRET; t.regen = 0; t.dash_speed = 0; t.respawn_t = FOREVER;
			tanks.push_back(t);
		}
		for (int team = 0; team < 2; team++) { Unit t = make_unit(SCOUT, team, team, 0); t.name = NAME_ARTILLERY; t.respawn_t = FOREVER; tanks.push_back(t); }
		for (auto &list : intel_) list.assign(tanks.size(), Intel());
		bots.resize(tanks.size());
		for (Bot &b : bots) b.skill.turret = 8;
		for (Unit &t : tanks) if (t.bot) { const Personality &p = data.personalities[size_t(rng.below(int(data.personalities.size())))]; bots[t.id].init(*this, t.id, skill_for(t), p); }
		for (int team = 0; team < 2; team++) {
			const std::vector<Point> &pts = team_spawns(team);
			const std::vector<int> order = shuffled(int(pts.size()));
			size_t j = 0;
			for (int i = team; i < n * 2; i += 2) { const Point &p = pts[size_t(order[j++ % order.size()])]; place(tanks[i], p.x, p.y, team ? PI : 0, true); }
		}
		command();
	}
	// one Guardian per squad, one specialist of each kind per side; the player's choice pushes a bot into the free place
	int plan_for(const Squad &s, int slot) const {
		std::vector<int> plan = data.front.plan[cfg.size == 12][s.i];
		if (player >= 0 && tanks[player].team == s.team && tanks[player].squad == s.i)
			for (size_t k = 1; k < plan.size(); k++) if (plan[k] == tanks[player].cls_i) { plan[k] = plan[0]; break; }
		return plan[size_t(slot)];
	}
	int pick_role(const Unit &t) {
		int want[CLASS_COUNT + 1] = {}, have[CLASS_COUNT + 1] = {}, foe[CLASS_COUNT + 1] = {};
		for (const std::vector<int> &s : data.front.plan[cfg.size == 12]) for (int c : s) want[c]++;
		bool guardian = false;
		for (const Unit &o : tanks) {
			if (o.squad >= 0 && o.team == t.team && o.id != t.id) { have[o.cls_i]++; if (o.squad == t.squad && o.cls_i == GUARDIAN) guardian = true; }
			if (o.team != t.team && o.alive) foe[o.cls_i]++;
		}
		if (!guardian && have[GUARDIAN] < want[GUARDIAN]) return GUARDIAN;
		int best = t.cls_i; double bs = -1e9;
		for (int c = 0; c < CLASS_COUNT; c++) {
			double s = want[c] - have[c] + rng.range(0, 0.5);
			if (c == GUARDIAN) s -= 0.9;
			if (c == SAPPER && own[t.team] >= 3) s += 0.4;
			if ((c == STRIKER || c == TITAN) && own[t.team] < own[1 - t.team]) s += 0.4;
			if (c == HOWITZER && foe[CLASS_COUNT] >= 2) s += 0.4;
			if (c == LONGBOW && foe[TITAN] >= 3) s += 0.4;
			if (c == SCOUT && foe[LONGBOW] + foe[HOWITZER] >= 3) s += 0.4;
			if (c == t.cls_i) s += 0.25;
			if (s > bs) { bs = s; best = c; }
		}
		return best;
	}

	// Deathmatch: both sides are drawn to the same place, which moves every 45 seconds: the town, or one of the two mirrored pairs.
	bool hot(int zone) const { return hot_ == 0 ? zone == TOWN : hot_ == 1 ? zone == 1 || zone == 3 : zone == 0 || zone == 4; }
	// ---------- each side hands out sectors every few seconds ----------
	void command() {
		if (!holding() && time >= hot_until_) { hot_until_ = time + 45; hot_ = hot_ < 0 ? 0 : (hot_ + 1 + rng.below(2)) % 3; }
		for (int team = 0; team < 2; team++) {
			int used[5] = {}, held = 0;
			for (const Zone &z : zones) held += z.owner == team;
			for (int si : shuffled(int(squads[team].size()))) {
				Squad &s = squads[team][size_t(si)];
				double cx = 0, cy = 0; int n = 0;
				for (int m : s.members) if (tanks[m].alive) { cx += tanks[m].x; cy += tanks[m].y; n++; }
				if (!n && s.zone >= 0) { used[s.zone]++; continue; }
				if (n) { cx /= n; cy /= n; } else { const Point b = base(team); cx = b.x; cy = b.y; }
				if (s.order >= 0 && s.order_t > 0) { s.zone = s.order; used[s.zone]++; continue; }
				const bool with_player = player >= 0 && tanks[player].alive && tanks[player].team == team && tanks[player].squad == s.i;
				int best = 0; double bs = -1e9;
				for (const Zone &z : zones) {
					const double d = dist(cx, cy, z.x, z.y); const int foes = z.n[1 - team];
					double v;
					if (!holding()) v = (hot(z.i) ? 1.4 : 0) - d / 3200 + rng.range(0, 0.35);
					else if (z.owner != team) v = 1.05 + (z.owner < 0 ? 0.25 : 0) + (z.i == TOWN ? 0.2 : 0) + (held < 3 ? 0.15 : 0) - d / 2600 - std::max(0, foes - 3) * 0.08;
					else v = foes ? 1.25 - d / 2300 : held > 3 ? 0.42 - d / 4000 : 0.1 - d / 4000;
					if (s.zone == z.i) v += 0.28;
					v -= used[z.i] * 0.55;
					if (with_player && dist(tanks[player].x, tanks[player].y, z.x, z.y) < 620) v += 0.5;
					if (v > bs) { bs = v; best = z.i; }
				}
				s.zone = best; used[best]++;
			}
		}
	}

	// ---------- coming back ----------
	void spawn(Unit &t, bool first) override { deploy_tank(t, -1, first); }
	bool zone_spot(const Zone &z, int team, Point &out) {
		double bs = -1e9;
		for (int k = 0; k < 18; k++) {
			const double a = rng.range(0, TAU), r = rng.range(90, z.r + 120), x = z.x + std::cos(a) * r, y = z.y + std::sin(a) * r;
			if (!world.walkable(world.index_at(x, y))) continue;
			double md = 1600;
			for (const Unit &o : tanks) if (o.alive) { const double d = dist(x, y, o.x, o.y); if (o.team != team) md = std::min(md, d); else if (d < 64) md -= 900; }
			const double s = md + (team ? x - z.x : z.x - x) * 1.5;
			if (s > bs) { bs = s; out = { x, y }; }
		}
		return bs > -1e9;
	}
	void deploy_tank(Unit &t, int zone, bool first) {
		Point pt{};
		if (zone < 0 || !zone_spot(zones[size_t(zone)], t.team, pt)) {
			double bs = -1e9;
			for (const Point &p : team_spawns(t.team)) {
				double s = rng.range(0, 200);
				for (const Unit &o : tanks) if (o.id != t.id && o.alive) { const double d = dist(p.x, p.y, o.x, o.y); if (d < 70) s -= 5000; else if (t.enemy_of(o)) s += std::min(900.0, d); }
				if (s > bs) { bs = s; pt = p; }
			}
		}
		place(t, pt.x, pt.y, t.team ? PI : 0, first);
		int armories = 0;
		if (holding()) for (int i : { 1, 3 }) armories += zones[size_t(i)].owner == t.team;
		if (armories) { t.shield = 25 * armories; t.shield_t = 25; }
	}
	void ready_to_respawn(Unit &t) override {
		if (t.player && !t.bot) {
			if (deploy.open && !deploy.go && deploy.t < 12) return;
			int zone = -1;
			if (deploy.open) {
				if (deploy.cls != t.cls_i) set_class(t, deploy.cls);
				if (deploy.zone >= 0 && holding() && can_deploy(zones[size_t(deploy.zone)], t.team)) zone = deploy.zone;
			}
			deploy_tank(t, zone, false);
			deploy.open = false;
			return;
		}
		int zone = -1;
		const Squad &s = squad_of(t);
		if (holding() && s.zone >= 0) {
			const Zone &goal = zones[size_t(s.zone)];
			const Point home = base(t.team);
			double bd = dist(home.x, home.y, goal.x, goal.y) * 0.8;
			for (const Zone &q : zones) if (can_deploy(q, t.team)) { const double d = dist(q.x, q.y, goal.x, goal.y); if (d < bd && rng.chance(0.72)) { bd = d; zone = q.i; } }
		}
		if (!cfg.fixed_classes) {
			bool guardian = false;
			for (int m : s.members) guardian = guardian || tanks[m].cls_i == GUARDIAN;
			if (rng.chance(0.3) || !guardian) { const int c = pick_role(t); if (c != t.cls_i) set_class(t, c); }
		}
		deploy_tank(t, zone, false);
	}

	// ---------- points ----------
	void award(int id, int points, int what, int zone = -1, int other = -1) {
		Unit &t = tanks[id];
		t.stats.score += points;
		if (what == AW_CAPTURE) t.stats.captures++;
		if (!t.player) return;
		player_objective += points;
		if (what >= AW_REPAIR && what <= AW_SUPPRESS) player_help += points;
		emit(EV_AWARD, t.x, t.y, points, what, 0, zone, other);
	}
	void score_kill(const Unit &v, int killer) override {
		if (killer >= 0) {
			score[tanks[killer].team]++;
			if (tanks[killer].player) emit(EV_AWARD, v.x, v.y, 100, AW_KILL, 0, -1, v.id);
		}
		if (!holding()) return;
		tickets[v.team] = std::max(0, tickets[v.team] - 1);
		if (killer >= 0) for (const Zone &z : zones) if (dist(v.x, v.y, z.x, z.y) < z.r + 60) { award(killer, 40, z.owner == tanks[killer].team ? AW_DEFEND : AW_ASSAULT, z.i); break; }
	}
	bool before_kill(Unit &v, int &killer) override {
		if (v.turret_of >= 0) { // only a gun turret: no ticket, no kill
			v.alive = false; v.respawn_t = FOREVER;
			if (killer >= 0) award(owner_of(killer), 40, AW_TURRET);
			emit(EV_TURRET_GONE, v.x, v.y, 1, 0, 0, v.turret_of);
			return true;
		}
		if (killer >= 0 && tanks[killer].team != v.team) {
			const Unit &k = tanks[killer];
			if (v.mark_t > 0 && v.mark_by >= 0 && v.mark_by != killer && tanks[v.mark_by].team == k.team) { tanks[v.mark_by].stats.spots++; award(v.mark_by, 30, AW_SPOT); }
			if (k.healed_by >= 0 && k.healed_by != killer && time - k.healed_t < 4) award(k.healed_by, 25, AW_REPAIR_ASSIST);
			if (v.slow_t > 0 && v.slow_by >= 0 && v.slow_by != killer) award(v.slow_by, 25, AW_SUPPRESS);
		}
		v.mark_t = v.lance_t = 0;
		if (killer >= 0) killer = owner_of(killer);
		return false;
	}
	void after_kill(Unit &v) override {
		v.respawn_t = v.player ? 3.6 : rng.range(5.5, 7.5);
		if (!v.player || v.bot) return;
		deploy = Deploy();
		deploy.open = true; deploy.cls = v.cls_i;
		double bd = 1e9;
		if (holding()) for (const Zone &z : zones) if (can_deploy(z, v.team)) { const double d = dist(z.x, z.y, v.x, v.y); if (d < bd) { bd = d; deploy.zone = z.i; } }
	}
	void check_win() override {
		if (state == ENDED) return;
		if (holding() ? tickets[0] <= 0 || tickets[1] <= 0 : score[0] >= cfg.score_limit || score[1] >= cfg.score_limit) end_match(false);
	}

	// ---------- one step ----------
	void mode_update(double dt) override {
		for (size_t i = strikes.size(); i-- > 0;) {
			Strike &s = strikes[i];
			s.t -= dt;
			if (!s.whistled && s.t < 0.9) { s.whistled = true; emit(EV_WHISTLE, s.x, s.y); }
			if (s.t > 0) continue;
			const Strike hit = s;
			strikes.erase(strikes.begin() + std::ptrdiff_t(i));
			explode(hit.x, hit.y, hit.r, hit.dmg, hit.src, K_STRIKE);
		}
		for (Plane &p : planes) { p.t += dt; p.x += std::cos(p.a) * p.v * dt; p.y += std::sin(p.a) * p.v * dt; }
		planes.erase(std::remove_if(planes.begin(), planes.end(), [](const Plane &p) { return p.t > 4; }), planes.end());
		for (size_t i = drops.size(); i-- > 0;) {
			if ((drops[i].fall -= dt) > 0) continue;
			Drop c = drops[i];
			if (!world.walkable(world.index_at(c.x, c.y))) { const int o = world.nearest_walkable(world.index_at(c.x, c.y)); if (o >= 0) { c.x = (o % world.w + 0.5) * TILE; c.y = (o / world.w + 0.5) * TILE; } }
			drops.erase(drops.begin() + std::ptrdiff_t(i));
			emit(EV_CRATE, c.x, c.y);
			static const int LOOT[] = { P_DAMAGE, P_RAPID, P_RAILGUN, P_HOMING, P_TRIPLE, P_SPEED };
			for (int k = 0; k < 4; k++) {
				const double a = k / 4.0 * TAU + 0.6;
				double x = c.x + std::cos(a) * 44, y = c.y + std::sin(a) * 44;
				if (!world.walkable(world.index_at(x, y))) { x = c.x + std::cos(a) * 12; y = c.y + std::sin(a) * 12; } // never into the river, bots would crowd around it
				items.push_back({ next_uid_++, k ? LOOT[rng.below(6)] : int(P_REPAIR), x, y, -1, 0, 26 });
			}
		}
		if (deploy.open) deploy.t += dt;
		if (state != PLAYING) return;
		update_roles(dt);
		if (state != PLAYING) return;
		if ((command_t_ -= dt) <= 0) { command_t_ = 2.6; command(); }
		for (auto &side : squads) for (Squad &s : side) if (s.order_t > 0) s.order_t -= dt;
		if ((drop_t_ -= dt) <= 0) call_supplies();
		if (!rest_planned_ && (holding() ? std::min(tickets[0], tickets[1]) <= cfg.tickets / 2 : std::max(score[0], score[1]) >= cfg.score_limit / 2)) { rest_planned_ = true; plan_rest(); }
		update_events(dt);
		if (state != PLAYING) return;
		send_workers(dt);
		if (holding()) update_zones(dt);
	}
	// one bot of each side goes and finishes the bridge now and then
	void send_workers(double dt) {
		if ((worker_t_ -= dt) > 0) return;
		worker_t_ = 2;
		for (const Site &s : sites) {
			if (s.kind != FE_BRIDGE) continue;
			for (int team = 0; team < 2; team++) {
				int &w = worker_[s.side][team];
				if (s.state != SITE_READY || (w >= 0 && !tanks[w].alive)) w = -1;
				if (s.state != SITE_READY || w >= 0 || time < 40 || !rng.chance(0.05)) continue;
				const Point h = bridge_head(s, team);
				double bd = 1300;
				for (const Unit &t : tanks) if (t.alive && t.bot && t.team == team && t.cls_i != GUARDIAN && t.def->reach <= 0) { const double d = dist(t.x, t.y, h.x, h.y); if (d < bd) { bd = d; w = t.id; } }
			}
		}
	}
	void bridge_built(int id) override { award(id, 80, AW_BRIDGE); }
	void call_supplies() {
		drop_t_ = 46;
		for (int k = 0; k < 40; k++) {
			const double x = world.w * TILE / 2 + rng.range(-900, 900), y = rng.range(300, world.h * TILE - 300);
			if (!world.walkable(world.index_at(x, y))) continue;
			bool near = false;
			for (const Zone &z : zones) near = near || dist(z.x, z.y, x, y) < 260;
			if (near) continue;
			const double a = rng.chance(0.5) ? 0 : PI;
			drops.push_back({ x, y, 5 });
			planes.push_back({ x - std::cos(a) * 1700, y, a, 0, 900 });
			emit(EV_PLANE, x, y);
			return;
		}
	}
	void update_zones(double dt) {
		own[0] = own[1] = 0;
		for (Zone &z : zones) {
			double w[2] = { 0, 0 };
			std::vector<int> inside[2];
			z.n[0] = z.n[1] = 0; z.dug = false;
			for (const Unit &t : tanks) {
				if (!t.alive || t.turret_of >= 0 || dist(t.x, t.y, z.x, z.y) >= z.r) continue;
				z.n[t.team]++; w[t.team] += t.cls_i == STRIKER ? 1.25 : t.cls_i == SCOUT ? 0.5 : 1; inside[t.team].push_back(t.id);
				if (t.cls_i == SAPPER && t.team == z.owner) z.dug = true;
			}
			const double net = w[0] - w[1], size = std::fabs(net);
			const bool both = z.n[0] && z.n[1];
			z.contested = both; z.moving = 0;
			if (z.flash > 0) z.flash -= dt;
			if (net != 0) {
				const int team = net > 0 ? 0 : 1, sign = team ? -1 : 1;
				const double rate = sign * (size < 1 ? size : 1 + 0.45 * (std::min(3.0, size) - 1)) * (both ? 0.4 : 1) * (z.dug && team != z.owner ? 0.5 : 1) / 6.5;
				if (z.prog * sign < 1) { z.moving = sign; z.prog = clampd(z.prog + rate * dt, -1, 1); }
			} else if (!both) { const double home = z.owner == 0 ? 1 : z.owner == 1 ? -1 : 0; z.prog += clampd(home - z.prog, -0.09 * dt, 0.09 * dt); }
			if (z.owner >= 0 && z.prog * (z.owner == 0 ? 1 : -1) <= 0) {
				const int was = z.owner;
				z.owner = -1; z.flash = 1;
				for (int id : inside[1 - was]) award(id, 50, AW_NEUTRAL, z.i);
				emit(EV_ZONE, z.x, z.y, -1, was, 0, z.i);
			}
			if (z.owner < 0 && std::fabs(z.prog) >= 1) {
				z.owner = z.prog > 0 ? 0 : 1; z.flash = 1; flips++;
				for (int id : inside[z.owner]) award(id, 150, AW_CAPTURE, z.i);
				emit(EV_ZONE, z.x, z.y, z.owner, -1, 0, z.i);
				for (Squad &s : squads[z.owner]) if (s.order == z.i) { s.order = -1; s.order_t = 0; }
				command_t_ = 0;
			}
			if (z.owner >= 0) own[z.owner]++;
			if (z.i == TOWN && z.owner >= 0) for (int id : inside[z.owner]) { Unit &t = tanks[id]; if (time - t.last_damage_t > 2) t.hp = std::min(t.max_hp, t.hp + t.max_hp * 0.06 * dt); }
		}
		for (Unit &t : tanks) t.bonus_k = 1 + 0.06 * ((zones[0].owner == t.team) + (zones[4].owner == t.team));
		// whoever holds the town sees every enemy on the map every few seconds
		const int town = zones[TOWN].owner;
		if (town >= 0 && (radar_t_[town] -= dt) <= 0) {
			radar_t_[town] = 5;
			for (const Unit &t : tanks) if (t.alive && t.team != town && !t.cloaked()) radio(town, t);
			radar_ping = town == 0 ? 1.6 : 0;
		}
		if (radar_ping > 0) radar_ping -= dt;
		// the side with fewer sectors loses tickets
		const int lead = own[0] - own[1];
		bleed = lead == 0 ? -1 : lead > 0 ? 1 : 0;
		if (lead != 0) {
			static const double EVERY[] = { 0, 3.4, 2.2, 1.5, 1.1, 0.6 };
			bleed_t_ += dt;
			if (bleed_t_ >= EVERY[std::min(5, std::abs(lead))]) { bleed_t_ = 0; tickets[bleed] = std::max(0, tickets[bleed] - 1); check_win(); if (state == ENDED) return; }
		}
		static const double STEPS[] = { 0.5, 0.25, 0.1 };
		for (int k = 0; k < 3; k++) for (int team = 0; team < 2; team++) if (!warned_side_[team][k] && tickets[team] <= cfg.tickets * STEPS[k]) { warned_side_[team][k] = true; emit(EV_WARN, 0, 0, tickets[team], k, 0, team); }
		// support fire for the side that is behind
		if ((artillery_t_ -= dt) > 0) return;
		artillery_t_ = 38;
		const double gap = double(tickets[0] - tickets[1]) / cfg.tickets;
		const int team = gap < -0.12 ? 0 : gap > 0.12 ? 1 : -1;
		if (team < 0) return;
		int best = -1; double bs = -1e9;
		for (const Zone &z : zones) if (z.owner == 1 - team && z.n[1 - team] >= z.n[team]) { const double s = z.n[1 - team] + rng.range(-0.5, 0.5); if (s > bs) { bs = s; best = z.i; } }
		if (best >= 0) barrage(team, zones[size_t(best)]);
	}

	// ---------- the seven roles ----------
	bool knows(int team, const Unit &o) const { return o.mark_t > 0 || time - intel(team, o.id).t < 0.7; }
	bool open_line(const Unit &t, double x, double y) const { return world.walkable(world.index_at(x, y)) && world.los(t.x, t.y, x, y); }
	bool special_fire(Unit &t) override {
		if (t.def->lob_r <= 0) return false;
		Point at{ t.lob_x, t.lob_y };
		int target;
		const bool aimed = t.has_lob_aim && !is_person(t);
		t.has_lob_aim = false;
		t.fire_t = t.reload = t.def->fire_cd * (t.p_rapid > 0 ? 0.6 : 1); t.spawn_prot = 0; t.reveal_t = 1.2;
		const double a = t.turret;
		const Point m = muzzle(t);
		t.recoil = t.def->recoil; t.vx -= std::cos(a) * t.def->kick; t.vy -= std::sin(a) * t.def->kick; t.stats.shots++;
		t.heat = std::min(1.0, t.heat + t.def->fire_cd * 0.5);
		if (aimed || lob_point(t, nullptr, at, target)) {
			const double d = dist(t.x, t.y, at.x, at.y);
			for (int i = 0; i < (t.weapon == W_TRIPLE ? 3 : 1); i++) {
				const double b = rng.range(0, TAU), o = i ? 80 : 0;
				lobs.push_back({ ++lob_id_, m.x, m.y, at.x + std::cos(b) * o, at.y + std::sin(b) * o, 0, 0.7 + d / 1500 + i * 0.16, t.id, t.team, false, t.def->lob_r, t.def->dmg * (t.p_damage > 0 ? 1.75 : 1), 60 + d * 0.26 });
			}
		}
		emit(EV_LOB, m.x, m.y, a, 0, 0, t.id);
		shot_heard(t);
		return true;
	}
	void role_ability(Unit &t) override {
		const FrontData &f = data.front;
		if (t.def->ability == A_SHIELD_WAVE) {
			int n = 0;
			emit(EV_SHIELD_WAVE, t.x, t.y, f.wave_r, 0, 0, t.id);
			for (Unit &o : tanks) {
				if (!o.alive || o.team != t.team || dist(o.x, o.y, t.x, t.y) >= f.wave_r) continue;
				const double v = o.id == t.id ? f.wave_amount * 0.6 : f.wave_amount;
				if (o.shield <= v) { o.shield = v; o.shield_t = f.wave_time; o.shield_by = t.id; }
				if (o.id != t.id && o.turret_of < 0) { n++; if (o.player) emit(EV_HEALED, o.x, o.y, v, 1, 0, o.id, t.id); }
			}
			if (n) award(t.id, 10 * n, AW_WAVE);
		} else if (t.def->ability == A_TURRET) put_turret(t);
		else if (t.def->ability == A_LANCE) {
			t.lance_t = f.lance_charge; t.fire_t = std::max(t.fire_t, f.lance_charge + 0.35); t.spawn_prot = 0; t.reveal_t = 1.2;
			emit(EV_LANCE, t.x, t.y, 0, 0, 0, t.id);
		} else if (t.def->ability == A_SMOKE) {
			Point at{ t.smoke_x, t.smoke_y };
			int target;
			if (!t.has_smoke_aim && !lob_point(t, nullptr, at, target)) at = { t.x + std::cos(t.turret) * 400, t.y + std::sin(t.turret) * 400 };
			t.has_smoke_aim = false;
			const double d = dist(t.x, t.y, at.x, at.y);
			lobs.push_back({ ++lob_id_, t.x, t.y, at.x, at.y, 0, 0.6 + d / 1700, t.id, t.team, true, f.smoke_r, 0, 50 + d * 0.22 });
			t.recoil = 9;
			emit(EV_LOB, t.x, t.y, t.turret, 1, 0, t.id);
		}
	}
	void fire_lance(Unit &t) {
		const Point m = safe_muzzle(t);
		const double a = t.turret;
		fire_rail(t, m.x, m.y, a, data.front.lance_dmg * (t.p_damage > 0 ? 1.75 : 1), true);
		t.stats.shots++; t.recoil = 13; t.vx -= std::cos(a) * 70; t.vy -= std::sin(a) * 70;
		shot_heard(t);
	}
	void land(const Lob &l) {
		if (l.smoke) { smokes.push_back({ l.x1, l.y1, l.r, data.front.smoke_t, data.front.smoke_t, l.team, rng.range(0, 100) }); emit(EV_SMOKE, l.x1, l.y1, l.r); return; }
		int n = 0;
		for (Unit &o : tanks) {
			if (!o.alive || o.turret_of >= 0 || !tanks[l.src].enemy_of(o) || o.spawn_prot > 0 || dist(o.x, o.y, l.x1, l.y1) >= l.r + o.r()) continue;
			o.slow_t = std::max(o.slow_t, 2.0); o.slow_k = 0.6; o.slow_by = l.src; n++;
		}
		if (n) tanks[l.src].stats.hits++;
		if (n > 1) award(l.src, 8 * n, AW_SUPPRESS);
		explode(l.x1, l.y1, l.r, l.dmg, l.src, K_STRIKE);
	}
	double mod_damage(const Unit &t, double dmg, int src, int kind) override {
		if (src < 0) return dmg;
		const Unit &s = tanks[src];
		const FrontData &f = data.front;
		if (t.mark_t > 0 && s.cls_i != SCOUT) dmg *= f.mark_dmg;
		if (t.cls_i == TITAN && (kind == K_SHELL || kind == K_MISSILE)) {
			const double a = std::atan2(s.y - t.y, s.x - t.x);
			if (std::fabs(ang_diff(t.angle, a)) < f.front_arc) { dmg *= f.front_damage; emit(EV_ARMOR, t.x + std::cos(a) * t.r(), t.y + std::sin(a) * t.r(), a, 0, 0, t.id); } else dmg *= f.side_damage;
		}
		return dmg;
	}
	void on_absorb(Unit &t, double v) override {
		if (t.shield_by < 0) return;
		Unit &s = tanks[t.shield_by];
		s.stats.shielded += v;
		if (s.id == t.id) return;
		s.shield_sum += v;
		if (s.shield_sum >= 25) { s.shield_sum -= 25; award(s.id, 20, AW_SHIELD); }
	}
	void update_roles(double dt) {
		const FrontData &f = data.front;
		if (player >= 0 && tanks[player].alive && !tip_seen_[tanks[player].cls_i]) { tip_seen_[tanks[player].cls_i] = true; emit(EV_TIP, 0, 0, tanks[player].cls_i); }
		const bool tick = (mark_tick_ -= dt) <= 0;
		if (tick) mark_tick_ = 0.12;
		for (Unit &t : tanks) {
			if (t.mark_t > 0) { t.mark_t -= dt; if (tick && t.alive) radio(1 - t.team, t); }
			if (!t.alive) { t.heal_target = -1; continue; }
			if (t.cls_i == SCOUT && tick) for (Unit &o : tanks) {
				if (!o.alive || o.team == t.team) continue;
				const double d = dist(t.x, t.y, o.x, o.y);
				if (d >= f.mark_r || !can_see(t, o, d) || !world.los(t.x, t.y, o.x, o.y)) continue;
				if (o.mark_t <= 0 && t.player) emit(EV_SPOTTED, o.x, o.y, 0, 0, 0, o.id);
				o.mark_t = f.mark_t; o.mark_by = t.id;
			}
			if (t.lance_t > 0 && (t.lance_t -= dt) <= 0) { t.lance_t = 0; fire_lance(t); }
			if (t.cls_i == GUARDIAN) repair_beam(t, dt);
			const double road = t.cls_i == TITAN && t.reveal_t < -1 && time - t.last_damage_t > 2.5 ? f.road_speed : 1;
			t.road_k += clampd(road - t.road_k, -dt * 2, dt * 0.5);
		}
		for (size_t i = lobs.size(); i-- > 0;) {
			if ((lobs[i].t += dt) < lobs[i].total) continue;
			const Lob l = lobs[i];
			lobs.erase(lobs.begin() + std::ptrdiff_t(i));
			land(l);
		}
		for (Smoke &s : smokes) s.t -= dt;
		smokes.erase(std::remove_if(smokes.begin(), smokes.end(), [](const Smoke &s) { return s.t <= 0; }), smokes.end());
	}
	bool can_heal(const Unit &t, const Unit &o) const {
		const double r = data.front.heal_range;
		return o.alive && o.id != t.id && o.team == t.team && o.hp < o.max_hp && dist2(t.x, t.y, o.x, o.y) < r * r && world.los(t.x, t.y, o.x, o.y);
	}
	void repair_beam(Unit &t, double dt) {
		int o = t.heal_target;
		if (o >= 0 && (!tanks[o].alive || tanks[o].hp >= tanks[o].max_hp)) o = -1;
		if ((t.heal_check -= dt) <= 0) {
			t.heal_check = 0.2;
			if (o >= 0 && !can_heal(t, tanks[o])) o = -1;
			if (o < 0) {
				double bs = 1e9;
				for (const Unit &q : tanks) {
					if (q.team != t.team || !can_heal(t, q) || (q.healed_by >= 0 && q.healed_by != t.id && time - q.healed_t < 0.25)) continue;
					const double s = q.hp / q.max_hp + (q.turret_of >= 0 ? 0.5 : 0);
					if (s < bs) { bs = s; o = q.id; }
				}
			}
		}
		if (o >= 0 && tanks[o].healed_by != t.id && time - tanks[o].healed_t < 0.1) o = -1; // one beam per tank, first come first served
		t.heal_target = o;
		if (o < 0) return;
		Unit &q = tanks[o];
		const double v = std::min(q.max_hp - q.hp, data.front.heal_rate * (time - q.last_damage_t < 1.6 ? data.front.heal_busy : 1) * dt);
		q.hp += v; q.healed_by = t.id; q.healed_t = time; t.stats.heal += v; t.heal_sum += v;
		if (t.heal_sum >= 30) { t.heal_sum -= 30; award(t.id, 25, AW_REPAIR); if (t.player) emit(EV_HEALED, q.x, q.y, 30, 0, 0, q.id, t.id); }
		if (q.player && (q.heal_shown += v) >= 15) { q.heal_shown = 0; emit(EV_HEALED, q.x, q.y, 15, 0, 0, q.id, t.id); }
	}

	// ---------- gun turrets ----------
	void think_extra(double dt) override {
		for (int i = count(); i < count() * 2; i++) {
			Unit &t = tanks[i];
			t.input.fire = false;
			if (!t.alive) continue;
			if ((t.life -= dt) <= 0) { t.alive = false; t.respawn_t = FOREVER; emit(EV_TURRET_GONE, t.x, t.y, 0, 0, 0, t.turret_of); continue; }
			if ((t.think_t -= dt) <= 0 || t.target_i < 0 || !tanks[t.target_i].alive) {
				t.think_t = 0.25;
				int best = -1; double bd = 430;
				for (const Unit &o : tanks) {
					if (!o.alive || !t.enemy_of(o)) continue;
					const double d = dist(t.x, t.y, o.x, o.y);
					if (d < bd && can_see(t, o, d) && world.los(t.x, t.y, o.x, o.y)) { bd = d; best = o.id; }
				}
				if (best >= 0 && best != t.target_i) t.lock_t = 0.35;
				t.target_i = best;
				if (best >= 0) radio(t.team, tanks[best]);
			}
			if (t.target_i < 0) { t.input.aim = t.turret + 0.4 * dt; continue; }
			t.lock_t -= dt;
			const Unit &o = tanks[t.target_i];
			const double ti = dist(t.x, t.y, o.x, o.y) / t.def->bullet_speed;
			t.input.aim = std::atan2(o.y + o.vy * ti * 0.7 - t.y, o.x + o.vx * ti * 0.7 - t.x);
			t.input.fire = t.lock_t <= 0 && std::fabs(ang_diff(t.turret, t.input.aim)) < 0.12;
		}
	}

public:
	// ---------- how bots play their role ----------
	bool zone_circle(int i, double &x, double &y, double &r) const override { if (i < 0 || i >= int(zones.size())) return false; const Zone &z = zones[size_t(i)]; x = z.x; y = z.y; r = z.r; return true; }
	double target_bias(const Unit &t, const Unit &o) const override {
		double k = o.turret_of >= 0 ? 0.6 : o.cls_i == GUARDIAN ? 1.2 : 1;
		if (t.cls_i == SCOUT && (o.cls_i == LONGBOW || o.cls_i == HOWITZER)) k *= 1.4;
		else if (t.cls_i == LONGBOW && o.cls_i == TITAN) k *= 1.35;
		else if (t.cls_i == GUARDIAN) k *= 0.6;
		return k;
	}
	void mode_goals(Bot &b, std::vector<Goal> &opts, int foe) override {
		const Unit &t = tanks[b.me];
		if (t.squad < 0 || squad_of(t).zone < 0) return;
		const Zone &z = zones[size_t(squad_of(t).zone)];
		const double d = dist(t.x, t.y, z.x, z.y);
		const bool inside = d < z.r * 0.9, need = holding() && (z.owner != t.team || std::fabs(z.prog) < 0.99 || z.n[1 - t.team] > 0);
		Goal go;
		go.type = G_ZONE; go.zone = z.i; go.x = z.x; go.y = z.y;
		go.score = need ? (inside ? 124 : 74) : inside ? 30 : holding() ? 60 : 44;
		if (foe >= 0 && holding()) { const Memory &m = b.mem[foe]; if (dist(t.x, t.y, m.x, m.y) > 480 && dist(m.x, m.y, z.x, z.y) > z.r + 240) for (Goal &o : opts) if (o.type == G_ATTACK) o.score *= 0.5; }
		if (b.goal.type == G_ZONE) for (Goal &o : opts) if (o.type == G_ITEM && dist(t.x, t.y, o.x, o.y) > 420) o.score *= 0.45;
		if (t.def->reach > 0 && holding()) { // long guns stay behind the sector instead of driving into it
			const int foes = z.n[1 - t.team];
			const bool back = t.def->lob_r > 0 ? z.owner == t.team || foes > 0 : z.owner == t.team ? foes == 0 : foes > z.n[t.team] + 1;
			if (back) { const Point h = hold_spot(z, t.team, t.def->lob_r > 0 ? 520 : 460); go.hold = true; go.x = h.x; go.y = h.y; go.score = std::min(go.score, 74.0); }
		} else if (t.cls_i == SAPPER && z.owner == t.team && d < z.r) go.score = std::max(go.score, 80.0);
		opts.push_back(go);
		if (t.cls_i == GUARDIAN) guard(b, opts);
		for (const Site &s : sites) if (s.kind == FE_BRIDGE && s.state == SITE_READY && worker_[s.side][t.team] == t.id) {
			const Point h = bridge_head(s, t.team);
			Goal w;
			w.type = G_WORK; w.score = 90; w.x = h.x; w.y = h.y;
			opts.push_back(w);
		}
	}
	Point support_move(Bot &b, double dt) override {
		const Unit &t = tanks[b.me], &o = tanks[b.goal.target];
		if (!o.alive) { b.think_t = 0; return { 0, 0 }; }
		const Memory *foe = nullptr; double bd = 900;
		for (const Unit &e : tanks) { const Memory &m = b.mem[e.id]; if (m.known && e.alive) { const double d = dist(o.x, o.y, m.x, m.y); if (d < bd) { bd = d; foe = &m; } } }
		const double a = foe ? std::atan2(o.y - foe->y, o.x - foe->x) : o.angle + PI;
		double x = o.x + std::cos(a) * 105, y = o.y + std::sin(a) * 105;
		if (!open_line(o, x, y)) { x = o.x; y = o.y; }
		const Point mv = b.move_to(*this, x, y, dt, 42);
		if (mv.x != 0 || mv.y != 0 || !foe) return mv;
		return { std::cos(time * 1.7 + t.id) * 0.4, std::sin(time * 1.3 + t.id * 2) * 0.4 };
	}
	bool bot_lob(const Unit &t, const Skill &skill, Point &out) override { int target; return lob_point(t, &skill, out, target); }
	bool bot_ability(Bot &b, int foe) override {
		Unit &t = tanks[b.me];
		const Memory *m = foe >= 0 ? &b.mem[foe] : nullptr;
		const int zi = t.squad >= 0 ? squad_of(t).zone : -1;
		if (t.def->ability == A_SHIELD_WAVE) {
			double n = 0;
			for (const Unit &o : tanks) if (o.alive && o.team == t.team && o.turret_of < 0 && dist(o.x, o.y, t.x, t.y) < data.front.wave_r && time - o.last_damage_t < 1.8 && o.shield < 20) n += o.hp < o.max_hp * 0.5 ? 1.5 : 1;
			return n >= 1.5;
		}
		if (t.def->ability == A_TURRET) {
			const Unit &g = tanks[t.id + count()];
			if (g.alive && dist(g.x, g.y, t.x, t.y) < 520 && g.life > 12) return false;
			if (holding()) return zi >= 0 && dist(t.x, t.y, zones[size_t(zi)].x, zones[size_t(zi)].y) < ZONE_R * 0.95 && (zones[size_t(zi)].owner == t.team || m);
			return m && dist(t.x, t.y, m->x, m->y) < 520;
		}
		if (t.def->ability == A_LANCE) {
			if (!m) return false;
			const double d = dist(t.x, t.y, m->x, m->y);
			return d > 220 && d < 1150 && std::fabs(ang_diff(t.turret, t.input.aim)) < 0.05 && (tanks[foe].cls_i == TITAN || tanks[foe].hp <= data.front.lance_dmg || rng.chance(0.35));
		}
		if (t.def->ability == A_SMOKE && holding()) { // covers an attack on a sector from the enemy's side
			int best = -1, bs = 1;
			for (const Zone &q : zones) {
				const double d = dist(t.x, t.y, q.x, q.y);
				if (d < 240 || d > 1150 || q.owner == t.team) continue;
				int near = 0;
				for (const Unit &o : tanks) near += o.alive && o.team == t.team && o.id != t.id && dist(o.x, o.y, q.x, q.y) < 420;
				if (near > bs) { bs = near; best = q.i; }
			}
			if (best < 0) return false;
			const Zone &q = zones[size_t(best)];
			for (const Smoke &s : smokes) if (dist(s.x, s.y, q.x, q.y) < 260) return false;
			const Point e = base(1 - t.team);
			const double a = std::atan2(e.y - q.y, e.x - q.x);
			t.has_smoke_aim = true; t.smoke_x = q.x + std::cos(a) * 170; t.smoke_y = q.y + std::sin(a) * 170;
			return true;
		}
		return false;
	}

private:
	double bleed_t_ = 0, command_t_ = 0, drop_t_ = 0, artillery_t_ = 0, radar_t_[2] = {}, mark_tick_ = 0;
	int lob_id_ = 0, hold_version_ = -1, hot_ = -1;
	double hot_until_ = 0, worker_t_ = 0;
	bool rest_planned_ = false;
	int worker_[2][2] = { { -1, -1 }, { -1, -1 } };   // bridge in the west or east, side
	bool warned_side_[2][3] = {}, tip_seen_[CLASS_COUNT + 1] = {};
	struct Hold { bool known = false; Point p{}; };
	Hold holds_[5][2][2];

	// a place at distance d behind a sector, seen from the own base, with a view of it
	Point hold_spot(const Zone &z, int team, double d) {
		if (hold_version_ != world.version) { hold_version_ = world.version; for (auto &a : holds_) for (auto &b : a) for (Hold &h : b) h.known = false; }
		Hold &h = holds_[z.i][team][d > 500];
		if (h.known) return h.p;
		const Point home = base(team);
		const double a0 = std::atan2(home.y - z.y, home.x - z.x);
		double bs = -1e9;
		h.known = true; h.p = { z.x, z.y };
		for (int i = -4; i <= 4; i++) for (double k : { 0.8, 1.0, 1.15 }) {
			const double a = a0 + i * 0.24, x = z.x + std::cos(a) * d * k, y = z.y + std::sin(a) * d * k;
			if (x < 0 || y < 0 || x >= world.w * TILE || y >= world.h * TILE || !world.walkable(world.index_at(x, y))) continue;
			const double s = (world.los(x, y, z.x, z.y) ? 3 : 0) - std::abs(i) * 0.4 - std::fabs(k - 1);
			if (s > bs) { bs = s; h.p = { x, y }; }
		}
		return h.p;
	}
	// a Guardian follows the ally that needs it most
	void guard(Bot &b, std::vector<Goal> &opts) {
		const Unit &t = tanks[b.me];
		int best = -1; double bs = 26;
		for (const Unit &o : tanks) {
			if (o.id == t.id || !o.alive || o.team != t.team || o.turret_of >= 0 || (o.cls_i == GUARDIAN && o.hp > o.max_hp * 0.5)) continue;
			const double d = dist(t.x, t.y, o.x, o.y);
			if (d > 1000) continue;
			double s = (1 - o.hp / o.max_hp) * 120 + (time - o.last_damage_t < 3 ? 26 : 0) + (o.squad == t.squad ? 22 : 0) + (o.player ? 14 : 0) + (o.cls_i == TITAN ? 14 : o.cls_i == STRIKER ? 6 : 0) - d * 0.055 + (o.id == b.ward ? 12 : 0);
			for (const Unit &q : tanks) if (q.id != t.id && q.cls_i == GUARDIAN && q.alive && q.bot && q.team == t.team && bots[q.id].ward == o.id) s -= 45;
			if (s > bs) { bs = s; best = o.id; }
		}
		b.ward = best;
		if (best < 0) return;
		Goal g;
		g.type = G_SUPPORT; g.score = 68 + bs * 0.75; g.target = best; g.x = tanks[best].x; g.y = tanks[best].y;
		opts.push_back(g);
	}
};
} // namespace tt
