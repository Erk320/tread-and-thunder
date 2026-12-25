// The numbers of the game, read from game/data/*.json.
#pragma once
#include "json.hpp"
#include "world.hpp"

namespace tt {
enum Weapon : uint8_t { W_NONE, W_TRIPLE, W_HOMING, W_RICOCHET, W_RAILGUN };
enum Ability : uint8_t { A_NONE, A_DASH, A_BARRAGE, A_MINE, A_SHIELD_WAVE, A_TURRET, A_LANCE, A_SMOKE };
inline const char *const ABILITY_IDS[] = { "", "dash", "barrage", "mine", "shieldwave", "turret", "lance", "smoke" };
// the seven tanks, same order as "order" in tanks.json, checked while loading
enum ClassIndex : int { SCOUT, STRIKER, TITAN, GUARDIAN, SAPPER, LONGBOW, HOWITZER, CLASS_COUNT };
inline const char *const CLASS_IDS[CLASS_COUNT] = { "scout", "striker", "titan", "guardian", "sapper", "longbow", "howitzer" };
// same order as "weights" in items.json, checked while loading
enum Power : int { P_REPAIR, P_SHIELD, P_SPEED, P_TRIPLE, P_RAPID, P_HOMING, P_RICOCHET, P_DAMAGE, P_CLOAK, P_RAILGUN, P_COUNT, P_SCRAP };
inline const char *const POWER_IDS[P_COUNT] = { "repair", "shield", "speed", "triple", "rapid", "homing", "ricochet", "damage", "cloak", "railgun" };
inline Weapon power_weapon(int p) { return p == P_TRIPLE ? W_TRIPLE : p == P_HOMING ? W_HOMING : p == P_RICOCHET ? W_RICOCHET : p == P_RAILGUN ? W_RAILGUN : W_NONE; }

struct ClassDef {
	std::string id;
	TankClass move{};
	double hp = 0, fire_cd = 0, dmg = 0, bullet_speed = 0, bullet_r = 0, bullet_life = 1.2, mass = 1, splash = 0, ability_cd = 0;
	double reach = 0, sight = 1, turret_k = 1, recoil = 8, kick = 16, half_w = 20, barrel = 30, bot_range = 340;
	double guns = 0;                 // half the distance between two barrels
	double lob_min = 0, lob_max = 0, lob_r = 0; // Howitzer: nearest and furthest shot, size of the explosion
	Ability ability = A_NONE;
};
struct Skill {
	double react = 0, aim_err = 0, lead = 0, turret = 6, think = 0.3, dodge = 0, vision = 1, abil = 0, fire_tol = 0.1, pickup = 1, cover = 0, bank = 0, strafe = 1, player_bias = 1;
};
struct SkillField { const char *key; double Skill::*field; };
inline const SkillField SKILL_FIELDS[] = {
	{ "react", &Skill::react }, { "aimErr", &Skill::aim_err }, { "lead", &Skill::lead }, { "turret", &Skill::turret }, { "think", &Skill::think }, { "dodge", &Skill::dodge }, { "vision", &Skill::vision },
	{ "abil", &Skill::abil }, { "fireTol", &Skill::fire_tol }, { "pickup", &Skill::pickup }, { "cover", &Skill::cover }, { "bank", &Skill::bank }, { "strafe", &Skill::strafe }, { "playerBias", &Skill::player_bias },
};
struct Personality { double aggro = 1, caution = 1, range = 1, greed = 1, team = 1; };

// The numbers of Frontline, from frontline.json.
struct FrontData {
	std::vector<int> plan[2][3];     // who drives what: 8 or 12 per side, squad, slot
	double heal_range = 0, heal_rate = 0, heal_busy = 1, wave_r = 0, wave_amount = 0, wave_time = 0, mark_r = 0, mark_t = 0, mark_dmg = 1, lance_charge = 0, lance_dmg = 0, smoke_r = 0, smoke_t = 0;
	double front_arc = 0, front_damage = 1, side_damage = 1, road_speed = 1, turret_life = 0;
};

// Battlefield events, from events.json. Boxes are in tiles.
enum FieldEvent : int { FE_TRUCK, FE_TOWER, FE_LOGS, FE_SILO, FE_BRIDGE, FE_WEATHER, FE_COUNT };
inline const char *const EVENT_IDS[FE_COUNT] = { "truck", "tower", "logs", "silo", "bridge", "weather" };
struct Box { int x = 0, y = 0, w = 0, h = 0; };
struct EventDef { double hp = 0, warn = 0, r = 0, dmg = 0, reach = 0, speed = 0, time = 0, hold = 0, sight = 1; Box after; std::vector<Box> spots; std::vector<std::pair<int, int>> tiles; };
struct EventData { EventDef kind[FE_COUNT]; int draw_min = 0, draw_max = 0; double auto_warn = 0, auto_gap = 0, quiet = 0; };

struct Data {
	std::vector<ClassDef> classes;   // in the order of "order" in tanks.json
	ClassDef turret;                 // the Sapper's gun turret
	FrontData front;
	EventData events;
	std::vector<Skill> skills;       // easy, normal, hard, insane
	std::vector<Personality> personalities;
	double power_time[P_COUNT] = {}, power_weight[P_COUNT] = {};
	int bot_names = 0, ffa_colors = 0;
	int lines_kill = 0, lines_revenge = 0, lines_streak = 0;

	// Returns an empty string, or what is wrong.
	std::string load(const std::string &tanks_json, const std::string &items_json, const std::string &bots_json, const std::string &art_json) {
		const Json tanks = Json::parse(tanks_json), items = Json::parse(items_json), bots = Json::parse(bots_json), art = Json::parse(art_json);
		classes.clear(); skills.clear(); personalities.clear();
		std::vector<Json> ids = tanks["order"].arr;
		if (ids.size() != CLASS_COUNT) return "tanks.json must have seven tanks";
		for (int i = 0; i < CLASS_COUNT; i++) if (ids[size_t(i)].str != CLASS_IDS[i]) return std::string("tanks.json has another order than data.hpp at ") + CLASS_IDS[i];
		ids.push_back(ids[0]); ids.back().str = "turret";
		for (const Json &id : ids) {
			const bool gun = id.str == "turret";
			const Json &c = tanks["tanks"][id.str.c_str()], &g = gun ? art["machines"]["turret"]["geom"] : art["tanks"][id.str.c_str()]["geom"];
			if (!c.has("hp") || (!g.has("W") && !gun)) return "tank " + id.str + " has no numbers";
			ClassDef d;
			d.id = id.str;
			d.move = { c["speed"].n(), c["accel"].n(), c["turn"].n(), c["radius"].n() };
			d.hp = c["hp"].n(); d.fire_cd = c["fireCd"].n(); d.dmg = c["dmg"].n(); d.bullet_speed = c["bulletSpeed"].n(); d.bullet_r = c["bulletR"].n();
			d.bullet_life = c["bulletLife"].n(1.2); d.mass = c["mass"].n(1); d.splash = c["splash"].n(); d.ability_cd = c["abilityCd"].n();
			d.reach = c["reach"].n(); d.sight = c["sight"].n(1); d.turret_k = c["turretK"].n(1);
			const std::string &a = c["ability"].str;
			for (int k = A_DASH; k <= A_SMOKE; k++) if (a == ABILITY_IDS[k]) d.ability = Ability(k);
			d.lob_min = c["lob"]["min"].n(); d.lob_max = c["lob"]["max"].n(); d.lob_r = c["lob"]["r"].n();
			// the three first tanks have these as built-in defaults in the web version too
			d.recoil = c["recoil"].n(id.str == "titan" ? 11 : id.str == "scout" ? 6 : 8);
			d.kick = c["kick"].n(id.str == "titan" ? 38 : 16);
			d.half_w = g["W"].n(32) / 2; d.barrel = g["bl"].n(24); d.guns = std::fabs(g["guns"][0].n());
			const std::pair<const char *, double> range[] = { { "scout", 280 }, { "striker", 370 }, { "titan", 330 }, { "guardian", 380 }, { "sapper", 310 }, { "longbow", 740 }, { "howitzer", 640 } };
			for (const auto &r : range) if (id.str == r.first) d.bot_range = r.second;
			if (gun) turret = d; else classes.push_back(d);
		}
		for (int p = 0; p < P_COUNT; p++) {
			if (!items["powerups"].has(POWER_IDS[p]) || !items["weights"].has(POWER_IDS[p])) return std::string("items.json misses ") + POWER_IDS[p];
			power_time[p] = items["powerups"][POWER_IDS[p]]["dur"].n(); power_weight[p] = items["weights"][POWER_IDS[p]].n();
		}
		for (const char *k : { "easy", "normal", "hard", "insane" }) {
			const Json &j = bots["difficulty"][k];
			Skill s;
			for (const SkillField &f : SKILL_FIELDS) { if (!j.has(f.key)) return std::string("bots.json misses ") + k + "." + f.key; s.*f.field = j[f.key].n(); }
			skills.push_back(s);
		}
		for (const auto &e : bots["personalities"].obj) personalities.push_back({ e.second["aggro"].n(1), e.second["caution"].n(1), e.second["range"].n(1), e.second["greed"].n(1), e.second["team"].n(1) });
		if (personalities.empty()) return "bots.json has no personalities";
		bot_names = int(bots["names"].size()); ffa_colors = int(tanks["ffa_colors"].size());
		lines_kill = int(bots["lines"]["kill"].size()); lines_revenge = int(bots["lines"]["revenge"].size()); lines_streak = int(bots["lines"]["streak"].size());
		return bot_names && ffa_colors ? "" : "no bot names or colours";
	}
	std::string load_front(const std::string &text) {
		const Json j = Json::parse(text);
		FrontData f;
		for (int size = 0; size < 2; size++) {
			const Json &plan = j["squad_plan"][size ? "12" : "8"];
			if (plan.size() != size_t(size ? 3 : 2)) return "frontline.json has no squads";
			for (size_t s = 0; s < plan.size(); s++) for (const Json &id : plan[int(s)].arr) f.plan[size][s].push_back(class_index(id.str));
		}
		f.heal_range = j["heal"]["range"].n(); f.heal_rate = j["heal"]["rate"].n(); f.heal_busy = j["heal"]["busy"].n();
		f.wave_r = j["shield_wave"]["r"].n(); f.wave_amount = j["shield_wave"]["amount"].n(); f.wave_time = j["shield_wave"]["time"].n();
		f.mark_r = j["mark"]["r"].n(); f.mark_t = j["mark"]["t"].n(); f.mark_dmg = j["mark"]["dmg"].n(1);
		f.lance_charge = j["lance"]["charge"].n(); f.lance_dmg = j["lance"]["dmg"].n(); f.smoke_r = j["smoke"]["r"].n(); f.smoke_t = j["smoke"]["t"].n();
		f.front_arc = j["titan_front_arc"].n(); f.front_damage = j["titan_front_damage"].n(1); f.side_damage = j["titan_side_damage"].n(1); f.road_speed = j["titan_road_speed"].n(1); f.turret_life = j["turret_life"].n();
		front = f;
		return f.heal_range > 0 && f.wave_r > 0 && f.mark_r > 0 && f.lance_charge > 0 && f.smoke_r > 0 && f.front_arc > 0 && f.turret_life > 0 ? "" : "frontline.json misses numbers";
	}
	std::string load_events(const std::string &text) {
		const Json j = Json::parse(text);
		auto box = [](const Json &b) { return Box{ b[0].i(), b[1].i(), b[2].i(), b[3].i() }; };
		EventData e;
		e.draw_min = j["draw_min"].i(); e.draw_max = j["draw_max"].i(); e.auto_warn = j["auto_warn"].n(); e.auto_gap = j["auto_gap"].n(); e.quiet = j["quiet"].n();
		for (int k = 0; k < FE_COUNT; k++) {
			const Json &q = j[EVENT_IDS[k]];
			if (q.kind != Json::OBJ) return std::string("events.json misses ") + EVENT_IDS[k];
			EventDef &d = e.kind[k];
			d.hp = q["hp"].n(); d.warn = q["warn"].n(); d.r = q["r"].n(); d.dmg = q["dmg"].n(); d.reach = q["reach"].n(); d.speed = q["speed"].n(); d.time = q["time"].n(); d.hold = q["hold"].n(); d.sight = q["sight"].n(1);
			if (q.has("box")) d.spots.push_back(box(q["box"]));
			for (const Json &b : q["spots"].arr) d.spots.push_back(box(b));
			if (q.has("after")) d.after = box(q["after"]);
			for (const Json &t : q["tiles"].arr) d.tiles.push_back({ t[0].i(), t[1].i() });
			if (k != FE_WEATHER && d.spots.empty() && d.tiles.empty()) return std::string("events.json has no place for ") + EVENT_IDS[k];
		}
		events = e;
		return e.draw_max > 0 && e.auto_warn >= 5 ? "" : "events.json misses numbers";
	}
	int class_index(const std::string &id) const { for (size_t i = 0; i < classes.size(); i++) if (classes[i].id == id) return int(i); return 1; }
	// 0 to 1 slides through the four presets
	Skill skill_at(double level) const {
		const double f = clampd(level, 0, 1) * 3;
		const int i = std::min(2, int(f));
		Skill s;
		for (const SkillField &k : SKILL_FIELDS) { const double a = skills[i].*k.field, b = skills[i + 1].*k.field; s.*k.field = a + (b - a) * (f - i); }
		return s;
	}
};
} // namespace tt
