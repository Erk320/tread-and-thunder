// The minds of the machines: one simple, readable behaviour each. Included by survival.hpp.
// The first ten are ports of MobBrain in the web version, the last six belong to the random events of a run.
#pragma once

namespace tt {
inline int Survival::spawn_mob(int m, double x, double y, bool minion, bool revenge) {
	const int i = free_slot(m);
	if (i < 0) return -1;
	Unit &t = tanks[size_t(i)];
	const ClassDef &c = S.machines[size_t(m)];
	t = make_machine(m, i);
	const bool flies = m == M_KITE || m == M_BURROWER || m == M_RAILGUARD;
	if (!flies && !world.walkable(world.index_at(x, y))) { const int n = world.nearest_walkable(world.index_at(x, y), 5); if (n >= 0) { x = n % world.w * TILE + 32; y = n / world.w * TILE + 32; } }
	const int w = std::max(1, wave);
	double hp = c.hp * (1 + 0.085 * (w - 1) + (w > 10 ? (w - 10) * 0.05 : 0)) * D.hp;
	if (c.boss) { int place = 0; for (int k = 0; k < S.BOSSES; k++) if (S.bosses[k] == m) place = k; hp = c.hp * D.hp * (1 + std::max(0, w / 5 - 1 - place) * S.boss["late"].n(0.5)); }
	t.mods.dmg = D.dmg * (1 + 0.035 * (w - 1)); t.mods.speed = 1 + std::min(0.25, w * 0.01);
	if (c.boss && revenge) { t.revenge = true; hp *= S.boss["revenge_hp"].n(1); t.mods.dmg *= S.boss["revenge_dmg"].n(1); t.mods.speed *= S.boss["revenge_speed"].n(1); }
	if (!c.boss && !minion && w >= 8 && m != M_SKITTER && m < FIRST_NEW_MACHINE && rng.chance(std::min(0.4, 0.1 + (w - 8) * 0.025))) {
		t.elite = 1 + rng.below(3);
		if (t.elite == EL_SWIFT) t.mods.speed *= 1.4;
		if (t.elite == EL_ARMORED) hp *= 1.9;
	}
	t.max_hp = hp; t.minion = minion;
	Mind &q = minds[size_t(i)];
	q = Mind();
	q.cd = rng.range(0.8, 1.8); q.side = rng.chance(0.5) ? 1 : -1; q.side_t = rng.range(1, 3); q.lx = x; q.ly = y;
	bots[size_t(i)].skill.turret = c.boss ? 2.6 : m == M_STOWAWAY ? 3 : 5;
	place(t, x, y, std::atan2(me().y - y, me().x - x), true);
	t.spawn_prot = 0;
	if (m == M_KITE || m == M_RAILGUARD) t.flying = true;
	if (m == M_BURROWER) { t.flying = t.ghost = true; q.cd = 1.2; }
	if (t.def->move.speed <= 0) t.angle = t.turret = 0;
	if (m == M_LURKER) t.veil = 1;
	mobs.push_back(i);
	q.hx = t.x; q.hy = t.y;
	if (c.boss) emit(EV_BOSS, x, y, m, t.revenge, 0, i);
	else if (m == M_GENERATOR || m > M_MIRROR) return i;
	else if (!(seen_machines >> m & 1)) emit(EV_NEW_MACHINE, x, y, m);
	seen_machines |= 1 << m;
	return i;
}
inline int Survival::nearest_mob(double x, double y, double range) const {
	int b = -1; double bd = range;
	for (int i : mobs) { const Unit &m = tanks[size_t(i)]; const double d = dist(x, y, m.x, m.y); if (m.alive && !m.ghost && m.veil < 0.5 && d < bd && world.los(x, y, m.x, m.y)) { bd = d; b = i; } }
	if (engine >= 0 && tanks[size_t(engine)].alive) { const Unit &m = tanks[size_t(engine)]; const double d = dist(x, y, m.x, m.y); if (d < bd && world.los(x, y, m.x, m.y)) b = engine; }
	return b;
}
inline int Survival::mob_target(const Unit &t) const {
	int b = me().alive ? player : -1;
	double bd = b >= 0 ? dist(t.x, t.y, me().x, me().y) : 1e9;
	for (int i = SENTRIES; i < MACHINES; i++) { const Unit &o = tanks[size_t(i)]; if (!o.alive) continue; const double d = dist(t.x, t.y, o.x, o.y); if (d < lure(o, bd)) { bd = d; b = i; } }
	return b;
}
inline void Survival::bullet(const Unit &t, double x, double y, double a, double dmg, double speed, double life, double r, double splash) {
	const double sp = speed > 0 ? speed : t.def->bullet_speed;
	Bullet b{ t.id, x, y, std::cos(a) * sp, std::sin(a) * sp, dmg, r > 0 ? r : t.def->bullet_r, life > 0 ? life : t.def->bullet_life, splash >= 0 ? splash : t.def->splash };
	b.bounces = 0; b.homing = false; b.color = 5;
	bullets.push_back(b);
}

inline void Survival::think(Unit &t, double dt) {
	Mind &m = minds[size_t(t.id)];
	Input &in = t.input;
	in.fire = false; in.mx = in.my = 0; m.n_links = 0;
	m.defl = std::max(0.0, m.defl - dt); m.hit_t = std::max(0.0, m.hit_t - dt);
	if (m.sleep > 0 || m.sleep < 0) { // waits at its place until somebody comes near or shoots; less than 0 = never wakes up
		const double pd = dist(t.x, t.y, me().x, me().y);
		if (m.sleep < 0 || !(t.hp < t.max_hp || (me().alive && pd < m.sleep && (pd < m.sleep * 0.6 || world.los(t.x, t.y, me().x, me().y))))) return;
		for (int i : mobs) if (minds[size_t(i)].sleep > 0 && dist(tanks[size_t(i)].x, tanks[size_t(i)].y, t.x, t.y) < 420) minds[size_t(i)].sleep = 0;
		m.sleep = 0;
		emit(EV_MISSION, t.x, t.y, 5, 0, 0, t.id);
	}
	if (t.stun_t > 0) { m.laser = m.tell = -1; if (m.ph == 1) m.ph = 0; return; }
	if ((m.look_t -= dt) <= 0) { m.look_t = 0.2 + rng.range(0, 0.1); m.tg = mob_target(t); m.los = m.tg >= 0 && world.los(t.x, t.y, tanks[size_t(m.tg)].x, tanks[size_t(m.tg)].y) && !(m.tg == player && hidden(t)); }
	if (m.tg < 0 || !tanks[size_t(m.tg)].alive) return;
	Unit &tg = tanks[size_t(m.tg)];
	const double dx = tg.x - t.x, dy = tg.y - t.y, d = std::max(1.0, std::hypot(dx, dy));
	if (m.cd > 0) m.cd -= dt;
	m.ux = dx / d; m.uy = dy / d;
	if ((m.side_t -= dt) <= 0) { m.side_t = rng.range(1.2, 3); m.side = -m.side; }
	in.aim = std::atan2(dy, dx);
	Pt mv;
	switch (machine(t)) {
		case M_SKITTER: mv = mind_skitter(t, m, tg, d, dt); break;
		case M_RAIDER: mv = mind_raider(t, m, tg, d, dt); break;
		case M_LANCER: mv = mind_lancer(t, m, tg, d, dt); break;
		case M_BRUTE: mv = mind_brute(t, m, tg, d, dt); break;
		case M_MORTAR: mv = mind_mortar(t, m, tg, d, dt); break;
		case M_MENDER: mv = mind_mender(t, m, tg, d, dt); break;
		case M_CARRIER: mv = mind_carrier(t, m, tg, d, dt); break;
		case M_JUGG: mv = mind_jugg(t, m, tg, d, dt); break;
		case M_OVERSEER: mv = mind_overseer(t, m, tg, d, dt); break;
		case M_GOLIATH: mv = mind_goliath(t, m, tg, d, dt); break;
		case M_STOWAWAY: mv = mind_stowaway(t, m, tg, d, dt); break;
		case M_STORMCALLER: mv = mind_stormcaller(t, m, tg, d, dt); break;
		case M_KITE: mv = mind_kite(t, m, tg, d, dt); break;
		case M_LURKER: mv = mind_lurker(t, m, tg, d, dt); break;
		case M_BURROWER: mv = mind_burrower(t, m, tg, d, dt); break;
		case M_RAILGUARD: mv = mind_railguard(t, m, tg, d, dt); break;
		case M_WARDEN: mv = mind_warden(t, m, tg, d, dt); break;
		case M_BASILISK: mv = mind_basilisk(t, m, tg, d, dt); break;
		case M_GENERATOR: mind_generator(t, m, tg, d, dt); return;
		case M_NEST: mind_nest(t, m, tg, d, dt); return;
		case M_BASTION: mind_bastion(t, m, tg, d, dt); return;
		case M_COLOSSUS: mv = mind_colossus(t, m, tg, d, dt); break;
		default: break;
	}
	if (!t.alive) return;
	if (t.flying) { in.mx = clampd(mv.x, -1, 1); in.my = clampd(mv.y, -1, 1); return; }
	// a little space between hulls, so packs do not turn into one blob
	double sx = 0, sy = 0;
	for (int i : mobs) {
		const Unit &o = tanks[size_t(i)];
		if (i == t.id || !o.alive || o.flying) continue;
		const double ox = t.x - o.x, oy = t.y - o.y, rr = t.r() + o.r() + 14, q = ox * ox + oy * oy;
		if (q < rr * rr && q > 0.5) { const double l = std::sqrt(q), f = (rr - l) / rr; sx += ox / l * f; sy += oy / l * f; }
	}
	double mx = mv.x + sx * 1.1, my = mv.y + sy * 1.1;
	const double l = std::hypot(mx, my);
	if (l > 1) { mx /= l; my /= l; }
	if ((m.sc -= dt) <= 0) {
		m.sc = 0.7;
		if (std::hypot(mv.x, mv.y) > 0.5 && dist(t.x, t.y, m.lx, m.ly) < 8 && t.dash_t <= 0) m.un = 0.45;
		m.lx = t.x; m.ly = t.y; m.ua = rng.range(0, TAU);
	}
	if (m.un > 0) { m.un -= dt; mx = std::cos(m.ua); my = std::sin(m.ua); }
	in.mx = mx; in.my = my;
}
inline Pt Survival::go(const Unit &t, const Mind &m, double d) const {
	if (d < 300 && m.los && world.walk_line(t.x, t.y, tanks[size_t(m.tg)].x, tanks[size_t(m.tg)].y, t.r() * 0.9)) return { m.ux, m.uy };
	if (m.tg != player && d < 420 && m.los) return { m.ux, m.uy }; // a gun or drone in sight; behind a wall it is not worth the wait
	Pt2 v;
	if (t.r() > 40 && flow_big_.ready()) v = flow_big_.reaches(world, t.x, t.y) ? flow_big_.dir(world, t.x, t.y, 1) : flow_big_.way_in(world, t.x, t.y);
	else v = flow_.dir(world, t.x, t.y, t.r() > 24 ? 1 : 2);
	return { v.x, v.y };
}
inline Pt Survival::hold(const Unit &t, const Mind &m, double d, double near, double far) const {
	if (d > far || !m.los) return go(t, m, d);
	const double sx = -m.uy * m.side, sy = m.ux * m.side;
	if (d < near) return { -m.ux * 0.9 + sx * 0.5, -m.uy * 0.9 + sy * 0.5 };
	return { sx * 0.75, sy * 0.75 };
}

inline Pt Survival::mind_skitter(Unit &t, Mind &m, Unit &tg, double d, double) {
	const Pt v = go(t, m, d);
	if (d < tg.r() + t.r() + 8) { blow_skitter(t); return v; }
	const double w = std::sin(time * 7 + t.id) * 0.45;
	return d > 110 ? Pt{ v.x - v.y * w, v.y + v.x * w } : v;
}
inline Pt Survival::mind_raider(Unit &t, Mind &m, Unit &, double d, double) {
	if (m.burst > 0) { if (t.fire_t <= 0) { t.input.aim += rng.range(-0.07, 0.07); t.input.fire = true; if (--m.burst == 0) m.cd = rng.range(1.2, 2); } }
	else if (m.cd <= 0 && m.los && d < 460) m.burst = t.elite ? 5 : 3;
	return hold(t, m, d, 200, 330);
}
inline Pt Survival::mind_lancer(Unit &t, Mind &m, Unit &, double d, double dt) {
	if (m.ph == 1) {
		m.ph_t -= dt; m.lock = m.ph_t < 0.32;
		if (!m.lock) { m.aim = t.turret; if (!m.los) { m.ph = 0; m.laser = -1; m.cd = 0.8; return go(t, m, d); } } else t.input.aim = m.aim;
		m.laser = 1 - m.ph_t / 1.25; m.fan = 0;
		if (m.ph_t <= 0) {
			const Point z = safe_muzzle(t);
			fire_rail(t, z.x, z.y, m.aim, t.def->dmg * t.mods.dmg);
			t.recoil = 9; m.laser = -1; m.ph = 0; m.cd = rng.range(2.2, 3.4);
		}
		return {};
	}
	if (m.cd <= 0 && m.los && d < 720) { m.ph = 1; m.ph_t = 1.25; m.aim = t.turret; emit(EV_CHARGE, t.x, t.y, 0, 0, 0, t.id); }
	return hold(t, m, d, 330, 600);
}
// rams: a clear tell, then straight ahead. A wall on the way stuns it.
inline bool Survival::charger(Unit &t, Mind &m, const Unit &tg, double d, double dt, double range, double wind_up, double length, Pt &out) {
	if (m.ph == 1) {
		m.ph_t -= dt;
		if (m.ph_t > 0.25) m.aim = std::atan2(tg.y - t.y, tg.x - t.x);
		t.input.aim = m.aim; t.angle = rotate_toward(t.angle, m.aim, 4 * dt);
		m.tell = 1 - m.ph_t / wind_up; m.tell_len = t.def->dash * length;
		if (m.ph_t <= 0) { m.ph = 2; m.ph_t = length; t.dash_dir = m.aim; t.dash_t = length; m.tell = -1; emit(EV_DASH, t.x, t.y, m.aim, 0, 0, t.id); }
		out = {};
		return true;
	}
	if (m.ph == 2) {
		m.ph_t -= dt;
		if (t.revenge && machine(t) == M_JUGG && (m.sh_t -= dt) <= 0) { m.sh_t = 0.12; fires.push_back({ t.x - std::cos(t.dash_dir) * 30, t.y - std::sin(t.dash_dir) * 30, 34, time * 7, 9999, 5 }); }
		const bool wall = m.ph_t < length - 0.2 && std::hypot(t.vx, t.vy) < t.def->dash * 0.3;
		if ((wall || m.ph_t <= 0) && t.revenge && machine(t) == M_JUGG && m.combo < 2) { // it rebounds and comes again
			m.combo++; m.ph = 1; m.ph_t = std::min(wind_up, 0.55); m.sh_t = 0; t.dash_t = 0;
			if (wall) { t.vx = -std::cos(t.dash_dir) * 260; t.vy = -std::sin(t.dash_dir) * 260; emit(EV_STALL, t.x, t.y, 0, 0, 0, t.id); }
			emit(EV_CHARGE, t.x, t.y, 1, 0, 0, t.id);
			out = {};
			return true;
		}
		if (wall) { t.dash_t = 0; t.stun_t = (t.def->boss ? 1.6 : 1.1) + (t.revenge ? 0.8 : 0); m.ph = 0; m.combo = 0; m.cd = 2.6; emit(EV_STALL, t.x, t.y, 0, 0, 0, t.id); }
		else if (m.ph_t <= 0) { m.ph = 0; m.combo = 0; m.cd = rng.range(2.4, 3.8) * (t.loose ? 0.6 : 1); }
		out = { std::cos(t.dash_dir), std::sin(t.dash_dir) };
		return true;
	}
	if (m.cd <= 0 && m.los && d < range && d > 90) { m.ph = 1; m.ph_t = wind_up; m.aim = t.input.aim; emit(EV_CHARGE, t.x, t.y, 1, 0, 0, t.id); out = {}; return true; }
	return false;
}
inline Pt Survival::mind_brute(Unit &t, Mind &m, Unit &tg, double d, double dt) { Pt v; return charger(t, m, tg, d, dt, 330, 0.75, 0.6, v) ? v : go(t, m, d); }
inline Pt Survival::mind_mortar(Unit &t, Mind &m, Unit &tg, double d, double) {
	if (m.cd <= 0 && d < 760 && d > 150) {
		m.cd = rng.range(2.6, 3.6);
		const double a = rng.range(0, TAU), e = rng.range(0, 46);
		lob_at(t, tg.x + tg.vx * 0.9 + std::cos(a) * e, tg.y + tg.vy * 0.9 + std::sin(a) * e, 68, t.def->dmg * t.mods.dmg, 1.45);
		t.recoil = 9;
	}
	return d > 560 ? go(t, m, d) : d < 330 ? Pt{ -m.ux * 0.8, -m.uy * 0.8 } : Pt{};
}
inline Pt Survival::mind_mender(Unit &t, Mind &m, Unit &, double d, double dt) {
	const Unit *best = nullptr;
	double bs = 1e9;
	for (int i : mobs) {
		Unit &o = tanks[size_t(i)];
		const int k = machine(o);
		if (i == t.id || !o.alive || o.ghost || k == M_MENDER || k == M_SKITTER) continue;
		const double q = dist(t.x, t.y, o.x, o.y);
		if (q < 190 && o.hp < o.max_hp && m.n_links < 3) { m.links[m.n_links++] = i; o.hp = std::min(o.max_hp, o.hp + (o.def->boss ? 14 : 9 + o.max_hp * 0.03) * dt); }
		if (q < bs) { bs = q; best = &o; }
	}
	if (d < 260) return { -m.ux, -m.uy };
	if (best && bs > 110) { const Pt v{ (best->x - t.x) / bs, (best->y - t.y) / bs }; return world.walk_line(t.x, t.y, best->x, best->y, t.r()) ? v : go(t, m, d); }
	return best ? Pt{} : hold(t, m, d, 300, 420);
}
inline Pt Survival::mind_carrier(Unit &t, Mind &m, Unit &, double d, double) {
	if (m.cd <= 0 && d < 1000) {
		m.cd = 6.4;
		const int n = int(mobs.size()) < CAP + 6 ? 3 : 0;
		for (int i = 0; i < n; i++) {
			const double a = t.angle + PI + rng.range(-0.9, 0.9);
			const int k = spawn_mob(M_SKITTER, t.x + std::cos(a) * 50, t.y + std::sin(a) * 50, true);
			if (k >= 0) { tanks[size_t(k)].vx = std::cos(a) * 260; tanks[size_t(k)].vy = std::sin(a) * 260; }
		}
		if (n) emit(EV_HATCH, t.x, t.y, 0, 0, 0, t.id);
	}
	if (m.los && d < 420 && t.fire_t <= 0 && std::sin(time * 1.7 + t.id) > 0.2) t.input.fire = true;
	return go(t, m, d);
}

// ---------- bosses: they go through telegraphed attacks and speed up at half health ----------
inline void Survival::volley(Unit &t, int n, double spread, double base, double speed) {
	const Point z = safe_muzzle(t);
	for (int i = 0; i < n; i++) bullet(t, z.x, z.y, base + (n > 1 ? (double(i) / (n - 1) - 0.5) * spread : 0), t.def->dmg * t.mods.dmg, speed);
	t.recoil = t.def->recoil;
	emit(EV_SHOT, z.x, z.y, base, 0, 0, t.id);
}
inline void Survival::rockets(Unit &t, const Unit &tg, int n) {
	for (int i = 0; i < n; i++) { const double a = rng.range(0, TAU), e = i ? rng.range(40, 210) : 0; lob_at(t, tg.x + tg.vx * 0.8 + std::cos(a) * e, tg.y + tg.vy * 0.8 + std::sin(a) * e, 72, 20 * t.mods.dmg, 1.35 + i * 0.13); }
}
inline void Survival::summon(Unit &t, int id, int n) {
	if (int(mobs.size()) > CAP + 6) return;
	for (int i = 0; i < n; i++) { const double a = rng.range(0, TAU); spawn_mob(id, t.x + std::cos(a) * (t.r() + 34), t.y + std::sin(a) * (t.r() + 34), true); }
	emit(EV_SUMMON, t.x, t.y, 0, 0, 0, t.id);
}
inline Pt Survival::mind_jugg(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	const bool rage = t.hp < t.max_hp * 0.5;
	Pt v;
	if (charger(t, m, tg, d, dt, 620, rage ? 0.7 : 0.95, 0.85, v)) return v;
	if (m.shots > 0) { if ((m.sh_t -= dt) <= 0) { m.sh_t = 0.42; m.shots--; volley(t, rage ? 5 : 3, rage ? 0.7 : 0.44, t.turret); } return { m.ux * 0.3, m.uy * 0.3 }; }
	if ((m.move -= dt) <= 0 && m.los) {
		m.move = rage ? 2.6 : 3.6; m.seq = (m.seq + 1) % 3;
		if (m.seq == 0) rockets(t, tg, rage ? 8 : 5); else if (m.seq == 1) { m.shots = 3; m.sh_t = 0.3; } else if (rage) summon(t, M_SKITTER, 4);
	}
	return go(t, m, d);
}
inline Pt Survival::mind_overseer(Unit &t, Mind &m, Unit &, double d, double dt) {
	const bool rage = t.hp < t.max_hp * 0.5;
	if (t.revenge && !t.fake && t.hp < t.max_hp * (m.stage == 0 ? 0.67 : 0.34) && m.stage < 2) { m.stage++; split(t); return {}; }
	if (m.ph == 3) { // spins and fires in a spiral
		m.ph_t -= dt; m.sh_t -= dt; m.spin += dt * (rage ? 1.5 : 1.1) * m.side; m.side_t = 1;
		if (m.sh_t <= 0) {
			m.sh_t = 0.13;
			const int arms = rage ? 5 : 4;
			for (int i = 0; i < arms; i++) { const double a = m.spin + double(i) / arms * TAU; bullet(t, t.x + std::cos(a) * 40, t.y + std::sin(a) * 40, a, t.def->dmg * t.mods.dmg, 0, 2.4); }
			emit(EV_SHOT, t.x, t.y, m.spin, 0, 1, t.id);
		}
		if (m.ph_t <= 0) { m.ph = 0; m.move = 2.2; }
		return {};
	}
	const double fan = rage ? 0.34 : 0.22;
	if (m.ph == 1) { // three rails at once
		m.ph_t -= dt; m.lock = m.ph_t < 0.4;
		if (!m.lock) m.aim = t.turret; else t.input.aim = m.aim;
		m.laser = 1 - m.ph_t / 1.3; m.fan = fan;
		if (m.ph_t <= 0) {
			for (int o : { -1, 0, 1 }) { const double a = m.aim + o * fan; fire_rail(t, t.x + std::cos(a) * 46, t.y + std::sin(a) * 46, a, 24 * t.mods.dmg); }
			m.laser = -1; t.recoil = 8; m.ph = 0; m.move = 1.8;
		}
		return {};
	}
	if ((m.move -= dt) <= 0 && d < 640) {
		m.seq = (m.seq + 1) % 4;
		if (m.seq == 1) { m.ph = 3; m.ph_t = rage ? 4 : 3; m.sh_t = 0.5; emit(EV_CHARGE, t.x, t.y, 0, 0, 0, t.id); }
		else if (m.seq == 2 && m.los) { m.ph = 1; m.ph_t = 1.3; m.aim = t.turret; emit(EV_CHARGE, t.x, t.y, 0, 0, 0, t.id); }
		else if (m.seq == 3 && !t.fake) { summon(t, rage ? M_RAIDER : M_SKITTER, rage ? 3 : 4); m.move = 2.6; }
		else { volley(t, rage ? 11 : 7, 1.5, t.turret, 340); m.move = 1.5; }
	}
	return hold(t, m, d, 210, 380);
}
inline Pt Survival::mind_goliath(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	const bool rage = t.hp < t.max_hp * 0.5;
	if (rage && t.revenge && !t.loose) { t.loose = true; t.mods.speed *= 1.75; t.stun_t = 1.2; m.cd = 0.4; m.ph = 0; m.tell = -1; emit(EV_LOOSE, t.x, t.y, 0, 0, 0, t.id); return {}; }
	Pt v;
	if (charger(t, m, tg, d, dt, 560, t.loose ? 0.7 : 1, 0.8, v)) return v;
	if (m.shots > 0) {
		if ((m.sh_t -= dt) <= 0) {
			m.sh_t = rage ? 0.26 : 0.36; m.shots--;
			const double k = m.shots % 2 ? 17 : -17, a = t.turret + rng.range(-0.05, 0.05);
			const Point z = safe_muzzle(t);
			bullet(t, z.x - std::sin(a) * k, z.y + std::cos(a) * k, a, t.def->dmg * t.mods.dmg);
			t.recoil = 14;
			emit(EV_SHOT, z.x - std::sin(a) * k, z.y + std::cos(a) * k, a, 0, 0, t.id);
		}
		return { m.ux * 0.25, m.uy * 0.25 };
	}
	if ((m.move -= dt) <= 0) {
		m.move = rage ? 2.3 : 3.2; m.seq = (m.seq + 1) % 4;
		if (m.seq == 0) { m.shots = rage ? 10 : 6; m.sh_t = 0.2; }
		else if (m.seq == 1) for (int i = 1; i <= 7; i++) lob_at(t, t.x + m.ux * i * 95, t.y + m.uy * i * 95, 78, 24 * t.mods.dmg, 0.9 + i * 0.12);
		else if (m.seq == 2) {
			const int n = rage ? 22 : 16;
			const double o = rng.range(0, TAU);
			for (int i = 0; i < n; i++) { const double a = o + double(i) / n * TAU; bullet(t, t.x + std::cos(a) * 56, t.y + std::sin(a) * 56, a, 12 * t.mods.dmg, 270, 2.4, 6, 0); }
			emit(EV_BARRAGE, t.x, t.y, 0, 1, 0, t.id);
		} else summon(t, rage ? M_BRUTE : M_RAIDER, rage ? 1 : 3);
	}
	return go(t, m, d);
}

// ---------- machines of the run events ----------
// Stowaway: hides behind a hull plate and throws it. Open until it has the plate back.
inline Pt Survival::mind_stowaway(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	if (m.plate >= 0) {
		const Plate *p = nullptr;
		for (const Plate &q : plates) if (q.owner == t.id) p = &q;
		if (!p) { m.plate = -1; m.cd = 1.2; return {}; }
		if (!p->landed) return {};
		const double x = p->x - t.x, y = p->y - t.y, l = std::max(1.0, std::hypot(x, y));
		t.bonus_k = 1.35;
		if (world.walk_line(t.x, t.y, p->x, p->y, t.r() * 0.9) || l < 90) return { x / l, y / l };
		m.look_t = std::min(m.look_t, 0.1);
		return go(t, m, d);
	}
	if (m.ph == 1) {
		m.ph_t -= dt;
		if (m.ph_t > 0.18) m.aim = t.turret; else t.input.aim = m.aim;
		m.tell = 1 - m.ph_t / 0.6; m.tell_len = t.def->bullet_speed * 0.9;
		if (m.ph_t <= 0) {
			m.ph = 0; m.tell = -1; m.plate = 1; m.cd = 2;
			Plate p{ t.id, t.x + std::cos(m.aim) * 30, t.y + std::sin(m.aim) * 30, std::cos(m.aim) * t.def->bullet_speed, std::sin(m.aim) * t.def->bullet_speed };
			plates.push_back(p);
			emit(EV_THROW, p.x, p.y, m.aim, 0, 0, t.id);
		}
		return {};
	}
	if (m.cd <= 0 && m.los && d < 380) { m.ph = 1; m.ph_t = 0.6; m.aim = t.turret; return {}; }
	(void)tg;
	return hold(t, m, d, 130, 300);
}
inline void Survival::update_plates(double dt) {
	for (Plate &p : plates) {
		p.t += dt;
		Unit &o = tanks[size_t(p.owner)];
		if (!p.landed) {
			const double nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
			const Hit h = world.raycast(p.x, p.y, nx, ny);
			bool stop = h.hit || p.t > o.def->bullet_life;
			for (int i = 0; i < MACHINES && !stop; i++) {
				Unit &t = tanks[size_t(i)];
				if (!t.alive || t.ghost || point_seg_dist2(t.x, t.y, p.x, p.y, nx, ny) > (t.r() + 16) * (t.r() + 16)) continue;
				hurt_event(t, hurt(t, o.def->dmg * o.mods.dmg, p.owner, K_SHELL), p.owner, p.x, p.y, K_SHELL);
				t.vx += p.vx * 0.6 / t.def->mass; t.vy += p.vy * 0.6 / t.def->mass;
				emit(EV_HIT, nx, ny, std::atan2(-p.vy, -p.vx), 0, 0, i);
				stop = true;
			}
			if (stop) {
				p.landed = true; p.t = 0;
				if (h.hit) emit(EV_WALL_HIT, p.x, p.y, h.nx, h.ny);
				const int n = world.nearest_walkable(world.index_at(p.x, p.y), 4);
				if (n >= 0 && n != world.index_at(p.x, p.y)) { p.x = n % world.w * TILE + 32; p.y = n / world.w * TILE + 32; }
			} else { p.x = nx; p.y = ny; }
		} else if (o.alive && machine(o) == M_STOWAWAY && (dist(o.x, o.y, p.x, p.y) < o.r() + 20 || p.t > 9)) { // after a while it finds another sheet
			minds[size_t(p.owner)].plate = -1; minds[size_t(p.owner)].cd = rng.range(1.6, 2.6);
			emit(EV_PLATE, p.x, p.y, 0, 0, 0, p.owner);
			p.t = 99;
		}
	}
	plates.erase(std::remove_if(plates.begin(), plates.end(), [&](const Plate &p) { return p.t >= 99 || !tanks[size_t(p.owner)].alive || machine(tanks[size_t(p.owner)]) != M_STOWAWAY; }), plates.end());
}
// Stormcaller: stays behind the others and drives them on
inline Pt Survival::mind_stormcaller(Unit &t, Mind &m, Unit &, double d, double) {
	const Unit *best = nullptr;
	double bs = 1e9;
	for (int i : mobs) {
		Unit &o = tanks[size_t(i)];
		const int k = machine(o);
		if (i == t.id || !o.alive || o.flying || k == M_STORMCALLER) continue;
		const double q = dist(t.x, t.y, o.x, o.y);
		if (q < 260 && m.n_links < 6) { m.links[m.n_links++] = i; o.bonus_k = 1.35; }
		if (q < bs) { bs = q; best = &o; }
	}
	if (m.los && d < 420 && t.fire_t <= 0 && m.cd <= 0) { t.input.fire = true; m.cd = 1.1; }
	if (d < 250) return { -m.ux, -m.uy };
	if (best && bs > 130 && world.walk_line(t.x, t.y, best->x, best->y, t.r())) return { (best->x - t.x) / bs, (best->y - t.y) / bs };
	return hold(t, m, d, 270, 400);
}
// Kite: circles above you on the storm wind and lets bombs fall
inline Pt Survival::mind_kite(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	if (wind < 0.25) { // the wind is gone: it drops out of the sky
		t.flying = false; t.stun_t = 1e6;
		const int n = world.nearest_walkable(world.index_at(t.x, t.y), 8);
		if (n >= 0 && !world.walkable(world.index_at(t.x, t.y))) { t.x = n % world.w * TILE + 32; t.y = n / world.w * TILE + 32; }
		emit(EV_STALL, t.x, t.y, 0, 0, 0, t.id);
		return {};
	}
	const double a = std::atan2(t.y - tg.y, t.x - tg.x) + m.side * 0.8, r = 210 + 50 * std::sin(time * 0.9 + t.id * 2.1);
	const double wx = tg.x + std::cos(a) * r - t.x, wy = tg.y + std::sin(a) * r - t.y, l = std::max(1.0, std::hypot(wx, wy));
	m.side_t = std::max(m.side_t, dt * 2);
	if (m.cd <= 0 && d < 300) {
		m.cd = rng.range(2.4, 3.4);
		lob_at(t, t.x + (tg.x + tg.vx * 0.6 - t.x) * 0.8, t.y + (tg.y + tg.vy * 0.6 - t.y) * 0.8, 60, t.def->dmg * t.mods.dmg, 1.15, SL_KITE);
	}
	return { wx / l, wy / l };
}
// Lurker: only its eyes show. Light stops it.
inline Pt Survival::mind_lurker(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	const bool caught = std::fabs(ang_diff(tg.turret, std::atan2(t.y - tg.y, t.x - tg.x))) < 0.36 && in_headlight(t.x, t.y), seen = caught || d < 70 || lit(t.x, t.y);
	t.veil = clampd(t.veil + (seen ? -5 : 1.6) * dt, 0, 1);
	if (t.flash > 0) t.veil = std::min(t.veil, 0.5);
	if (caught) { m.lock = true; m.lx = t.x; m.sc = 0.7; return {}; }
	m.lock = false;
	if (m.hit_t > 0) return { -m.ux, -m.uy }; // it bites and slips back into the dark
	if (d < 260 && m.los) { // comes from the side the light is not on
		const double off = ang_diff(tg.turret, std::atan2(t.y - tg.y, t.x - tg.x));
		if (tg.player && std::fabs(off) < 0.8) { const double s = off < 0 ? -1 : 1; return { m.uy * s * 0.9 + m.ux * 0.35, -m.ux * s * 0.9 + m.uy * 0.35 }; }
	}
	return go(t, m, d);
}
// Burrower: a ripple in the ground, then it bursts out where you stood and is stuck for a moment
inline Pt Survival::mind_burrower(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	if (m.ph == 0) { // underground
		t.ghost = t.flying = true;
		const double still = std::hypot(tg.vx, tg.vy) < 40 ? 1.25 : 1;
		if (d < 46 && m.cd <= 0) {
			m.ph = 1; m.ph_t = 0.75;
			const double x = tg.x + tg.vx * 0.25, y = tg.y + tg.vy * 0.25;
			const int n = world.nearest_walkable(world.index_at(x, y), 4);
			t.x = x; t.y = y;
			if (n >= 0 && n != world.index_at(x, y)) { t.x = n % world.w * TILE + 32; t.y = n / world.w * TILE + 32; }
			t.vx = t.vy = 0;
			emit(EV_CHARGE, t.x, t.y, 2, 0, 0, t.id);
			return {};
		}
		t.bonus_k = still;
		return { m.ux, m.uy };
	}
	if (m.ph == 1) { // about to come up
		m.ph_t -= dt; m.tell = 1 - m.ph_t / 0.75; t.vx = t.vy = 0;
		if (m.ph_t > 0) return {};
		m.tell = -1; m.ph = 2; m.ph_t = 3.4;
		emit(EV_BURST, t.x, t.y, 95, 0, 0, t.id);
		for (int i = 0; i < MACHINES; i++) {
			Unit &o = tanks[size_t(i)];
			const double q = dist(o.x, o.y, t.x, t.y);
			if (!o.alive || o.ghost || q > 95 + o.r()) continue;
			hurt_event(o, hurt(o, t.def->dmg * t.mods.dmg * clampd(1.25 - q / 130, 0.4, 1), t.id, K_STRIKE), t.id, t.x, t.y, K_STRIKE);
			const double qq = std::max(1.0, q);
			o.vx += (o.x - t.x) / qq * 420 / o.def->mass; o.vy += (o.y - t.y) / qq * 420 / o.def->mass; o.slide_t = 0.3;
		}
		t.ghost = t.flying = false;
		return {};
	}
	m.ph_t -= dt; // stuck in its own hole, the best moment to shoot it
	if (m.ph_t <= 0) { m.ph = 0; m.cd = 2.2; t.ghost = t.flying = true; emit(EV_CHARGE, t.x, t.y, 3, 0, 0, t.id); }
	return {};
}
// Railguard: an armored gun wagon, only moves along the rails
inline bool Survival::rail_free(double x) const {
	if (x < track_from || x > track_to) return false;
	const int tx = int(x / TILE);
	if (world.tile(tx, track_row) == OBJECT) return false;
	return true;
}
inline Pt Survival::mind_railguard(Unit &t, Mind &m, Unit &tg, double d, double dt) {
	t.y = track_y; t.vy = 0;
	m.far_t = d < 640 && m.los ? 0 : m.far_t + dt;
	if (m.far_t > 20) { // you stay away from the rails: it rolls off through the tunnel, so the wave cannot stall
		const double end = t.x > (track_from + track_to) / 2 ? track_to : track_from, s = end > t.x ? 1 : -1;
		if (std::fabs(end - t.x) < 70 || m.far_t > 34 || !rail_free(t.x + s * (t.r() + 30))) { t.alive = false; died_[size_t(t.id)] = time; emit(EV_NOTE, t.x, t.y, NOTE_WITHDRAWN); return {}; }
		t.angle = s > 0 ? 0 : PI;
		return { s, 0 };
	}
	const double want = clampd(tg.x + (t.x < tg.x ? -150 : 150), track_from + 60, track_to - 60), dx = want - t.x;
	Pt v;
	if (std::fabs(dx) > 24) v.x = dx > 0 ? 1 : -1;
	if (v.x != 0 && !rail_free(t.x + v.x * (t.r() + 30))) { v.x = 0; t.vx *= 0.8; }
	t.angle = 0; t.reverse = false;
	if (v.x < 0) t.angle = PI;
	if (m.los && d < 640) {
		if (m.burst > 0) { if (t.fire_t <= 0) { t.input.aim += rng.range(-0.05, 0.05); t.input.fire = true; if (--m.burst == 0) m.cd = rng.range(1.5, 2.3); } }
		else if (m.cd <= 0) m.burst = 9;
	} else m.burst = 0;
	return v;
}
inline void Survival::machine_gone(Unit &v, int m) {
	if (m != M_STORMCALLER) return;
	const Mind &q = minds[size_t(v.id)];
	for (int k = 0; k < q.n_links; k++) { Unit &o = tanks[size_t(q.links[k])]; if (!o.alive) continue; o.stun_t = std::max(o.stun_t, o.def->boss ? 1.0 : 2.6); emit(EV_STALL, o.x, o.y, 0, 0, 0, o.id); }
	if (q.n_links) emit(EV_ARC, v.x, v.y);
}

// ---------- your own machines ----------
inline void Survival::think_sentry(Unit &t, double dt) {
	Mind &m = minds[size_t(t.id)];
	t.input.fire = false; t.input.mx = t.input.my = 0;
	if ((m.life -= dt) <= 0) { t.alive = false; died_[size_t(t.id)] = time; emit(EV_TURRET_GONE, t.x, t.y, 0, 0, 0, t.id); return; }
	if ((m.look_t -= dt) <= 0 || m.tg < 0 || !tanks[size_t(m.tg)].alive) { m.look_t = 0.25; m.tg = nearest_mob(t.x, t.y, 440); }
	if (m.tg < 0) { t.input.aim = t.turret + 0.4 * dt; return; }
	const Unit &o = tanks[size_t(m.tg)];
	const double ti = dist(t.x, t.y, o.x, o.y) / t.def->bullet_speed;
	t.input.aim = std::atan2(o.y + o.vy * ti - t.y, o.x + o.vx * ti - t.x);
	t.input.fire = std::fabs(ang_diff(t.turret, t.input.aim)) < 0.12;
}
inline void Survival::think_drone(Unit &t, double dt) {
	Mind &m = minds[size_t(t.id)];
	const Unit &p = me();
	const double a = time * 0.9 + (t.id - DRONES) * PI, dx = p.x + std::cos(a) * 74 - t.x, dy = p.y + std::sin(a) * 74 - t.y, d = std::max(1.0, std::hypot(dx, dy)), s = std::min(1.0, d / 60);
	if (d > 900) { t.x = p.x; t.y = p.y; }
	t.input.mx = dx / d * s; t.input.my = dy / d * s; t.input.fire = false;
	if ((m.look_t -= dt) <= 0 || m.tg < 0 || !tanks[size_t(m.tg)].alive) { m.look_t = 0.3; m.tg = nearest_mob(t.x, t.y, 400); }
	if (m.tg < 0) { t.input.aim = p.turret; return; }
	const Unit &o = tanks[size_t(m.tg)];
	t.input.aim = std::atan2(o.y - t.y, o.x - t.x);
	t.input.fire = p.alive && std::fabs(ang_diff(t.turret, t.input.aim)) < 0.14;
}
} // namespace tt
