// The thin layer between Godot and the battle core. Keep rules out of this file.
// Per frame: frame(...) hands the player's input in and returns the whole battle as one list of numbers.
// game/state.gd names the numbers; keep the two files in step.
#include "effects.hpp"
#include <array>
#include <cstring>
#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/godot.hpp>
#include <godot_cpp/variant/dictionary.hpp>
#include <godot_cpp/variant/packed_byte_array.hpp>
#include <godot_cpp/variant/packed_float32_array.hpp>
#include <godot_cpp/variant/packed_int32_array.hpp>
#include <godot_cpp/variant/rect2.hpp>
#include <godot_cpp/variant/string.hpp>
#include <godot_cpp/variant/vector2.hpp>
using namespace godot;

class BattleCore : public RefCounted {
	GDCLASS(BattleCore, RefCounted)
	static constexpr double RATE = 1.0 / 60;
	enum { HEAD = 28, PER_TANK = 40, PER_BULLET = 4, PER_MINE = 6, PER_ITEM = 6, PER_SCRAP = 5, PER_SPOT = 4, PER_ROSTER = 8, PER_RESULT = 14 };
	// Frontline adds a block of its own at the end of the list; HEAD[25] says where it starts
	enum { F_HEAD = 44, PER_ZONE = 10, PER_STRIKE = 4, PER_DROP = 3, PER_PLANE = 3, PER_SITE = 21, PER_SMOKE = 4, PER_INTEL = 4 };
	tt::Data data;
	tt::Battle skirmish{ data };
	tt::Frontline front{ data };
	tt::Battle *now = &skirmish; // the one that is being played
	bool fronted() const { return now == &front; }
	tt::Effects fx;
	struct Before { double x, y, angle, turret; };
	std::vector<Before> before;
	std::vector<tt::Point> where;
	std::vector<tt::Event> events;
	double ahead = 0;
	bool ready = false;

	static std::string text(const String &s) { const CharString c = s.utf8(); return std::string(c.get_data(), size_t(c.length())); }
	template <class T> static PackedFloat32Array floats(const std::vector<T> &v) {
		PackedFloat32Array out;
		out.resize(int64_t(v.size() * (sizeof(T) / sizeof(float))));
		if (!v.empty()) std::memcpy(out.ptrw(), v.data(), v.size() * sizeof(T));
		return out;
	}
	// a list with a fixed size, because the size of a MultiMesh does not change; the rest stays empty
	static PackedFloat32Array quads(const std::vector<tt::Quad> &v, int size) {
		PackedFloat32Array out;
		out.resize(int64_t(size) * 16);
		const size_t n = std::min(v.size(), size_t(size));
		float *p = out.ptrw();
		if (n) std::memcpy(p, v.data(), n * sizeof(tt::Quad));
		std::memset(p + n * 16, 0, (size_t(size) - n) * sizeof(tt::Quad));
		return out;
	}

protected:
	static void _bind_methods() {
		ClassDB::bind_method(D_METHOD("load_data", "tanks", "items", "bots", "art", "themes", "frontline", "events"), &BattleCore::load_data);
		ClassDB::bind_method(D_METHOD("start", "settings", "map"), &BattleCore::start);
		ClassDB::bind_method(D_METHOD("frame", "dt", "move", "aim", "flags", "view", "reach"), &BattleCore::frame);
		ClassDB::bind_method(D_METHOD("take_events"), &BattleCore::take_events);
		ClassDB::bind_method(D_METHOD("take_marks"), &BattleCore::take_marks);
		ClassDB::bind_method(D_METHOD("quads", "layer", "size"), &BattleCore::layer);
		ClassDB::bind_method(D_METHOD("flashes"), &BattleCore::flashes);
		ClassDB::bind_method(D_METHOD("roster"), &BattleCore::roster);
		ClassDB::bind_method(D_METHOD("standings"), &BattleCore::standings);
		ClassDB::bind_method(D_METHOD("results"), &BattleCore::results);
		ClassDB::bind_method(D_METHOD("lamps"), &BattleCore::lamps);
		ClassDB::bind_method(D_METHOD("turret_landed", "at"), &BattleCore::turret_landed);
		ClassDB::bind_method(D_METHOD("set_quality", "quality"), &BattleCore::set_quality);
		ClassDB::bind_method(D_METHOD("layout"), &BattleCore::layout);
		ClassDB::bind_method(D_METHOD("deploy", "zone", "tank", "go"), &BattleCore::deploy);
		ClassDB::bind_method(D_METHOD("order", "zone"), &BattleCore::order);
		ClassDB::bind_method(D_METHOD("set_off", "event"), &BattleCore::set_off);
	}

public:
	// Returns an empty text, or what is wrong.
	String load_data(const String &tanks, const String &items, const String &bots, const String &art, const String &themes, const String &frontline, const String &happenings) {
		std::string error = data.load(text(tanks), text(items), text(bots), text(art));
		if (error.empty()) error = data.load_front(text(frontline));
		if (error.empty()) error = data.load_events(text(happenings));
		if (!error.empty()) return String(error.c_str());
		fx.load(tt::Json::parse(text(themes)), tt::Json::parse(text(tanks)), tt::Json::parse(text(items)));
		ready = true;
		return "";
	}
	String start(const Dictionary &s, const String &map_text) {
		if (!ready) return "load_data first";
		tt::Config c;
		c.mode = int(s.get("mode", 0)); c.bots = int(tt::clampd(int(s.get("bots", 7)), 0, 60)); c.difficulty = int(tt::clampd(int(s.get("difficulty", 1)), 0, 4));
		c.player_class = int(tt::clampd(int(s.get("tank", 1)), 0, double(data.classes.size()) - 1)); c.player_skin = int(s.get("skin", 0)); c.player_color = int(s.get("color", 0));
		c.score_limit = int(s.get("score_limit", 15)); c.time_limit = double(s.get("time_limit", 300.0)); c.attract = bool(s.get("attract", false));
		c.night = bool(s.get("night", false)); c.seed = uint32_t(int64_t(s.get("seed", 1)));
		c.size = int(s.get("size", 12)); c.kills_rule = bool(s.get("kills_rule", false)); c.tickets = int(tt::clampd(int(s.get("tickets", 250)), 10, 2000)); c.events = int(s.get("events", -1));
		c.truck_spot = int(s.get("truck_spot", -1));
		now = c.mode == tt::FRONT ? static_cast<tt::Battle *>(&front) : &skirmish;
		const tt::Json map = tt::Json::parse(text(map_text));
		const std::string error = now->start(c, map);
		if (!error.empty()) return String(error.c_str());
		events.clear(); ahead = 0;
		fx.start(*now, map["theme"].str);
		remember();
		return "";
	}
	// flags: 1 aiming, 2 fire, 4 ability, 8 tap, 16 aim help, 32 mouse, 64 game controller
	// reach = how far away the mouse points
	PackedFloat32Array frame(double dt, Vector2 move, double aim, int flags, Rect2 view, double reach) {
		tt::Battle &battle = *now;
		if (battle.tanks.empty()) return PackedFloat32Array();
		tt::PlayerInput &in = battle.input;
		in.mx = move.x; in.my = move.y; in.aim = aim; in.reach = reach;
		in.aiming = flags & 1; in.fire = flags & 2; in.assist = flags & 16; in.mouse = flags & 32; in.cone = flags & 64 ? 0.18 : 0.2;
		if (flags & 4) in.ability = true;
		if (flags & 8) in.tap = true;
		const tt::View v{ view.position.x, view.position.y, view.position.x + view.size.x, view.position.y + view.size.y };
		ahead += std::min(dt, 0.1); // after a hiccup the battle slows down instead of jumping
		int steps = 0;
		while (ahead >= RATE) { // the rules always run at 60 steps a second, whatever the screen does
			ahead -= RATE; steps++;
			remember();
			battle.events.clear();
			battle.update(RATE);
			for (const tt::Event &e : battle.events) { fx.event(battle, e); if (events.size() < 2048) events.push_back(e); }
			fx.update(battle, RATE * battle.time_scale, v, fronted() ? &front : nullptr);
		}
		where.clear();
		const double k = ahead / RATE;
		for (const tt::Unit &t : battle.tanks) where.push_back(between(t, k));
		find_lob();
		fx.draw(battle, v, ahead, where, fronted() ? &front : nullptr, lob);
		return state(k, steps);
	}
	PackedFloat32Array take_events() { const PackedFloat32Array out = floats(events); events.clear(); return out; }
	PackedFloat32Array take_marks() { const PackedFloat32Array out = floats(fx.marks); fx.marks.clear(); return out; }
	PackedFloat32Array layer(int which, int size) const { return quads(which == 0 ? fx.low : which == 1 ? fx.mid : which == 2 ? fx.high : fx.light, size); }
	PackedFloat32Array flashes() const { return floats(fx.flashes); }
	// ---------- Frontline ----------
	void deploy(int zone, int tank, bool go) { if (fronted()) front.choose_deploy(zone, tank, go); }
	void order(int zone) { if (fronted()) front.order_squad(zone); }
	void set_off(int event) { if (fronted()) front.set_off(event); } // the hidden test menu
	// per tank: class at the start, team, colour, skin, name, is it the player, squad, tank that built this gun turret
	PackedInt32Array roster() const {
		PackedInt32Array out;
		for (const tt::Unit &t : now->tanks) for (int v : { t.cls_i, t.team, t.color, t.skin, t.name, int(t.player), t.squad, t.turret_of }) out.push_back(v);
		return out;
	}
	PackedInt32Array standings() const { PackedInt32Array out; for (int i : now->standings()) out.push_back(i); return out; }
	// per tank: kills, deaths, assists, score, damage, shots, hits, best streak, own goals, repaired, shielded, spotted, captures, class
	PackedFloat32Array results() const {
		PackedFloat32Array out;
		for (const tt::Unit &t : now->tanks) { const tt::Stats &s = t.stats; for (double v : { double(s.kills), double(s.deaths), double(s.assists), double(s.score), s.damage, double(s.shots), double(s.hits), double(s.best), double(s.suicides), s.heal, s.shielded, double(s.spots), double(s.captures), double(t.cls_i) }) out.push_back(float(v)); }
		return out;
	}
	PackedFloat32Array lamps() const { PackedFloat32Array out; for (const tt::Lamp &l : now->lamps) for (double v : { l.x, l.y, l.r }) out.push_back(float(v)); return out; }
	void turret_landed(Vector2 at) { fx.turret_landed(at.x, at.y); }
	void set_quality(double q) { fx.quality = float(tt::clampd(q, 0.3, 1)); }
	// sizes of the blocks in the state list and the number of event types, so a test can compare them with state.gd
	PackedInt32Array layout() const { PackedInt32Array out; for (int v : { int(HEAD), int(PER_TANK), int(PER_BULLET), int(PER_MINE), int(PER_ITEM), int(PER_SCRAP), int(PER_SPOT), int(tt::EV_TOTAL), int(PER_ROSTER), int(PER_RESULT), int(F_HEAD), int(PER_ZONE), int(PER_STRIKE), int(PER_DROP), int(PER_PLANE), int(PER_SITE), int(PER_SMOKE), int(PER_INTEL) }) out.push_back(v); return out; }

private:
	void remember() { before.clear(); for (const tt::Unit &t : now->tanks) before.push_back({ t.x, t.y, t.angle, t.turret }); }
	tt::Point between(const tt::Unit &t, double k) const {
		const Before &b = before[size_t(t.id)];
		if (tt::dist2(b.x, b.y, t.x, t.y) > 60 * 60) return { t.x, t.y }; // teleported or new on the field
		return { b.x + (t.x - b.x) * k, b.y + (t.y - b.y) * k };
	}
	// where the shell of the player's Howitzer would come down
	tt::LobAim lob;
	void find_lob() {
		lob = tt::LobAim();
		if (!fronted() || front.player < 0 || front.state != tt::PLAYING) return;
		const tt::Unit &t = front.tanks[size_t(front.player)];
		if (!t.alive || t.def->lob_r <= 0 || !front.input.aiming) return;
		tt::Point at{ 0, 0 }; int target = -1;
		lob.on = front.lob_point(t, nullptr, at, target);
		lob.x = float(at.x); lob.y = float(at.y); lob.r = float(t.def->lob_r) * 0.9f; lob.ready = t.fire_t <= 0; lob.locked = target >= 0;
	}
	// what the player's side heard by radio in the last moments but cannot see
	std::vector<std::array<float, 4>> heard() const {
		std::vector<std::array<float, 4>> out;
		if (front.player < 0) return out;
		const int team = front.tanks[size_t(front.player)].team;
		for (const tt::Unit &t : front.tanks) {
			if (!t.alive || t.team == team || front.visible[size_t(t.id)]) continue;
			const auto &i = front.intel(team, t.id);
			if (front.time - i.t < 1.8) out.push_back({ float(i.x), float(i.y), float(front.time - i.t), float(t.id) });
		}
		return out;
	}
	void add_front(PackedFloat32Array &out) const {
		const tt::Frontline &f = front;
		const auto known = heard();
		const int64_t from = out.size();
		out.resize(from + int64_t(F_HEAD + f.zones.size() * PER_ZONE + f.strikes.size() * PER_STRIKE + f.drops.size() * PER_DROP + f.planes.size() * PER_PLANE + f.sites.size() * PER_SITE + f.smokes.size() * PER_SMOKE + known.size() * PER_INTEL));
		float *p = out.ptrw() + from, *start = p;
		const tt::Unit *me = f.player >= 0 ? &f.tanks[size_t(f.player)] : nullptr;
		const tt::Squad *squad = me ? &f.squad_of(*me) : nullptr;
		const tt::Unit *gun = me ? &f.tanks[size_t(me->id + f.count())] : nullptr;
		int open = 0, drawn = 0;
		if (me && f.holding()) for (const tt::Zone &z : f.zones) if (f.can_deploy(z, me->team)) open |= 1 << z.i;
		for (int i = 0; i < tt::FE_COUNT; i++) if (f.drawn[i]) drawn |= 1 << i;
		for (double v : { double(!f.holding()), double(f.cfg.size), double(f.cfg.tickets), double(f.tickets[0]), double(f.tickets[1]), double(f.state == tt::ENDED ? f.kills[0] : f.score[0]), double(f.state == tt::ENDED ? f.kills[1] : f.score[1]), double(f.own[0]), double(f.own[1]), double(f.bleed), f.radar_ping, f.weather,
				double(f.deploy.open), double(f.deploy.zone), double(f.deploy.cls), f.deploy.t, double(open), double(f.squad_needs_guardian(tt::STRIKER)),
				squad ? double(squad->i) : -1.0, squad ? double(squad->zone) : -1.0, squad ? double(squad->order) : -1.0, squad ? squad->order_t : 0.0,
				double(lob.on), double(lob.x), double(lob.y), me && f.time - me->healed_t < 0.4 ? double(me->healed_by) : -1.0, me ? double(me->heal_target) : -1.0,
				gun && gun->alive ? gun->life : 0.0, me ? me->mark_t : 0.0, me ? me->lance_t : 0.0, double(f.player_objective), double(f.player_help), double(drawn),
				double(f.zones.size()), double(f.strikes.size()), double(f.drops.size()), double(f.planes.size()), double(f.sites.size()), double(f.smokes.size()), double(known.size()) }) *p++ = float(v);
		for (p = start + F_HEAD - 1; p >= start + 40; p--) *p = 0;
		p = start + F_HEAD;
		for (const tt::Zone &z : f.zones) for (double v : { z.x, z.y, z.r, double(z.owner), z.prog, double(z.n[0]), double(z.n[1]), std::max(0.0, z.flash), double(z.contested), double(z.moving) }) *p++ = float(v);
		for (const tt::Strike &s : f.strikes) for (double v : { s.x, s.y, double(s.team), s.t }) *p++ = float(v);
		for (const tt::Drop &d : f.drops) for (double v : { d.x, d.y, d.fall }) *p++ = float(v);
		for (const tt::Plane &q : f.planes) for (double v : { q.x, q.y, q.a }) *p++ = float(v);
		for (const tt::Site &s : f.sites) for (double v : { double(s.kind), double(s.side), double(s.state), s.max_hp > 0 ? s.hp / s.max_hp : 1.0, s.t, s.warn, s.x, s.y, s.dir, s.front, s.reach[0], s.reach[1], s.reach[2], s.reach[3], s.reach[4],
				double(s.box.x), double(s.box.y), double(s.box.w), double(s.box.h), s.work[0], s.work[1] }) *p++ = float(v);
		for (const tt::Smoke &s : f.smokes) for (double v : { s.x, s.y, s.r, s.t }) *p++ = float(v);
		for (const auto &i : known) for (float v : i) *p++ = v;
	}
	PackedFloat32Array state(double k, int steps) const {
		const tt::Battle &b = *now;
		PackedFloat32Array out;
		out.resize(int64_t(HEAD + b.tanks.size() * PER_TANK + b.bullets.size() * PER_BULLET + b.mines.size() * PER_MINE + b.items.size() * PER_ITEM + b.scraps.size() * PER_SCRAP + b.spots.size() * PER_SPOT));
		float *p = out.ptrw();
		std::memset(p, 0, size_t(out.size()) * sizeof(float));
		double ax = 0, ay = 0, aiming = 0;
		if (lob.on) { ax = lob.x; ay = lob.y; aiming = 2; }
		else if (b.player >= 0 && b.tanks[size_t(b.player)].alive && b.input.aiming && !b.input.mouse) { // where the shell would end up
			const tt::Unit &t = b.tanks[size_t(b.player)];
			const tt::Point m = b.muzzle(t);
			const double reach = t.weapon == tt::W_RAILGUN ? 1100 : t.def->reach > 0 ? 700 : 420, ex = m.x + std::cos(t.turret) * reach, ey = m.y + std::sin(t.turret) * reach;
			const tt::Hit h = b.world.raycast(m.x, m.y, ex, ey);
			ax = m.x + (ex - m.x) * h.t; ay = m.y + (ey - m.y) * h.t; aiming = 1;
		}
		for (double v : { b.time, double(b.state), b.countdown, b.time_left, double(b.score[0]), double(b.score[1]), double(b.tanks.size()), double(b.bullets.size()), double(b.mines.size()), double(b.items.size()), double(b.scraps.size()), double(b.spots.size()),
				double(b.world.version), double(b.player), double(b.star), b.time_scale, double(steps), b.end_t, aiming, ax, ay, double(fx.low.size()), double(fx.mid.size()), double(fx.high.size()), double(fx.light.size()),
				fronted() ? double(out.size()) : 0.0 }) *p++ = float(v);
		p = out.ptrw() + HEAD;
		for (const tt::Unit &t : b.tanks) {
			const Before &o = before[size_t(t.id)];
			const tt::Point &at = where[size_t(t.id)];
			float *start = p;
			for (double v : { at.x, at.y, o.angle + tt::ang_diff(o.angle, t.angle) * k, o.turret + tt::ang_diff(o.turret, t.turret) * k, t.tread_l, t.tread_r, std::hypot(t.vx, t.vy), t.hp, t.max_hp, t.shield,
					double(t.alive), t.respawn_t, t.spawn_prot, t.recoil, t.flash, t.heat, t.alive ? b.alpha(t) : 0.0, double(b.player < 0 || t.id == b.player || !b.tanks[size_t(b.player)].enemy_of(t) || b.visible[size_t(t.id)]), t.fire_t, t.reload,
					t.ability_t, t.ability_max, double(t.weapon), t.weapon_t, t.p_speed, t.p_rapid, t.p_damage, t.p_cloak, t.shield_t, t.dash_t,
					double(t.stats.kills), double(t.stats.deaths), double(t.stats.assists), double(t.stats.score), double(b.frags(t)), double(t.stats.streak), double(t.killed_by), double(t.cls_i), t.mark_t, t.slow_t }) *p++ = float(v);
			p = start + PER_TANK;
		}
		for (const tt::Bullet &s : b.bullets) { p[0] = float(s.x); p[1] = float(s.y); p[2] = float(s.owner); p[3] = float(s.color); p += PER_BULLET; }
		for (const tt::Mine &m : b.mines) { p[0] = float(m.x); p[1] = float(m.y); p[2] = float(m.arm); p[3] = float(m.t); p[4] = float(m.owner); p[5] = tt::Effects::shows(b, m); p += PER_MINE; }
		for (const tt::Item &i : b.items) { p[0] = float(i.x); p[1] = float(i.y); p[2] = float(i.type); p[3] = float(i.t); p[4] = float(std::min(i.life, 1000.0)); p[5] = float(i.uid); p += PER_ITEM; }
		for (const tt::Scrap &s : b.scraps) { p[0] = float(s.x); p[1] = float(s.y); p[2] = float(s.t); p[3] = float(s.life); p[4] = float(s.uid); p += PER_SCRAP; }
		for (const tt::Spot &s : b.spots) { p[0] = float(s.x); p[1] = float(s.y); p[2] = float(s.timer); p[3] = float(s.item >= 0); p += PER_SPOT; }
		if (fronted()) add_front(out);
		return out;
	}
};

static void init_module(ModuleInitializationLevel l) { if (l == MODULE_INITIALIZATION_LEVEL_SCENE) GDREGISTER_CLASS(BattleCore); }
static void exit_module(ModuleInitializationLevel) {}
extern "C" GDExtensionBool GDE_EXPORT core_init(GDExtensionInterfaceGetProcAddress p, const GDExtensionClassLibraryPtr l, GDExtensionInitialization *r) {
	GDExtensionBinding::InitObject o(p, l, r);
	o.register_initializer(init_module);
	o.register_terminator(exit_module);
	o.set_minimum_library_initialization_level(MODULE_INITIALIZATION_LEVEL_SCENE);
	return o.init();
}
