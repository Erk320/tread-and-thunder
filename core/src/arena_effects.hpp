// How the things on a map that can be used look when they work: oil, snow, lava, steam, the train, the lighthouse. Part of Effects; see features.hpp for the rules.
#pragma once

namespace tt {
inline Box zone_of(const Feature &f, int k) { return f.zones.empty() ? f.box : f.zones[size_t(k) % f.zones.size()]; }

inline void Effects::arena_event(const Battle &b, const Event &e) {
	const float x = e.x, y = e.y;
	const Feature *f = feats_ && e.id >= 0 && size_t(e.id) < feats_->list.size() ? &feats_->list[size_t(e.id)] : nullptr;
	if (int(e.type) == EV_GLASS) {
		if (e.a <= 0) { ring(x, y, 34, 8, rgb(0xbff5ea), 0.4f, 2); return; }
		add(high_, FLASH, x, y - 8, 0.12f, 14, 34, rgb(0xd8fff6));
		debris(x, y, 0, 3.14f, n(18), 50, 260, 80, 300, 0.6f, 1.2f, 3, 8, rgb(0xcdf3ec), 2, SHARD);
		return;
	}
	if (!f) return;
	const int kind = int(e.a);
	const Box z = zone_of(*f, int(e.b));
	const float zx = float(z.x) * float(TILE), zy = float(z.y) * float(TILE), zw = float(z.w) * float(TILE), zh = float(z.h) * float(TILE);
	auto in_zone = [&](float &px, float &py) { px = zx + rnd(6, zw - 6); py = zy + rnd(6, zh - 6); };
	float px = 0, py = 0;
	switch (int(e.type)) {
		case EV_FEATURE_HIT: sparks(x + rnd(-14, 14), y + rnd(-14, 14), -1.57f, 1.6f, n(5), 60, 240, 0.1f, 0.28f, 1.4f, 1.4f, kind == FX_LEDGE ? rgb(0xffffff) : rgb(0xffe0a0), 5); break;
		case EV_FEATURE_ALARM: if (kind != FX_TRAIN) ring(x, y, 20, std::max(110.f, std::max(zw, zh) * 0.7f), rgb(0xff8a2a), 0.7f, 6); break;
		case EV_FEATURE_GO:
			switch (kind) {
				case FX_PUMP:
					if (e.b > 0) { explosion(b, x, y, 1.3f, rgb(0x1c1a1a)); ring(x, y, 40, float(f->r), rgb(0xff9a3a), 0.5f, 10); }
					else debris(x, y - 20, 0, 3.14f, n(26), 40, 230, 160, 420, 0.7f, 1.3f, 3, 7, rgb(0x17151a), 1.4f);
					break;
				case FX_LEDGE: for (int i = 0; i < n(34); i++) { in_zone(px, py); Particle &p = add(high_, DUST, px, py, rnd(0.7f, 1.5f), 18, rnd(50, 96), rgb(0xf4f9fd), 0.85f); fly(p, rnd(0, 6.28f), rnd(20, 120), 2); } break;
				case FX_ICE: splash(zx + zw / 2, zy + zh / 2, 1.7f); for (int i = 0; i < n(16); i++) { in_zone(px, py); debris(px, py, 0, 3.14f, 1, 30, 160, 120, 300, 0.7f, 1.2f, 5, 11, rgb(0xd8f1fb), 1.6f, SHARD); } break;
				case FX_LAVA: lava_from(b); for (int i = 0; i < n(26); i++) { in_zone(px, py); Particle &p = add(high_, EMBER, px, py, rnd(0.8f, 1.8f), 4, 1, rgb(0xff8a2a)); p.vy = rnd(-150, -50); p.vx = rnd(-40, 40); } break;
				case FX_SLUICE: splash(zx + zw / 2, zy + zh / 2, 1.4f); for (int i = 0; i < 3; i++) { in_zone(px, py); splash(px, py, 0.8f); } break;
				case FX_GONG: for (int i = 0; i < 3; i++) ring(x, y, 10.f + float(i) * 20, 260.f + float(i) * 190, rgb(0xffd27a), 0.7f + float(i) * 0.3f, 7 - float(i) * 1.6f, 0.9f); add(high_, FLASH, x, y, 0.3f, 30, 90, rgb(0xffd27a)).w = 0.6f; break;
				case FX_LEVER: case FX_PLATE: ring(x, y, 10, 60, rgb(0xffc83a), 0.4f, 4); break;
				case FX_STEAM: puffs(x, y, n(12), 24, 80, 170, rgb(0xf2f4f2), 0.8f); break;
				default: break;
			}
			break;
		case EV_FEATURE_END:
			if (kind == FX_CRANE) { puffs(x, y + 40, n(14), 18, 60, 190, dust_, 0.8f); ring(x, y, 40, 150, rgb(0xffe0a0), 0.35f, 5); }
			else if (kind == FX_LEDGE) for (int i = 0; i < n(12); i++) { in_zone(px, py); add(high_, DUST, px, py, rnd(0.5f, 1.f), 12, 40, rgb(0xf4f9fd), 0.6f); }
			else if (kind == FX_ICE) glows(zx + zw / 2, zy + zh / 2, n(24), 20, 180, 0.4f, 1.f, 2, 5, rgb(0xd8f6ff), 2);
			break;
		case EV_FEATURE_READY: ring(x, y, 60, 24, rgb(0xffc83a), 0.45f, 3); break;
		default: break;
	}
}

inline void Effects::lava_from(const Battle &b) {
	lava_.clear();
	for (int i = 0; i < b.world.w * b.world.h; i++) if (b.world.tiles[size_t(i)] == LAVA) lava_.push_back({ (i % b.world.w) * TILE + TILE / 2, (i / b.world.w) * TILE + TILE / 2 });
}

inline void Effects::arena_effects(const Battle &b, float dt, const View &v) {
	for (const Feature &f : feats_->list) {
		const float x = float(f.x), y = float(f.y);
		if (f.kind == FX_PUMP && f.state == FS_ON && v.has(x, y, f.r + 40)) {
			if (f.lit < 0) { if (rnd(0, 1) < dt * 26 * quality) debris(x + rnd(-10, 10), y - 26, -1.57f, 0.7f, 1, 20, 120, 120, 300, 0.5f, 0.9f, 3, 6, rgb(0x17151a), 1.4f); }
			else {
				const float r = float(f.r) * (feats_->burning(f) ? 0.86f : 0.5f * float(std::min(1.0, f.lit / 0.8)));
				for (float k = 90 * quality * dt; rnd(0, 1) < k; k -= 1) {
					const float a = rnd(0, 6.28f), d = std::sqrt(rnd(0, 1)) * r;
					Particle &p = add(high_, FIRE, x + std::cos(a) * d, y + std::sin(a) * d, rnd(0.35f, 0.7f), rnd(16, 30), 4, rnd(0, 1) < 0.4f ? rgb(0xffd060) : rgb(0xff7a24)); p.vy = rnd(-90, -40);
				}
				for (float k = 12 * quality * dt; rnd(0, 1) < k; k -= 1) { const float a = rnd(0, 6.28f), d = rnd(0, r); Particle &p = add(high_, SMOKE, x + std::cos(a) * d, y + std::sin(a) * d - 20, rnd(1.f, 1.8f), 16, 60, rgb(0x1c1a1a), 0.5f); p.vy = rnd(-70, -40); p.vx = rnd(0, 26); }
			}
		}
		if ((f.kind == FX_LEDGE) && f.state == FS_ALARM && rnd(0, 1) < dt * 40) { const Box &z = f.box; debris(float(z.x) * 64 + rnd(4, float(z.w) * 64 - 4), float(z.y + z.h) * 64, 1.57f, 0.5f, 1, 20, 90, 20, 60, 0.6f, 1.f, 5, 10, rgb(0xf4f9fd), 1); }
		if (f.kind == FX_LAVA && f.state == FS_ALARM) { const Box z = zone_of(f, f.next); for (float k = 40 * dt; rnd(0, 1) < k; k -= 1) { Particle &p = add(high_, EMBER, float(z.x) * 64 + rnd(0, float(z.w) * 64), float(z.y) * 64 + rnd(0, float(z.h) * 64), rnd(0.6f, 1.2f), 3, 1, rgb(0xff8a2a)); p.vy = rnd(-80, -30); } }
		if (f.kind == FX_STEAM && f.state != FS_ON && f.state != FS_REST && v.has(x, y, 40) && rnd(0, 1) < dt * 2.4f) { Particle &p = add(high_, DUST, x + rnd(-8, 8), y - 24, 0.8f, 5, 16, rgb(0xf2f4f2), 0.5f); p.vy = -40; }
		if (f.kind == FX_TRAIN && f.state == FS_ON) {
			const float sign = f.pos % 2 ? -1.f : 1.f, w = float(b.world.w * TILE), nose = (sign > 0 ? 0 : w) + sign * float(f.front), ty = float(f.y);
			if (v.has(nose, ty, 200)) { if (rnd(0, 1) < dt * 30 * quality) { Particle &p = add(high_, SMOKE, nose - sign * 100, ty + rnd(-14, 14), rnd(0.8f, 1.4f), 10, 44, rgb(0x55504c), 0.5f); p.vx = -sign * 40; p.vy = -30; } if (rnd(0, 1) < dt * 30) sparks(nose - sign * rnd(20, 160), ty + (rnd(0, 1) < 0.5f ? -26.f : 26.f), sign > 0 ? 3.14f : 0, 0.5f, 2, 120, 300, 0.1f, 0.25f, 1.4f, 1.4f, rgb(0xffd98a), 3); }
		}
	}
}

inline void Effects::arena_floor(const Battle &b, const View &v) {
	const float t = float(clock), beat = 0.75f + 0.25f * std::sin(t * 9);
	const Rgb red = rgb(0xff4a32), amber = rgb(0xffb52a);
	for (const Feature &f : feats_->list) {
		const float x = float(f.x), y = float(f.y);
		if (f.kind == FX_PUMP && f.state == FS_ALARM && v.has(x, y, f.r)) tell(x, y, float(f.r), float(1 - f.t / f.max), amber);
		if (f.kind == FX_PUMP && f.state == FS_ON && f.lit >= 0 && v.has(x, y, f.r)) { tell(x, y, float(f.r), float(std::min(1.0, f.lit / 0.8)), red); if (feats_->burning(f)) put(low, x, y, float(f.r) * 1.1f, float(f.r) * 1.1f, 0, rgb(0xff6a1a), 0.45f + 0.1f * std::sin(t * 17), Q_GLOW); }
		if (f.kind == FX_LEDGE || f.kind == FX_ICE || f.kind == FX_LAVA || f.kind == FX_SLUICE || f.kind == FX_CRANE) {
			if (f.state != FS_ALARM && !(f.kind == FX_CRANE && f.state == FS_ON)) continue;
			const Box z = zone_of(f, f.next);
			const double all = f.kind == FX_CRANE ? f.warn + f.time : f.max, left = f.kind == FX_CRANE && f.state == FS_ALARM ? f.t + f.time : f.t;
			box_tell(float(z.x) * 64, float(z.y) * 64, float(z.w) * 64, float(z.h) * 64, float(1 - left / std::max(0.01, all)), 1.571f, red, beat);
		}
		if (f.kind == FX_TRAIN && f.state == FS_ALARM) {
			const float w = float(b.world.w * TILE), sign = f.pos % 2 ? -1.f : 1.f, half = float(feats_->train_half());
			strip(sign > 0 ? 0 : w, float(f.y), sign > 0 ? 0 : 3.1416f, w, half, red, 0.75f * beat, 120);
		}
	}
}

inline void Effects::arena_air(const Battle &b, const View &v, double ahead) {
	const Unit *me = b.player >= 0 ? &b.tanks[size_t(b.player)] : nullptr;
	if (b.cfg.mode != SURVIVAL) for (const Smoke &s : b.smokes) if (v.has(s.x, s.y, s.r + 90)) cloud(s, me && me->alive && dist(me->x, me->y, s.x, s.y) < s.r + 30);
	for (const Feature &f : feats_->list) if (f.kind == FX_BEAM) { // two soft cones, the narrow one is where you are seen
		const float a = float(feats_->beam_angle(f, ahead)), R = float(f.r), y = float(f.y) - 40;
		put(high, float(f.x) + std::cos(a) * R / 2, y + std::sin(a) * R / 2, R / 2, R * 0.2f, a, rgb(0xfff2c0), 0.3f, Q_CONE);
		put(high, float(f.x) + std::cos(a) * R / 2, y + std::sin(a) * R / 2, R / 2, R * 0.34f, a, rgb(0xfff2c0), 0.1f, Q_CONE);
		put(high, float(f.x), y - 44, 60, 60, 0, rgb(0xfff2c0), 0.8f, Q_GLOW);
	}
}

inline void Effects::arena_lights(const Battle &b, const View &v, double ahead) {
	auto spot = [&](float x, float y, float r, float a) { if (v.has(x, y, r)) put(light, x, y, r, r, 0, Rgb(), a, L_ROUND); };
	for (const Feature &f : feats_->list) {
		const float x = float(f.x), y = float(f.y);
		if (f.kind != FX_TRAIN && (f.state == FS_ALARM || (f.kind == FX_CRANE && f.state == FS_ON))) { // a warning has to be seen at night
			const Box z = zone_of(f, f.next);
			spot(float(z.x) * 64 + float(z.w) * 32, float(z.y) * 64 + float(z.h) * 32, float(std::max(z.w, z.h)) * 58 + 60, 1);
		}
		if (f.kind == FX_BEAM) { const float a = float(feats_->beam_angle(f, ahead)), R = float(f.r); put(light, x + std::cos(a) * R / 2, y + std::sin(a) * R / 2, R / 2, R * 0.3f, a, Rgb(), 1, L_CONE); spot(x, y - 40, 210, 0.9f); }
		else if (f.kind == FX_PUMP && f.lit >= 0) spot(x, y, float(f.r) * 1.7f, 0.95f);
		else if (f.kind == FX_LEVER || f.kind == FX_PLATE) spot(x, y, 84, f.state == FS_READY ? 0.75f : 0.4f);
		else if (f.kind == FX_CRANE) spot(x, y, 150, 0.6f);
		else if (f.kind == FX_TRAIN && f.state == FS_ON) { const float sign = f.pos % 2 ? -1.f : 1.f, nose = (sign > 0 ? 0 : float(b.world.w * TILE)) + sign * float(f.front); put(light, nose + sign * 260, float(f.y), 260, 150, sign > 0 ? 0 : 3.1416f, Rgb(), 1, L_CONE); }
	}
}
} // namespace tt
