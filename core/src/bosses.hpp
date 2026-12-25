// The two puzzle bosses, and what is new when a boss returns. Included by survival.hpp; numbers under "bosses" in runs.json.
// Warden: its armor is fed by generators around the valley. Basilisk: only its own gaze, thrown back by a mirror, opens it.
#pragma once

namespace tt {
// An open place that you can drive to: this far from the player, and this far from the others of its kind
inline bool Survival::post_place(double from, double to, double apart, int kind, Pt &out) {
	flow_.build(world, me().x, me().y, avoid_);
	for (int k = 0; k < 160; k++) {
		const Point q = random_open_point();
		const double x = std::floor(q.x / TILE) * TILE + 32, y = std::floor(q.y / TILE) * TILE + 32, d = dist(x, y, me().x, me().y), loose = k < 80 ? 1 : 0.55;
		const int i = world.index_at(x, y);
		if (d < from * loose || d > to / loose || i % world.w < 3 || i / world.w < 3 || i % world.w > world.w - 4 || i / world.w > world.h - 4 || !flow_.reaches(world, x, y)) continue;
		bool good = true;
		for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) good = good && world.walkable(i + b * world.w + a) && world.tiles[size_t(i + b * world.w + a)] != TELE; // room to drive around it
		for (const Unit &o : tanks) if (o.alive && !o.player && o.def->move.speed <= 0 && dist(o.x, o.y, x, y) < (machine(o) == kind ? apart * loose : 90)) good = false;
		for (const Landmark &q2 : pois) good = good && dist(q2.x, q2.y, x, y) > 110;
		for (const Cache &c : caches) good = good && !(c.on && dist(c.x, c.y, x, y) < 80);
		if (dist(x, y, depot_yard.x, depot_yard.y) < 210) good = false;
		if (good) { out = { x, y }; return true; }
	}
	return false;
}
inline void Survival::set_armor(Unit &t, Mind &m, bool shut, int parts) { m.shut = shut; emit(EV_BOSS_ARMOR, t.x, t.y, shut, parts, 0, t.id); }

// ---------- Warden ----------
inline void Survival::raise_generators(Unit &t, Mind &m, int n) {
	int up = 0;
	for (int i = 0; i < n; i++) {
		Pt at;
		if (!post_place(430, 1250, 520, M_GENERATOR, at)) continue;
		if (spawn_mob(M_GENERATOR, at.x, at.y, true) >= 0) up++;
	}
	if (up) set_armor(t, m, true, up); // without a free place it simply stays open
}
inline void Survival::mind_generator(Unit &t, Mind &m, Unit &, double d, double) {
	t.x = m.hx; t.y = m.hy; t.vx = t.vy = 0; t.input.mx = t.input.my = 0; t.input.aim = t.turret + 0.02;
	for (int i : mobs) if ((machine(tanks[size_t(i)]) == M_WARDEN || machine(tanks[size_t(i)]) == M_COLOSSUS) && m.n_links == 0) m.links[m.n_links++] = i;
	if (m.cd > 0 || !m.los || d > 420) return;
	m.cd = 3.3;
	const double o = rng.range(0, TAU);
	for (int i = 0; i < 9; i++) { const double a = o + i / 9.0 * TAU; bullet(t, t.x + std::cos(a) * 30, t.y + std::sin(a) * 30, a, t.def->dmg * t.mods.dmg); }
	emit(EV_BARRAGE, t.x, t.y, 0, 1, 0, t.id);
}
inline Pt Survival::mind_warden(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	const Json &q = S.boss;
	const Json &parts = q[t.revenge ? "warden_parts_revenge" : "warden_parts"];
	if (m.stage == 0) { m.stage = 1; m.move = 2.5; raise_generators(t, m, parts[0].i(3)); }
	const int left = parts_left();
	if (m.shut && left == 0) {
		set_armor(t, m, false, 0);
		t.stun_t = q["warden_stall"].n(3.4); m.ph = 0; m.shots = 0; m.move = 1;
		return {};
	}
	if (!m.shut && m.stage == 1 && t.hp < t.max_hp * q["warden_open_at"].n(0.5)) { m.stage = 2; m.move = 2; raise_generators(t, m, parts[1].i(2)); }
	if (m.ph == 5) { // about to jump to its generator
		m.ph_t -= dt; m.tell = -1;
		if (m.ph_t > 0) return {};
		m.ph = 0; m.cd = q["warden_jump_cd"].n(9);
		emit(EV_TELEPORT, m.lx, m.ly, t.x, t.y, 0, t.id);
		t.x = m.lx; t.y = m.ly; t.vx = t.vy = 0; m.sc = 0.7;
		return {};
	}
	if (t.revenge && m.shut && m.jump >= 0 && m.cd <= 0) {
		const Unit &g = tanks[size_t(m.jump)];
		if (g.alive && machine(g) == M_GENERATOR && dist(t.x, t.y, g.x, g.y) > 420) {
			const double a = std::atan2(g.y - tg.y, g.x - tg.x);
			const int n = world.nearest_walkable(world.index_at(g.x + std::cos(a) * 100, g.y + std::sin(a) * 100), 4);
			if (n >= 0) {
				m.lx = n % world.w * TILE + 32; m.ly = n / world.w * TILE + 32; m.ph = 5; m.ph_t = q["warden_jump_warn"].n(1.3);
				strikes.push_back({ m.lx, m.ly, 130, 24 * t.mods.dmg, m.ph_t, m.ph_t, t.id, SL_BLAST, m.lx, m.ly });
				emit(EV_CHARGE, m.lx, m.ly, 2, 0, 0, t.id);
				m.jump = -1;
				return {};
			}
		}
		m.jump = -1;
	}
	if (m.shots > 0) { if ((m.sh_t -= dt) <= 0) { m.sh_t = 0.38; m.shots--; volley(t, m.shut ? 3 : 5, m.shut ? 0.5 : 0.9, t.turret); } return { m.ux * 0.3, m.uy * 0.3 }; }
	if ((m.move -= dt) <= 0) {
		m.move = m.shut ? 3.4 : 2.4; m.seq = (m.seq + 1) % 3;
		if (d < 250 || (m.seq == 2 && d < 420)) { // a pulse: get out of the circle
			strikes.push_back({ t.x, t.y, 215, 26 * t.mods.dmg, 1.15, 1.15, t.id, SL_BLAST, t.x, t.y });
			emit(EV_CHARGE, t.x, t.y, 2, 0, 0, t.id);
			m.ph_t = 1.1;
		} else if (m.seq == 1 && m.shut && tg.player) { // shells the way to the next generator
			const Unit *g = nullptr; double bd = 1e9;
			for (int i : mobs) { const Unit &o = tanks[size_t(i)]; const double e = dist(o.x, o.y, tg.x, tg.y); if (o.alive && machine(o) == M_GENERATOR && e < bd) { bd = e; g = &o; } }
			if (g) {
				const double a = std::atan2(g->y - tg.y, g->x - tg.x), cx = tg.x + std::cos(a) * 200, cy = tg.y + std::sin(a) * 200;
				for (int i = -2; i <= 2; i++) lob_at(t, cx - std::sin(a) * i * 88, cy + std::cos(a) * i * 88, 66, 20 * t.mods.dmg, 1.3 + (i + 2) * 0.1);
			}
		} else if (m.los) { m.shots = m.shut ? 2 : 4; m.sh_t = 0.2; }
		else if (!m.shut) rockets(t, tg, 5);
	}
	if (m.ph_t > 0) { m.ph_t -= dt; return {}; } // stands still while it pulses
	return m.shut ? go(t, m, d) : hold(t, m, d, 190, 340);
}

// ---------- Basilisk ----------
inline void Survival::keep_mirrors(double dt) {
	Unit *boss = nullptr;
	for (int i : mobs) if (machine(tanks[size_t(i)]) == M_BASILISK && tanks[size_t(i)].alive) boss = &tanks[size_t(i)];
	int n = 0;
	for (int i = MACHINES; i < POOL; i++) {
		Unit &o = tanks[size_t(i)];
		if (!o.alive || machine(o) != M_MIRROR) continue;
		const Mind &m = minds[size_t(i)];
		o.x = m.hx; o.y = m.hy; o.vx = o.vy = 0; n++;
		if (!boss) { o.alive = false; died_[size_t(i)] = time; continue; }
		o.angle = rotate_toward(o.angle, std::atan2(boss->y - o.y, boss->x - o.x), 2.5 * dt); o.turret = o.angle;
		if (dist(o.x, o.y, boss->x, boss->y) < boss->r() + 34) { o.alive = false; died_[size_t(i)] = time; emit(EV_MIRROR, o.x, o.y, 0, 0, 0, i); }
	}
	if (!boss || (mirror_t_ -= dt) > 0) return;
	mirror_t_ = 0.6;
	if (n >= S.boss[boss->revenge ? "mirrors_revenge" : "mirrors"].i(5)) { // far behind? one of them moves up
		Unit *far = nullptr; double fd = 0, nd = 1e9;
		for (int i = MACHINES; i < POOL; i++) { Unit &o = tanks[size_t(i)]; if (!o.alive || machine(o) != M_MIRROR) continue; const double d = dist(o.x, o.y, me().x, me().y); nd = std::min(nd, d); if (d > fd) { fd = d; far = &o; } }
		if (nd < 620 || !far) return;
		far->alive = false; died_[size_t(far->id)] = time; emit(EV_MIRROR, far->x, far->y, 0, 0, 0, far->id);
	}
	Pt at;
	const int i = free_slot(M_MIRROR);
	if (i < 0 || !post_place(n == 0 ? 180 : 230, n < 3 ? 560 : 900, 300, M_MIRROR, at)) return;
	Unit &o = tanks[size_t(i)];
	o = make_machine(M_MIRROR, i);
	o.decor = true;
	minds[size_t(i)] = Mind(); minds[size_t(i)].hx = at.x; minds[size_t(i)].hy = at.y;
	place(o, at.x, at.y, std::atan2(boss->y - at.y, boss->x - at.x), true);
	o.spawn_prot = 0;
	emit(EV_MIRROR, at.x, at.y, 1, 0, 0, i);
	if (n + 1 >= 3) mirror_t_ = S.boss["mirror_back"].n(5) * (time - minds[size_t(boss->id)].life < 4 ? 0.1 : 1);
}
// The beam goes to the first wall or mirror. True = it came back.
inline bool Survival::gaze(Unit &t, Mind &m, double dmg, bool show) {
	const double ca = std::cos(m.aim), sa = std::sin(m.aim), x0 = t.x + ca * t.r(), y0 = t.y + sa * t.r();
	const Hit h = world.raycast(x0, y0, x0 + ca * 1300, y0 + sa * 1300);
	double L = 1300 * h.t;
	int hit = -1;
	for (int i = MACHINES; i < POOL; i++) {
		const Unit &o = tanks[size_t(i)];
		if (!o.alive || machine(o) != M_MIRROR) continue;
		const double along = (o.x - x0) * ca + (o.y - y0) * sa, off = std::fabs(-(o.x - x0) * sa + (o.y - y0) * ca);
		if (along > 0 && along < L && off < o.r() + 9) { L = along; hit = i; }
	}
	for (int i = 0; i < MACHINES; i++) {
		Unit &o = tanks[size_t(i)];
		if (!o.alive || o.ghost || point_seg_dist2(o.x, o.y, x0, y0, x0 + ca * L, y0 + sa * L) >= (o.r() + 9) * (o.r() + 9)) continue;
		hurt_event(o, hurt(o, dmg, t.id, K_RAIL), t.id, t.x, t.y, K_RAIL);
	}
	if (show || hit >= 0) emit(EV_RAIL, x0, y0, x0 + ca * L, y0 + sa * L, 2, t.id);
	if (hit < 0) { if (h.hit && h.tile == BRICK && L >= 1300 * h.t) hit_brick(h.tx, h.ty, dmg); return false; }
	Unit &o = tanks[size_t(hit)];
	o.alive = false; died_[size_t(hit)] = time;
	emit(EV_GAZE, t.x, t.y, o.x, o.y, 0, t.id);
	set_armor(t, m, false, 0);
	m.ph = 0; m.laser = -1; m.lock = false;
	t.stun_t = S.boss["gaze_stun"].n(2.4); m.open = S.boss[t.revenge ? "gaze_open_revenge" : "gaze_open"].n(9);
	hurt_event(t, hurt(t, t.max_hp * S.boss["gaze_back"].n(0.05), player, K_ARC), player, o.x, o.y, K_ARC);
	return true;
}
inline Pt Survival::mind_basilisk(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	const Json &q = S.boss;
	if (m.stage == 0) { m.stage = 1; m.move = 3; m.life = time; mirror_t_ = 0; set_armor(t, m, true, 0); }
	if (!m.shut && (m.open -= dt) <= 0) { set_armor(t, m, true, 0); m.move = 2.2; m.shots = 0; }
	const double charge = q["gaze_charge"].n(1.75), dmg = q["gaze_dmg"].n(34) * t.mods.dmg;
	const double to = std::atan2(tg.y - t.y, tg.x - t.x);
	if (m.ph == 1) { // the laser follows you, then it locks
		m.ph_t -= dt; m.lock = m.ph_t < q["gaze_lock"].n(0.5);
		if (!m.lock) m.aim = rotate_toward(m.aim, to, 2.6 * dt);
		t.input.aim = m.aim; m.laser = clampd(1 - m.ph_t / charge, 0, 1); m.fan = 0;
		if (m.ph_t > 0) return {};
		t.recoil = 10; m.laser = -1;
		if (gaze(t, m, dmg, true)) return {};
		if (t.revenge) { m.ph = 2; m.ph_t = 1.3; m.sh_t = 0; } else { m.ph = 0; m.move = q["gaze_every"].n(3.6); }
		return {};
	}
	if (m.ph == 2) { // the return: the beam stays on and sweeps after you
		m.ph_t -= dt; m.sh_t -= dt; m.aim = rotate_toward(m.aim, to, 0.75 * dt); t.input.aim = m.aim; m.laser = 1; m.lock = true;
		if (m.sh_t <= 0) { m.sh_t = 0.12; if (gaze(t, m, dmg * 0.3, false)) return {}; }
		if (m.ph_t <= 0) { m.ph = 0; m.laser = -1; m.lock = false; m.move = q["gaze_every"].n(3.6); }
		return {};
	}
	if (m.shots > 0) { if ((m.sh_t -= dt) <= 0) { m.sh_t = 0.5; m.shots--; volley(t, m.shut ? 5 : 7, m.shut ? 0.8 : 1.2, t.turret); } return { m.ux * 0.3, m.uy * 0.3 }; }
	if ((m.move -= dt) <= 0) {
		m.seq = (m.seq + 1) % 3;
		if (m.shut && m.los && d < 900 && m.seq != 2) { m.ph = 1; m.ph_t = charge; m.aim = t.turret; emit(EV_CHARGE, t.x, t.y, 0, 0, 0, t.id); return {}; }
		m.move = 2.2;
		if (m.los && d < 520) { m.shots = 2; m.sh_t = 0.2; } else rockets(t, tg, 4);
	}
	return m.shut ? hold(t, m, d, 260, 480) : hold(t, m, d, 330, 520);
}

// ---------- the Overseer comes back: three of them, one is real ----------
inline void Survival::split(Unit &t) {
	emit(EV_SPLIT, t.x, t.y, 0, 0, 0, t.id);
	const double hp = t.hp, x = t.x, y = t.y, o = rng.range(0, TAU);
	const int real = rng.below(3);
	for (int i : mobs) if (tanks[size_t(i)].alive && tanks[size_t(i)].fake) { tanks[size_t(i)].alive = false; died_[size_t(i)] = time; }
	for (int k = 0; k < 3; k++) {
		double px = x + std::cos(o + k * TAU / 3) * 150, py = y + std::sin(o + k * TAU / 3) * 150;
		const int n = world.nearest_walkable(world.index_at(clampd(px, 70, world.w * TILE - 70), clampd(py, 70, world.h * TILE - 70)), 4);
		if (n >= 0) { px = n % world.w * TILE + 32; py = n / world.w * TILE + 32; }
		if (k == real) { t.x = px; t.y = py; t.vx = t.vy = 0; minds[size_t(t.id)].move = 1.4; continue; }
		const int i = free_slot(M_OVERSEER);
		if (i < 0) continue;
		Unit &f = tanks[size_t(i)];
		f = make_machine(M_OVERSEER, i);
		f.fake = f.minion = f.revenge = true; f.mods = t.mods; f.mods.dmg *= 0.5; f.max_hp = 40 + wave * 2;
		minds[size_t(i)] = Mind(); minds[size_t(i)].move = 1.2 + 0.5 * k; minds[size_t(i)].seq = k; minds[size_t(i)].side = k % 2 ? 1 : -1; minds[size_t(i)].lx = px; minds[size_t(i)].ly = py;
		bots[size_t(i)].skill.turret = 2.6;
		place(f, px, py, t.angle, true);
		f.spawn_prot = 0;
		mobs.push_back(i);
	}
	t.hp = hp;
}

// ---------- boss practice ----------
inline void Survival::start_practice() {
	const int place = std::max(0, std::min(run.practice, 2 * S.BOSSES - 1)), target = (place + 1) * S.boss_every;
	plan.clear();
	wave = target - 1; rest_t = rest_max = S.practice["rest"].n(9); scrap = S.practice["scrap"].i(120);
	for (int k = int(target * S.practice["modules_wave"].n(1.15)); k > 0; k--) {
		const std::vector<int> list = roll_choices(k % 4 == 0 ? 1 : 0);
		if (list.empty()) break;
		fit(list[0]);
	}
	for (int w = 1; w < target; w++) if (const int round = ability_round(w); round >= 0) {
		const std::vector<int> list = roll_abilities(round);
		int worst = 0;
		for (int i = 1; i < kits; i++) if (S.abil[kit[i].a].tier < S.abil[kit[worst].a].tier) worst = i;
		if (list.empty()) continue;
		dialog.choices = list; // the best card, in place of the weakest
		int best = 0;
		for (size_t i = 0; i < list.size(); i++) if (list[i] < UPGRADE && (list[size_t(best)] >= UPGRADE || S.abil[list[i]].tier > S.abil[list[size_t(best)]].tier)) best = int(i);
		learn(best, worst);
	}
	dialog = Dialog(); events.clear();
	for (int type : { int(P_REPAIR), int(P_REPAIR), int(G_AIRSTRIKE), int(G_SENTRY) }) add_item(type, 1, true);
	Unit &p = tanks[size_t(player)];
	p.hp = p.max_hp; p.ability_t = 0;
	for (Kit &k : kit) k.t = 0;
}
} // namespace tt
