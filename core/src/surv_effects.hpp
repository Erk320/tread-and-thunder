// What Survival looks like: warnings on the ground, lasers, repair links, scrap, lightning, the tornado, and the run events.
// Included at the end of effects.hpp. Rules are in survival.hpp, machines.hpp and run_events.hpp; pictures that stand still are drawn by game/surv_view.gd.
#pragma once

namespace tt {
inline void Effects::zigzag(float x0, float y0, float x1, float y1, int pieces, float spread, float width, const Rgb &c, float a) {
	const float d = std::max(1.f, std::hypot(x1 - x0, y1 - y0)), nx = -(y1 - y0) / d, ny = (x1 - x0) / d;
	float px = x0, py = y0;
	for (int i = 1; i <= pieces; i++) {
		const float k = float(i) / float(pieces), o = i == pieces ? 0 : rnd(-spread, spread), x = x0 + (x1 - x0) * k + nx * o, y = y0 + (y1 - y0) * k + ny * o;
		line(high, px, py, x, y, width, c, a, Q_BEAM);
		px = x; py = y;
	}
}
// a lane on the ground with arrows running along it
inline void Effects::strip(float x, float y, float angle, float len, float half, const Rgb &c, float a, float arrow) {
	const float ca = std::cos(angle), sa = std::sin(angle), t = float(clock);
	put(low, x + ca * len / 2, y + sa * len / 2, len / 2, half, angle, c, a * 0.32f, Q_RECT);
	for (int k = -1; k <= 1; k += 2) put(low, x + ca * len / 2 - sa * half * float(k), y + sa * len / 2 + ca * half * float(k), len / 2, 1.6f, angle, c, a, Q_RECT);
	for (float d = std::fmod(t * 150, arrow); d < len - 8; d += arrow) put(low, x + ca * d, y + sa * d, std::min(15.f, half * 0.55f), std::min(26.f, half * 0.7f), angle, c, a, Q_CHEVRON);
}

// ---------- things that happened ----------
inline void Effects::surv_event(const Survival &s, const Event &e, const Unit *t) {
	const float x = e.x, y = e.y, dust = 0.6f;
	const Rgb gold = rgb(0xffd23a), blue = rgb(0x8ad8ff);
	switch (int(e.type)) {
		case EV_EMP: ring(x, y, 20, e.a, blue, 0.7f, 14); ring(x, y, 10, e.a * 0.7f, Rgb(), 0.5f, 6); add(high_, FLASH, x, y, 0.4f, 80, 260, blue).w = 1.4f; break;
		case EV_BLAST: {
			const Rgb c = int(e.b) == 0 ? rgb(0xffb35a) : int(e.b) == 1 ? rgb(0x7fd8ff) : int(e.b) == 2 ? rgb(0xe8f4ef) : int(e.b) == 3 ? rgb(0xff9a90) : rgb(0xff7a2a);
			ring(x, y, 14, e.a, c, 0.45f, 9); add(high_, FLASH, x, y, 0.22f, 40, e.a * 0.9f, c).w = 1;
			if (int(e.b) == 2) puffs(x, y, n(8), 14, 50, 260, dust_, 0.5f);
			if (int(e.b) == 4) for (int i = 0; i < n(10); i++) { const float a = rnd(0, 6.28f), life = rnd(0.3f, 0.7f); fly(add(high_, FIRE, x, y, life, rnd(9, 18), 3, rgb(0xff8a2a)), a, rnd(60, 220), 3); }
			break;
		}
		case EV_CRIT: add(high_, FLASH, x, y + 26, 0.16f, 14, 36, rgb(0xfff1b8)).w = 0.6f; sparks(x, y + 26, 0, 3.14f, n(8), 160, 460, 0.12f, 0.3f, 1.4f, 2.2f, gold, 5); break;
		case EV_ARC: add(high_, FLASH, x, y, 0.14f, 14, 40, rgb(0x6fb6ff)).w = 0.7f; break;
		case EV_SPARE: ring(x, y, 20, 260, rgb(0xff9a90), 0.7f, 14); ring(x, y, 10, 180, Rgb(), 0.5f, 6); add(high_, FLASH, x, y, 0.5f, 60, 200, rgb(0xffc0b0)).w = 1.6f; glows(x, y, n(20), 60, 260, 0.5f, 1.1f, 3, 7, rgb(0xff9a90), 2); break;
		case EV_BOSS: ring(x, y, 40, 260, rgb(0xff3a2a), 0.9f, 10); break;
		case EV_BOSS_DOWN:
			for (int i = 0; i < 5; i++) explosion(s, x + rnd(-70, 70), y + rnd(-70, 70), rnd(1.1f, 2.1f), rgb(0x3a3632));
			ring(x, y, 40, 340, rgb(0xffe2a0), 0.9f, 16); glows(x, y, n(22), 80, 340, 0.7f, 1.6f, 4, 8, rgb(0xffb03a), 1.6f);
			break;
		case EV_POI_FOUND: ring(x, y, 20, 90, rgb(0xefe3c2), 0.6f, 4); break;
		case EV_POI_ON: ring(x, y, 20, 160, gold, 0.8f, 8); ring(x, y, 10, 100, Rgb(), 0.5f, 4); glows(x, y, n(18), 40, 180, 0.5f, 1.2f, 3, 6, gold, 2); break;
		case EV_CELL: pickup(x, y, rgb(0x4fe0ff)); break;
		case EV_GEAR: pickup(x, y, power_[int(clampd(e.a, 0, G_END - 1))]); break;
		case EV_LANDED: ring(x, y, 10, e.a > 0 ? 110.f : 60.f, e.a > 0 ? gold : Rgb(), 0.5f, 4); puffs(x, y, n(5), 12, 30, 80, dust_, dust); break;
		case EV_CACHE: crate(x, y); pickup(x, y, rgb(0xe8c35a)); break;
		case EV_METAL: add(high_, FLASH, x, y, 0.12f, 5, 13, rgb(0xffd98a)); break;
		case EV_SENTRY: ring(x, y, 40, 14, rgb(0xa9bf6a), 0.4f, 3); puffs(x, y, n(6), 10, 26, 70, dust_, dust); break;
		case EV_LAUNCH: puffs(x, y, n(int(e.a) == SL_HOWITZER ? 10.f : 4.f), 10, int(e.a) == SL_HOWITZER ? 46.f : 26.f, 90, rgb(0xb9b4aa), 0.55f); add(high_, FLASH, x, y, 0.12f, 16, int(e.a) == SL_HOWITZER ? 80.f : 34.f, rgb(0xffb35a)).w = 0.8f; break;
		case EV_STALL: ring(x, y, 10, 90, rgb(0xffe2a0), 0.4f, 5); puffs(x, y, n(4), 10, 28, 80, dust_, dust); break;
		case EV_SUMMON: ring(x, y, 30, 170, rgb(0xff5a3a), 0.6f, 8); break;
		case EV_HATCH: puffs(x, y, n(5), 10, 30, 70, rgb(0x8a8680), 0.5f); break;
		case EV_LAMP: ring(x, y, 8, 80, rgb(0xffc86a), 0.5f, 4); add(high_, FLASH, x, y, 0.5f, 40, 140, rgb(0xffb35a)).w = 1; break;
		case EV_WALL_GONE: debris(x, y, 0, 3.14f, n(7), 80, 340, 140, 420, 0.8f, 1.5f, 4, 9, wall_lo_, 1.8f); puffs(x, y, n(3), 22, 60, 90, dust_, 0.7f); break;
		case EV_PROP_MOVED: puffs(x, y, n(5), 10, 30, 80, dust_, dust); break;
		case EV_ROOF: debris(x, y, 0, 3.14f, n(26), 120, 520, 260, 700, 1.2f, 2.4f, 5, 13, rgb(0x8d6a48), 1.1f, SHARD); puffs(x, y, n(12), 30, 90, 160, dust_, 0.7f); break;
		case EV_PROP_GONE: if (int(e.a) == TREE) { debris(x, y, 0, 3.14f, n(9), 60, 280, 120, 340, 0.8f, 1.5f, 3, 6, rgb(0x5b4327), 1.9f, SHARD); for (int i = 0; i < n(12); i++) { const float a = rnd(0, 6.28f), life = rnd(0.7f, 1.5f); Particle &p = add(high_, SHARD, x + rnd(-20, 20), y + rnd(-20, 20), life, rnd(3, 6), 0, rgb(0x54803f)); fly(p, a, rnd(40, 210), 1.8f); p.vz = rnd(100, 260); p.vr = rnd(-10, 10); } } break;
		case EV_BURST:
			ring(x, y, 14, e.a, rgb(0xffcf8a), 0.4f, 7); debris(x, y, 0, 3.14f, n(18), 80, 330, 200, 520, 0.8f, 1.5f, 3, 8, rgb(0x5a4a34), 1.7f);
			puffs(x, y, n(9), 18, 56, 150, dust_, 0.75f); mark(s, M_SCORCH, x, y, rnd(0, 6.28f), 150, 150, 0.4f);
			break;
		case EV_THROW: ring(x, y, 8, 40, rgb(0xffe2b0), 0.25f, 3); break;
		case EV_PLATE: sparks(x, y, 0, 3.14f, n(5), 60, 200, 0.1f, 0.25f, 1.3f, 1.3f, rgb(0xffe0a0), 5); break;
		case EV_BOLT: {
			bolts_.push_back({ x, y, 0.32f, rnd(-90, 90) });
			add(high_, FLASH, x, y, 0.35f, 90, 320, rgb(0xcfe6ff)).w = 2.4f; ring(x, y, 12, e.a, rgb(0xdff0ff), 0.4f, 6);
			sparks(x, y, -1.57f, 3.14f, n(18), 160, 560, 0.15f, 0.45f, 1.4f, 2.4f, rgb(0xdff0ff), 4);
			if (e.b > 0) for (int i = 0; i < n(14); i++) { const float life = rnd(0.8f, 2.4f); Particle &p = add(high_, FIRE, x + rnd(-24, 24), y + rnd(-24, 14), life, rnd(9, 18), 3, rgb(0xff8a2a)); p.vy = rnd(-40, -12); }
			break;
		}
		case EV_QUAKE: for (int i = 0; i < n(14 * e.a); i++) { const Unit &p = s.me(); puffs(float(p.x) + rnd(-520, 520), float(p.y) + rnd(-300, 300), 1, 8, 30, 40, dust_, 0.5f); } break;
		case EV_RUN_GO:
			if (int(e.a) == RE_SINKHOLE) for (size_t i = 1; i < s.ev_line.size(); i++) for (int k = 0; k < n(9); k++) { const float q = rnd(0, 1), px = float(s.ev_line[i - 1].x + (s.ev_line[i].x - s.ev_line[i - 1].x) * q), py = float(s.ev_line[i - 1].y + (s.ev_line[i].y - s.ev_line[i - 1].y) * q); puffs(px + rnd(-30, 30), py + rnd(-30, 30), 1, 26, 90, 90, dust_, 0.8f); debris(px, py, 0, 3.14f, 1, 60, 260, 200, 480, 0.9f, 1.6f, 4, 9, wall_lo_, 1.8f); }
			break;
		case EV_ABILITY: {
			const int a = int(e.a);
			if (a == A_SHOCK) { ring(x, y, 20, e.b, rgb(0xffe2a0), 0.45f, 16); ring(x, y, 10, e.b * 0.7f, Rgb(), 0.35f, 6); puffs(x, y, n(12), 20, 70, 420, dust_, 0.6f); add(high_, FLASH, x, y, 0.25f, 60, 220, rgb(0xffd88a)).w = 1.2f; }
			else if (a == A_REPAIR) { ring(x, y, 60, 16, rgb(0x5df0a0), 0.6f, 5); glows(x, y, n(14), 30, 120, 0.5f, 1.1f, 3, 6, rgb(0x5df0a0), 2); }
			else if (a == A_OVERDRIVE) { ring(x, y, 14, 90, rgb(0xff8a2a), 0.5f, 7); glows(x, y, n(12), 60, 220, 0.3f, 0.7f, 3, 6, rgb(0xffb03a), 2); }
			else if (a == A_WELL) { ring(x, y, e.b, 20, rgb(0xb98aff), 0.7f, 6); add(high_, FLASH, x, y, 0.3f, 40, 150, rgb(0xb98aff)).w = 0.9f; }
			else if (a == A_BEAM) ring(x, y, 80, 16, rgb(0xfff0a0), 0.35f, 5);
			else if (a == A_BRAKE) { ring(x, y, 20, 620, rgb(0x8ad8ff), 0.9f, 10); ring(x, y, 20, 420, Rgb(), 0.9f, 4); }
			else if (a == A_IRONCLAD) { ring(x, y, 70, 18, rgb(0xffd23a), 0.5f, 8); sparks(x, y, 0, 3.14f, n(14), 120, 380, 0.15f, 0.35f, 1.4f, 2, rgb(0xffe9a8), 4); }
			break;
		}
		case EV_LEARNED: ring(x, y, 80, 14, rgb(0xff8a5a), 0.6f, 6); glows(x, y, n(16), 40, 170, 0.5f, 1, 3, 6, rgb(0xffb08a), 2.2f); break;
		case EV_BOSS_ARMOR: {
			const Rgb c = t && s.machine(*t) == M_BASILISK ? rgb(0xffb84a) : rgb(0x5fc8ff);
			const float r = t ? float(t->r()) : 46;
			if (e.a > 0) { ring(x, y, r + 130, r + 12, c, 0.6f, 8); glows(x, y, n(14), 40, 120, 0.5f, 0.9f, 3, 6, c, 2); }
			else { ring(x, y, r, r + 190, c, 0.6f, 14); add(high_, FLASH, x, y, 0.4f, 80, 280, c).w = 1.6f; debris(x, y, 0, 3.14f, n(22), 120, 420, 160, 460, 0.7f, 1.4f, 4, 9, c, 1.6f, SHARD); sparks(x, y, 0, 3.14f, n(20), 200, 600, 0.15f, 0.4f, 1.5f, 2.6f, Rgb(), 4); }
			break;
		}
		case EV_GAZE:
			add(high_, FLASH, e.a, e.b, 0.45f, 60, 240, rgb(0xfff1c0)).w = 1.8f; ring(e.a, e.b, 10, 120, rgb(0xffe08a), 0.45f, 7);
			debris(e.a, e.b, 0, 3.14f, n(20), 120, 420, 140, 420, 0.7f, 1.5f, 3, 8, rgb(0xcfefff), 1.5f, SHARD); rail(e.a, e.b, x, y);
			break;
		case EV_MIRROR:
			if (e.a > 0) { ring(x, y, 60, 18, rgb(0xcfefff), 0.6f, 4); puffs(x, y, n(6), 12, 36, 80, dust_, dust); add(high_, FLASH, x, y, 0.4f, 20, 80, rgb(0xcfefff)).w = 0.7f; }
			else debris(x, y, 0, 3.14f, n(12), 80, 300, 120, 360, 0.7f, 1.3f, 3, 7, rgb(0xcfefff), 1.8f, SHARD);
			break;
		case EV_SPLIT: for (int i = 0; i < 3; i++) ring(x, y, 20 + i * 14.f, 190, rgb(0xff5a8a), 0.4f + i * 0.15f, 5); add(high_, FLASH, x, y, 0.4f, 80, 260, rgb(0xff6a9a)).w = 1.4f; break;
		case EV_LOOSE:
			ring(x, y, 30, 230, rgb(0xff6a2a), 0.7f, 12); debris(x, y, 0, 3.14f, n(26), 160, 520, 220, 600, 1, 2, 6, 15, rgb(0x5d5a4c), 1.2f, SHARD); puffs(x, y, n(10), 24, 80, 220, dust_, 0.7f);
			add(high_, FLASH, x, y, 0.3f, 60, 220, rgb(0xff8a2a)).w = 1.3f;
			break;
		case EV_FITTED: ring(x, y, 60, 14, gold, 0.5f, 4); glows(x, y, n(12), 40, 150, 0.4f, 0.9f, 3, 6, gold, 2.4f); break;
		default: break;
	}
	(void)t;
}

// ---------- things that keep happening ----------
inline void Effects::surv_effects(const Survival &s, float dt, const View &v) {
	for (Bolt &b : bolts_) b.t -= dt;
	bolts_.erase(std::remove_if(bolts_.begin(), bolts_.end(), [](const Bolt &b) { return b.t <= 0; }), bolts_.end());
	const float t = float(clock);
	for (const Unit &u : s.tanks) {
		if (!u.alive || !v.has(u.x, u.y, 80)) continue;
		const float x = float(u.x), y = float(u.y), r = float(u.r());
		const int m = s.machine(u);
		if (u.burn_t > 0 && rnd(0, 1) < dt * 26) { const float life = rnd(0.25f, 0.5f), px = x + rnd(-r, r) * 0.7f, py = y + rnd(-r, r) * 0.7f; Particle &p = add(high_, FIRE, px, py, life, rnd(6, 12), 2, rnd(0, 1) < 0.5f ? rgb(0xff8a2a) : rgb(0xffb347)); p.vy = rnd(-50, -20); }
		if (m == M_BURROWER && u.ghost && rnd(0, 1) < dt * 34) { const float a = rnd(0, 6.28f), life = rnd(0.5f, 0.9f), size = rnd(18, 28); fly(add(low_, DUST, x + std::cos(a) * 16, y + std::sin(a) * 16, life, 8, size, dust_, 0.75f), a, 30, 2); if (rnd(0, 1) < 0.4f) debris(x, y, 0, 3.14f, 1, 20, 90, 90, 200, 0.5f, 0.9f, 2, 5, rgb(0x5a4a34), 2); }
		if (m == M_ENGINE && rnd(0, 1) < dt * 26) { const float life = rnd(0.9f, 1.7f), px = x + 34 + rnd(-4, 4), size = rnd(40, 66); Particle &p = add(high_, SMOKE, px, y, life, 12, size, rnd(0, 1) < 0.5f ? rgb(0x3a3734) : rgb(0xc9c4b8), 0.6f); p.vx = rnd(-60, -20); p.vy = rnd(-50, -20); p.drag = 0.8f; }
		if (m == M_OVERSEER && rnd(0, 1) < dt * 20) { const float a = rnd(0, 6.28f), life = rnd(0.3f, 0.6f); fly(add(low_, DUST, x + std::cos(a) * r, y + std::sin(a) * r, life, 8, 24, dust_, 0.5f), a, 80, 2); }
	}
	for (const Fire &f : s.fires) {
		const float x = float(f.x), y = float(f.y), r = float(f.r);
		if (!v.has(x, y, 120)) continue;
		if (rnd(0, 1) < dt * 30) { const float a = rnd(0, 6.28f), d = rnd(0, 1) * r * 0.8f, life = rnd(0.5f, 1.1f); Particle &p = add(high_, FIRE, x + std::cos(a) * d, y + std::sin(a) * d * 0.8f, life, rnd(12, 22), 3, rnd(0, 1) < 0.5f ? rgb(0xff8a2a) : rgb(0xffb347)); p.vy = rnd(-60, -26); }
		if (rnd(0, 1) < dt * 5) { const float life = rnd(1.2f, 2.2f); Particle &p = add(high_, SMOKE, x + rnd(-12, 12), y - 10, life, 12, 46, rgb(0x2a2725), 0.55f); p.vx = rnd(-8, 14); p.vy = rnd(-46, -24); }
	}
	for (const Impact &i : s.strikes) if ((i.look == SL_ROCKET || i.look == SL_HOWITZER || i.look == SL_KITE) && rnd(0, 1) < dt * 32) {
		const float k = float(1 - i.t / i.max), x = float(i.fx + (i.x - i.fx) * k), y = float(i.fy + (i.y - i.fy) * k) - std::sin(k * 3.1416f) * (i.look == SL_KITE ? 60 : 220);
		if (v.has(x, y, 40)) add(high_, SMOKE, x, y, 0.5f, 4, 12, rgb(0xb8aea0), 0.4f);
	}
	for (const Landmark &q : s.pois) if (!q.on && q.prog > 0 && s.near_poi == q.id && rnd(0, 1) < dt * 9) sparks(float(q.x) + rnd(-30, 30), float(q.y) + rnd(-20, 20), -1.57f, 1, 1, 60, 150, 0.2f, 0.35f, 1.5f, 1.8f, rgb(0xffe9a8), 1);
	const Unit &p = s.me();
	const bool mending = p.alive && p.hp < p.max_hp && ((s.on(POI_REPAIR) && dist(p.x, p.y, s.pois[POI_REPAIR].x, s.pois[POI_REPAIR].y) < 130) || (s.phase == PH_REST && s.near_depot()));
	if (mending && rnd(0, 1) < dt * 8) { Particle &g = add(high_, GLOW, float(p.x) + rnd(-20, 20), float(p.y) + rnd(-20, 20), 0.7f, 5, 1, rgb(0x3ddc84)); g.vy = -40; }
	const Falling q = falling(s);
	if (q.on && rnd(0, 1) < dt * 50) { const float life = rnd(0.7f, 1.5f), px = q.x + rnd(-24, 24), py = q.y - q.z + rnd(-24, 24); add(high_, SMOKE, px, py, life, 18, 60, rgb(0x2a2725), 0.7f); if (rnd(0, 1) < 0.7f) add(high_, FIRE, px, py, 0.5f, 22, 5, rgb(0xff8a2a)); if (q.z <= 0) { debris(q.x, q.y, q.a + 3.14f, 1.3f, 2, 120, 420, 120, 340, 0.6f, 1.2f, 3, 8, rgb(0x5a4a34), 1.8f); puffs(q.x, q.y, 1, 24, 70, 90, dust_, 0.8f); } }
	if (s.wind > 0.05) { // everything blows towards the tornado
		const float cx = float(v.x0 + v.x1) / 2, cy = float(v.y0 + v.y1) / 2, a = std::atan2(float(s.ty) - cy, float(s.tx) - cx);
		for (float m = 34 * float(s.wind) * dt * quality; rnd(0, 1) < m; m -= 1) {
			const float x = rnd(float(v.x0), float(v.x1)), y = rnd(float(v.y0), float(v.y1)), sp = rnd(500, 900), life = rnd(0.3f, 0.6f);
			if (rnd(0, 1) < 0.72f) fly(add(high_, SPARK, x, y, life, 1.2f, 0, dust_, 0.4f), a + rnd(-0.2f, 0.2f), sp, 0);
			else { Particle &l = add(high_, SHARD, x, y, life * 2, rnd(2, 5), 0, rnd(0, 1) < 0.5f ? rgb(0x5f7c38) : rgb(0x94693a), 0.9f); fly(l, a + rnd(-0.3f, 0.3f), sp * 0.6f, 0); l.z = rnd(0, 30); l.vz = rnd(60, 260); l.vr = rnd(-12, 12); }
		}
		if (s.ev == RE_TORNADO && s.ev_stage == ST_GOING && v.has(s.tx, s.ty, 380)) {
			for (float m = 60 * dt * quality; rnd(0, 1) < m; m -= 1) {
				const float g = rnd(0, 6.28f), d = rnd(60, 260), x = float(s.tx) + std::cos(g) * d, y = float(s.ty) + std::sin(g) * d, life = rnd(0.4f, 0.8f);
				if (rnd(0, 1) < 0.6f) fly(add(high_, DUST, x, y, life, 8, 26, dust_, 0.55f), g + 2.2f, 340 - d, 0.6f);
				else { Particle &l = add(high_, SHARD, x, y, life * 1.6f, rnd(3, 9), 0, rnd(0, 1) < 0.5f ? rgb(0x6b4c2d) : rgb(0x3a4029)); fly(l, g + 2, 380, 0.4f); l.vz = rnd(160, 420); l.vr = rnd(-14, 14); }
			}
		}
	}
	if (s.fog > 0.1 && night_) for (float m = 7 * float(s.fog) * dt; rnd(0, 1) < m; m -= 1) { // low shreds of fog drift past
		const float x = rnd(float(v.x0), float(v.x1)), y = rnd(float(v.y0), float(v.y1)), life = rnd(3, 5);
		Particle &f = add(high_, SMOKE, x, y, life, 90, 170, rgb(0x39434f), 0.3f); f.vx = rnd(12, 40); f.vy = rnd(-6, 6);
	}
	(void)t;
}

// ---------- on the ground ----------
inline void Effects::surv_run_floor(const Survival &s, const View &v) {
	if (s.ev < 0) return;
	const float t = float(clock), beat = 0.72f + 0.28f * std::sin(t * 8);
	const Rgb red = rgb(0xff4a32), amber = rgb(0xffb02e);
	const bool alarm = s.ev_stage == ST_ALARM, going = s.ev_stage == ST_GOING;
	if (s.ev == RE_CRASH && alarm && s.ev_line.size() > 1) {
		const Pt &p = s.ev_line[0], &q = s.ev_line[1];
		strip(float(p.x), float(p.y), float(std::atan2(q.y - p.y, q.x - p.x)), float(dist(p.x, p.y, q.x, q.y)), 80, red, 0.75f * beat, 90);
	}
	if (s.ev == RE_SINKHOLE && alarm) for (size_t i = 1; i < s.ev_line.size(); i++) {
		const Pt &p = s.ev_line[i - 1], &q = s.ev_line[i];
		const float a = float(std::atan2(q.y - p.y, q.x - p.x)), len = float(dist(p.x, p.y, q.x, q.y));
		if (!v.has(p.x, p.y, 400)) continue;
		put(low, float(p.x + q.x) / 2, float(p.y + q.y) / 2, len / 2 + 20, 44, a, red, 0.2f * beat, Q_RECT);
		put(low, float(p.x + q.x) / 2, float(p.y + q.y) / 2, len / 2 + 6, 3, a, red, 0.9f * beat, Q_RECT);
		for (float d = 14; d < len; d += 34) { const float x = float(p.x) + std::cos(a) * d, y = float(p.y) + std::sin(a) * d, k = std::sin(d * 1.7f) * 0.6f; put(low, x, y, 20, 2.2f, a + 1.2f + k, red, 0.8f * beat, Q_RECT); }
	}
	if (s.ev == RE_TORNADO && (alarm || going)) { // where it goes: arrows from its place onwards
		const double L = length_of(s.ev_line), from = going ? L * clampd(s.ev_t / s.tornado_time(), 0, 1) : 0;
		for (double d = from + 60 + std::fmod(t * 90, 96); d < std::min(L, from + 1700); d += 96) {
			const Pt p = along(s.ev_line, d), q = along(s.ev_line, d + 8);
			if (!v.has(p.x, p.y, 40)) continue;
			const float fade = float(clampd(1.15 - (d - from) / 1700, 0.2, 1));
			put(low, float(p.x), float(p.y), 17, 26, float(std::atan2(q.y - p.y, q.x - p.x)), amber, 0.9f * fade * beat, Q_CHEVRON);
		}
		if (going && v.has(s.tx, s.ty, 340)) { for (int k = 0; k < 6; k++) put(low, float(s.tx), float(s.ty), 128.f - k * 15, 104.f - k * 12.5f, 0, rgb(0x1b1712), 0.13f, Q_DISC); dashed(low, float(s.tx), float(s.ty), 120, 4, 30, std::fmod(t * 1.6f, 1.f), red, 0.9f * beat); }
	}
	if (s.ev == RE_TRAIN && !s.train_stopped && !s.train_gone && s.lever < 1) {
		const float x = float(s.data.surv.ev[RE_TRAIN]["lever"][0].n() * TILE), y = float(s.data.surv.ev[RE_TRAIN]["lever"][1].n() * TILE), r = float(s.data.surv.ev[RE_TRAIN]["lever_r"].n(92));
		if (s.train_x < x) {
			dashed(low, x, y, r, 3, 24, std::fmod(t * 0.4f, 1.f), amber, 0.85f);
			if (s.lever > 0) put(low, x, y, r, r, -1.571f, amber, 0.95f, Q_ARC, (r - 11) / r, 8 / r, float(6.2832 * s.lever));
		}
	}
	if (s.ev == RE_TRAIN && (alarm || (going && !s.train_stopped))) for (double x = s.track_from + std::fmod(t * 160, 128); x < s.track_to; x += 128) if (x > s.train_x + 120 && v.has(x, s.track_y, 40)) put(low, float(x), float(s.track_y), 14, 20, 0, red, 0.75f * beat, Q_CHEVRON);
	if (s.fog > 0.2 && s.ev == RE_FOG) for (const Lamp &l : s.lamps) if (l.off && !l.bare && v.has(l.x, l.y, 100)) dashed(low, float(l.x), float(l.y) + 24, 40, 2.4f, 20, std::fmod(t * 0.3f, 1.f), amber, 0.6f * beat);
}
inline void Effects::surv_machines(const Survival &s, const View &v, const std::vector<Point> &where) {
	const float t = float(clock);
	for (const Unit &u : s.tanks) {
		if (!u.alive || u.team != 1 || u.decor) continue;
		const float x = float(where[size_t(u.id)].x), y = float(where[size_t(u.id)].y), r = float(u.r());
		if (!v.has(x, y, 760)) continue;
		const Mind &m = s.minds[size_t(u.id)];
		const int k = s.machine(u);
		const bool seen = s.visible[size_t(u.id)] && u.veil < 0.6;
		if (u.def->boss || k == M_GENERATOR) surv_boss(s, v, u, m, x, y, where);
		if (u.elite && seen) put(low, x, y, r * 2.4f, r * 2.4f, 0, u.elite == EL_SWIFT ? rgb(0x4fd8ff) : u.elite == EL_ARMORED ? rgb(0xffd23a) : rgb(0xff5a1e), 0.42f + 0.14f * std::sin(t * 5 + float(u.id)), Q_GLOW);
		if (u.slow_t > 0 && seen) put(low, x, y, r * 1.9f, r * 1.9f, 0, rgb(0x9fe4ff), 0.45f, Q_GLOW);
		if (k == M_BURROWER && u.ghost) { // a hump of earth on the move, or about to burst
			if (m.ph == 1) tell(x, y, 95, float(clampd(m.tell, 0, 1)), rgb(0xff4a32));
			put(low, x + 3, y + 4, 25, 20, 0, rgb(0x0d0a08), 0.4f, Q_DISC); put(low, x, y, 21, 16, 0, rgb(0x6b573c), 0.95f, Q_DISC); put(low, x - 3, y - 4, 13, 8, 0, rgb(0x8c7550), 0.9f, Q_DISC);
			put(low, x, y, 34 + 3 * std::sin(t * 9), 26, 0, rgb(0xffcf8a), 0.35f, Q_RING, 0.9f, 0.08f);
			continue;
		}
		if (m.tell >= 0 && m.tell_len > 0) strip(x, y, float(m.aim), float(m.tell_len), r, rgb(0xff4a32), 0.3f + 0.6f * float(m.tell), 70);
		if (k != M_GENERATOR) for (int i = 0; i < m.n_links; i++) {
			const Unit &o = s.tanks[size_t(m.links[i])];
			const float ox = float(where[size_t(o.id)].x), oy = float(where[size_t(o.id)].y);
			if (k == M_MENDER) { for (int q = 0; q < 2; q++) line(high, x, y, ox, oy, q ? 4.f : 13.f, q ? rgb(0xb9ffce) : rgb(0x38d070), q ? 0.8f : 0.35f + 0.12f * std::sin(t * 12), Q_BEAM); put(low, ox, oy, float(o.r()) * 1.7f, float(o.r()) * 1.7f, 0, rgb(0x38d070), 0.4f, Q_GLOW); }
			else { zigzag(x, y, ox, oy, 6, 9, 7, rgb(0x3f8fff), 0.5f); zigzag(x, y, ox, oy, 6, 7, 2.6f, rgb(0xdff2ff), 0.9f); put(low, ox, oy, float(o.r()) * 1.8f, float(o.r()) * 1.8f, 0, rgb(0x5fb8ff), 0.5f, Q_GLOW); }
		}
		if (m.laser >= 0) {
			const Rgb c = k == M_LANCER ? rgb(0xff5ad0) : k == M_BASILISK ? rgb(0xffb02e) : rgb(0xff4a32);
			for (int o = m.fan > 0 ? -1 : 0; o <= (m.fan > 0 ? 1 : 0); o++) {
				const float a = float(m.aim + o * m.fan), x0 = x + std::cos(a) * r, y0 = y + std::sin(a) * r;
				const Hit h = s.world.raycast(x0, y0, x0 + std::cos(a) * 1300, y0 + std::sin(a) * 1300);
				float reach = 1300 * float(h.t);
				if (k == M_BASILISK) for (const Unit &o : s.tanks) if (o.alive && s.machine(o) == M_MIRROR) { // the mirror it would hit lights up
					const float along = float((o.x - x0) * std::cos(a) + (o.y - y0) * std::sin(a)), off = std::fabs(float(-(o.x - x0) * std::sin(a) + (o.y - y0) * std::cos(a)));
					if (along <= 0 || along >= reach || off > float(o.r()) + 9) continue;
					reach = along;
					put(high, float(o.x), float(o.y), 44, 44, 0, rgb(0xfff1a0), 0.8f, Q_GLOW); put(high, float(o.x), float(o.y), 38, 38, 0, rgb(0xffe08a), 0.95f, Q_RING, 0.92f, 0.08f);
				}
				const float x1 = x0 + std::cos(a) * reach, y1 = y0 + std::sin(a) * reach, l = float(clampd(m.laser, 0, 1));
				line(high, x0, y0, x1, y1, m.lock ? 9.f : 3 + l * 4, c, m.lock ? (std::sin(t * 60) > 0 ? 1.f : 0.45f) : 0.3f + 0.5f * l, Q_BEAM);
				put(high, x1, y1, 14, 14, 0, c, 0.8f, Q_GLOW);
			}
		}
		if (m.defl > 0 && m.shut) put(high, x, y, r + 14, r + 14, 0, Rgb(), float(m.defl) * 2, Q_RING, 0.9f, 0.1f);
		else if (m.defl > 0) { const float o = r + 12, a = float(k == M_STOWAWAY ? u.turret : u.angle); put(high, x, y, o, o, a - 0.95f, Rgb(), float(m.defl) * 2, Q_ARC, 0.88f, 0.12f, 1.9f); }
		if (u.stun_t > 0 && seen) for (int i = 0; i < 2; i++) { const float a = rnd(0, 6.28f), q = a + rnd(0.6f, 1.4f); zigzag(x + std::cos(a) * r, y + std::sin(a) * r, x + std::cos(q) * r * 1.1f, y + std::sin(q) * r * 1.1f, 3, 7, 3, rgb(0xa8f1ff), 0.9f); }
		if (k == M_LURKER && u.veil > 0.15 && dist(x, y, s.me().x, s.me().y) < 640 && s.world.los(s.me().x, s.me().y, x, y)) { // only the eyes show
			const float a = float(u.angle), ca = std::cos(a), sa = std::sin(a), blink = std::sin(t * 1.3f + float(u.id) * 2) > 0.97f ? 0.1f : 1;
			for (int q = -1; q <= 1; q += 2) { const float ex = x + ca * 13 - sa * 6 * float(q), ey = y + sa * 13 + ca * 6 * float(q); put(high, ex, ey, 11, 11, 0, rgb(0xff3a55), 0.8f * float(u.veil) * blink, Q_GLOW); put(high, ex, ey, 2.2f, 2.2f, 0, rgb(0xffd0d4), float(u.veil) * blink, Q_DISC); }
		}
		if (m.lock && k == M_LURKER) put(low, x, y, r * 1.6f, r * 1.6f, 0, rgb(0xfff4d6), 0.35f, Q_GLOW);
	}
}
inline void Effects::surv_floor(const Survival &s, const View &v, const std::vector<Point> &where) {
	const float t = float(clock);
	surv_run_floor(s, v);
	for (const Impact &i : s.strikes) if (v.has(i.x, i.y, i.r)) {
		const bool own = i.src == s.player;
		tell(float(i.x), float(i.y), float(i.r), float(1 - i.t / i.max), i.look == SL_LIGHTNING ? rgb(0xcfe6ff) : i.look == SL_ROD ? rgb(0x6fb6ff) : own ? rgb(0xffd23a) : rgb(0xff4a32));
	}
	for (const Landmark &q : s.pois) {
		const float x = float(q.x), y = float(q.y);
		if (!v.has(x, y, 140)) continue;
		const bool locked = q.id == POI_VAULT && !q.on && s.cells_held < 3;
		const Rgb c = q.on ? rgb(0x7ee08a) : locked ? rgb(0x9a9484) : rgb(0xffd23a);
		const float a = q.on ? 0.35f : 0.6f + 0.2f * std::sin(t * 3);
		for (int i = 0; i < 4; i++) put(low, x, y, 58, 58, float(i) * 1.571f + t * 0.25f, c, a, Q_ARC, 0.96f, 0.05f, 1.1f);
		if (!q.on && q.prog > 0) put(low, x, y, 50, 50, -1.571f, c, 0.95f, Q_ARC, 0.92f, 0.14f, float(6.2832 * std::min(1.0, q.prog)));
		if (q.id == POI_REPAIR && q.on) put(low, x, y, 130, 130, 0, rgb(0x3ddc84), 0.12f, Q_DISC);
	}
	if (v.has(s.depot_yard.x, s.depot_yard.y, 190)) dashed(low, float(s.depot_yard.x), float(s.depot_yard.y), 172, 2.4f, 26, std::fmod(t * 0.12f, 1.f), s.phase == PH_REST ? rgb(0x7ee08a) : rgb(0xefe3c2), s.phase == PH_REST ? 0.55f : 0.22f);
	if (s.wagon_shop) for (int c : s.cars) if (c < 1000 && v.has((c + 1) * TILE, s.track_y, 170)) { dashed(low, float((c + 1) * TILE), float(s.track_y), 96, 2.6f, 24, std::fmod(t * 0.2f, 1.f), rgb(0xffd23a), 0.6f); break; }
	for (const Warning &w : s.warnings) if (v.has(w.x, w.y, 200)) { const float k = float(1 - w.t / w.max), r = 60 + 90 * k; put(low, float(w.x), float(w.y), r, r, 0, rgb(0xff3a1e), 0.4f + 0.5f * k, Q_GLOW); dashed(low, float(w.x), float(w.y), 64, 4, 26, std::fmod(t * 0.9f, 1.f), rgb(0xff5a3a), 0.4f + 0.6f * k); }
	for (const Cache &c : s.caches) if (c.on && c.fall <= 0 && v.has(c.x, c.y, 90)) {
		const bool prize = c.kind == CA_PRIZE;
		const float x = float(c.x), y = float(c.y), r = prize ? 76.f : 46.f;
		put(low, x, y, r, r, 0, prize ? rgb(0x8ff0ff) : rgb(0xffc24a), 0.34f + 0.16f * std::sin(t * 3 + x), Q_GLOW);
		if (prize) { put(low, x, y - 40, 16, 80, 0, rgb(0x8ff0ff), 0.4f, Q_GLOW); for (int i = 0; i < 3; i++) put(low, x, y, 44, 44, t * 1.4f + float(i) * 2.09f, rgb(0xffd23a), 0.8f, Q_ARC, 0.94f, 0.07f, 1.2f); }
	}
	for (const Cell &c : s.cells) if (!c.taken && v.has(c.x, c.y, 90)) { put(low, float(c.x), float(c.y), 50, 50, 0, rgb(0x3fd8ff), 0.7f, Q_GLOW); put(low, float(c.x), float(c.y) - 26, 12, 56, 0, rgb(0x3fd8ff), 0.3f, Q_GLOW); }
	for (const Fire &f : s.fires) if (v.has(f.x, f.y, 90)) { const float r = float(f.r); put(low, float(f.x), float(f.y), r * 1.8f, r * 1.5f, 0, rgb(0xff6a1e), 0.55f + 0.15f * std::sin(t * 11 + float(f.seed)), Q_GLOW); put(low, float(f.x), float(f.y), r, r, 0, rgb(0xff4a32), 0.5f, Q_RING, 0.95f, 0.05f); }
	surv_machines(s, v, where);
	for (const Metal &m : s.metals) if (v.has(m.x, m.y, 20) && (m.life > 4 || std::sin(m.life * 16) > 0)) {
		const float x = float(m.x), y = float(m.y) + std::sin(t * 4 + float(m.x)) * 2, r = m.n > 3 ? 5.2f : 3.8f;
		put(low, x + 2, y + 3, r, r * 0.8f, 0, rgb(0x080614), 0.4f, Q_DISC);
		put(low, x, y, r * 3, r * 3, 0, rgb(0xffb84a), 0.4f, Q_GLOW);
		put(low, x, y, r, r, 0, rgb(0xe6b450), 1, Q_DISC); put(low, x, y, r * 0.55f, r * 0.55f, 0, rgb(0x7a5a1e), 1, Q_DISC);
	}
}

// ---------- in the air ----------
inline void Effects::surv_air(const Survival &s, const View &v, double, const std::vector<Point> &where) {
	const float t = float(clock);
	for (const Impact &i : s.strikes) {
		const float k = float(clampd(1 - i.t / i.max, 0, 1));
		if (i.look == SL_ROCKET || i.look == SL_HOWITZER || i.look == SL_KITE) {
			const float hh = i.look == SL_KITE ? 60.f : 220.f, h = std::sin(k * 3.1416f) * hh, x = float(i.fx + (i.x - i.fx) * k), g = float(i.fy + (i.y - i.fy) * k), y = g - h;
			if (!v.has(x, y, 60 + h)) continue;
			const float a = std::atan2(float(i.y - i.fy) - std::cos(k * 3.1416f) * 3.1416f * hh, float(i.x - i.fx)), z = (i.look == SL_HOWITZER ? 1.5f : 1.1f) * (1 + h / 260);
			put(high, x + h * 0.25f, g + h * 0.1f, 8, 6, 0, rgb(0x080614), 0.4f, Q_DISC);
			put(high, x, y, 15 * z, 15 * z, 0, rgb(0xffb03a), 0.7f, Q_GLOW);
			put(high, x, y, 9 * z, 4 * z, a, rgb(0x2f2b27), 1, Q_SHARD);
		} else if (i.look == SL_BOMB && i.t < 0.62 && v.has(i.x, i.y, 420)) {
			const float h = float(i.t) * 620, x = float(i.x) - h * 0.2f, y = float(i.y) - h;
			put(high, float(i.x), float(i.y), 9, 7, 0, rgb(0x080614), 0.45f, Q_DISC);
			put(high, x, y, 15, 7, 1.35f, rgb(0x34352c), 1, Q_SHARD); put(high, x, y - 13, 7, 4, 1.35f, rgb(0xc4472e), 1, Q_RECT);
		} else if (i.look == SL_LIGHTNING || i.look == SL_ROD) { // small sparks climb up before it strikes
			if (v.has(i.x, i.y, 60) && rnd(0, 1) < 0.3f + 0.6f * k) { const float a = rnd(0, 6.28f), r = float(i.r) * rnd(0.2f, 0.7f); zigzag(float(i.x) + std::cos(a) * r, float(i.y) + std::sin(a) * r, float(i.x) + rnd(-10, 10), float(i.y) - rnd(20, 90) * k, 3, 8, 3, rgb(0xdff0ff), 0.8f); }
		}
	}
	for (const Bolt &b : bolts_) {
		const float a = b.t > 0.24f || std::sin(b.t * 90) > 0 ? 1.f : 0.35f;
		zigzag(b.x + b.seed, b.y - 760, b.x, b.y, 12, 34, 26, rgb(0x6fa8ff), 0.5f * a); zigzag(b.x + b.seed, b.y - 760, b.x, b.y, 12, 30, 7, rgb(0xf4faff), a);
		for (int i = 0; i < 2; i++) { const float k = rnd(0.3f, 0.8f), x = b.x + b.seed * (1 - k), y = b.y - 760 * (1 - k); zigzag(x, y, x + rnd(-160, 160), y + rnd(60, 220), 5, 16, 4, rgb(0xcfe4ff), 0.7f * a); }
	}
	for (const Arc &q : s.arcs) for (size_t i = 1; i < q.pts.size(); i++) {
		const float a = float(std::min(1.0, q.t * 9));
		zigzag(float(q.pts[i - 1].x), float(q.pts[i - 1].y), float(q.pts[i].x), float(q.pts[i].y), 6, 11, 12, rgb(0x3f8fff), a * 0.7f); zigzag(float(q.pts[i - 1].x), float(q.pts[i - 1].y), float(q.pts[i].x), float(q.pts[i].y), 6, 11, 4, rgb(0xe8f6ff), a);
	}
	const Unit &p = s.me();
	const float px = float(where[size_t(p.id)].x), py = float(where[size_t(p.id)].y), pr = float(p.r());
	if (p.alive && s.barrier_max > 0) {
		const float k = float(s.barrier / s.barrier_max), r = pr + 15;
		if (k > 0) { put(high, px, py, r * 1.25f, r * 1.25f, 0, rgb(0x4fb3ff), 0.16f + 0.2f * k, Q_GLOW); put(high, px, py, r, r, 0, rgb(0x9fdcff), 0.25f + 0.5f * k, Q_RING, 0.94f, 0.07f); }
		put(high, px, py, r + 4, r + 4, -1.571f, rgb(0x9fdcff), 0.7f, Q_ARC, 0.96f, 0.05f, 6.2832f * k);
	}
	surv_kit(s, v, px, py, pr);
	for (const Unit &o : s.tanks) if (o.alive && s.machine(o) == M_MIRROR && v.has(o.x, o.y, 90)) { // mirrors glint, so you find them at night
		const float x = float(o.x), y = float(o.y), k = 0.5f + 0.5f * std::sin(t * 2.6f + x);
		put(high, x, y, 34, 34, 0, rgb(0xbfeaff), 0.22f + 0.2f * k, Q_GLOW);
		put(high, x + std::cos(float(o.angle) + 1.571f) * (k * 40 - 20), y + std::sin(float(o.angle) + 1.571f) * (k * 40 - 20), 11, 2, t * 0.6f, Rgb(), 0.9f * k, Q_GLOW);
	}
	if (s.proto[PR_THERMAL]) for (int i : s.mobs) { const Unit &m = s.tanks[size_t(i)]; const float x = float(where[size_t(i)].x), y = float(where[size_t(i)].y); if (!m.ghost && v.has(x, y, 40) && dist(x, y, p.x, p.y) < 700) put(high, x, y, float(m.r()) + 7, float(m.r()) + 7, 0, rgb(0xff8a3a), 0.32f + 0.1f * std::sin(t * 4 + float(i)), Q_RING, 0.9f, 0.1f); }
	if (s.ev == RE_TORNADO && s.ev_stage == ST_GOING && v.has(s.tx, s.ty - 200, 520)) { // the funnel: rings of dust, wider at the top
		const float in = float(std::min(1.0, s.ev_t * 0.7)), x0 = float(s.tx), y0 = float(s.ty);
		const Rgb dark = rgb(0x1f1b18), pale = dust_.mix(rgb(0xcfc6b4), 0.8f);
		const int body = quality > 0.6f ? 26 : 16, levels = quality > 0.6f ? 10 : 6;
		auto wide = [](float h) { return 24 + 128 * std::pow(h, 1.5f); };
		auto lean = [&](float h) { return std::sin(t * 1.7f + h * 2.6f) * 30 * h; };
		for (int k = 0; k < body; k++) { // the body: many thin slices
			const float h = float(k) / float(body - 1), r = wide(h);
			put(high, x0 + lean(h), y0 - h * 350, r, r * 0.36f, 0, dark.mix(pale, 0.06f + h * 0.2f), (0.5f - 0.26f * h) * in * (body > 20 ? 1.f : 1.3f), Q_DISC);
		}
		for (int k = 0; k < levels; k++) { // dust that turns around it
			const float h = float(k) / float(levels - 1), r = wide(h), y = y0 - h * 350;
			for (int i = 0; i < 4; i++) {
				const float g = float(i) * 1.571f + t * (8 - 4.5f * h) + h * 5, front = std::sin(g);
				put(high, x0 + lean(h) + std::cos(g) * r * 0.75f, y + front * r * 0.26f, r * 0.85f + 12, r * 0.55f + 12, g * 0.4f, front > 0 ? pale : dark, in, Q_SMOKE, float((i + k) % 3));
			}
			for (int i = 0; i < 2; i++) put(high, x0 + lean(h), y, r * 1.06f, r * 0.4f, 0, pale, 0.5f * in, Q_DASHES, 0.95f, 0.07f, 3 + std::fmod(t * (0.9f - 0.45f * h) + float(k) * 0.37f + float(i) * 0.5f, 1.f));
		}
		for (int i = 0; i < 6; i++) { const float g = float(i) * 1.047f + t * 5; put(high, x0 + std::cos(g) * 62, y0 + std::sin(g) * 24, 46, 34, 0, pale, 0.8f * in, Q_SMOKE, float(i % 3)); }
	}
}

// ---------- bosses and their parts ----------
inline void Effects::surv_boss(const Survival &s, const View &v, const Unit &u, const Mind &m, float x, float y, const std::vector<Point> &where) {
	const float t = float(clock), r = float(u.r());
	const int k = s.machine(u);
	if (k == M_GENERATOR) {
		const Rgb blue = rgb(0x5fc8ff);
		put(low, x, y, r * 3, r * 3, 0, blue, 0.35f + 0.15f * std::sin(t * 5 + x), Q_GLOW);
		for (int i = 0; i < 3; i++) put(low, x, y, r + 16, r + 16, t * 1.2f + float(i) * 2.09f, blue, 0.8f, Q_ARC, 0.93f, 0.08f, 1.3f);
		if (m.cd > 0 && m.cd < 0.5 && m.los) put(low, x, y, r + 24 * float(m.cd) * 2, r + 24 * float(m.cd) * 2, 0, rgb(0xff4a32), 0.8f, Q_RING, 0.9f, 0.1f);
		return;
	}
	if (u.fake) { put(high, x, y, r * 1.2f, r * 1.2f, t * 3, rgb(0xff8ab0), 0.25f + 0.15f * std::sin(t * 23 + x), Q_DASHES, 0.95f, 0.06f, 14); return; }
	if (u.revenge) put(low, x, y, r * 2.7f, r * 2.7f, 0, rgb(0xff2a1a), 0.42f + 0.14f * std::sin(t * 4), Q_GLOW);
	if (u.loose) for (int i = 0; i < 2; i++) put(low, x, y, r * (1.5f + 0.3f * float(i)), r * (1.5f + 0.3f * float(i)), t * (i ? -5.f : 4.f), rgb(0xff8a2a), 0.7f, Q_ARC, 0.94f, 0.07f, 1.4f);
	if (k != M_WARDEN && k != M_BASILISK && k != M_COLOSSUS) return;
	const Rgb c = k != M_BASILISK ? rgb(0x5fc8ff) : rgb(0xffb84a);
	const float o = r + 15;
	if (m.shut) {
		put(high, x, y, o * 1.3f, o * 1.3f, 0, c, 0.28f + 0.08f * std::sin(t * 4), Q_GLOW);
		put(high, x, y, o, o, 0, c, 0.75f, Q_RING, 0.95f, 0.06f);
		for (int i = 0; i < 6; i++) put(high, x, y, o - 5, o - 5, t * 0.5f + float(i) * 1.047f, c, 0.7f, Q_ARC, 0.9f, 0.12f, 0.75f); // plates of the armor
	} else if (k == M_BASILISK) put(high, x, y, o, o, -1.571f, rgb(0x7ee08a), 0.9f, Q_ARC, 0.94f, 0.07f, float(6.2832 * clampd(m.open / s.data.surv.boss[u.revenge ? "gaze_open_revenge" : "gaze_open"].n(9), 0, 1))); // how long it stays open
	if (k != M_BASILISK && m.shut) for (int i : s.mobs) { // the way to each generator: pulses run along the ground
		const Unit &g = s.tanks[size_t(i)];
		if (!g.alive || s.machine(g) != M_GENERATOR) continue;
		const float gx = float(where[size_t(i)].x), gy = float(where[size_t(i)].y), d = std::max(1.f, std::hypot(gx - x, gy - y)), a = std::atan2(y - gy, x - gx);
		for (float q = std::fmod(t * 210, 74.f); q < d; q += 74) { const float px = gx + std::cos(a) * q, py = gy + std::sin(a) * q; if (v.has(px, py, 30)) { put(low, px, py, 15, 2.6f, a, c, 0.75f, Q_RECT); put(low, px, py, 26, 12, a, c, 0.35f, Q_GLOW); } }
	}
	if (m.ph == 5) dashed(low, float(m.lx), float(m.ly), 70, 4, 24, std::fmod(t * 2, 1.f), c, 0.95f);
}
// what the player's abilities look like while they last
inline void Effects::surv_kit(const Survival &s, const View &v, float px, float py, float pr) {
	const float t = float(clock);
	const Unit &p = s.me();
	for (const Smoke &q : s.screens) if (v.has(q.x, q.y, q.r + 90)) cloud(q, dist(px, py, q.x, q.y) < q.r + 30);
	for (const Well &w : s.wells) if (v.has(w.x, w.y, w.r)) {
		const float x = float(w.x), y = float(w.y), in = float(std::min(1.0, (w.max - w.t) * 4)), k = float(w.t / w.max), r = float(w.r);
		put(low, x, y, r, r, 0, rgb(0x8a5aff), 0.13f * in, Q_DISC); dashed(low, x, y, r, 2.4f, 30, std::fmod(-t * 1.5f + 100, 1.f), rgb(0xb98aff), 0.6f * in);
		for (int i = 0; i < 5; i++) { const float q = std::fmod(float(i) * 0.2f + t * 0.9f, 1.f), a = r * (1 - q); put(high, x, y, a, a, t * 3 + float(i) * 1.7f, rgb(0xc8a4ff), 0.75f * q * in, Q_ARC, 0.96f, 0.05f, 2.2f); }
		put(high, x, y, 70, 70, 0, rgb(0x9a6aff), 0.7f * in, Q_GLOW); put(high, x, y, 24 + 10 * (1 - k), 24 + 10 * (1 - k), 0, rgb(0x0d0716), 0.95f, Q_DISC); put(high, x, y, 28 + 10 * (1 - k), 28 + 10 * (1 - k), 0, rgb(0xe8d8ff), 0.9f, Q_RING, 0.9f, 0.1f);
	}
	if (!p.alive) return;
	if (p.lance_t > 0) charging(s, p, px, py, s.data.surv.abil[A_LANCE].q["charge"].n(0.55));
	if (s.beam_t > 0 && s.beam_len > 0) {
		const float ca = std::cos(float(p.turret)), sa = std::sin(float(p.turret)), bl = float(p.def->barrel), x0 = px + ca * bl, y0 = py + sa * bl, x1 = x0 + ca * float(s.beam_len), y1 = y0 + sa * float(s.beam_len), w = 1 + 0.12f * std::sin(t * 70), end = float(std::min(1.0, s.beam_t * 4));
		line(high, x0, y0, x1, y1, 58 * w * end, rgb(0xff8a1e), 0.45f, Q_BEAM); line(high, x0, y0, x1, y1, 30 * w * end, rgb(0xffd23a), 0.9f, Q_BEAM); line(high, x0, y0, x1, y1, 11 * w * end, Rgb(), 1, Q_BEAM);
		put(high, x1, y1, 60 * w, 60 * w, 0, rgb(0xffb03a), 0.9f, Q_GLOW); put(high, x0, y0, 34 * w, 34 * w, 0, rgb(0xfff0c0), 0.95f, Q_GLOW);
	}
	if (s.iron_t > 0) {
		const float r = pr + 13, a = s.iron_t < 1 && std::sin(t * 26) < 0 ? 0.35f : 1.f;
		put(high, px, py, r * 1.5f, r * 1.5f, 0, rgb(0xffc23a), 0.35f * a, Q_GLOW);
		for (int i = 0; i < 6; i++) put(high, px, py, r, r, float(p.angle) + float(i) * 1.047f, rgb(0xffe08a), 0.95f * a, Q_ARC, 0.88f, 0.16f, 0.85f);
	}
	if (s.heal_t > 0) { put(high, px, py, pr * 2, pr * 2, 0, rgb(0x3ddc84), 0.4f, Q_GLOW); put(high, px, py, pr + 12, pr + 12, t * 4, rgb(0x7ff0b0), 0.8f, Q_ARC, 0.94f, 0.07f, 4); }
	if (s.brake_t > 0) for (int i = 0; i < 12; i++) put(low, px, py, pr + 22, pr + 22, float(i) * 0.5236f - t * 0.4f, rgb(0x8ad8ff), 0.7f, Q_ARC, 0.9f, 0.12f, i % 3 ? 0.05f : 0.16f); // a clock face
}

// ---------- light on the night map ----------
inline void Effects::surv_lights(const Survival &s, const View &v) {
	auto spot = [&](double x, double y, double r, double a) { if (v.has(x, y, r) && a > 0.01) put(light, float(x), float(y), float(r), float(r), 0, Rgb(), float(std::min(1.0, a)), L_ROUND); };
	for (const Bolt &b : bolts_) { spot(b.x, b.y - 100, 900, b.t * 3); }
	for (const Well &w : s.wells) spot(w.x, w.y, w.r * 1.2, 0.7);
	for (const Unit &o : s.tanks) if (o.alive && o.id >= Survival::MACHINES) { const int k = s.machine(o); if (k == M_MIRROR) spot(o.x, o.y, 100, 0.6); else if (k == M_GENERATOR) spot(o.x, o.y, 170, 0.8); else if (s.minds[size_t(o.id)].shut) spot(o.x, o.y, 170, 0.6); }
	if (s.beam_t > 0) { const Unit &p = s.me(); for (double d = 40; d < s.beam_len + 40; d += 110) spot(p.x + std::cos(p.turret) * d, p.y + std::sin(p.turret) * d, 150, 0.8); }
	if (s.iron_t > 0) spot(s.me().x, s.me().y, 170, 0.7);
	for (const Fire &f : s.fires) spot(f.x, f.y, 150 + std::sin(clock * 11 + f.seed) * 10, 0.85);
	for (const Impact &i : s.strikes) spot(i.x, i.y, i.r * 1.4, 0.5);
	for (const Cache &c : s.caches) if (c.on) spot(c.x, c.y, c.kind == CA_PRIZE ? 150 : 80, 0.7);
	for (const Cell &c : s.cells) if (!c.taken) spot(c.x, c.y, 110, 0.85);
	for (const Landmark &q : s.pois) spot(q.x, q.y, q.on ? 260 : 130, q.on ? 0.9 : 0.55);
	for (const Warning &w : s.warnings) spot(w.x, w.y, 180, 0.8);
	for (int i : s.mobs) { const Mind &m = s.minds[size_t(i)]; const Unit &u = s.tanks[size_t(i)]; if (m.laser >= 0) for (int k = 0; k < 6; k++) spot(u.x + std::cos(m.aim) * k * 90, u.y + std::sin(m.aim) * k * 90, 70, 0.4); if (s.proto[PR_THERMAL] && dist(u.x, u.y, s.me().x, s.me().y) < 700) spot(u.x, u.y, 60, 0.6); }
	for (const Arc &q : s.arcs) for (const Pt &p : q.pts) spot(p.x, p.y, 110, q.t * 5);
	for (const Metal &m : s.metals) spot(m.x, m.y, 34, 0.6);
	if (s.engine >= 0) { const Unit &u = s.tanks[size_t(s.engine)]; put(light, float(u.x) + 260, float(u.y), 230, 120, 0, Rgb(), 1, L_CONE); spot(u.x, u.y, 150, 0.8); }
	if (!s.cars.empty()) for (int c : s.cars) spot((c % 1000 + 1) * TILE, s.track_y, 130, 0.6);
	const Falling q = falling(s);
	if (q.on) spot(q.x, q.y - q.z, 260, 0.9);
	if (s.ev == RE_TORNADO && s.ev_stage == ST_GOING) spot(s.tx, s.ty - 60, 260, 0.35);
}
} // namespace tt
