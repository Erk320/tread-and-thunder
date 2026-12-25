// Battle core, part 3: the bots. Included by battle.hpp.
// Ported from web-version/src/07_ai.js: seeing and hearing, choosing goals, driving, dodging, cover, bank shots.
#pragma once
#include "battle.hpp"

namespace tt {
inline void Bot::init(Battle &g, int tank, const Skill &s, const Personality &p) {
	*this = Bot();
	me = tank; skill = s; pers = p;
	mem.assign(g.tanks.size(), Memory());
	think_t = g.rng.range(0, 0.3); perceive_t = g.rng.range(0, 0.12);
	aim_phase = g.rng.range(0, TAU); aim_seed = g.rng.range(0, 100);
	strafe_dir = g.rng.chance(0.5) ? 1 : -1; strafe_t = g.rng.range(0.8, 2);
}
inline void Bot::reset(Battle &g) {
	for (Memory &m : mem) m = Memory();
	goal = Goal(); has_path = false; target = -1; attacking = false;
	has_retreat = has_roam = has_heard = has_cover = has_bank = false;
	dodge_t = unstick_t = 0; ward = zone_pt_of = -1; has_lob = false;
	last_x = g.tanks[me].x; last_y = g.tanks[me].y;
	think_t = g.rng.range(0.05, 0.25);
}
inline void Bot::update(Battle &g, double dt) {
	if (!g.tanks[me].alive) return;
	if ((perceive_t -= dt) <= 0) { perceive_t = 0.1 + g.rng.range(0, 0.05); perceive(g); }
	if ((think_t -= dt) <= 0) { think_t = skill.think * g.rng.range(0.8, 1.2); decide(g); }
	act(g, dt);
}

// ---------- seeing and hearing ----------
inline void Bot::perceive(Battle &g) {
	const Unit &t = g.tanks[me];
	const double sight = 860 * skill.vision * t.def->sight * g.sight, now = g.time;
	for (const Unit &o : g.tanks) {
		if (o.id == me || !t.enemy_of(o)) continue;
		Memory &m = mem[o.id];
		if (!o.alive) { m.known = m.visible = false; continue; }
		const double d = dist(t.x, t.y, o.x, o.y);
		if (d < sight && g.can_see(t, o, d) && g.world.los(t.x, t.y, o.x, o.y)) {
			if (!m.known || !m.visible) m.first_seen = now;
			m.known = m.visible = true;
			m.x = o.x; m.y = o.y; m.vx = o.vx; m.vy = o.vy; m.seen = now;
			if (g.team_mode()) g.radio(t.team, o);
		} else if (m.known) {
			m.visible = false;
			if (now - m.seen > 7) m.known = false;
		}
	}
	if (g.team_mode()) for (const Unit &o : g.tanks) { // what team mates report
		if (!o.alive || !t.enemy_of(o)) continue;
		const Battle::Intel &info = g.intel(t.team, o.id);
		if (now - info.t > 2.5) continue;
		Memory &m = mem[o.id];
		if (!m.known) { m = Memory(); m.known = true; m.first_seen = now; m.seen = info.t - 0.3; m.x = info.x; m.y = info.y; }
		else if (!m.visible && info.t > m.seen) { m.x = info.x; m.y = info.y; m.seen = info.t; }
	}
	if (dodge_t <= 0 && skill.dodge > 0) scan_threats(g);
}
inline void Bot::scan_threats(Battle &g) {
	Unit &t = g.tanks[me];
	Bullet *best = nullptr;
	double best_t = 1, bx = 0, by = 0;
	for (Bullet &b : g.bullets) {
		if (!b.alive || b.owner == me || !g.tanks[b.owner].enemy_of(t)) continue;
		const double v2 = b.vx * b.vx + b.vy * b.vy;
		if (v2 < 1) continue;
		const double tc = ((t.x - b.x) * b.vx + (t.y - b.y) * b.vy) / v2;
		if (tc < 0 || tc > 0.7 || tc >= best_t) continue;
		const double cx = b.x + b.vx * tc - t.x, cy = b.y + b.vy * tc - t.y, rr = t.r() + b.r + 10;
		if (cx * cx + cy * cy > rr * rr) continue;
		best_t = tc; best = &b; bx = cx; by = cy;
	}
	if (!best || best->rolled[size_t(me)]) return;
	best->rolled.set(size_t(me)); // one decision per shell
	if (!g.rng.chance(skill.dodge)) return;
	const double vl = std::hypot(best->vx, best->vy);
	double px = -best->vy / vl, py = best->vx / vl;
	if (px * bx + py * by > 0) { px = -px; py = -py; }
	if (!g.world.walk_line(t.x, t.y, t.x + px * 60, t.y + py * 60, t.r() * 0.8)) { px = -px; py = -py; }
	dodge_x = px; dodge_y = py; dodge_t = 0.3;
	if (t.def->ability == A_DASH && t.ability_t <= 0 && best_t < 0.4 && g.rng.chance(skill.abil * 0.7)) { t.input.mx = px; t.input.my = py; t.input.ability = true; }
}
inline void Bot::hear(Battle &g, const Unit &src) {
	Memory &m = mem[src.id];
	if (m.known && m.visible) return;
	if (!has_heard || g.time - heard_t > 2) { has_heard = true; heard_x = src.x + g.rng.range(-50, 50); heard_y = src.y + g.rng.range(-50, 50); heard_t = g.time; }
	if (m.known) { m.x = src.x; m.y = src.y; m.seen = std::max(m.seen, g.time - 1.5); }
}
inline void Bot::on_damaged(Battle &g, int src) {
	if (src < 0 || src == me || !g.tanks[src].alive) return;
	const Unit &s = g.tanks[src];
	last_attacker = src; last_attack_t = g.time;
	Memory &m = mem[src];
	if (!m.known) { m = Memory(); m.known = true; m.first_seen = g.time - skill.react * 0.4; }
	if (!m.visible) { m.x = s.x + g.rng.range(-50, 50); m.y = s.y + g.rng.range(-50, 50); m.seen = g.time; }
	think_t = std::min(think_t, 0.06);
}
inline void Bot::on_teleport() {
	if (has_path && path_i < path.size() && path[path_i].tp) path_i++;
	else has_path = false;
}

// ---------- choosing what to do ----------
inline double Bot::item_value(const Unit &t, int type) const {
	const double hp = t.hp / t.max_hp;
	if (t.def->lob_r > 0 && type < P_COUNT && power_weapon(type) != W_NONE && type != P_TRIPLE) return 0;
	switch (type) {
		case P_REPAIR: return hp > 0.95 ? 0 : (1 - hp) * 2.4 + 0.1;
		case P_SCRAP: return hp > 0.97 ? 0 : (1 - hp) * 1.4;
		case P_SHIELD: return t.shield > 20 ? 0.15 : 0.95 + (1 - hp) * 0.4;
		case P_SPEED: return t.p_speed > 2 ? 0.1 : 0.55;
		case P_RAPID: return t.p_rapid > 2 ? 0.15 : 0.9;
		case P_DAMAGE: return t.p_damage > 2 ? 0.15 : 1;
		case P_CLOAK: return t.p_cloak > 2 ? 0.1 : 0.65;
		default: return t.weapon != W_NONE ? 0.3 : 1;
	}
}
inline void Bot::decide(Battle &g) {
	const Unit &t = g.tanks[me];
	const double now = g.time, hp = t.hp / t.max_hp;
	options.clear();
	auto offer = [&](const Goal &o) { options.push_back(o); };
	int foe = -1, threats = 0;
	double foe_s = 0;
	for (const Unit &o : g.tanks) {
		const Memory &m = mem[o.id];
		if (!m.known || !o.alive) continue;
		const double age = now - m.seen, d = dist(t.x, t.y, m.x, m.y);
		if (age > 5) continue;
		if (m.visible && d < 700) threats++;
		double s = 100 * pers.aggro * (m.visible ? 1 : clampd(0.65 - age * 0.1, 0.15, 0.6)) * clampd(1.25 - d / 1200, 0.25, 1.15) * (1 + (1 - o.hp / o.max_hp) * 0.7);
		if (o.id == last_attacker && now - last_attack_t < 4) s *= 1.45;
		if (o.id == target) s *= 1.2;
		if (o.player) s *= skill.player_bias;
		if (g.team_mode()) s *= 1 + 0.22 * g.focus_count(t.team, o.id, me);
		if (hp < 0.3) s *= 0.6;
		s *= g.target_bias(t, o);
		if (s > foe_s) { foe_s = s; foe = o.id; }
	}
	if (foe >= 0) { Goal a; a.type = G_ATTACK; a.score = foe_s; a.target = foe; offer(a); }

	auto consider = [&](int uid, int type, double x, double y) {
		const double v = item_value(t, type), d = dist(t.x, t.y, x, y);
		if (v <= 0.05 || d > 1500) return;
		Goal i;
		i.type = G_ITEM; i.item = uid; i.x = x; i.y = y;
		i.score = 85 * pers.greed * skill.pickup * v * clampd(1.3 - d / 1100, 0.15, 1.3);
		for (const Memory &m : mem) if (m.known && m.visible && dist(m.x, m.y, x, y) < d * 0.7) { i.score *= 0.6; break; }
		offer(i);
	};
	for (const Item &it : g.items) if (it.active) consider(it.uid, it.type, it.x, it.y);
	for (const Scrap &s : g.scraps) consider(s.uid, P_SCRAP, s.x, s.y);
	if (hp < 0.38 * pers.caution && threats > 0) { Goal r; r.type = G_RETREAT; r.score = 130 * pers.caution * (1 - hp) + threats * 10; offer(r); }
	if (has_heard && now - heard_t < 6) { Goal i; i.type = G_INVESTIGATE; i.score = 38; i.x = heard_x; i.y = heard_y; offer(i); }
	if (g.team_mode()) {
		Goal r; Point c;
		if (g.team_centre(t.team, me, c) && dist(t.x, t.y, c.x, c.y) > 650) { r.type = G_REGROUP; r.score = 30 * pers.team; r.x = c.x; r.y = c.y; offer(r); }
	}
	g.mode_goals(*this, options, foe);
	Goal roam;
	roam.type = G_ROAM; roam.score = 18;
	offer(roam);
	Goal best;
	double best_eff = -1;
	for (const Goal &o : options) {
		const bool same = o.type == goal.type && (o.type != G_ITEM || o.item == goal.item);
		const double s = o.score * (same ? 1.18 : 1); // sticking to a plan beats changing it all the time
		if (s > best_eff) { best_eff = s; best = o; }
	}
	set_goal(g, best);
}
inline void Bot::set_goal(Battle &g, const Goal &o) {
	const Unit &t = g.tanks[me];
	const bool changed = goal.type != o.type;
	goal = o;
	attacking = o.type == G_ATTACK;
	target = attacking ? o.target : -1;
	if (o.type == G_RETREAT && (changed || !has_retreat)) { retreat_pt = pick_retreat(g); has_retreat = true; }
	if (o.type == G_ROAM && (!has_roam || dist(t.x, t.y, roam_pt.x, roam_pt.y) < 80)) { roam_pt = pick_roam(g); has_roam = true; }
	if (o.type == G_INVESTIGATE && dist(t.x, t.y, o.x, o.y) < 80) has_heard = false;
}
inline Point Bot::pick_roam(Battle &g) {
	const Unit &t = g.tanks[me];
	struct Cand { Point p; double w; };
	std::vector<Cand> all, far;
	for (const Spot &s : g.spots) all.push_back({ { s.x, s.y }, s.item >= 0 ? 3.0 : 1.5 });
	for (int i = 0; i < 4; i++) all.push_back({ g.random_open_point(), 1 });
	all.push_back({ { g.world.w * TILE / 2, g.world.h * TILE / 2 }, 1.2 });
	for (const Cand &c : all) if (dist(c.p.x, c.p.y, t.x, t.y) > 300) far.push_back(c);
	const std::vector<Cand> &list = far.empty() ? all : far;
	double sum = 0;
	for (const Cand &c : list) sum += c.w;
	double r = g.rng.next() * sum;
	for (const Cand &c : list) if ((r -= c.w) <= 0) return c.p;
	return list[0].p;
}
inline Point Bot::pick_retreat(Battle &g) {
	const Unit &t = g.tanks[me];
	struct Cand { Point p; double bonus; };
	std::vector<Cand> cands;
	std::vector<const Memory *> threats;
	for (const Memory &m : mem) if (m.known && (m.visible || g.time - m.seen < 2)) threats.push_back(&m);
	for (const Item &i : g.items) if (i.active && i.spot >= 0 && (i.type == P_REPAIR || i.type == P_SHIELD)) cands.push_back({ { i.x, i.y }, 450 });
	for (const Scrap &s : g.scraps) cands.push_back({ { s.x, s.y }, 250 });
	if (g.team_mode()) {
		for (const Unit &a : g.tanks) if (a.id != me && a.alive && a.team == t.team) cands.push_back({ { a.x, a.y }, 220 });
		for (const Point &p : g.team_spawns(t.team)) cands.push_back({ p, 120 });
	}
	for (int i = 0; i < 6; i++) cands.push_back({ g.random_open_point(), 0 });
	Point best = cands[0].p;
	double bs = -1e9;
	for (const Cand &c : cands) {
		double md = 2000;
		for (const Memory *m : threats) md = std::min(md, dist(c.p.x, c.p.y, m->x, m->y));
		double s = md + c.bonus - dist(t.x, t.y, c.p.x, c.p.y) * 0.6;
		if (!threats.empty() && !g.world.los(threats[0]->x, threats[0]->y, c.p.x, c.p.y)) s += 200;
		if (s > bs) { bs = s; best = c.p; }
	}
	return best;
}
inline double Bot::preferred_range(const Unit &t) const {
	double r = t.def->bot_range * pers.range;
	if (t.weapon == W_RAILGUN) r = 600;
	else if (t.weapon == W_TRIPLE) r = std::min(r, 270.0);
	else if (t.weapon == W_HOMING) r = std::max(r, 420.0);
	return clampd(r, 180, t.def->reach > 0 ? 820 : 650);
}

// ---------- getting there ----------
inline const std::vector<float> *Bot::danger_grid(Battle &g) {
	const World &w = g.world;
	const Unit &t = g.tanks[me];
	if (danger.size() != w.tiles.size()) { danger.assign(w.tiles.size(), 0.0f); danger_idx.clear(); }
	for (int i : danger_idx) danger[size_t(i)] = 0;
	danger_idx.clear();
	for (const Mine &m : g.mines) {
		if (!m.alive || m.owner == me || !g.tanks[m.owner].enemy_of(t) || (dist(m.x, m.y, t.x, t.y) > 600 && !m.spotted)) continue;
		const int cx = int(std::floor(m.x / TILE)), cy = int(std::floor(m.y / TILE));
		for (int y = cy - 1; y <= cy + 1; y++) for (int x = cx - 1; x <= cx + 1; x++) {
			if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
			danger[size_t(y * w.w + x)] += x == cx && y == cy ? 12.0f : 5.0f;
			danger_idx.push_back(y * w.w + x);
		}
	}
	return &danger;
}
inline Point Bot::move_to(Battle &g, double x, double y, double dt, double arrive) {
	const Unit &t = g.tanks[me];
	const double d = dist(t.x, t.y, x, y);
	if (d < arrive) { has_path = false; return { 0, 0 }; }
	const Point straight{ (x - t.x) / d, (y - t.y) / d };
	if (d < 230 && g.world.walk_line(t.x, t.y, x, y, t.r() * 0.9)) { has_path = false; return straight; }
	path_t -= dt;
	if (!has_path || dist2(x, y, path_gx, path_gy) > 70 * 70 || path_t <= 0 || path_ver != g.world.version) {
		has_path = g.world.find_path(t.x, t.y, x, y, path, danger_grid(g));
		path_i = 0; path_gx = x; path_gy = y; path_t = 1.1 + g.rng.range(0, 0.6); path_ver = g.world.version;
		if (!has_path) return straight;
	}
	return follow_path(g);
}
inline Point Bot::follow_path(Battle &g) {
	const Unit &t = g.tanks[me];
	while (path_i < path.size()) {
		const PathPoint &n = path[path_i];
		if (n.tp || dist(t.x, t.y, n.x, n.y) >= 26) break;
		path_i++;
	}
	if (path_i >= path.size()) { has_path = false; return { 0, 0 }; }
	for (int look = 0; look < 3 && path_i + 1 < path.size() && !path[path_i].tp; look++) { // skip corners we can already pass
		if (!g.world.walk_line(t.x, t.y, path[path_i + 1].x, path[path_i + 1].y, t.r() * 0.95)) break;
		path_i++;
	}
	const double dx = path[path_i].x - t.x, dy = path[path_i].y - t.y, l = std::hypot(dx, dy), d = l > 0 ? l : 1;
	return { dx / d, dy / d };
}
inline bool Bot::find_cover(Battle &g, const Memory &threat, Point &out) {
	const Unit &t = g.tanks[me];
	const World &w = g.world;
	const int cx = int(std::floor(t.x / TILE)), cy = int(std::floor(t.y / TILE));
	double bs = -1e9;
	for (int y = cy - 4; y <= cy + 4; y++) for (int x = cx - 4; x <= cx + 4; x++) {
		if (x < 1 || y < 1 || x >= w.w - 1 || y >= w.h - 1) continue;
		const int i = y * w.w + x;
		if (!w.walkable(i) || w.tiles[size_t(i)] == LAVA || w.tiles[size_t(i)] == TELE) continue;
		const double px = x * TILE + TILE / 2, py = y * TILE + TILE / 2, d = dist(threat.x, threat.y, px, py);
		const double s = -dist(t.x, t.y, px, py) - (d < 260 ? 150 : 0) + w.extra_cost[size_t(i)] * 40;
		if (d < 180 || s <= bs || w.los(threat.x, threat.y, px, py)) continue;
		bs = s; out = { px, py };
	}
	return bs > -1e9;
}

// ---------- every step ----------
inline void Bot::act(Battle &g, double dt) {
	Unit &t = g.tanks[me];
	const int shoot = pick_shoot_target(g);
	Point mv{ 0, 0 };
	if (unstick_t > 0) { unstick_t -= dt; mv = { std::cos(unstick_dir), std::sin(unstick_dir) }; }
	else if (dodge_t > 0) { dodge_t -= dt; mv = { dodge_x, dodge_y }; }
	else switch (goal.type) {
		case G_NONE: break;
		case G_ATTACK: mv = combat_move(g, goal.target, dt); break;
		case G_ITEM: if (g.pickup_there(goal.item)) mv = move_to(g, goal.x, goal.y, dt, 8); else think_t = 0; break;
		case G_INVESTIGATE: mv = move_to(g, goal.x, goal.y, dt, 60); if (mv.x == 0 && mv.y == 0) { has_heard = false; think_t = 0; } break;
		case G_REGROUP: mv = move_to(g, goal.x, goal.y, dt, 140); break;
		case G_ZONE: mv = goal.hold ? move_to(g, goal.x, goal.y, dt, 70) : zone_move(g, dt); break;
		case G_SUPPORT: mv = g.support_move(*this, dt); break;
		case G_WORK: mv = move_to(g, goal.x, goal.y, dt, 45); break;
		case G_RETREAT:
			if (!has_retreat) { retreat_pt = pick_retreat(g); has_retreat = true; }
			mv = move_to(g, retreat_pt.x, retreat_pt.y, dt, 40);
			if (mv.x == 0 && mv.y == 0) retreat_pt = pick_retreat(g);
			break;
		case G_ROAM:
			if (!has_roam || dist(t.x, t.y, roam_pt.x, roam_pt.y) < 70) { roam_pt = pick_roam(g); has_roam = true; }
			mv = move_to(g, roam_pt.x, roam_pt.y, dt, 50);
			break;
	}
	for (const Unit &o : g.tanks) { // keep a little distance from everybody
		if (o.id == me || !o.alive) continue;
		const double dx = t.x - o.x, dy = t.y - o.y, rr = t.r() + o.r() + 20, d2 = dx * dx + dy * dy;
		if (d2 < rr * rr && d2 > 1) { const double d = std::sqrt(d2), f = (rr - d) / rr * 1.3; mv.x += dx / d * f; mv.y += dy / d * f; }
	}
	for (const Lob &l : g.lobs) { // step out from under shells that come down here
		if (l.team == t.team || l.smoke || (me * 31 + l.id * 17) % 100 > skill.dodge * 100) continue;
		const double dx = t.x - l.x1, dy = t.y - l.y1, len = std::hypot(dx, dy), d = len > 0 ? len : 1;
		if (d < l.r + t.r()) { mv.x += dx / d * 1.6; mv.y += dy / d * 1.6; }
	}
	for (const Hazard &h : g.hazards) { // leave the place where a tower falls or a truck blows up
		const double lx = h.x1 - h.x0, ly = h.y1 - h.y0, l2 = lx * lx + ly * ly, k = clampd(l2 > 0 ? ((t.x - h.x0) * lx + (t.y - h.y0) * ly) / l2 : 0, 0, 1);
		double dx = t.x - (h.x0 + lx * k), dy = t.y - (h.y0 + ly * k), d = std::hypot(dx, dy);
		if (d > h.r + t.r() + 25) continue;
		if (d < 1) { dx = -ly; dy = lx; d = std::max(1.0, std::hypot(dx, dy)); }
		mv.x = mv.x * 0.3 + dx / d * 1.8; mv.y = mv.y * 0.3 + dy / d * 1.8;
	}
	for (const Mine &m : g.mines) {
		if (!m.alive || m.owner == me || !g.tanks[m.owner].enemy_of(t)) continue;
		const double dx = t.x - m.x, dy = t.y - m.y, l = std::hypot(dx, dy), d = l > 0 ? l : 1;
		if (l < 110) { const double f = (110 - l) / 110 * 2; mv.x += dx / d * f; mv.y += dy / d * f; }
	}
	const double mag = std::hypot(mv.x, mv.y);
	if (mag > 1) { mv.x /= mag; mv.y /= mag; }
	t.input.mx = mv.x; t.input.my = mv.y;
	check_stuck(g, dt, std::min(1.0, mag));
	aim_and_fire(g, shoot, dt);
	use_abilities(g, shoot, dt);
}
// head for the sector, then keep moving inside it instead of parking
inline Point Bot::zone_move(Battle &g, double dt) {
	const Unit &t = g.tanks[me];
	double zx, zy, zr;
	if (!g.zone_circle(goal.zone, zx, zy, zr)) return { 0, 0 };
	if (zone_pt_of != goal.zone || dist(t.x, t.y, zone_pt.x, zone_pt.y) < 46 || (zone_pt_t -= dt) <= 0) {
		zone_pt_t = g.rng.range(3.5, 6);
		bool found = false;
		for (int k = 0; k < 8 && !found; k++) {
			const double a = g.rng.range(0, TAU), r = std::sqrt(g.rng.next()) * zr * 0.72, x = zx + std::cos(a) * r, y = zy + std::sin(a) * r;
			if (g.world.walkable(g.world.index_at(x, y))) { zone_pt = { x, y }; zone_pt_of = goal.zone; found = true; }
		}
		if (zone_pt_of != goal.zone) { zone_pt = { zx, zy }; zone_pt_of = goal.zone; }
	}
	const Point mv = move_to(g, zone_pt.x, zone_pt.y, dt, 30);
	const double k = dist(t.x, t.y, zx, zy) < zr * 0.8 ? 0.7 : 1;
	return { mv.x * k, mv.y * k };
}
inline Point Bot::combat_move(Battle &g, int foe, double dt) {
	const Unit &t = g.tanks[me];
	Memory &m = mem[foe];
	if (!g.tanks[foe].alive) { think_t = 0; return { 0, 0 }; }
	const double d = dist(t.x, t.y, m.x, m.y), now = g.time;
	if (!m.visible && t.def->lob_r <= 0) {
		if (d < 70) { m.seen -= 3; think_t = 0; return { 0, 0 }; }
		return move_to(g, m.x, m.y, dt, 50);
	}
	if (skill.cover > 0 && (t.hp / t.max_hp < 0.45 || (t.fire_t > 0.45 && t.def->id == "titan"))) {
		if (now > cover_until) {
			cover_mode = g.rng.chance(skill.cover);
			has_cover = cover_mode && find_cover(g, m, cover_pt);
			cover_until = now + 1.4;
		}
		if (cover_mode && has_cover) return move_to(g, cover_pt.x, cover_pt.y, dt, 16);
	}
	const double pref = preferred_range(t);
	if (d > pref + 130) return move_to(g, m.x, m.y, dt, pref);
	const double dd = d > 0 ? d : 1, ux = (m.x - t.x) / dd, uy = (m.y - t.y) / dd;
	Point mv{ 0, 0 };
	if (d < pref - 110) mv = { -ux * 0.9, -uy * 0.9 };
	if ((strafe_t -= dt) <= 0) { strafe_dir = -strafe_dir; strafe_t = g.rng.range(0.9, 2.4); }
	double sx = -uy * strafe_dir, sy = ux * strafe_dir;
	if (!g.world.walk_line(t.x, t.y, t.x + sx * 70, t.y + sy * 70, t.r() * 0.9)) { strafe_dir = -strafe_dir; sx = -sx; sy = -sy; strafe_t = g.rng.range(0.8, 1.8); }
	return { mv.x + sx * skill.strafe, mv.y + sy * skill.strafe };
}
inline void Bot::check_stuck(Battle &g, double dt, double want) {
	const Unit &t = g.tanks[me];
	if ((stuck_check -= dt) > 0) return;
	stuck_check = 0.55;
	const double moved = dist(t.x, t.y, last_x, last_y);
	last_x = t.x; last_y = t.y;
	if (want > 0.45 && moved < 12 && unstick_t <= 0 && dodge_t <= 0 && g.state == PLAYING) {
		if (++stuck_count < 2) return;
		unstick_t = 0.45 + g.rng.range(0, 0.3);
		unstick_dir = t.angle + PI + g.rng.range(-0.9, 0.9);
		has_path = false; strafe_dir = -strafe_dir;
	}
	stuck_count = 0;
}

// ---------- shooting ----------
inline int Bot::pick_shoot_target(Battle &g) const {
	const Unit &t = g.tanks[me];
	int best = -1;
	double bs = -1e9;
	for (const Unit &o : g.tanks) {
		const Memory &m = mem[o.id];
		if (!m.known || !m.visible || !o.alive) continue;
		const double d = dist(t.x, t.y, m.x, m.y);
		if (d > (t.def->reach > 0 ? t.def->reach : 950)) continue;
		const double s = 1000 - d + (o.id == target ? 320 : 0) + (1 - o.hp / o.max_hp) * 220 + g.shoot_bias(o);
		if (s > bs) { bs = s; best = o.id; }
	}
	return best;
}
// a barrel next to an enemy is worth more than the enemy
inline int Bot::find_barrel_shot(Battle &g) const {
	if (skill.bank <= 0) return -1;
	const Unit &t = g.tanks[me];
	for (size_t i = 0; i < g.world.props.size(); i++) {
		const Prop &p = g.world.props[i];
		if (!p.alive || p.type != BARREL) continue;
		const double d = dist(t.x, t.y, p.x, p.y);
		if (d > 720 || d < 170) continue;
		bool victim = false;
		for (const Unit &o : g.tanks) { const Memory &m = mem[o.id]; if (m.known && m.visible && o.alive && dist(m.x, m.y, p.x, p.y) < 95) { victim = true; break; } }
		if (victim && g.world.raycast(t.x, t.y, p.x, p.y).prop == int(i)) return int(i);
	}
	return -1;
}
// follows bouncing rays in all directions until one reaches the hidden enemy
inline bool Bot::find_bank_shot(Battle &g, const Memory &m, double target_r, double &angle) {
	const Unit &t = g.tanks[me];
	for (int i = 0; i < 36; i++) {
		const double a = i / 36.0 * TAU + g.rng.range(-0.03, 0.03);
		double x = t.x, y = t.y, dx = std::cos(a), dy = std::sin(a), left = 950;
		for (int b = 0; b <= 2 && left > 0; b++) {
			const double ex = x + dx * left, ey = y + dy * left;
			const Hit h = g.world.raycast(x, y, ex, ey);
			const double sx = h.hit ? x + (ex - x) * h.t : ex, sy = h.hit ? y + (ey - y) * h.t : ey;
			if (b > 0 && point_seg_dist2(m.x, m.y, x, y, sx, sy) < (target_r + 4) * (target_r + 4)) { angle = a; return true; }
			if (!h.hit || h.prop >= 0) break;
			left -= std::hypot(sx - x, sy - y);
			if (h.nx != 0) dx = -dx;
			if (h.ny != 0) dy = -dy;
			x = sx + h.nx * 1.5; y = sy + h.ny * 1.5;
		}
	}
	return false;
}
inline void Bot::aim_and_fire(Battle &g, int foe, double dt) {
	Unit &t = g.tanks[me];
	Input &in = t.input;
	const double now = g.time;
	aim_phase += dt * (0.9 + skill.aim_err * 6);
	if (t.def->lob_r > 0) { // a Howitzer shoots at places, not along its barrel
		in.fire = false;
		if (t.fire_t < 0.4) { if ((lob_t -= dt) <= 0) { lob_t = 0.2; has_lob = g.bot_lob(t, skill, lob_pt); } } else has_lob = false;
		if (has_lob) {
			in.aim = std::atan2(lob_pt.y - t.y, lob_pt.x - t.x);
			if (std::fabs(ang_diff(t.turret, in.aim)) < 0.12) { t.has_lob_aim = true; t.lob_x = lob_pt.x; t.lob_y = lob_pt.y; in.fire = true; }
		} else if (std::hypot(in.mx, in.my) > 0.2) in.aim = std::atan2(in.my, in.mx);
		return;
	}
	const int barrel = find_barrel_shot(g);
	if (barrel >= 0) {
		const Prop &p = g.world.props[size_t(barrel)];
		in.aim = std::atan2(p.y - t.y, p.x - t.x);
		in.fire = std::fabs(ang_diff(t.turret, in.aim)) < 0.06;
		return;
	}
	Point object;
	if (g.uses_objects(*this) && g.object_shot(*this, object)) { in.aim = std::atan2(object.y - t.y, object.x - t.x); in.fire = std::fabs(ang_diff(t.turret, in.aim)) < 0.06; return; }
	if (foe < 0) {
		in.fire = false;
		if (t.weapon == W_RICOCHET && skill.bank > 0 && target >= 0) {
			const Memory &m = mem[target];
			if (m.known && now - m.seen < 2.5 && dist(t.x, t.y, m.x, m.y) < 750) {
				if ((bank_check -= dt) <= 0) { bank_check = 0.45; has_bank = g.rng.chance(skill.bank) && find_bank_shot(g, m, g.tanks[target].r(), bank); }
				if (has_bank) { in.aim = bank; in.fire = std::fabs(ang_diff(t.turret, bank)) < 0.05; return; }
			}
		}
		if (goal.type == G_ATTACK) in.aim = std::atan2(mem[goal.target].y - t.y, mem[goal.target].x - t.x);
		else if (std::hypot(in.mx, in.my) > 0.2) in.aim = std::atan2(in.my, in.mx);
		return;
	}
	const Unit &o = g.tanks[foe];
	const Memory &m = mem[foe];
	const bool rail = t.weapon == W_RAILGUN;
	const Point mz = g.muzzle(t);
	double ax = o.x, ay = o.y;
	if (!rail) {
		const double ti = intercept_time(o.x - mz.x, o.y - mz.y, o.vx, o.vy, t.def->bullet_speed * (t.weapon == W_HOMING ? 0.8 : 1));
		if (ti > 0) { ax += o.vx * ti * skill.lead; ay += o.vy * ti * skill.lead; }
	}
	const double d = dist(t.x, t.y, ax, ay);
	const double wobble = std::sin(aim_phase) * 0.7 + std::sin(aim_phase * 2.3 + aim_seed) * 0.5;
	in.aim = std::atan2(ay - t.y, ax - t.x) + skill.aim_err * (0.6 + std::min(1.0, std::hypot(o.vx, o.vy) / 200)) * wobble;
	const bool reacted = now - m.first_seen >= skill.react;
	const bool aligned = std::fabs(ang_diff(t.turret, in.aim)) < skill.fire_tol * (d < 220 ? 2.2 : 1) + 0.02;
	const bool in_range = d < (rail ? 1300 : t.def->reach > 0 ? t.def->reach * 0.96 : 920);
	bool clear = true;
	if (aligned && in_range) {
		const double l = std::min(d, t.def->reach > 0 ? t.def->reach : 900);
		const Hit h = g.world.raycast(mz.x, mz.y, mz.x + std::cos(t.turret) * l, mz.y + std::sin(t.turret) * l);
		if (h.hit) {
			const Prop *p = h.prop >= 0 ? &g.world.props[size_t(h.prop)] : nullptr;
			clear = false;
			if (p && p->type == BARREL && dist(p->x, p->y, o.x, o.y) < 110 && dist(p->x, p->y, t.x, t.y) > 150) clear = true;
			else if (p && p->type == CRATE) clear = pers.aggro > 1 || g.rng.chance(0.3);
			else if (h.tile == BRICK && pers.aggro > 1) clear = true;
		}
	}
	in.fire = reacted && aligned && in_range && clear;
}
inline void Bot::use_abilities(Battle &g, int foe, double dt) {
	Unit &t = g.tanks[me];
	Input &in = t.input;
	if (t.ability_t > 0 || skill.abil <= 0 || (abil_check -= dt) > 0) return;
	abil_check = 0.3;
	if (!g.rng.chance(skill.abil)) return;
	if (g.bot_ability(*this, foe)) { in.ability = true; return; }
	const Memory *m = foe >= 0 ? &mem[foe] : nullptr;
	const double d = m ? dist(t.x, t.y, m->x, m->y) : 0;
	if (t.def->ability == A_BARRAGE) in.ability = m && d < 470 && std::fabs(ang_diff(t.turret, in.aim)) < 0.14;
	else if (t.def->ability == A_DASH) {
		if (goal.type == G_RETREAT && t.hp / t.max_hp < 0.4 && (in.mx != 0 || in.my != 0)) in.ability = true;
		else if (m && g.tanks[foe].hp / g.tanks[foe].max_hp < 0.3 && d > 380) { // finish off a weak enemy
			const double a = std::atan2(m->y - t.y, m->x - t.x);
			if (g.world.walk_line(t.x, t.y, t.x + std::cos(a) * 180, t.y + std::sin(a) * 180, t.r())) { in.mx = std::cos(a); in.my = std::sin(a); in.ability = true; }
		} else if (goal.type == G_ITEM && dist(t.x, t.y, goal.x, goal.y) > 260 && !has_path) in.ability = true;
	} else if (t.def->ability == A_MINE) {
		if (m && d < 320) in.ability = true;
		else if (!m && goal.type == G_ITEM && dist(t.x, t.y, goal.x, goal.y) < 90 && g.rng.chance(0.4)) in.ability = true;
	}
}
} // namespace tt
