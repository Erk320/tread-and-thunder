// What a battle looks like: sparks, smoke, fire, shell trails, tread marks and the light map of night maps.
// Recipes ported from web-version/src/05_effects.js and 09_render.js. Nothing here changes a match, and it has its own random generator.
// The result is plain lists of quads. The game uploads each list in one go and draws it with one call (game/fx.gdshader).
#pragma once
#include "frontline.hpp"
#include "survival.hpp"
#include "arena.hpp"

namespace tt {
struct Rgb {
	float r = 1, g = 1, b = 1;
	static Rgb hex(const std::string &s) {
		const long v = s.size() > 6 ? std::strtol(s.c_str() + 1, nullptr, 16) : 0xffffff;
		return { float((v >> 16) & 255) / 255, float((v >> 8) & 255) / 255, float(v & 255) / 255 };
	}
	Rgb mix(const Rgb &o, float k) const { return { r + (o.r - r) * k, g + (o.g - g) * k, b + (o.b - b) * k }; }
};
inline Rgb rgb(int v) { return { float((v >> 16) & 255) / 255, float((v >> 8) & 255) / 255, float(v & 255) / 255 }; }

// one quad, laid out the way Godot's MultiMesh wants it: 2D transform, colour, four free numbers
struct Quad { float xx, yx, pad0, ox, xy, yy, pad1, oy, r, g, b, a, kind, p1, p2, p3; };
static_assert(sizeof(Quad) == 64, "Quad must be 16 floats");
// how game/fx.gdshader fills the quad
enum QuadKind { Q_GLOW, Q_SMOKE, Q_FIREBALL, Q_RING, Q_STREAK, Q_RECT, Q_SHARD, Q_BEAM, Q_ARC, Q_CHEVRON, Q_CASING, Q_CONE, Q_DISC, Q_DASHES };
enum LightKind { L_ROUND, L_CONE };
enum MarkKind { M_TRACK, M_SCORCH, M_POCK, M_RUBBLE, M_CASING };
struct Mark { float kind, x, y, angle, len, width, extra, tile; };
struct LobAim { bool on = false, ready = false, locked = false; float x = 0, y = 0, r = 0; }; // where the player's Howitzer is aimed
struct Flash { float x, y, r, g, b, energy, radius; };
struct View { double x0 = -1e9, y0 = -1e9, x1 = 1e9, y1 = 1e9; bool has(double x, double y, double m) const { return x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m; } };

class Effects {
public:
	std::vector<Quad> low, mid, high, light;     // under the tanks, around the tanks, over everything, night light map
	int boom = 0;                                // how the player's kills look: 0 like all others, 1 fireworks, 2 blue
	std::vector<Mark> marks;                     // new marks on the ground since the last take
	std::vector<Flash> flashes;                  // the few brightest spots, for real lights that shape the pictures
	float wind = 0;                              // how hard it blows, 0 to 1; the map decides
	float quality = 1;                           // 0.4 to 1: how many particles
	double clock = 0;

	// colours come from the data files
	void load(const Json &themes, const Json &tanks, const Json &items) {
		themes_ = themes;
		team_.clear(); ffa_.clear();
		for (const Json &c : tanks["team_colors"].arr) team_.push_back(Rgb::hex(c.str));
		for (const Json &c : tanks["ffa_colors"].arr) ffa_.push_back(Rgb::hex(c.str));
		for (int p = 0; p < P_COUNT; p++) power_[p] = Rgb::hex(items["powerups"][POWER_IDS[p]]["color"].str);
		for (const auto &t : tanks["tanks"].obj) flash_size_.push_back({ t.first, t.second["flash"].n(t.first == "titan" ? 1.35 : t.first == "scout" ? 0.8 : 1) });
	}
	void load_survival(const Json &surv, const Json &runs, const Json &items) { // after load
		for (int g = G_AIRSTRIKE; g < G_END; g++) power_[g] = Rgb::hex(items["powerups"][GEAR_IDS[g - G_AIRSTRIKE]]["color"].str);
		for (const Json *j : { &surv, &runs }) for (const auto &m : (*j)["machines"].obj) flash_size_.push_back({ m.first, m.second["flash"].n(1) });
		slide_time_ = float(runs["events"]["crash"]["slide_time"].n(1.7));
	}
	void start(const Battle &b, const std::string &theme, const Features *features = nullptr) {
		feats_ = features && !features->list.empty() ? features : nullptr;
		const Json &t = themes_[theme.c_str()];
		dust_ = Rgb::hex(t["dustColor"].str); wall_lo_ = Rgb::hex(t["wallLo"].str); crate_ = Rgb::hex(t["crate"].str); crate_light_ = Rgb::hex(t["crateLight"].str);
		brick_top_ = Rgb::hex(t["brickTop"].str); brick_side_ = Rgb::hex(t["brickSide"].str);
		if (t["tree"].arr.size() > 1) { leaf_ = Rgb::hex(t["tree"].arr[0].str); leaf_light_ = Rgb::hex(t["tree"].arr[1].str); }
		dusty_ = theme != "foundry"; rain_ = t["ambient"].str == "rain"; night_ = b.cfg.night;
		low_.clear(); high_.clear(); marks.clear(); wrecks_.clear(); flashes.clear(); casings_.clear(); burns_.clear();
		per_tank_.assign(b.tanks.size(), PerTank());
		lava_.clear(); tele_.clear(); boost_.clear();
		for (int i = 0; i < b.world.w * b.world.h; i++) {
			const Point c{ (i % b.world.w) * TILE + TILE / 2, (i / b.world.w) * TILE + TILE / 2 };
			if (b.world.tiles[size_t(i)] == LAVA) lava_.push_back(c);
			else if (b.world.tiles[size_t(i)] == TELE) tele_.push_back(c);
			else if (b.world.tiles[size_t(i)] == BOOST) boost_.push_back({ c.x, c.y, b.world.boost_dir[size_t(i)] });
		}
		clock = 0;
		for (float &k : turn_) k = 0;
		bolts_.clear();
	}
	Rgb tank_color(const Battle &b, const Unit &t) const { const auto &l = b.team_mode() ? team_ : ffa_; return l.empty() ? Rgb() : l[size_t(t.color) % l.size()]; }

	// ---------- things that happened ----------
	void event(const Battle &b, const Event &e) {
		const float x = e.x, y = e.y;
		const Unit *t = e.id >= 0 && size_t(e.id) < b.tanks.size() ? &b.tanks[size_t(e.id)] : nullptr;
		switch (int(e.type)) {
			case EV_SHOT:
				muzzle(x, y, e.a, int(e.b) == W_RAILGUN ? 1.1f : t ? flash_size(t->def->id) : 1);
				if (int(e.b) != W_RAILGUN && t && (t->player || rnd(0, 1) < 0.5f)) casing(t->x, t->y, e.a);
				break;
			case EV_BARRAGE: muzzle(x, y, e.a, 1.5f); break;
			case EV_DASH: ring(x, y, 10, 46, rgb(0x7fdcff), 0.35f, 3); break;
			case EV_HIT: hit(x, y, e.a, shell_color(int(e.b)), int(e.b) == 4 ? 1.2f : 1); break;
			case EV_SHIELD_HIT: shield_hit(x + rnd(-10, 10), y + rnd(-10, 10)); break;
			case EV_WALL_HIT: wall_hit(x, y, e.a, e.b); mark(b, M_POCK, x + e.a * 4, y + e.b * 4, 0, 10, 10); break;
			case EV_PROP_HIT:
				hit(x, y, std::atan2(e.b, e.a), shell_color(0), 0.6f);
				if (e.id >= 0 && size_t(e.id) < b.world.props.size() && b.world.props[size_t(e.id)].type == TREE) leaves(float(b.world.props[size_t(e.id)].x), float(b.world.props[size_t(e.id)].y), n(7), 26);
				break;
			case EV_FADE: if (tile_at(b, x, y) == WATER) splash(x, y, 0.5f); break;
			case EV_BOUNCE: hit(x, y, std::atan2(e.b, e.a), shell_color(2), 0.5f); break;
			case EV_CLASH: hit(x, y, -1.57f, Rgb(), 0.8f); ring(x, y, 4, 26, Rgb(), 0.25f, 2); break;
			case EV_SPLASH: ring(x, y, 6, e.a, rgb(0xffc878), 0.3f, 3); break;
			case EV_EXPLOSION:
				if (tile_at(b, x, y) == WATER) { splash(x, y, 0.6f + e.a / 80); add(high_, FLASH, x, y, 0.16f, 40, 90, rgb(0xffe2a0)).w = 1; break; }
				explosion(b, x, y, e.a / 80, rgb(0x2c2b2a));
				burn(b, x, y, std::min(1.4f, e.a / 80));
				for (const Prop &p : b.world.props) if (p.alive && p.type == TREE && std::fabs(p.x - x) < 150 && std::fabs(p.y - y) < 150) leaves(float(p.x), float(p.y), n(9), 34);
				break;
			case EV_RAIL: rail(x, y, e.a, e.b); break;
			case EV_BRICK: brick(x, y); mark(b, M_RUBBLE, x, y, 0, 60, 60); break;
			case EV_PROP_GONE: if (int(e.a) == CRATE) crate(x, y); break;
			case EV_PROP_BACK: ring(x, y, 30, 6, Rgb(), 0.4f, 2); break;
			case EV_ITEM: ring(x, y, 4, 42, power_[int(e.a)], 0.5f, 3); break;
			case EV_PICKUP: pickup(x, y, power_[int(e.a)]); break;
			case EV_SCRAP: pickup(x, y, rgb(0x3ddc84)); break;
			case EV_KILL: if (t) {
				explosion(b, x, y, float(clampd(t->r() / 15, 0.7, 3)), tank_color(b, *t).mix({ 0, 0, 0 }, 0.4f));
				if (boom && e.id2 >= 0 && e.id2 < int(b.tanks.size()) && b.tanks[size_t(e.id2)].player) own_kill(x, y);
				wrecks_.push_back({ x, y, 11, 0 });
				if (wrecks_.size() > 14) wrecks_.erase(wrecks_.begin());
			} break;
			case EV_SPAWN: if (t) spawn_beam(x, y, tank_color(b, *t)); break;
			case EV_TELEPORT: teleport(x, y); teleport(e.a, e.b); break;
			case EV_BOOST: boost(x, y, e.a); break;
			case EV_LOB: muzzle(x, y, e.a, e.b > 0 ? 0.9f : 1.6f); if (e.b <= 0 && t) puffs(x, y, n(5), 14, 40, 90, rgb(0xb9b4aa), 0.5f); break;
			case EV_SMOKE: ring(x, y, 10, e.a, rgb(0xefe9d8), 0.5f, 3, 0.6f); puffs(x, y, n(8), 30, 90, 160, rgb(0xd6d2c6), 0.7f); break;
			case EV_SHIELD_WAVE: ring(x, y, 20, e.a, rgb(0x7fd8ff), 0.6f, 8); ring(x, y, 10, e.a * 0.8f, Rgb(), 0.45f, 3, 0.7f); add(high_, FLASH, x, y, 0.3f, 40, 120, rgb(0x7fd8ff)).w = 0.7f; break;
			case EV_TURRET_UP: ring(x, y, 40, 14, rgb(0xe0ab2e), 0.4f, 3); puffs(x, y, n(6), 10, 26, 70, dust_, 0.6f); break;
			case EV_TURRET_GONE: puffs(x, y, n(6), 10, 30, 60, rgb(0x4a4643), 0.6f); debris(x, y, 0, 3.14f, n(8), 60, 240, 120, 320, 0.7f, 1.3f, 2, 5, rgb(0x77736a), 2); break;
			case EV_LANCE: if (t) ring(x, y, 60, 12, t->team ? rgb(0xff7a4a) : rgb(0x5fe0ff), 0.5f, 3); break;
			case EV_ARMOR: sparks(x, y, e.a, 0.9f, n(6), 140, 380, 0.08f, 0.2f, 1.4f, 1.4f, rgb(0xfff1b8), 5); add(high_, FLASH, x, y, 0.1f, 8, 18, Rgb()); break;
			case EV_SPOTTED: ring(x, y, 60, 24, rgb(0xffd23a), 0.4f, 3); break;
			case EV_HEALED: glows(x, y, n(5), 20, 70, 0.4f, 0.8f, 2, 5, e.b > 0 ? rgb(0x7fd8ff) : rgb(0x58d07c), 2); break;
			case EV_CRATE: puffs(x, y, n(6), 12, 30, 80, dust_, 0.6f); ring(x, y, 10, 60, Rgb(), 0.4f, 3); break;
			case EV_SITE_HIT: sparks(x + rnd(-14, 14), y + rnd(-14, 14), -1.57f, 1.6f, n(4), 60, 220, 0.1f, 0.25f, 1.4f, 1.4f, rgb(0xffe0a0), 5); break;
			case EV_SITE_ALARM: if (int(e.a) != FE_WEATHER) ring(x, y, 20, 200, rgb(0xff4a32), 0.7f, 6); break;
			case EV_SITE_GO: site_go(b, x, y, int(e.a), e.id); break;
			case EV_FEATURE_HIT: case EV_FEATURE_ALARM: case EV_FEATURE_GO: case EV_FEATURE_END: case EV_FEATURE_READY: case EV_GLASS: arena_event(b, e); break;
			default: if (b.cfg.mode == SURVIVAL) surv_event(static_cast<const Survival &>(b), e, t); break;
		}
	}
	// a tank's turret came down again
	static uint8_t tile_at(const Battle &b, float x, float y) { return b.world.tile(int(std::floor(x / TILE)), int(std::floor(y / TILE))); }
	void splash(float x, float y, float s) {
		for (int k = 0; k < 3; k++) { Particle &p = add(low_, RING, x, y, 0.5f + k * 0.28f, 4, (26 + k * 17) * s, rgb(0xe6f6fa), 0.75f - k * 0.18f); p.w = (5 - k) * s; }
		for (int i = 0; i < n(5 * s); i++) { Particle &p = add(high_, DUST, x + rnd(-8, 8) * s, y + rnd(-8, 8) * s, rnd(0.4f, 0.75f), 7 * s, 26 * s, rgb(0xeaf7fb), 0.6f); p.vx = rnd(-26, 26) * s; p.vy = rnd(-60, -8) * s; p.drag = 2; }
		debris(x, y, 0, 3.14f, n(12 * s), 30 * s, 170 * s, 160, 430, 0.5f, 1.0f, 2, 4, rgb(0xf2fbff), 1.4f);
	}
	void leaves(float x, float y, int count, float r) {
		for (int i = 0; i < count; i++) {
			const float a = rnd(0, 6.28f), d = rnd(0, r), life = rnd(1.3f, 2.8f);
			Particle &p = add(high_, LEAF, x + std::cos(a) * d, y - 12 + std::sin(a) * d, life, rnd(2.6f, 4.6f), 0, rnd(0, 1) < 0.5f ? leaf_ : leaf_light_);
			fly(p, a, rnd(15, 80), 1.6f); p.z = rnd(20, 60); p.vz = rnd(0, 60); p.vr = rnd(-6, 6);
		}
	}
	// a small fire that stays for a while where something blew up
	void burn(const Battle &b, float x, float y, float s) {
		const uint8_t t = tile_at(b, x, y);
		if (s < 0.75f || t == WALL || t == LAVA) return;
		if (burns_.size() > 11) burns_.erase(burns_.begin());
		const float life = rnd(2.6f, 5.2f) * s;
		burns_.push_back({ x + rnd(-14, 14), y + rnd(-14, 14), life, life, s, rnd(0, 9) });
	}
	void turret_landed(float x, float y) { add(high_, DUST, x, y, 0.8f, 10, 26, dust_, 0.6f); }

	// ---------- things that keep happening ----------
	void update(const Battle &b, double step, const View &view) {
		const Frontline *f = b.cfg.mode == FRONT ? static_cast<const Frontline *>(&b) : nullptr;
		const Survival *s = b.cfg.mode == SURVIVAL ? static_cast<const Survival *>(&b) : nullptr;
		const float dt = float(step);
		clock += step;
		for (const Unit &t : b.tanks) if (t.alive) tank_effects(b, t, dt, view);
		for (const Bullet &s : b.bullets) if (s.alive && s.homing && view.has(s.x, s.y, 80) && rnd(0, 1) < dt * 50)
			add(high_, SMOKE, float(s.x) - float(s.vx) * 0.02f, float(s.y) - float(s.vy) * 0.02f, 0.5f, 3, 9, rgb(0xb9b4aa), 0.4f).drag = 2;
		for (Wreck &w : wrecks_) { w.life -= dt; if ((w.smoke -= dt) <= 0 && w.life > 5) { w.smoke = 0.15f; damaged_smoke(w.x, w.y, w.life > 8); } }
		while (!wrecks_.empty() && wrecks_.front().life <= 0) wrecks_.erase(wrecks_.begin());
		for (Burn &q : burns_) {
			q.life -= dt;
			const float k = std::min(1.f, q.life / q.all * 1.6f);
			if (!view.has(q.x, q.y, 60)) continue;
			if (rnd(0, 1) < dt * 17 * k * quality) { const float a = rnd(0, 6.28f), d = rnd(0, 15) * q.s, life = rnd(0.25f, 0.5f), size = rnd(6, 12) * q.s * (0.5f + 0.5f * k); Particle &p = add(high_, FIRE, q.x + std::cos(a) * d, q.y + std::sin(a) * d, life, size, 2, rnd(0, 1) < 0.4f ? rgb(0xffc04a) : rgb(0xff7a22)); p.vx = rnd(-8, 8); p.vy = rnd(-44, -18); }
			if (rnd(0, 1) < dt * 5 * quality) { const float life = rnd(0.9f, 1.7f); Particle &p = add(high_, SMOKE, q.x + rnd(-8, 8), q.y - 8, life, 6, 24 * q.s, rgb(0x2e2a28), 0.5f * k); p.vx = rnd(-6, 14); p.vy = rnd(-34, -18); p.drag = 0.6f; }
		}
		burns_.erase(std::remove_if(burns_.begin(), burns_.end(), [](const Burn &q) { return q.life <= 0; }), burns_.end());
		// burning pieces drag smoke behind them
		for (size_t i = 0, all = high_.size(); i < all; i++) if (high_[i].type == DEBRIS && high_[i].w == 3 && rnd(0, 1) < dt * 34) {
			const float x = high_[i].x, y = high_[i].y - high_[i].z * 0.5f;
			add(high_, SMOKE, x, y, 0.6f, 3, 10, rgb(0x4a4440), 0.55f);
			add(high_, FIRE, x, y, 0.16f, 5, 2, rgb(0xff9a3a));
		}
		// leaves come off the trees when it blows
		const float blow = wind + (s ? float(s->wind) * 2 : 0.f) + (f ? float(f->weather) * 0.6f : 0.f);
		if (blow > 0.05f && view.x0 > -1e8) for (const Prop &p : b.world.props) if (p.alive && p.type == TREE && view.has(p.x, p.y, 40) && rnd(0, 1) < dt * 0.35f * blow * quality) {
			Particle &q = add(high_, LEAF, float(p.x) + rnd(-26, 26), float(p.y) - 14 + rnd(-26, 26), rnd(1.6f, 3.2f), rnd(2.6f, 4.4f), 0, rnd(0, 1) < 0.5f ? leaf_ : leaf_light_);
			q.vx = rnd(20, 60) * (1 + blow); q.vy = rnd(-8, 16); q.drag = 0.3f; q.z = rnd(20, 50); q.vr = rnd(-5, 5);
		}
		for (const Point &p : lava_) if (view.has(p.x, p.y, 40) && rnd(0, 1) < dt * 0.84f) {
			const float x = float(p.x) + rnd(-24, 24), y = float(p.y) + rnd(-24, 24);
			add(low_, FIRE, x, y, 0.6f, 9, 2, rgb(0xffb03a)).vy = -34;
			Particle &e = add(high_, EMBER, x, y, rnd(0.8f, 1.6f), 3, 1, rgb(0xff8a2a)); e.vy = rnd(-90, -40); e.vx = rnd(-20, 20);
		}
		const float wet = rain_ ? 1.f : f ? float(f->weather) : s ? float(s->rain) : 0.f;
		if (wet > 0 && view.x0 > -1e8) for (float n = 180 * wet * quality * dt; rnd(0, 1) < n; n -= 1) {
			const float x = rnd(float(view.x0), float(view.x1)), y = rnd(float(view.y0), float(view.y1));
			const uint8_t tile = b.world.tile(int(std::floor(x / TILE)), int(std::floor(y / TILE)));
			if (tile != WALL && tile != BRICK) { Particle &p = add(low_, RING, x, y, tile == WATER ? 0.6f : 0.26f, 1, tile == WATER ? 13.f : 6.f, rgb(0xd8ecec), 0.5f); p.w = 1.2f; }
		}
		for (size_t i = 0; i < casings_.size();) { if ((casings_[i].t -= dt) <= 0) { mark(b, M_CASING, casings_[i].x, casings_[i].y, rnd(0, 6.28f), 6, 3); casings_[i] = casings_.back(); casings_.pop_back(); } else i++; }
		if (f) front_effects(*f, dt, view);
		if (s) surv_effects(*s, dt, view);
		if (feats_) arena_effects(b, dt, view);
		move(low_, dt); move(high_, dt);
	}

	// ---------- lists for the screen. ahead = seconds since the last rule step, so shells move smoothly on fast screens ----------
	void draw(const Battle &b, const View &v, double ahead, const std::vector<Point> &where, const LobAim &lob = LobAim()) {
		const Frontline *f = b.cfg.mode == FRONT ? static_cast<const Frontline *>(&b) : nullptr;
		const Survival *s = b.cfg.mode == SURVIVAL ? static_cast<const Survival *>(&b) : nullptr;
		low.clear(); mid.clear(); high.clear(); light.clear();
		if (f) { front_floor(*f, v, where); front_air(*f, v, ahead, where, lob); }
		if (feats_) { arena_floor(b, v); arena_air(b, v, ahead); }
		if (s) { surv_floor(*s, v, where); surv_air(*s, v, ahead, where); }
		for (const Particle &p : low_) quad(low, p, v);
		for (const Particle &p : high_) quad(high, p, v);
		ground_glow(v);
		tanks_glow(b, v, where);
		shells(b, v, ahead);
		items_glow(b, v);
		pick_flashes(v);
		if (night_) { lights(b, v, ahead, where); if (s) surv_lights(*s, v); if (feats_) arena_lights(b, v, ahead); }
	}
	// Survival: the burning transport before it hits the ground. z = how high, 0 = it slides
	struct Falling { bool on = false; float x = 0, y = 0, z = 0, a = 0; };
	Falling falling(const Survival &s) const {
		Falling q;
		if (s.ev != RE_CRASH || s.ev_line.size() < 2 || (s.ev_stage == ST_ALARM && s.ev_t > 3.4)) return q;
		if (s.ev_stage != ST_ALARM && (s.ev_stage != ST_GOING || s.ev_t > slide_time_)) return q;
		const Pt &p = s.ev_line[0], &o = s.ev_line[1];
		q.on = true; q.a = float(std::atan2(o.y - p.y, o.x - p.x));
		if (s.ev_stage == ST_ALARM) { const float t = float(s.ev_t); q.x = float(p.x) - std::cos(q.a) * t * 620; q.y = float(p.y) - std::sin(q.a) * t * 620; q.z = t * 190; }
		else { q.x = float(s.tx); q.y = float(s.ty); }
		return q;
	}
	size_t count() const { return low_.size() + high_.size(); }
	static bool shows(const Battle &b, const Mine &m) { // enemy mines only show up close
		if (b.player < 0) return true;
		const Unit &p = b.tanks[size_t(b.player)];
		return !p.enemy_of(b.tanks[size_t(m.owner)]) || dist(p.x, p.y, m.x, m.y) < 160;
	}

private:
	enum Type : uint8_t { SPARK, SMOKE, FIRE, GLOW, DEBRIS, RING, DUST, SHARD, EMBER, BEAM, FLASH, BOOM, CASING, LEAF };
	struct Particle { Type type; float x, y, vx, vy, life, max, size, size2; Rgb c; float a, rot, vr, drag, x2, y2, z, vz, w; };
	struct Burn { float x, y, life, all, s, seed; };
	struct Wreck { float x, y, life, smoke; };
	struct PerTank { float track = 0, timer = 0, lx = 0, ly = 0, la = 0; };
	struct Casing { float x, y, t; };
	struct Arrow { double x, y, dir; };
	Json themes_;
	std::vector<Rgb> team_, ffa_;
	std::vector<std::pair<std::string, double>> flash_size_;
	Rgb power_[G_END], dust_, wall_lo_, crate_, crate_light_, brick_top_, brick_side_;
	bool dusty_ = true, rain_ = false, night_ = false;
	std::vector<Particle> low_, high_;
	std::vector<Burn> burns_;
	Rgb leaf_, leaf_light_;
	std::vector<Wreck> wrecks_;
	std::vector<PerTank> per_tank_;
	std::vector<Casing> casings_;
	std::vector<Point> lava_, tele_;
	std::vector<Arrow> boost_;
	Rng rng_;
	Particle spare_{};
	float turn_[5] = {}; // how far the dashes around each sector have turned
	struct Bolt { float x, y, t, seed; };
	std::vector<Bolt> bolts_;
	float slide_time_ = 1.7f;

	// things on the map that can be used, in arena_effects.hpp
	const Features *feats_ = nullptr;
	void arena_event(const Battle &b, const Event &e);
	void arena_effects(const Battle &b, float dt, const View &v);
	void arena_floor(const Battle &b, const View &v);
	void arena_air(const Battle &b, const View &v, double ahead);
	void arena_lights(const Battle &b, const View &v, double ahead);
	void lava_from(const Battle &b);
	// Survival, in surv_effects.hpp
	void surv_event(const Survival &s, const Event &e, const Unit *t);
	void surv_effects(const Survival &s, float dt, const View &v);
	void surv_floor(const Survival &s, const View &v, const std::vector<Point> &where);
	void surv_run_floor(const Survival &s, const View &v);
	void surv_machines(const Survival &s, const View &v, const std::vector<Point> &where);
	void surv_air(const Survival &s, const View &v, double ahead, const std::vector<Point> &where);
	void surv_lights(const Survival &s, const View &v);
	void surv_kit(const Survival &s, const View &v, float px, float py, float pr);
	void surv_boss(const Survival &s, const View &v, const Unit &u, const Mind &m, float x, float y, const std::vector<Point> &where);
	void zigzag(float x0, float y0, float x1, float y1, int pieces, float spread, float width, const Rgb &c, float a);
	void strip(float x, float y, float angle, float len, float half, const Rgb &c, float a, float arrow);

	float rnd(float a, float b) { return float(rng_.range(a, b)); }
	int n(float k) const { return std::max(1, int(std::lround(k * quality))); }
	float flash_size(const std::string &id) const { for (const auto &f : flash_size_) if (f.first == id) return float(f.second); return 1; }
	static Rgb shell_color(int c) { return c == 1 ? rgb(0xd59cff) : c == 2 ? rgb(0x7ffbe6) : c == 3 ? rgb(0xff8fc8) : c == 4 ? rgb(0x7df9ff) : c == 5 ? rgb(0xff7a4a) : c == 6 ? rgb(0xffe0a0) : rgb(0xffcf6b); }

	Particle &add(std::vector<Particle> &to, Type type, float x, float y, float life, float size, float size2, const Rgb &c, float a = 1) {
		if (low_.size() + high_.size() >= 1400) { spare_ = Particle(); return spare_; }
		to.push_back({ type, x, y, 0, 0, life, life, size, size2, c, a, 0, 0, 0, 0, 0, 0, 0, 0 });
		return to.back();
	}
	static void fly(Particle &p, float angle, float speed, float drag = 0) { p.vx = std::cos(angle) * speed; p.vy = std::sin(angle) * speed; p.drag = drag; }
	static void move(std::vector<Particle> &list, float dt) {
		for (size_t i = 0; i < list.size();) {
			Particle &p = list[i];
			if ((p.life -= dt) <= 0) { p = list.back(); list.pop_back(); continue; }
			if (p.drag > 0) { const float k = std::exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vr *= k; }
			p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
			if (p.type == DEBRIS || p.type == CASING || p.type == SHARD) {
				p.vz -= 900 * dt; p.z += p.vz * dt;
				if (p.z < 0) { p.z = 0; p.vz = -p.vz * 0.35f; p.vx *= 0.6f; p.vy *= 0.6f; p.vr *= 0.5f; }
			}
			if (p.type == LEAF) {
				if (p.z > 0) { p.z -= 24 * dt; p.vz = std::max(0.f, p.vz - 90 * dt); p.z += p.vz * dt; p.vx += std::sin(p.life * 4 + p.x) * 40 * dt; }
				else { p.vx *= 0.9f; p.vy *= 0.9f; p.vr *= 0.9f; }
			}
			if (p.type == EMBER) p.vx += std::sin((p.life + p.x) * 3) * 12 * dt;
			i++;
		}
	}
	void mark(const Battle &b, MarkKind kind, float x, float y, float angle, float len, float width, float extra = 0) {
		const uint8_t t = b.world.tile(int(std::floor(x / TILE)), int(std::floor(y / TILE)));
		if (t == WATER || t == LAVA || t == WALL || marks.size() > 512) return;
		marks.push_back({ float(kind), x, y, angle, len, width, extra, float(t) });
	}

	// ---------- recipes ----------
	void sparks(float x, float y, float base, float spread, int count, float v0, float v1, float l0, float l1, float s0, float s1, const Rgb &c, float drag) {
		for (int i = 0; i < count; i++) { const float a = base + rnd(-spread, spread), sp = rnd(v0, v1), life = rnd(l0, l1); fly(add(high_, SPARK, x, y, life, rnd(s0, s1), 0, c), a, sp, drag); }
	}
	void ring(float x, float y, float r0, float r1, const Rgb &c, float life, float w, float a = 1, bool under = false) { add(under ? low_ : high_, RING, x, y, life, r0, r1, c, a).w = w; }
	void muzzle(float x, float y, float a, float s) {
		add(high_, FLASH, x, y, 0.09f, 20 * s, 34 * s, rgb(0xffd27a)).w = 1;
		for (int i = 1; i <= 3; i++) add(high_, FLASH, x + std::cos(a) * i * 7 * s, y + std::sin(a) * i * 7 * s, 0.08f + i * 0.01f, (11 - i * 2.2f) * s, (15 - i * 2.4f) * s, rgb(0xffb04a));
		for (float k : { -1.5f, 1.5f }) add(high_, FLASH, x + std::cos(a + k) * 7 * s, y + std::sin(a + k) * 7 * s, 0.07f, 6 * s, 9 * s, rgb(0xff9a3a));
		sparks(x, y, a, 0.35f, n(5), 200 * s, 520 * s, 0.06f, 0.14f, 1.6f, 1.6f, rgb(0xffe39a), 6);
		for (int i = 0; i < n(2); i++) { const float q = a + rnd(-0.5f, 0.5f), sp = rnd(30, 70), life = rnd(0.5f, 0.9f); fly(add(high_, SMOKE, x + std::cos(a) * 6, y + std::sin(a) * 6, life, 6 * s, 18 * s, rgb(0xb9b4aa), 0.55f), q, sp, 2); }
	}
	void casing(double x, double y, float a) {
		const float s = a + 1.571f + rnd(-0.4f, 0.4f), sp = rnd(60, 120);
		Particle &p = add(high_, CASING, float(x), float(y), 0.7f, 2.8f, 0, rgb(0xe0b85e));
		fly(p, s, sp, 1.5f); p.vz = rnd(140, 220); p.z = 10; p.vr = rnd(-16, 16); p.rot = a;
		if (casings_.size() < 40) casings_.push_back({ float(x) + std::cos(s) * sp * 0.42f, float(y) + std::sin(s) * sp * 0.42f, 0.52f });
	}
	void hit(float x, float y, float base, const Rgb &c, float s) {
		add(high_, FLASH, x, y, 0.12f, 10 * s, 22 * s, c).w = 0.5f;
		for (int i = 0; i < n(9 * s); i++) { const float a = base + rnd(-1.2f, 1.2f), sp = rnd(120, 420), life = rnd(0.12f, 0.3f); fly(add(high_, SPARK, x, y, life, rnd(1, 2), 0, rnd(0, 1) < 0.5f ? rgb(0xfff1b8) : c), a, sp, 5); }
		fly(add(high_, SMOKE, x, y, 0.7f, 6, 16, rgb(0x6e6a64), 0.5f), base, 30, 2);
	}
	void wall_hit(float x, float y, float nx, float ny) {
		const float base = std::atan2(ny, nx);
		add(high_, FLASH, x, y, 0.08f, 8, 16, rgb(0xffd9a0));
		sparks(x, y, base, 1.1f, n(6), 80, 300, 0.08f, 0.2f, 1.3f, 1.3f, rgb(0xffe0a0), 6);
		for (int i = 0; i < n(3); i++) { const float a = base + rnd(-0.9f, 0.9f), sp = rnd(20, 80), life = rnd(0.5f, 0.9f); fly(add(high_, DUST, x, y, life, 5, 14, dust_, 0.6f), a, sp, 3); }
		debris(x, y, base, 1.2f, n(3), 60, 200, 80, 200, 0.5f, 0.9f, 1.5f, 3, wall_lo_, 2);
	}
	void debris(float x, float y, float base, float spread, int count, float v0, float v1, float z0, float z1, float l0, float l1, float s0, float s1, const Rgb &c, float drag, Type type = DEBRIS) {
		for (int i = 0; i < count; i++) {
			const float a = base + rnd(-spread, spread), sp = rnd(v0, v1), life = rnd(l0, l1);
			Particle &p = add(high_, type, x, y, life, rnd(s0, s1), 0, c);
			fly(p, a, sp, drag); p.vz = rnd(z0, z1); p.vr = rnd(-14, 14);
		}
	}
	// how the player's own kills look: only colour, never bigger or longer than others
	void own_kill(float x, float y) {
		if (boom == 1) for (int i = 0; i < 5; i++) {
			static const int C[5] = { 0xff5a7a, 0xffd23a, 0x5fe08a, 0x5fb8ff, 0xc98aff };
			const float a = rnd(0, 6.28f), d = rnd(10, 46), px = x + std::cos(a) * d, py = y + std::sin(a) * d;
			sparks(px, py, 0, 3.14f, n(11), 130, 330, 0.35f, 0.8f, 1.8f, 1.6f, rgb(C[i]), 3);
			ring(px, py, 4, 40, rgb(C[i]), 0.4f, 2.5f, 0.8f);
		} else { ring(x, y, 12, 92, rgb(0x4fa8ff), 0.45f, 7); glows(x, y, n(22), 30, 190, 0.5f, 1.2f, 5, 13, rgb(0x3f8dff), 2.4f); glows(x, y, n(8), 10, 70, 0.4f, 0.8f, 6, 14, rgb(0xbfe4ff), 2); }
	}
	void explosion(const Battle &b, float x, float y, float s, const Rgb &chunks) {
		add(high_, FLASH, x, y, 0.2f, 60 * s, 130 * s, rgb(0xffe2a0)).w = 2;
		add(high_, GLOW, x, y, 0.55f, 96 * s, 50 * s, rgb(0xff8a2a), 0.7f).w = 1;
		ring(x, y, 12 * s, 112 * s, rgb(0xfff2d0), 0.42f, 7 * s, 0.75f);
		ring(x, y, 30 * s, 150 * s, dust_, 0.7f, 14 * s, 0.16f, true);
		Particle &core = add(high_, BOOM, x, y, 0.72f + s * 0.12f, 62 * s, 0, Rgb());
		core.rot = rnd(0, 6.28f); core.w = rnd(0, 1) < 0.5f ? 0.f : 1.f;
		for (int i = 0; i < n(3 * s); i++) {
			const float a = rnd(0, 6.28f), d = rnd(16, 34) * s, life = rnd(0.45f, 0.8f);
			Particle &p = add(high_, BOOM, x + std::cos(a) * d, y + std::sin(a) * d, life, rnd(24, 40) * s, 0, Rgb());
			fly(p, a, 34, 2); p.rot = rnd(0, 6.28f); p.w = rnd(0, 1) < 0.5f ? 0.f : 1.f;
		}
		for (int i = 0; i < n(20 * s); i++) { const float a = rnd(0, 6.28f), sp = rnd(200, 720) * s, life = rnd(0.2f, 0.55f); const int c = rng_.below(3); fly(add(high_, SPARK, x, y, life, rnd(1.2f, 2.8f), 0, c == 0 ? rgb(0xffe9a8) : c == 1 ? rgb(0xffb347) : Rgb()), a, sp, 3.5f); }
		for (int i = 0; i < n(8 * s); i++) {
			const float a = rnd(0, 6.28f), sp = rnd(15, 80) * s, life = rnd(1.2f, 2.4f), px = x + rnd(-10, 10) * s, py = y + rnd(-10, 10) * s, s1 = rnd(14, 24) * s, s2 = rnd(42, 70) * s;
			const int c = rng_.below(3);
			Particle &p = add(high_, SMOKE, px, py, life, s1, s2, c == 0 ? rgb(0x4a4540) : c == 1 ? rgb(0x67605a) : rgb(0x35312e), 0.66f);
			fly(p, a, sp, 1.4f); p.vy -= 14;
		}
		debris(x, y, 0, 3.14f, n(9 * s), 120 * s, 400 * s, 150, 460, 0.8f, 1.6f, 2, 5, chunks, 1.5f);
		for (int i = 0; i < int(s * 3); i++) { // a few big burning pieces, thrown high
			const float a = rnd(0, 6.28f), life = rnd(1.0f, 1.7f);
			Particle &p = add(high_, DEBRIS, x, y, life, rnd(5, 8), 0, chunks);
			fly(p, a, rnd(110, 260) * s, 0.7f); p.vz = rnd(330, 560); p.vr = rnd(-12, 12); p.w = 3;
		}
		for (int i = 0; i < n(6 * s); i++) { const float a = rnd(0, 6.28f), sp = rnd(20, 90) * s, life = rnd(0.9f, 1.9f); Particle &p = add(high_, EMBER, x, y, life, rnd(2, 3.6f), 0.6f, rgb(0xff9a3a)); fly(p, a, sp, 1.2f); p.vy -= 24; }
		mark(b, M_SCORCH, x, y, rnd(0, 6.28f), 105 * s, 105 * s, rnd(0, 1));
	}
	void crate(float x, float y) {
		for (int i = 0; i < n(14); i++) { const float px = x + rnd(-12, 12), py = y + rnd(-12, 12); debris(px, py, 0, 3.14f, 1, 80, 320, 100, 300, 0.8f, 1.6f, 3, 6, rnd(0, 1) < 0.5f ? crate_ : crate_light_, 2.2f, SHARD); }
		for (int i = 0; i < n(4); i++) { Particle &p = add(high_, DUST, x, y, 0.9f, 10, 28, dust_, 0.5f); p.vx = rnd(-40, 40); p.vy = rnd(-40, 40); p.drag = 2; }
	}
	void brick(float x, float y) {
		for (int i = 0; i < n(16); i++) { const float px = x + rnd(-20, 20), py = y + rnd(-20, 20); debris(px, py, 0, 3.14f, 1, 80, 300, 100, 300, 0.8f, 1.4f, 3, 6, rnd(0, 1) < 0.5f ? brick_top_ : brick_side_, 2); }
		for (int i = 0; i < 5; i++) { const float px = x + rnd(-20, 20), py = y + rnd(-20, 20); Particle &p = add(high_, DUST, px, py, 1.1f, 12, 34, dust_, 0.6f); p.vx = rnd(-30, 30); p.vy = rnd(-30, 30); p.drag = 2; }
	}
	void glows(float x, float y, int count, float v0, float v1, float l0, float l1, float s0, float s1, const Rgb &c, float drag) {
		for (int i = 0; i < count; i++) { const float a = rnd(0, 6.28f), sp = rnd(v0, v1), life = rnd(l0, l1); fly(add(high_, GLOW, x, y, life, rnd(s0, s1), 1, c), a, sp, drag); }
	}
	void pickup(float x, float y, const Rgb &c) { ring(x, y, 8, 60, c, 0.45f, 4); add(high_, FLASH, x, y, 0.25f, 20, 50, c).w = 0.5f; glows(x, y, n(14), 60, 220, 0.3f, 0.6f, 3, 6, c, 3); }
	void damaged_smoke(float x, float y, bool heavy) {
		const float px = x + rnd(-6, 6), py = y + rnd(-6, 6), life = rnd(0.9f, 1.6f);
		Particle &p = add(high_, SMOKE, px, py, life, 5, heavy ? 22.f : 15.f, heavy ? rgb(0x1e1c1b) : rgb(0x4a4643), heavy ? 0.75f : 0.5f);
		p.vx = rnd(-10, 10); p.vy = rnd(-30, -12); p.drag = 1;
		if (heavy && rnd(0, 1) < 0.5f) { const float fx = x + rnd(-5, 5), fy = y + rnd(-5, 5), fl = rnd(0.2f, 0.4f); Particle &f = add(high_, FIRE, fx, fy, fl, rnd(5, 8), 2, rgb(0xff8a2a)); f.vx = rnd(-10, 10); f.vy = rnd(-25, -8); }
	}
	void rail(float x0, float y0, float x1, float y1) {
		Particle &p = add(high_, BEAM, x0, y0, 0.38f, 7, 0, rgb(0x7df9ff)); p.x2 = x1; p.y2 = y1;
		for (int i = 0, m = n(std::min(30.f, std::hypot(x1 - x0, y1 - y0) / 25)); i < m; i++) { const float k = rnd(0, 1), life = rnd(0.3f, 0.6f); Particle &g = add(high_, GLOW, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, life, rnd(3, 6), 1, rgb(0x7df9ff)); g.vx = rnd(-30, 30); g.vy = rnd(-30, 30); g.drag = 2; }
	}
	void spawn_beam(float x, float y, const Rgb &c) {
		ring(x, y, 50, 6, c, 0.5f, 3); ring(x, y, 6, 70, Rgb(), 0.6f, 2);
		add(high_, FLASH, x, y, 0.4f, 30, 70, c).w = 0.6f;
		for (int i = 0; i < n(16); i++) { const float a = rnd(0, 6.28f), r = rnd(10, 40), life = rnd(0.4f, 0.8f); Particle &p = add(high_, GLOW, x + std::cos(a) * r, y + std::sin(a) * r, life, rnd(2, 5), 1, c); p.vx = -std::cos(a) * 60; p.vy = -std::sin(a) * 60 - 40; }
	}
	void teleport(float x, float y) { ring(x, y, 4, 64, rgb(0x5cf6dc), 0.45f, 4); add(high_, FLASH, x, y, 0.3f, 26, 60, rgb(0x5cf6dc)).w = 0.8f; glows(x, y, n(18), 80, 260, 0.3f, 0.6f, 2, 5, rgb(0x9ffcec), 3); }
	void shield_hit(float x, float y) { add(high_, FLASH, x, y, 0.15f, 12, 26, rgb(0x8fd3ff)); sparks(x, y, 0, 3.14f, n(6), 60, 180, 0.1f, 0.25f, 1.4f, 1.4f, rgb(0xbfe8ff), 4); }
	void boost(float x, float y, float a) { sparks(x, y, a + 3.1416f, 0.5f, n(8), 100, 260, 0.15f, 0.3f, 1.6f, 1.6f, rgb(0xffe27a), 3); }

	void tank_effects(const Battle &b, const Unit &t, float dt, const View &v) {
		PerTank &m = per_tank_[size_t(t.id)];
		const float x = float(t.x), y = float(t.y), ca = std::cos(float(t.angle)), sa = std::sin(float(t.angle)), sp = float(std::hypot(t.vx, t.vy));
		// one mark covers both treads. Short pieces in turns, longer ones on a straight line
		const float gone = std::hypot(x - m.lx, y - m.ly), turned = float(std::fabs(ang_diff(m.la, t.angle)));
		if (gone > 120 || t.flying || t.ghost || t.decor) { m.lx = x; m.ly = y; m.la = float(t.angle); }
		else if (gone > 26 || turned > 0.22f) {
			const float len = std::max(9.f, gone + 3);
			mark(b, M_TRACK, (x + m.lx) / 2, (y + m.ly) / 2, float(t.angle), len, float(t.half_w) * 2, t.player ? 1.0f : 0.24f);
			m.lx = x; m.ly = y; m.la = float(t.angle);
		}
		if (!v.has(x, y, 100) || t.cloaked() || t.ghost || t.veil > 0.3) return;
		if (t.dash_t > 0) for (int i = 0; i < n(3); i++) {
			const float a = float(t.dash_dir) + 3.1416f, px = x + rnd(-6, 6), py = y + rnd(-6, 6), s1 = rnd(60, 160), life = rnd(0.2f, 0.35f); const int c = rng_.below(3);
			fly(add(high_, FIRE, px, py, life, rnd(6, 11), 2, c == 0 ? rgb(0x5cc8ff) : c == 1 ? Rgb() : rgb(0x7fdcff)), a, s1);
		}
		if (b.world.tiles[size_t(b.world.index_at(t.x, t.y))] == LAVA && rnd(0, 1) < 0.5f) { const float px = x + rnd(-14, 14), py = y + rnd(-14, 14), life = rnd(0.3f, 0.6f); Particle &p = add(high_, FIRE, px, py, life, rnd(6, 11), 2, rnd(0, 1) < 0.5f ? rgb(0xff7a1a) : rgb(0xffb03a)); p.vx = rnd(-15, 15); p.vy = rnd(-50, -20); }
		if ((m.timer -= dt) > 0) return;
		m.timer = 0.09f;
		const float rx = x - ca * 22, ry = y - sa * 22;
		if (sp > 40) {
			if (rnd(0, 1) < 0.45f) { const float life = rnd(0.5f, 0.9f); Particle &p = add(high_, SMOKE, rx, ry, life, 3, 11, rgb(0x8a8680), 0.35f); p.vx = -ca * 25 + rnd(-8, 8); p.vy = -sa * 25 + rnd(-8, 8); p.drag = 1.5f; }
			if (dusty_ && sp > 90 && rnd(0, 1) < 0.6f) { const float px = rx + rnd(-8, 8), py = ry + rnd(-8, 8), life = rnd(0.5f, 0.8f); Particle &p = add(low_, DUST, px, py, life, 4, 13, dust_, 0.45f); p.vx = rnd(-14, 14); p.vy = rnd(-14, 14); p.drag = 2; }
		}
		if (t.hp < t.max_hp * 0.4 && t.r() > 13) damaged_smoke(x, y, t.hp < t.max_hp * 0.2);
	}

	// ---------- Frontline ----------
	void puffs(float x, float y, int count, float s0, float s1, float speed, const Rgb &c, float a) {
		for (int i = 0; i < count; i++) { const float q = rnd(0, 6.28f), sp = rnd(0.2f, 1) * speed, life = rnd(0.8f, 1.7f); fly(add(high_, SMOKE, x + rnd(-8, 8), y + rnd(-8, 8), life, s0 * rnd(0.7f, 1.2f), s1 * rnd(0.8f, 1.3f), c, a), q, sp, 2.2f); }
	}
	void site_go(const Battle &b, float x, float y, int kind, float id) {
		const Frontline *f = b.cfg.mode == FRONT ? static_cast<const Frontline *>(&b) : nullptr;
		if (!f || id < 0 || size_t(id) >= f->sites.size()) return;
		const Site &s = f->sites[size_t(id)];
		if (kind == FE_TRUCK) { // the explosion itself is an EV_EXPLOSION; this is the fuel that burns on
			for (int i = 0; i < n(26); i++) { const float a = rnd(0, 6.28f), d = rnd(10, 130), life = rnd(1.6f, 3.6f); Particle &p = add(high_, FIRE, x + std::cos(a) * d, y + std::sin(a) * d, life, rnd(18, 34), 4, rnd(0, 1) < 0.5f ? rgb(0xff8a2a) : rgb(0xffb347)); p.vy = rnd(-26, -8); }
			puffs(x, y, n(14), 40, 120, 90, rgb(0x2a2725), 0.7f);
			mark(b, M_SCORCH, x, y, 0, 300, 300, 0.5f);
		} else if (kind == FE_TOWER) {
			const float x0 = float(s.after.x) * TILE, y0 = float(s.after.y) * TILE, w = float(s.after.w) * TILE, h = float(s.after.h) * TILE;
			for (int i = 0; i < n(34); i++) { const float px = x0 + rnd(0, 1) * w, py = y0 + rnd(0, 1) * h; puffs(px, py, 1, 26, 70, 70, dust_.mix(rgb(0xcfc3a8), 0.6f), 0.8f); if (i % 2) debris(px, py, 0, 3.14f, 1, 60, 300, 160, 420, 0.9f, 1.7f, 4, 9, rgb(0xbfb394), 1.6f); }
			ring(x0 + w / 2, y0 + h / 2, 30, 190, dust_, 0.7f, 12, 0.5f);
			add(high_, FLASH, x0 + w / 2, y0 + h / 2, 0.15f, 40, 110, rgb(0xffe9c0)).w = 0.6f;
		} else if (kind == FE_SILO) for (int i : s.tiles) { const float px = float(i % b.world.w + 0.5) * TILE, py = float(i / b.world.w + 0.5) * TILE; puffs(px, py, n(14), 24, 80, 150, rgb(0xe2c878), 0.85f); debris(px, py, 0, 3.14f, n(10), 60, 260, 120, 360, 0.8f, 1.5f, 3, 7, rgb(0xb9b6ac), 1.8f); }
		else if (kind == FE_LOGS) for (int r = 0; r < s.box.h; r++) puffs(x, float(s.box.y + r + 0.5) * TILE, n(3), 16, 44, 60, dust_, 0.7f);
		else if (kind == FE_BRIDGE) { ring(x, y, 30, 170, rgb(0xffd23a), 0.6f, 6); for (int i = 0; i < n(12); i++) puffs(x + rnd(-150, 150), y + rnd(-90, 90), 1, 10, 26, 40, dust_, 0.5f); }
	}
	void front_effects(const Frontline &f, float dt, const View &v) {
		for (const Zone &z : f.zones) if (z.i < 5) { turn_[z.i] += dt * (z.moving ? 0.95f : 0.19f); if (turn_[z.i] >= 1) turn_[z.i] -= 1; }
		for (const Lob &l : f.lobs) if (rnd(0, 1) < dt * 36) {
			const float k = float(l.t / l.total), h = 4 * k * (1 - k) * float(l.height), x = float(l.x0 + (l.x1 - l.x0) * k), y = float(l.y0 + (l.y1 - l.y0) * k) - h;
			if (v.has(x, y, 40)) add(high_, SMOKE, x, y, 0.5f, 3, 9, rgb(0xbdb8aa), 0.4f);
		}
		for (const Site &s : f.sites) {
			const float x = float(s.x), y = float(s.y);
			if (s.state == SITE_DONE || !v.has(x, y, 420)) continue;
			const bool alarm = s.state == SITE_ALARM;
			if (s.kind == FE_TRUCK) {
				const float hurt = alarm ? 1.2f : 1 - float(s.hp / s.max_hp);
				if (hurt > 0.05f && rnd(0, 1) < dt * 16 * hurt) damaged_smoke(x + rnd(-40, 40), y + rnd(-14, 6), hurt > 0.6f);
				if (alarm && rnd(0, 1) < dt * 40) { const float a = -1.57f + rnd(-0.5f, 0.5f), sp = rnd(120, 260), life = rnd(0.3f, 0.6f); fly(add(high_, SMOKE, x + rnd(-30, 30), y - 10, life, 4, 20, rgb(0xf2ead8), 0.6f), a, sp, 1); }
			} else if (alarm && rnd(0, 1) < dt * 14) {
				if (s.kind == FE_TOWER) { const float px = x + rnd(-24, 24), py = y + 70 + rnd(-50, 30); debris(px, py, 1.57f, 1.2f, 1, 20, 90, 60, 160, 0.6f, 1.1f, 3, 6, rgb(0xbfb394), 2); puffs(px, py, 1, 8, 24, 30, dust_, 0.6f); }
				else if (s.kind == FE_SILO && !s.tiles.empty()) { const int i = s.tiles[size_t(rng_.below(int(s.tiles.size())))]; puffs(float(i % f.world.w + 0.5) * TILE + rnd(-20, 20), float(i / f.world.w + 0.5) * TILE + 20, 1, 8, 30, 50, rgb(0xe2c878), 0.7f); }
				else if (s.kind == FE_LOGS) puffs(x + float(std::cos(s.dir)) * 34, y + rnd(-150, 150), 1, 6, 20, 30, dust_, 0.6f);
			}
			if (s.state == SITE_MOVING) for (int r = 0; r < s.box.h && r < 5; r++) if (s.front < s.reach[r] && rnd(0, 1) < dt * 22) {
				const float px = x + float(std::cos(s.dir)) * float(s.front) * 0.94f, py = float(s.box.y + rnd(0, 1) + r) * TILE, life = rnd(0.7f, 1.2f);
				fly(add(high_, DUST, px, py, life, 9, 30, dust_, 0.65f), rnd(0, 6.28f), 26, 1.5f);
			}
		}
	}
	const Rgb &side(int team) const { static const Rgb none; return size_t(team) < team_.size() ? team_[size_t(team)] : none; }
	// a warning on the ground that fills up until it happens
	void tell(float x, float y, float r, float k, const Rgb &c) {
		put(low, x, y, r, r, 0, c, 0.13f, Q_DISC);
		put(low, x, y, r * k, r * k, 0, c, 0.2f, Q_DISC);
		put(low, x, y, r + 3, r + 3, 0, c, 0.9f, Q_RING, r / (r + 3), 4 / (r + 3));
	}
	void dashed(std::vector<Quad> &to, float x, float y, float r, float width, float dash, float turned, const Rgb &c, float a) {
		const float o = r + width, count = std::max(4.f, std::round(6.2832f * r / dash));
		put(to, x, y, o, o, 0, c, a, Q_DASHES, r / o, width / o, count + std::min(0.999f, std::max(0.f, turned)));
	}
	void front_floor(const Frontline &f, const View &v, const std::vector<Point> &where) {
		const float t = float(clock);
		if (f.holding()) for (const Zone &z : f.zones) {
			if (!v.has(z.x, z.y, z.r + 20) || z.i >= 5) continue;
			const float x = float(z.x), y = float(z.y), r = float(z.r);
			const Rgb c = z.owner < 0 ? rgb(0xf3e6c0) : side(z.owner);
			put(low, x, y, r, r, 0, c, 0.07f + 0.25f * float(std::max(0.0, z.flash)) + (z.contested ? 0.05f + 0.04f * std::sin(t * 9) : 0), Q_DISC);
			dashed(low, x, y, r, 4, 42.6f, turn_[z.i], c, 0.75f);
			if (std::fabs(z.prog) < 1 && std::fabs(z.prog) > 0.01) put(low, x, y, r, r, -1.571f, side(z.prog >= 0 ? 0 : 1), 0.85f, Q_ARC, (r - 10) / r, 9 / r, float(6.2832 * std::fabs(z.prog)));
		}
		for (const Strike &s : f.strikes) if (s.t < s.max && v.has(s.x, s.y, s.r)) tell(float(s.x), float(s.y), float(s.r), float(1 - s.t / s.max), s.team ? rgb(0xff4a32) : rgb(0x5aa2ff));
		for (const Lob &l : f.lobs) if (v.has(l.x1, l.y1, l.r)) {
			const float x = float(l.x1), y = float(l.y1), r = float(l.r);
			if (l.smoke) dashed(low, x, y, r * 0.5f, 2, 22, 0, rgb(0xefe9d8), 0.5f);
			else tell(x, y, r * 0.9f, float(l.t / l.total), l.team ? rgb(0xff4a32) : rgb(0x5aa2ff));
		}
		for (const Site &s : f.sites) site_floor(f, s, v);
		if (f.player < 0 || !f.tanks[size_t(f.player)].alive || f.state == ENDED) return;
		const Unit &p = f.tanks[size_t(f.player)];
		const float x = float(where[size_t(p.id)].x), y = float(where[size_t(p.id)].y);
		if (p.cls_i == GUARDIAN) dashed(low, x, y, float(f.data.front.heal_range), 2, 22, std::fmod(t * 0.55f, 1.f), rgb(0x58d07c), 0.4f);
		if (p.cls_i == TITAN) { const float r = float(p.r()) + 17, a = float(f.data.front.front_arc); put(low, x, y, r + 3, r + 3, float(p.angle) - a, rgb(0xefe3c2), 0.42f, Q_ARC, r / (r + 3), 4 / (r + 3), a * 2); }
	}
	// red = about to hurt, amber = somebody can do something here
	void site_floor(const Frontline &f, const Site &s, const View &v) {
		if (!v.has(s.x, s.y, 520) || s.state == SITE_DONE) return;
		const float t = float(clock), x = float(s.x), y = float(s.y), beat = 0.75f + 0.25f * std::sin(t * 9);
		const Rgb red = rgb(0xff4a32), amber = rgb(0xffb02e);
		if (s.kind == FE_BRIDGE) {
			for (int end = 0; end < 2; end++) {
				const Point h = f.bridge_head(s, end);
				const float r = float(f.data.events.kind[FE_BRIDGE].r);
				const bool busy = s.working[0] || s.working[1];
				dashed(low, float(h.x), float(h.y), r, 3, 24, std::fmod(t * 0.3f, 1.f), amber, busy ? 0.9f : 0.5f);
				for (int team = 0; team < 2; team++) if (s.work[team] > 0) put(low, float(h.x), float(h.y), r, r, -1.571f, side(team), 0.9f, Q_ARC, (r - 8 - team * 8) / r, 6 / r, float(6.2832 * std::min(1.0, s.work[team] / f.data.events.kind[FE_BRIDGE].hold)));
			}
			return;
		}
		if (s.state == SITE_READY) return;
		const float k = s.warn > 0 ? float(1 - s.t / s.warn) : 1;
		if (s.kind == FE_TRUCK) tell(x, y, float(f.data.events.kind[FE_TRUCK].r), k, red);
		else if (s.kind == FE_SILO) dashed(low, x, y, float(f.data.events.kind[FE_SILO].r) * 0.8f, 3, 30, 0, rgb(0xe2c878), 0.7f * beat);
		else if (s.kind == FE_TOWER) box_tell(float(s.after.x) * TILE, float(s.after.y) * TILE, float(s.after.w) * TILE, float(s.after.h) * TILE, k, float(s.dir), red, beat);
		else if (s.kind == FE_LOGS) for (int r = 0; r < s.box.h && r < 5; r++) {
			const float sign = s.dir == 0 ? 1.f : -1.f, gone = s.state == SITE_MOVING ? std::min(float(s.front), float(s.reach[r])) : 0, len = float(s.reach[r]) + 20 - gone;
			if (len <= 24) continue;
			const float yy = float(s.box.y + r + 0.5) * TILE, x0 = x + sign * (gone + 12), mid_x = x0 + sign * len / 2;
			put(low, mid_x, yy, len / 2, 31, 0, red, 0.2f * beat, Q_RECT);
			for (float d = std::fmod(t * 90 + r * 21, 64.f); d < len - 12; d += 64) put(low, x0 + sign * d, yy, 9, 15, float(s.dir), red, 0.8f * beat, Q_CHEVRON);
		}
	}
	void box_tell(float x, float y, float w, float h, float k, float dir, const Rgb &c, float beat) {
		const float cx = x + w / 2, cy = y + h / 2;
		put(low, cx, cy, w / 2, h / 2, 0, c, 0.14f, Q_RECT);
		const float ca = std::fabs(std::cos(dir)), len = ca > 0.5f ? w : h; // fills up in the direction of the fall
		const float bx = cx - std::cos(dir) * len * (1 - k) / 2, by = cy - std::sin(dir) * len * (1 - k) / 2;
		put(low, bx, by, ca > 0.5f ? w * k / 2 : w / 2, ca > 0.5f ? h / 2 : h * k / 2, 0, c, 0.24f, Q_RECT);
		for (int i = 0; i < 2; i++) { put(low, cx, i ? y : y + h, w / 2, 2, 0, c, 0.9f * beat, Q_RECT); put(low, i ? x : x + w, cy, 2, h / 2, 0, c, 0.9f * beat, Q_RECT); }
	}
	// a thick cloud that nobody can see through
	void cloud(const Smoke &s, bool inside) {
		const float t = float(clock);
		const float age = float(s.max - s.t), a = std::min(1.f, std::min(age * 2.2f, float(s.t) * 0.8f)), r = float(s.r);
		const int count = quality > 0.6f ? 15 : 9;
		const Rgb c1 = s.team < -1 ? rgb(0xf6f8f7) : s.team < 0 ? rgb(0xe0cb8a) : rgb(0xd6d2c6), c2 = s.team < -1 ? rgb(0xdbe2e2) : s.team < 0 ? rgb(0xc4a860) : rgb(0xb7b3a8);
		for (int i = 0; i < count; i++) {
			const float q = i ? std::sqrt(float(i) / float(count)) : 0, g = float(i) * 2.4f + float(s.seed);
			const float x = float(s.x) + std::cos(g) * r * 0.72f * q + std::sin(t * 0.5f + float(i)) * 8, y = float(s.y) + std::sin(g) * r * 0.72f * q + std::cos(t * 0.4f + float(i) * 2) * 7;
			const float size = (86 + float((i * 37) % 34)) * r / 185 * (0.55f + 0.45f * std::min(1.f, age * 1.4f));
			put(high, x, y, size, size, g + t * 0.06f * (i & 1 ? 1.f : -1.f), i % 3 ? c1 : c2, a * 0.8f * (inside ? 0.5f : 0.93f), Q_SMOKE, float(i % 3));
		}
	}
	void charging(const Battle &b, const Unit &u, float x, float y, double all) {
		const float k = 1 - float(u.lance_t / all), tx = std::cos(float(u.turret)), ty = std::sin(float(u.turret)), bl = float(u.def->barrel);
		const float mx = x + tx * bl, my = y + ty * bl;
		const Hit h = b.world.raycast(mx, my, mx + tx * 1300, my + ty * 1300);
		const Rgb c = u.team ? rgb(0xff7a4a) : rgb(0x5fe0ff);
		line(high, mx, my, mx + tx * 1300 * float(h.t), my + ty * 1300 * float(h.t), (1.5f + 2.5f * k) * 2, c, 0.25f + 0.6f * k, Q_BEAM);
		put(high, mx, my, 8 + 20 * k, 8 + 20 * k, 0, c, 0.9f, Q_GLOW);
	}
	void front_air(const Frontline &f, const View &v, double ahead, const std::vector<Point> &where, const LobAim &lob) {
		const float t = float(clock);
		const Unit *me = f.player >= 0 ? &f.tanks[size_t(f.player)] : nullptr;
		for (const Smoke &s : f.smokes) if (v.has(s.x, s.y, s.r + 90)) cloud(s, me && me->alive && dist(me->x, me->y, s.x, s.y) < s.r + 30);
		for (const Unit &u : f.tanks) {
			if (!u.alive) continue;
			const float x = float(where[size_t(u.id)].x), y = float(where[size_t(u.id)].y);
			if (u.heal_target >= 0 && f.tanks[size_t(u.heal_target)].alive) {
				const Unit &o = f.tanks[size_t(u.heal_target)];
				const float ox = float(where[size_t(o.id)].x), oy = float(where[size_t(o.id)].y);
				if (v.has(x, y, 60) || v.has(ox, oy, 60)) beam(x, y, ox, oy, float(o.r()), float(u.id));
			}
			if (u.lance_t > 0) charging(f, u, x, y, f.data.front.lance_charge);
			if (u.mark_t > 0 && v.has(x, y, 60) && (!me || u.team != me->team || u.id == me->id) && f.alpha(u) > 0.2 && (!me || u.id == me->id || f.visible[size_t(u.id)])) {
				const float r = float(u.r()) + 13, a = (0.6f + 0.25f * std::sin(t * 6)) * std::min(1.f, float(u.mark_t) * 2);
				for (int i = 0; i < 4; i++) put(high, x, y, r + 3, r + 3, float(i) * 1.571f + 0.49f + t * 0.5f, u.player ? rgb(0xff6b5e) : rgb(0xffd23a), a, Q_ARC, r / (r + 3), 2.6f / (r + 3), 0.6f);
			}
			if (u.slow_t > 0 && v.has(x, y, 60)) put(low, x, y, float(u.r()) * 1.7f, float(u.r()) * 1.7f, 0, rgb(0xb98aff), 0.35f, Q_GLOW);
		}
		for (const Lob &l : f.lobs) {
			const float k = std::min(1.f, float((l.t + ahead) / l.total)), x = float(l.x0 + (l.x1 - l.x0) * k), y = float(l.y0 + (l.y1 - l.y0) * k), hh = float(l.height), h = 4 * k * (1 - k) * hh, s = 1 + h / 130;
			if (!v.has(x, y, 60 + h)) continue;
			put(high, x + h * 0.25f, y + h * 0.2f, 8, 6, 0, rgb(0x080614), 0.4f, Q_DISC);
			const float a = std::atan2(float(l.y1 - l.y0) - (4 - 8 * k) * hh, float(l.x1 - l.x0));
			put(high, x, y - h, 9 * s, 4.4f * s, a, l.smoke ? rgb(0xd9d5c8) : rgb(0x4b4a42), 1, Q_SHARD);
			put(high, x - std::cos(a) * 5 * s, y - h - std::sin(a) * 5 * s, 2.4f * s, 4.4f * s, a, l.team ? rgb(0xff7a5a) : rgb(0x7ab4ff), 1, Q_RECT);
			if (!l.smoke) put(high, x, y - h, 14 * s, 14 * s, 0, rgb(0xffb35a), 0.35f, Q_GLOW);
		}
		if (lob.on) {
			const Rgb c = lob.locked ? rgb(0xffd23a) : rgb(0xefe3c2);
			const float a = lob.ready ? 0.95f : 0.5f;
			dashed(high, lob.x, lob.y, lob.r, 2.6f, 26, std::fmod(t * 0.6f, 1.f), c, a);
			put(high, lob.x, lob.y, 11, 1.3f, 0, c, a, Q_RECT); put(high, lob.x, lob.y, 1.3f, 11, 0, c, a, Q_RECT);
		}
	}
	// the Guardian's repair beam: a wavy green line with little crosses moving to the tank that is repaired
	void beam(float x0, float y0, float x1, float y1, float r, float seed) {
		const float t = float(clock), dx = x1 - x0, dy = y1 - y0, d = std::max(1.f, std::hypot(dx, dy)), nx = -dy / d, ny = dx / d;
		float px = x0, py = y0;
		for (int i = 1; i <= 10; i++) {
			const float k = float(i) / 10, w = std::sin(k * 9 - t * 13) * std::sin(k * 3.1416f) * 5, x = x0 + dx * k + nx * w, y = y0 + dy * k + ny * w;
			line(high, px, py, x, y, 17, rgb(0x38d070), 0.3f, Q_BEAM); line(high, px, py, x, y, 5, rgb(0xa9ffc6), 0.9f, Q_BEAM);
			px = x; py = y;
		}
		put(high, x1, y1, r * 1.7f, r * 1.7f, 0, rgb(0x38d070), 0.5f, Q_GLOW);
		for (int i = 0; i < 3; i++) { const float k = std::fmod(t * 0.9f + float(i) / 3 + seed * 0.13f, 1.f), x = x0 + dx * k, y = y0 + dy * k - 3; put(high, x, y, 4, 1.2f, 0, rgb(0xd9ffe4), 1, Q_RECT); put(high, x, y, 1.2f, 4, 0, rgb(0xd9ffe4), 1, Q_RECT); }
	}

	// ---------- turning things into quads ----------
	static void put(std::vector<Quad> &to, float x, float y, float hx, float hy, float angle, const Rgb &c, float a, int kind, float p1 = 0, float p2 = 0, float p3 = 0) {
		const float s = angle != 0 ? std::sin(angle) : 0, k = angle != 0 ? std::cos(angle) : 1;
		to.push_back({ k * hx, -s * hy, 0, x, s * hx, k * hy, 0, y, c.r, c.g, c.b, a, float(kind), p1, p2, p3 });
	}
	// a line with a width, from tail to head
	static void line(std::vector<Quad> &to, float x0, float y0, float x1, float y1, float width, const Rgb &c, float a, int kind) {
		put(to, (x0 + x1) / 2, (y0 + y1) / 2, std::hypot(x1 - x0, y1 - y0) / 2 + 0.01f, width / 2, std::atan2(y1 - y0, x1 - x0), c, a, kind);
	}
	static float ease_out(float t) { const float u = 1 - t; return 1 - u * u * u; }
	void quad(std::vector<Quad> &to, const Particle &p, const View &v) const {
		if (p.type != BEAM && !v.has(p.x, p.y, 80 + p.size2)) return;
		const float t = 1 - p.life / p.max, u = 1 - t;
		switch (p.type) {
			case SPARK: line(to, p.x - p.vx * 0.035f, p.y - p.vy * 0.035f, p.x, p.y, p.size * (1 - t * 0.5f) * 1.6f, p.c, p.a * u, Q_STREAK); break;
			case GLOW: case FLASH: case EMBER: case FIRE: { const float s = p.size + (p.size2 - p.size) * t; put(to, p.x, p.y, s, s, 0, p.c, p.a * (p.type == FIRE ? u * u : u), Q_GLOW); break; }
			case SMOKE: case DUST: { const float s = p.size + (p.size2 - p.size) * ease_out(t); put(to, p.x, p.y, s, s, 0, p.c, p.a * u * (t < 0.1f ? t * 10 : 1), Q_SMOKE, float(int(p.max * 997) % 3)); break; }
			case DEBRIS: put(to, p.x, p.y - p.z * 0.5f, p.size / 2, p.size / 3, p.rot, p.c, p.a * std::min(1.f, p.life / 0.4f), Q_RECT); break;
			case SHARD: put(to, p.x, p.y - p.z * 0.5f, p.size, p.size * 0.5f, p.rot, p.c, p.a * std::min(1.f, p.life / 0.4f), Q_SHARD); break;
			case LEAF: put(to, p.x, p.y - std::max(0.f, p.z) * 0.5f, p.size, p.size * (0.35f + 0.25f * std::fabs(std::sin(p.life * 5))), p.rot, p.c, p.a * std::min(1.f, p.life / 0.5f), Q_SHARD); break;
			case CASING: put(to, p.x, p.y - p.z * 0.5f, 2.8f, 1.2f, p.rot, p.c, std::min(1.f, p.life / 0.2f), Q_CASING); break;
			case BOOM: { const float s = p.size * (1 + t * 0.18f); put(to, p.x, p.y - t * p.size * 0.16f, s, s, p.rot, p.c, p.a, Q_FIREBALL, p.w, float(std::min(15, int(t * 16)))); break; }
			case RING: { const float r = p.size + (p.size2 - p.size) * ease_out(t), w = std::max(0.5f, p.w * u), o = r + w / 2 + 1; put(to, p.x, p.y, o, o, 0, p.c, p.a * u, Q_RING, r / o, w / o); break; }
			case BEAM: line(to, p.x, p.y, p.x2, p.y2, p.size * (0.4f + u) * 2.2f, p.c, p.a * u, Q_BEAM); break;
		}
	}
	void ground_glow(const View &v) {
		const float t = float(clock);
		for (const Point &p : tele_) {
			if (!v.has(p.x, p.y, 60)) continue;
			const float x = float(p.x), y = float(p.y);
			put(low, x, y, 44, 44, 0, rgb(0x3ad6c0), 0.6f + 0.2f * std::sin(t * 4), Q_GLOW);
			for (int k = 0; k < 4; k++) { const float ph = std::fmod(t * 0.7f + k / 4.f, 1.f), rx = 22 - ph * 6; put(low, x, y - ph * 26, rx + 2, rx, 0, rgb(0x9ffcec), (1 - ph) * 0.8f, Q_RING, 0.9f, (2.6f * (1 - ph) + 0.4f) / rx); }
			for (int k = 0; k < 3; k++) put(low, x, y, 15, 15, t * 2.5f + k * 2.09f, rgb(0x9ffcec), 0.9f, Q_ARC, 0.87f, 0.17f, 1);
		}
		for (const Arrow &p : boost_) if (v.has(p.x, p.y, 60)) for (int k = 0; k < 3; k++) {
			const float ph = std::fmod(t * 1.6f + k / 3.f, 1.f), d = -22 + ph * 44, a = float(p.dir);
			put(low, float(p.x) + std::cos(a) * d, float(p.y) + std::sin(a) * d, 12, 17, a, rgb(0xffd23a), std::sin(ph * 3.1416f) * 0.95f, Q_CHEVRON);
		}
	}
	void tanks_glow(const Battle &b, const View &v, const std::vector<Point> &where) {
		const float t = float(clock);
		for (const Unit &u : b.tanks) {
			if (!u.alive) continue;
			const float x = float(where[size_t(u.id)].x), y = float(where[size_t(u.id)].y), a = float(b.alpha(u)), r = float(u.r()), bl = float(u.def->barrel);
			if (a <= 0 || !v.has(x, y, 90)) continue;
			if (u.p_damage > 0) put(mid, x, y, r * 1.5f, r * 1.5f, 0, rgb(0xff4fa3), a * (0.4f + 0.25f * std::sin(t * 10)), Q_GLOW);
			if (u.heat > 0.05) put(mid, x + std::cos(float(u.turret)) * (bl - 4), y + std::sin(float(u.turret)) * (bl - 4), 9, 7, float(u.turret), rgb(0xff6a1e), a * float(u.heat) * 0.7f, Q_GLOW);
			if (u.spawn_prot > 0) { const float k = 0.5f + 0.5f * std::sin(t * 14), o = r + 12 + k * 3; put(mid, x, y, o, o, 0, Rgb(), (0.25f + 0.35f * k) * a, Q_RING, 0.92f, 2 / o); }
			if (u.dash_t > 0) put(mid, x, y, 40, 40, 0, rgb(0x7fdcff), 0.6f, Q_GLOW);
			if (u.p_speed > 0) put(mid, x, y, r * 1.6f, r * 1.6f, 0, rgb(0xffd23a), a * 0.22f, Q_GLOW);
		}
		for (const Mine &m : b.mines) {
			if (!m.alive || !shows(b, m) || !v.has(m.x, m.y, 30)) continue;
			if (std::sin(m.t * (m.arm <= 0 ? 10 : 25)) > 0) put(mid, float(m.x), float(m.y), 10, 10, 0, m.arm <= 0 ? rgb(0xff3b2e) : rgb(0xffd23a), 1, Q_GLOW);
		}
		for (const Burn &q : burns_) if (v.has(q.x, q.y, 80)) put(low, q.x, q.y, 58 * q.s, 48 * q.s, 0, rgb(0xff6a1e), std::min(1.f, q.life / q.all * 1.6f) * (0.42f + 0.12f * std::sin(t * 14 + q.seed)), Q_GLOW);
		for (const Scrap &s : b.scraps) if (v.has(s.x, s.y, 30)) put(low, float(s.x), float(s.y), 18, 18, 0, rgb(0x3ddc84), 0.5f, Q_GLOW);
		for (const Wreck &w : wrecks_) if (w.life > 7 && v.has(w.x, w.y, 40)) put(mid, w.x, w.y, 24, 24, 0, rgb(0xff7a1e), std::min(1.f, (w.life - 7) / 4) * (0.5f + 0.2f * std::sin(t * 13 + w.x)), Q_GLOW);
		for (const Prop &p : b.world.props) if (p.alive && p.type == BARREL && p.fuse > 0) put(high, float(p.x), float(p.y) - 6, 34, 34, 0, rgb(0xff6a1a), 0.6f + 0.4f * std::sin(t * 40), Q_GLOW);
		if (night_) for (const Lamp &l : b.lamps) if (!l.off && v.has(l.x, l.y, 90)) put(high, float(l.x), float(l.y), 74, 74, 0, rgb(0xffb35a), 0.4f, Q_GLOW);
	}
	void shells(const Battle &b, const View &v, double ahead) {
		for (const Bullet &s : b.bullets) {
			if (!s.alive || !v.has(s.x, s.y, 60)) continue;
			const double back = std::min(std::max(0.0, 1.0 / 60 - ahead), s.age);
			const float x = float(s.x - s.vx * back), y = float(s.y - s.vy * back), sp = std::max(1.f, float(std::hypot(s.vx, s.vy))), ux = float(s.vx) / sp, uy = float(s.vy) / sp, r = float(s.r);
			if (s.homing) {
				line(mid, x - ux * 8, y - uy * 8, x + ux * 5, y + uy * 5, 6, rgb(0x5a5464), 1, Q_RECT);
				line(mid, x + ux * 4, y + uy * 4, x + ux * 9, y + uy * 9, 5, rgb(0xd59cff), 1, Q_SHARD);
				put(mid, x - ux * 10, y - uy * 10, 12, 12, 0, rgb(0xffb35a), 0.9f, Q_GLOW);
				continue;
			}
			const Rgb c = shell_color(s.color);
			const float len = 22 + r * 2;
			put(mid, x, y, r * 4.5f, r * 4.5f, 0, c, 0.85f, Q_GLOW);
			line(mid, x - ux * len, y - uy * len, x + ux * r, y + uy * r, r * 2.6f, c, 0.9f, Q_STREAK);
			put(mid, x, y, r * 1.1f, r * 1.1f, 0, Rgb(), 1, Q_GLOW);
		}
	}
	void items_glow(const Battle &b, const View &v) {
		const float t = float(clock);
		for (const Item &i : b.items) {
			if (!v.has(i.x, i.y, 80) || (i.life < 4 && std::sin(i.life * 16) < 0)) continue;
			const float x = float(i.x), y = float(i.y), in = std::min(1.f, float(i.t) * 3), bob = std::sin(t * 3 + x * 0.01f) * 3.5f;
			const Rgb &c = power_[i.type];
			put(low, x, y - 24, 13, 48, 0, c, 0.3f * in, Q_GLOW);
			put(low, x, y, 36, 36, 0, c, 0.65f * in, Q_GLOW);
			for (int k = 0; k < 3; k++) put(mid, x, y - 8 + bob, 25, 25, t * 1.5f + k * 2.09f, c, 0.55f * in, Q_ARC, 0.92f, 0.07f, 1.1f);
		}
		for (const Spot &s : b.spots) if (s.item < 0 && s.timer < 5 && v.has(s.x, s.y, 40)) put(low, float(s.x), float(s.y), 19, 19, -1.571f, rgb(0xffe282), 0.9f, Q_ARC, 0.9f, 0.16f, float(6.283 * (1 - s.timer / 5)));
	}
	void pick_flashes(const View &v) {
		flashes.clear();
		for (const Particle &p : high_) {
			if (p.w <= 0 || (p.type != FLASH && p.type != GLOW) || !v.has(p.x, p.y, 200)) continue;
			const float k = p.life / p.max;
			flashes.push_back({ p.x, p.y, p.c.r, p.c.g, p.c.b, k * p.w, 60 + p.size2 * 2.2f });
		}
		std::sort(flashes.begin(), flashes.end(), [](const Flash &a, const Flash &b) { return a.energy * a.radius > b.energy * b.radius; });
		if (flashes.size() > 5) flashes.resize(5);
		// what is left of the five real lights goes to fires, so they light up what stands around them
		const float t = float(clock);
		for (const Burn &q : burns_) if (flashes.size() < 5 && v.has(q.x, q.y, 120)) flashes.push_back({ q.x, q.y - 6, 1, 0.52f, 0.2f, std::min(1.f, q.life / q.all * 1.6f) * (0.62f + 0.16f * std::sin(t * 17 + q.seed) + 0.1f * std::sin(t * 31 + q.seed * 3)), 150 * q.s });
		for (const Wreck &w : wrecks_) if (w.life > 7 && flashes.size() < 5 && v.has(w.x, w.y, 120)) flashes.push_back({ w.x, w.y, 1, 0.5f, 0.18f, std::min(1.f, (w.life - 7) / 4) * (0.55f + 0.16f * std::sin(t * 15 + w.x)), 150 });
	}
	void lights(const Battle &b, const View &v, double ahead, const std::vector<Point> &where) {
		auto spot = [&](double x, double y, double r, double a) { if (v.has(x, y, r) && a > 0.01) put(light, float(x), float(y), float(r), float(r), 0, Rgb(), float(std::min(1.0, a)), L_ROUND); };
		for (const Lamp &l : b.lamps) if (!l.off) spot(l.x, l.y + 24, l.r * 1.25, 0.95);
		for (const Point &p : lava_) spot(p.x, p.y, 210, 0.8);
		for (const Point &p : tele_) spot(p.x, p.y, 130, 0.8);
		for (const Arrow &p : boost_) spot(p.x, p.y, 70, 0.5);
		for (const Item &i : b.items) spot(i.x, i.y, 100, 0.75);
		for (const Unit &t : b.tanks) {
			if (!t.alive || b.alpha(t) <= 0 || t.veil > 0.3 || (t.ghost && t.team == 1) || t.decor) continue;
			const Point &p = where[size_t(t.id)];
			if (!v.has(p.x, p.y, 560)) continue;
			if (t.ghost) { spot(p.x, p.y, 70, 0.5); continue; }
			spot(p.x, p.y, t.player ? 250 : 110, t.player ? 0.95 : 0.7);
			if (t.cloaked()) continue;
			const float R = t.player ? 560.f : 340.f, a = float(t.player ? t.turret : t.angle), d = float(t.r()) * 0.5f + R / 2;
			put(light, float(p.x) + std::cos(a) * d, float(p.y) + std::sin(a) * d, R / 2, R * 0.36f, a, Rgb(), 1, L_CONE);
			const float R2 = t.player ? 420.f : 240.f, d2 = float(t.r()) * 0.8f + R2 / 2;
			if (b.alpha(t) >= 1) put(high, float(p.x) + std::cos(a) * d2, float(p.y) + std::sin(a) * d2, R2 / 2, R2 * 0.36f, a, rgb(0xfff4d6), 0.11f, Q_CONE);
		}
		for (const Bullet &s : b.bullets) if (s.alive) { const double back = std::max(0.0, 1.0 / 60 - ahead); spot(s.x - s.vx * back, s.y - s.vy * back, 58, 0.8); }
		int left = 70;
		for (const Particle &p : high_) {
			if (left <= 0) break;
			const float k = p.life / p.max;
			if (p.type == FLASH) { spot(p.x, p.y, p.size2 * 2.8, k * 1.3); left--; }
			else if (p.type == BOOM) { spot(p.x, p.y, p.size * 3.4, k * 1.3); left--; }
			else if (p.type == FIRE) { spot(p.x, p.y, p.size * 3, k * 0.5); left--; }
			else if (p.type == BEAM) for (int i = 0; i <= 8; i++) spot(p.x + (p.x2 - p.x) * i / 8, p.y + (p.y2 - p.y) * i / 8, 80, k * 0.85);
		}
		for (const Burn &q : burns_) spot(q.x, q.y, (120 + 10 * std::sin(clock * 13 + q.seed)) * q.s, std::min(1.f, q.life / q.all * 1.6f) * 0.75);
		for (const Wreck &w : wrecks_) if (w.life > 7) spot(w.x, w.y, 90 + std::sin(clock * 11 + w.x) * 8, std::min(1.f, (w.life - 7) / 4) * 0.7);
	}
};
} // namespace tt
#include "surv_effects.hpp"
#include "arena_effects.hpp"
