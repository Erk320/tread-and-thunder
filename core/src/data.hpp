// The numbers of the game, read from game/data/*.json.
#pragma once
#include "json.hpp"
#include "world.hpp"

namespace tt {
enum Weapon : uint8_t { W_NONE, W_TRIPLE, W_HOMING, W_RICOCHET, W_RAILGUN };
enum Ability : uint8_t { A_NONE, A_DASH, A_BARRAGE, A_MINE };
// same order as "weights" in items.json, checked while loading
enum Power : int { P_REPAIR, P_SHIELD, P_SPEED, P_TRIPLE, P_RAPID, P_HOMING, P_RICOCHET, P_DAMAGE, P_CLOAK, P_RAILGUN, P_COUNT, P_SCRAP };
inline const char *const POWER_IDS[P_COUNT] = { "repair", "shield", "speed", "triple", "rapid", "homing", "ricochet", "damage", "cloak", "railgun" };
inline Weapon power_weapon(int p) { return p == P_TRIPLE ? W_TRIPLE : p == P_HOMING ? W_HOMING : p == P_RICOCHET ? W_RICOCHET : p == P_RAILGUN ? W_RAILGUN : W_NONE; }

struct ClassDef {
	std::string id;
	TankClass move{};
	double hp = 0, fire_cd = 0, dmg = 0, bullet_speed = 0, bullet_r = 0, bullet_life = 1.2, mass = 1, splash = 0, ability_cd = 0;
	double reach = 0, sight = 1, turret_k = 1, recoil = 8, kick = 16, half_w = 20, barrel = 30, bot_range = 340;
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

struct Data {
	std::vector<ClassDef> classes;   // in the order of "order" in tanks.json
	std::vector<Skill> skills;       // easy, normal, hard, insane
	std::vector<Personality> personalities;
	double power_time[P_COUNT] = {}, power_weight[P_COUNT] = {};
	int bot_names = 0, ffa_colors = 0;
	int lines_kill = 0, lines_revenge = 0, lines_streak = 0;

	// Returns an empty string, or what is wrong.
	std::string load(const std::string &tanks_json, const std::string &items_json, const std::string &bots_json, const std::string &art_json) {
		const Json tanks = Json::parse(tanks_json), items = Json::parse(items_json), bots = Json::parse(bots_json), art = Json::parse(art_json);
		classes.clear(); skills.clear(); personalities.clear();
		for (const Json &id : tanks["order"].arr) {
			const Json &c = tanks["tanks"][id.str.c_str()], &g = art["tanks"][id.str.c_str()]["geom"];
			if (!c.has("hp") || !g.has("W")) return "tank " + id.str + " has no numbers";
			ClassDef d;
			d.id = id.str;
			d.move = { c["speed"].n(), c["accel"].n(), c["turn"].n(), c["radius"].n() };
			d.hp = c["hp"].n(); d.fire_cd = c["fireCd"].n(); d.dmg = c["dmg"].n(); d.bullet_speed = c["bulletSpeed"].n(); d.bullet_r = c["bulletR"].n();
			d.bullet_life = c["bulletLife"].n(1.2); d.mass = c["mass"].n(1); d.splash = c["splash"].n(); d.ability_cd = c["abilityCd"].n();
			d.reach = c["reach"].n(); d.sight = c["sight"].n(1); d.turret_k = c["turretK"].n(1);
			const std::string &a = c["ability"].str;
			d.ability = a == "dash" ? A_DASH : a == "barrage" ? A_BARRAGE : a == "mine" ? A_MINE : A_NONE;
			// the three first tanks have these as built-in defaults in the web version too
			d.recoil = c["recoil"].n(id.str == "titan" ? 11 : id.str == "scout" ? 6 : 8);
			d.kick = c["kick"].n(id.str == "titan" ? 38 : 16);
			d.half_w = g["W"].n() / 2; d.barrel = g["bl"].n();
			const std::pair<const char *, double> range[] = { { "scout", 280 }, { "striker", 370 }, { "titan", 330 }, { "guardian", 380 }, { "sapper", 310 }, { "longbow", 740 }, { "howitzer", 640 } };
			for (const auto &r : range) if (id.str == r.first) d.bot_range = r.second;
			classes.push_back(d);
		}
		if (classes.size() < 3) return "tanks.json has no tanks";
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
