// The abilities of a Survival run: up to three at a time, each with its own cooldown. Included by survival.hpp.
// Offers come two waves before every boss (ability_plan in runs.json); all numbers are under "abilities" in the same file.
#pragma once

namespace tt {
inline void Survival::start_kit(const Unit &p) {
	for (Kit &k : kit) k = Kit();
	kit[0].a = p.def->ability; kits = 1;
	wells.clear(); screens.clear(); beam_t = beam_len = brake_t = iron_t = heal_t = 0; salvo_n_ = 0; salvo_t_ = beam_tick_ = abil_check_ = 0; input.extra = 0;
}

// ---------- what is offered ----------
inline std::vector<int> Survival::roll_abilities(int round) {
	const Json &cards = S.plan["cards"], &row = cards[std::min(round, int(cards.size()) - 1)];
	std::vector<int> out;
	auto have = [&](int a) { for (int i = 0; i < kits; i++) if (kit[i].a == a) return true; return false; };
	auto draw = [&](int tier) { // 0 = one of yours gets better
		std::vector<int> can;
		if (tier == 0) { for (int i = 0; i < kits; i++) if (kit[i].level < S.plan["max_level"].i(3) && std::find(out.begin(), out.end(), UPGRADE + kit[i].a) == out.end()) can.push_back(UPGRADE + kit[i].a); }
		else for (int a = A_DASH; a < A_COUNT; a++) if (S.abil[a].tier == tier && !have(a) && std::find(out.begin(), out.end(), a) == out.end()) can.push_back(a);
		if (can.empty()) return false;
		out.push_back(can[size_t(rng.below(int(can.size())))]);
		return true;
	};
	for (const Json &c : row.arr) { const int t = c.i(1); if (!draw(t) && !draw(0)) for (int k = 3; k > 0; k--) if (draw(k)) break; }
	return out;
}
inline bool Survival::learn(int card, int slot) {
	if (card < 0 || card >= int(dialog.choices.size())) return false;
	const int c = dialog.choices[size_t(card)];
	if (c >= UPGRADE) {
		for (int i = 0; i < kits; i++) if (kit[i].a == c - UPGRADE) { kit[i].level++; slot = i; }
	} else {
		if (kits < KITS) slot = kits++;
		else if (slot < 0 || slot >= KITS) return false;
		kit[slot] = { c, 0, 1, 1 };
	}
	if (slot == 0) tanks[size_t(player)].ability_t = 0; else kit[slot].t = 0;
	emit(EV_LEARNED, me().x, me().y, kit[slot].a, slot, kit[slot].level);
	close_dialog();
	return true;
}

// ---------- using them ----------
inline bool Survival::hidden(const Unit &from) const {
	const Unit &p = me();
	for (const Smoke &s : screens) if (dist(from.x, from.y, p.x, p.y) > 130 && point_seg_dist2(s.x, s.y, from.x, from.y, p.x, p.y) < s.r * s.r * 0.64) return true;
	return false;
}
inline void Survival::cast(Unit &p, int i) {
	Kit &k = kit[i];
	const AbilityDef &d = S.abil[k.a];
	const Json &q = d.q;
	const double cd = d.cd * p.mods.abil * std::pow(S.plan["level_cd"].n(0.85), k.level - 1), pw = power_of(p, k), more = 1 + 0.25 * (k.level - 1);
	k.t = k.max = cd;
	if (i == 0) p.ability_t = p.ability_max = cd;
	ability_used(p);
	p.reveal_t = 1.2;
	switch (k.a) {
		case A_DASH: perform(p, k.a); if (k.level > 1) p.spawn_prot = std::max(p.spawn_prot, 0.15 * k.level); return;
		case A_BARRAGE: { const double was = p.mods.dmg; p.mods.dmg *= pw / power_of(p, Kit()); perform(p, k.a); p.mods.dmg = was; return; }
		case A_MINE:
			for (int s : { -1, 1 }) {
				Mine m{ player, p.x - std::cos(p.angle) * (p.r() + 12) - std::sin(p.angle) * s * 24, p.y - std::sin(p.angle) * (p.r() + 12) + std::cos(p.angle) * s * 24 };
				mines.push_back(m);
			}
			emit(EV_MINE_DROP, p.x, p.y, 0, 0, 0, p.id);
			return;
		case A_SHIELD_WAVE:
			p.shield = std::max(p.shield, (q["amount"].n(38) + q["amount_wave"].n(2.5) * wave) * more); p.shield_t = q["time"].n(7); p.shield_by = -1;
			emit(EV_SHIELD_WAVE, p.x, p.y, q["r"].n(170), 0, 0, p.id);
			for (int m : mobs) {
				Unit &o = tanks[size_t(m)];
				const double e = dist(o.x, o.y, p.x, p.y), ee = std::max(1.0, e), f = 420 / std::max(0.6, o.def->mass);
				if (!o.alive || o.ghost || e > q["r"].n(170) + o.r()) continue;
				o.vx += (o.x - p.x) / ee * f; o.vy += (o.y - p.y) / ee * f; o.slide_t = 0.25;
			}
			return;
		case A_TURRET: place_sentry(p.x + std::cos(p.angle) * 48, p.y + std::sin(p.angle) * 48, q["life"].n(26) * more, false); return;
		case A_LANCE: p.lance_t = q["charge"].n(0.55); casting_ = k; p.fire_t = std::max(p.fire_t, p.lance_t + 0.3); emit(EV_LANCE, p.x, p.y, 0, 0, 0, p.id); return;
		case A_SMOKE: screens.push_back({ p.x, p.y, q["r"].n(185), q["time"].n(7) * more, q["time"].n(7) * more, 0, rng.range(0, 100) }); smoke_k_ = q["slow"].n(0.6); emit(EV_SMOKE, p.x, p.y, q["r"].n(185)); return;
		case A_SHOCK: {
			const double r = q["r"].n(250);
			emit(EV_ABILITY, p.x, p.y, k.a, r, 0, p.id);
			for (int m : std::vector<int>(mobs)) {
				Unit &o = tanks[size_t(m)];
				const double e = dist(o.x, o.y, p.x, p.y), ee = std::max(1.0, e), f = 700 / std::max(0.6, o.def->mass);
				if (!o.alive || o.ghost || e > r + o.r()) continue;
				if (o.def->move.speed > 0) { o.vx += (o.x - p.x) / ee * f; o.vy += (o.y - p.y) / ee * f; o.slide_t = 0.35; }
				o.stun_t = std::max(o.stun_t, q["stun"].n(1.8) * (o.def->boss ? 0.3 : 1));
				hurt_event(o, hurt(o, (q["dmg"].n(45) + q["dmg_wave"].n(4) * wave) * pw, player, K_BLAST), player, p.x, p.y, K_BLAST);
			}
			return;
		}
		case A_SALVO: salvo_n_ = q["count"].i(8) + 2 * (k.level - 1); salvo_t_ = 0; casting_ = k; emit(EV_ABILITY, p.x, p.y, k.a, 0, salvo_n_ * q["every"].n(0.09), p.id); return;
		case A_REPAIR: heal_t = q["time"].n(3); heal_rate_ = p.max_hp * std::min(1.0, q["part"].n(0.5) * more) / heal_t; emit(EV_ABILITY, p.x, p.y, k.a, 0, heal_t, p.id); return;
		case A_OVERDRIVE: p.p_rapid = std::max(p.p_rapid, q["time"].n(6) * more); p.p_speed = std::max(p.p_speed, q["time"].n(6) * more); emit(EV_ABILITY, p.x, p.y, k.a, 0, q["time"].n(6) * more, p.id); return;
		case A_WELL: { // where you aim: on the machine closest to that direction, or a little ahead
			const Unit *best = nullptr;
			double bs = 1e9, reach = q["reach"].n(420);
			for (int m : mobs) {
				const Unit &o = tanks[size_t(m)];
				const double e = dist(p.x, p.y, o.x, o.y), off = std::fabs(ang_diff(p.turret, std::atan2(o.y - p.y, o.x - p.x)));
				if (o.alive && !o.ghost && o.def->move.speed > 0 && e < reach && off < 0.6 && e * 0.3 + off * 400 < bs) { bs = e * 0.3 + off * 400; best = &o; }
			}
			Pt at{ p.x + std::cos(p.turret) * 260, p.y + std::sin(p.turret) * 260 };
			if (best) at = { best->x, best->y };
			const Hit h = world.raycast(p.x, p.y, at.x, at.y);
			if (h.hit) at = { p.x + (at.x - p.x) * h.t * 0.94, p.y + (at.y - p.y) * h.t * 0.94 };
			const double t = q["time"].n(2.8);
			wells.push_back({ at.x, at.y, t, t, q["r"].n(270), (q["dmg"].n(60) + q["dmg_wave"].n(5) * wave) * pw });
			emit(EV_ABILITY, at.x, at.y, k.a, q["r"].n(270), t, p.id);
			return;
		}
		case A_BEAM: beam_t = q["time"].n(3.5) * more; beam_tick_ = 0; casting_ = k; emit(EV_ABILITY, p.x, p.y, k.a, 0, beam_t, p.id); return;
		case A_BRAKE: brake_t = q["time"].n(5) * more; emit(EV_ABILITY, p.x, p.y, k.a, 0, brake_t, p.id); return;
		case A_IRONCLAD: iron_t = q["time"].n(5) * more; p.p_speed = std::max(p.p_speed, iron_t); emit(EV_ABILITY, p.x, p.y, k.a, 0, iron_t, p.id); return;
		default: return;
	}
}
inline void Survival::run_abilities(double dt) {
	Unit &p = tanks[size_t(player)];
	kit[0].t = std::max(0.0, p.ability_t);
	for (int i = 1; i < kits; i++) kit[i].t = std::max(0.0, kit[i].t - dt);
	if (p.bot) bot_abilities(dt);
	const int want = input.extra;
	input.extra = 0;
	brake_t = std::max(0.0, brake_t - dt); iron_t = std::max(0.0, iron_t - dt);
	if (!p.alive || state != PLAYING) { heal_t = beam_t = p.lance_t = 0; salvo_n_ = 0; }
	else {
		for (int i = 1; i < KITS; i++) if (want >> i & 1 && i < kits && p.stun_t <= 0) { if (kit[i].t <= 0) cast(p, i); else emit(EV_DENIED, p.x, p.y); }
		if (heal_t > 0) { heal_t -= dt; p.hp = std::min(p.max_hp, p.hp + heal_rate_ * dt); }
		if (p.lance_t > 0 && (p.lance_t -= dt) <= 0) {
			p.lance_t = 0;
			const Point m = safe_muzzle(p);
			fire_rail(p, m.x, m.y, p.turret, (S.abil[A_LANCE].q["dmg"].n(62) + S.abil[A_LANCE].q["dmg_wave"].n(4.5) * wave) * power_of(p, casting_), true);
			p.recoil = 13; p.vx -= std::cos(p.turret) * 70; p.vy -= std::sin(p.turret) * 70;
		}
		if (salvo_n_ > 0 && (salvo_t_ -= dt) <= 0) {
			const Json &q = S.abil[A_SALVO].q;
			salvo_t_ = q["every"].n(0.09); salvo_n_--;
			const double side = salvo_n_ % 2 ? 1 : -1, a = p.turret + side * (0.35 + 0.11 * (salvo_n_ / 2 % 4)), sp = 330;
			Bullet b{ player, p.x + std::cos(a) * p.r(), p.y + std::sin(a) * p.r(), std::cos(a) * sp, std::sin(a) * sp, (q["dmg"].n(20) + q["dmg_wave"].n(1.3) * wave) * power_of(p, casting_), 4, 2.6, q["splash"].n(46) };
			b.homing = true; b.bounces = 0; b.color = 1;
			bullets.push_back(b);
			emit(EV_LAUNCH, b.x, b.y, SL_ROCKET, 0, 0, p.id);
		}
		if (beam_t > 0) {
			const Json &q = S.abil[A_BEAM].q;
			beam_t -= dt; p.fire_t = std::max(p.fire_t, 0.12); p.recoil = 3;
			const Point m = safe_muzzle(p);
			const double reach = q["reach"].n(780), ca = std::cos(p.turret), sa = std::sin(p.turret);
			const Hit h = world.raycast(m.x, m.y, m.x + ca * reach, m.y + sa * reach);
			beam_len = reach * h.t;
			if ((beam_tick_ -= dt) <= 0) {
				beam_tick_ = 0.1;
				const double dmg = (q["dps"].n(150) + q["dps_wave"].n(11) * wave) * 0.1 * power_of(p, casting_), wide = q["half"].n(15), x1 = m.x + ca * beam_len, y1 = m.y + sa * beam_len;
				for (int i : std::vector<int>(mobs)) {
					Unit &o = tanks[size_t(i)];
					if (!o.alive || o.ghost || point_seg_dist2(o.x, o.y, m.x, m.y, x1, y1) > (o.r() + wide) * (o.r() + wide)) continue;
					hurt_event(o, hurt(o, dmg, player, K_BURN), player, m.x, m.y, K_BURN);
					if (o.alive) { o.burn_t = std::max(o.burn_t, 1.5); o.burn_d = std::max(o.burn_d, 8 * std::sqrt(p.mods.dmg)); o.flash = 0.06; }
				}
				if (engine >= 0 && tanks[size_t(engine)].alive && point_seg_dist2(tanks[size_t(engine)].x, tanks[size_t(engine)].y, m.x, m.y, x1, y1) < 3600) hurt(tanks[size_t(engine)], dmg, player, K_BURN);
				if (h.hit && h.prop >= 0) damage_prop(h.prop, dmg, player); else if (h.hit && h.tile == BRICK) hit_brick(h.tx, h.ty, dmg * 2);
			}
		} else beam_len = 0;
	}
	const Json &g = S.abil[A_WELL].q;
	for (size_t w = 0; w < wells.size(); w++) {
		Well &q = wells[w];
		q.t -= dt;
		for (int i : mobs) {
			Unit &o = tanks[size_t(i)];
			const double d = dist(o.x, o.y, q.x, q.y);
			if (!o.alive || o.ghost || d > q.r || d < 4 || o.def->move.speed <= 0) continue;
			const double f = g["pull"].n(1500) * dt * (1.1 - d / q.r) / std::max(1.0, std::sqrt(o.def->mass)) * (o.def->boss ? 0.6 : 1);
			o.vx += (q.x - o.x) / d * f; o.vy += (q.y - o.y) / d * f; o.slide_t = std::max(o.slide_t, 0.1);
		}
		for (Bullet &b : bullets) if (b.alive && tanks[size_t(b.owner)].team == 1) { const double d = dist(b.x, b.y, q.x, q.y); if (d < 46) { b.alive = false; emit(EV_FADE, b.x, b.y); } else if (d < q.r) { const double f = 2600 * dt * (1.1 - d / q.r); b.vx += (q.x - b.x) / d * f; b.vy += (q.y - b.y) / d * f; } }
		if (q.t > 0) continue;
		const Well done = q;
		wells.erase(wells.begin() + long(w--));
		explode(done.x, done.y, g["burst"].n(170), done.k, player, K_STRIKE);
	}
	for (Smoke &s : screens) {
		s.t -= dt;
		for (int i : mobs) { Unit &o = tanks[size_t(i)]; if (o.alive && !o.flying && !o.def->boss && dist(o.x, o.y, s.x, s.y) < s.r * 0.85) { o.slow_t = std::max(o.slow_t, 0.3); o.slow_k = smoke_k_; } }
	}
	screens.erase(std::remove_if(screens.begin(), screens.end(), [](const Smoke &s) { return s.t <= 0; }), screens.end());
}

// ---------- the bot of the simulated runs ----------
inline void Survival::bot_abilities(double dt) {
	Unit &p = tanks[size_t(player)];
	if (!p.alive || (abil_check_ -= dt) > 0) return;
	abil_check_ = 0.35;
	int near = 0, close = 0; double nd = 1e9; const Unit *foe = nullptr; bool chief = false;
	for (int i : mobs) {
		const Unit &o = tanks[size_t(i)];
		const double d = dist(o.x, o.y, p.x, p.y);
		if (!o.alive || o.ghost || !visible[size_t(i)] || minds[size_t(i)].shut) continue;
		near += d < 420; close += d < 210; chief = chief || (o.def->boss && d < 520);
		if (d < nd) { nd = d; foe = &o; }
	}
	const bool aimed = foe && std::fabs(ang_diff(p.turret, std::atan2(foe->y - p.y, foe->x - p.x))) < 0.2;
	for (int i = 0; i < kits; i++) {
		if (kit[i].t > 0) continue;
		bool go = false;
		switch (kit[i].a) {
			case A_BARRAGE: go = aimed && nd < 420; break;
			case A_LANCE: go = aimed && nd < 600; break;
			case A_MINE: go = nd < 300; break;
			case A_TURRET: go = near > 1; break;
			case A_SHIELD_WAVE: go = near > 0 && p.hp < p.max_hp * 0.85; break;
			case A_SMOKE: go = near > 2 && p.hp < p.max_hp * 0.7; break;
			case A_SHOCK: go = close > 1 || (close && chief); break;
			case A_SALVO: go = nd < 520 && (near > 1 || chief); break;
			case A_REPAIR: go = p.hp < p.max_hp * 0.5; break;
			case A_OVERDRIVE: go = aimed && (near > 2 || chief); break;
			case A_WELL: go = near > 2 && nd < 400; break;
			case A_BEAM: go = aimed && nd < 600 && (near > 1 || chief); break;
			case A_BRAKE: go = near > 3 || (chief && p.hp < p.max_hp * 0.7); break;
			case A_IRONCLAD: go = p.hp < p.max_hp * 0.45 && near > 0; break;
			default: break;
		}
		if (!go) continue;
		if (i == 0) p.input.ability = true; else input.extra |= 1 << i;
		return;
	}
}
} // namespace tt
