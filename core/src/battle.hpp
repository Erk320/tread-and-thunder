// Battle core, part 2: tanks, weapons, items, damage, scoring, match flow.
// Ported from web-version/src/06_entities.js, 08_game.js and 10_input.js (aim help). No Godot in here.
#pragma once
#include "data.hpp"
#include "rng.hpp"
#include <bitset>

namespace tt {
constexpr int MAX_TANKS = 256;
constexpr double FOREVER = 1e9, WALL_HEIGHT = 24;
enum HurtKind { K_SHELL, K_MISSILE, K_RAIL, K_MINE, K_BARREL, K_LAVA, K_STRIKE, K_EVENT, K_BOOM, K_RAM, K_BURN, K_ARC, K_BLAST, K_EMP, K_FRAG };
enum MatchState { COUNTDOWN, PLAYING, ENDED };
enum Mode { FFA, TDM, FRONT, SURVIVAL };

// Everything drawing and sound need to know about. x, y = where; a, b, c, id, id2 depend on the type.
enum EventType {
	EV_SHOT = 1,      // a angle, b weapon, id tank
	EV_BARRAGE,       // a angle, id tank
	EV_DASH,          // a angle, id tank
	EV_MINE_DROP,     // id owner
	EV_MINE_ARMED,    //
	EV_HIT,           // sparks on a tank: a direction the sparks fly, b shell colour, id tank
	EV_HURT,          // damage dealt: a angle towards the attacker, b amount, c kind, id victim, id2 attacker or -1
	EV_SHIELD_HIT,    // id tank
	EV_WALL_HIT,      // a, b wall normal
	EV_PROP_HIT,      // a, b normal, id prop
	EV_BOUNCE,        // a, b wall normal
	EV_CLASH,         // two shells met
	EV_FADE,          // shell ran out of range
	EV_SPLASH,        // a radius
	EV_EXPLOSION,     // a radius, b kind
	EV_RAIL,          // a, b end point, c 1 = Lance shot, id owner
	EV_BRICK,         // brick gone: a, b tile
	EV_PROP_GONE,     // id prop, a type
	EV_PROP_BACK,     // id prop
	EV_ITEM,          // new item: a type
	EV_PICKUP,        // a type, id tank
	EV_SCRAP,         // repaired by scrap: id tank
	EV_KILL,          // a kind, b weapon, c 1 if the player helped, id victim, id2 killer or -1
	EV_SPAWN,         // id tank
	EV_TELEPORT,      // a, b where from, id tank
	EV_BOOST,         // a angle, id tank
	EV_SIZZLE,        // id tank
	EV_DENIED,        // ability not ready
	EV_COUNT,         // a 3, 2, 1, 0 = go
	EV_TICK,          // last ten seconds: a seconds
	EV_NEWS,          // a which (News), b number, id tank
	EV_SAY,           // a line group, b line, id tank
	EV_END,           // a 1 when the time ran out
	EV_BRICK_HURT,    // brick damaged: a, b tile, c health left 0 to 1
	EV_PROP_HURT,     // crate damaged, or a barrel about to blow (a = 0): a health left 0 to 1, id prop
	// Frontline
	EV_ZONE,          // sector changed hands: a new owner (-1 = nobody), b previous owner, id sector
	EV_WARN,          // a side runs low: a tickets left, b which warning (0 half, 1 a quarter, 2 a tenth), id side
	EV_ARTILLERY,     // support fire is coming: id side, id2 sector
	EV_WHISTLE,       // a shell is about to land
	EV_PLANE,         // supply drop called: x, y where the crate comes down
	EV_CRATE,         // the crate has landed
	EV_LOB,           // howitzer or smoke shell fired: a angle, b 1 = smoke, id tank
	EV_SMOKE,         // smoke screen opens: a radius
	EV_SHIELD_WAVE,   // a radius, id tank
	EV_TURRET_UP,     // gun turret built: id owner
	EV_TURRET_GONE,   // a 1 = destroyed, 0 = time was up, id owner
	EV_LANCE,         // starts charging: id tank
	EV_ARMOR,         // a shell slid off front armor: a direction, id tank
	EV_SPOTTED,       // the player marked somebody: id tank
	EV_AWARD,         // points for the player: a points, b what for (Award), id sector or -1
	EV_HEALED,        // number above a tank: a amount, b 1 = shield, id tank, id2 who helped
	EV_ORDER,         // the player gave the squad an order: a 1 = go there, 0 = free to roam, id sector
	EV_TIP,           // first time in this tank: a class
	// battlefield events
	EV_SITE_HIT,      // somebody shot at it: a health left 0 to 1, b which event (FieldEvent), id site
	EV_SITE_ALARM,    // about to happen: a which event, b seconds left, c 1 = by itself, id site, id2 who set it off or -1
	EV_SITE_GO,       // it happens: a which event, id site, id2 who set it off or -1
	EV_SITE_WORK,     // a side started to finish the bridge: id site, id2 side
	// Survival
	EV_WAVE,          // a wave, b which name (Survival::wave_name)
	EV_WAVE_CLEAR,    // a wave, b bonus scrap
	EV_BOSS,          // a boss arrived: a machine, id tank
	EV_BOSS_DOWN,     // a machine, b cores
	EV_NEW_MACHINE,   // first time in this run: a machine
	EV_METAL,         // scrap picked up: a amount
	EV_NOTE,          // a small text above the player: a which (Note), b number
	EV_GEAR,          // gear picked up: a type
	EV_POI_FOUND, EV_POI_ON, // id landmark
	EV_CELL,          // power cell: a how many now
	EV_CACHE,         // a cache was opened: a 1 = supply crate
	EV_LANDED,        // a supply crate came down
	EV_GATE,          // machines are coming through a gate: a 1 = boss, id gate
	EV_LAUNCH,        // rocket, bomb or grenade on its way: a which look (StrikeLook), id who
	EV_AIRSTRIKE,     // the plane is called
	EV_CHARGE,        // id: a 0 laser is charging, 1 about to ram
	EV_STALL,         // ran into a wall: id
	EV_SUMMON, EV_HATCH, // id
	EV_EMP, EV_BLAST, // a radius, b colour
	EV_ARC,           //
	EV_SPARE,         // survived a fatal hit: a lives left
	EV_FITTED,        // a module, b level
	EV_SYNERGY,       // a which
	EV_BOUGHT, EV_REFUSED, //
	EV_CRIT,          // weak spot
	EV_SENTRY,        // sentry gun placed
	EV_LAMP,          // a lamp went on
	EV_RUN_OVER,      // a 1 = evacuated, b cores
	EV_WALL_GONE,     // a rock wall tile disappeared: a, b tile
	EV_PROP_MOVED,    // id prop, x, y new place
	// run events: a which (RunEvent)
	EV_RUN_HINT, EV_RUN_ALARM, EV_RUN_GO, EV_RUN_END, // b seconds, or how it ended
	EV_RUN_PRIZE,     // b which prototype
	EV_BOLT,          // lightning: a radius, b 1 = a tree burned
	EV_QUAKE,         // a strength
	EV_BURST,         // a Burrower comes out: a radius
	EV_THROW, EV_PLATE, // a Stowaway throws its plate, picks it up: id
	EV_ROOF,          // the tornado took a roof: a which
	EV_ABILITY,       // an ability that only Survival has, or its own version of one: a which (Ability), b radius, c seconds, id tank
	EV_LEARNED,       // a which ability, b slot, c level
	EV_BOSS_ARMOR,    // the armor of a boss closed (a 1) or broke (a 0): b parts left, id boss
	EV_GAZE,          // a gaze hits a mirror: a, b where the mirror stood, id boss
	EV_MIRROR,        // a mirror rises (a 1) or is trampled (a 0): id
	EV_SPLIT,         // a boss splits into mirages: id
	EV_LOOSE,         // a boss throws off its armor: id
	// things on the map that can be used: a which kind (FeatureKind), id feature
	EV_FEATURE_HIT,   // somebody shot at it: b health left 0 to 1
	EV_FEATURE_ALARM, // about to happen: b seconds left, c which place, id2 who
	EV_FEATURE_GO,    // it happens: b which place, id2 who
	EV_FEATURE_END,   // it is over: b which place
	EV_FEATURE_READY, // can be used again
	EV_MISSION,       // campaign, a: 0 a step begins (b which), 1 tank lost (b tanks left), 2 a truck is gone, 3 bonus task (b how many), 4 it is over (b won), 5 a machine woke up
	EV_GLASS,         // a 1 = a pane broke, 0 = it is back, b tile
	EV_TOTAL
};
enum Note { NOTE_FULL, NOTE_EARLY, NOTE_CHAIN, NOTE_ARMOR_FULL, NOTE_WITHDRAWN };
enum Award { AW_KILL, AW_NEUTRAL, AW_CAPTURE, AW_DEFEND, AW_ASSAULT, AW_REPAIR, AW_REPAIR_ASSIST, AW_WAVE, AW_SHIELD, AW_SPOT, AW_SUPPRESS, AW_TURRET, AW_BRIDGE };
enum News { N_MINUTE, N_FIRST_BLOOD, N_DOMINATING, N_MULTI, N_STREAK, N_REVENGE, N_SHUTDOWN, N_DESTROYED, N_LEAD, N_LOST_LEAD };
enum LineGroup { L_KILL, L_REVENGE, L_STREAK, L_PICKUP, L_GO, L_FREE };
struct Event { float type, x, y, a, b, c, id, id2; };

struct Config {
	int mode = FFA, bots = 7, difficulty = 1;   // difficulty 0 to 3, 4 = adapts to the player
	int player_class = 1, player_skin = 0, player_color = 0;
	int score_limit = 15;
	double time_limit = 300;
	bool attract = false;                       // bots only, never ends: the background of the menu
	bool night = false;                         // from the theme: tanks far away are only visible near lamps and lava
	uint32_t seed = 1;
	// Frontline
	int size = 8;                               // tanks per side: 8 or 12
	bool kills_rule = false;                    // deathmatch instead of holding sectors
	int tickets = 250;
	int events = -1;                            // battlefield events: -1 = draw some, otherwise one bit per FieldEvent
	int truck_spot = -1;                        // -1 = draw one
	bool fixed_classes = false;                 // simulations: bots keep the tank they were given
};
struct Stats { int kills = 0, deaths = 0, assists = 0, suicides = 0, streak = 0, best = 0, shots = 0, hits = 0, score = 0, spots = 0, captures = 0; double damage = 0, heal = 0, shielded = 0; };
struct HurtLog { int by; double t; };

struct Mods { double dmg = 1, cd = 1, bs = 1, speed = 1, abil = 1, crit = 0; int twin = 0, pierce = 0; bool drill = false; }; // what modules change

struct Unit : Tank {
	int id = 0, cls_i = 0, team = -1, color = 0, skin = 0, name = 0;
	const ClassDef *def = nullptr;
	bool player = false, bot = false, alive = false;
	double hp = 0, max_hp = 0, respawn_t = 0, spawn_prot = 0, fire_t = 0, reload = 1, ability_t = 0, ability_max = 1;
	double p_speed = 0, p_rapid = 0, p_damage = 0, p_cloak = 0, shield = 0, shield_t = 0, weapon_t = 0;
	Weapon weapon = W_NONE;
	double recoil = 0, flash = 0, heat = 0, reveal_t = 0, last_damage_t = -99, lava_sfx = 0;
	bool in_bush = false;
	std::vector<HurtLog> hurt_log;
	Stats stats;
	int multi = 0, last_killer = -1, killed_by = -1;
	double multi_t = 0;
	// Frontline
	int squad = -1, turret_of = -1;             // turret_of = the tank that built this gun turret
	double regen = 0.04, life = 0;              // life = seconds a gun turret has left
	double slow_t = 0, slow_k = 1, mark_t = 0, lance_t = 0, road_k = 1, bonus_k = 1;
	int slow_by = -1, mark_by = -1, shield_by = -1, healed_by = -1, heal_target = -1;
	double healed_t = -9, heal_check = 0, heal_sum = 0, heal_shown = 0, shield_sum = 0;
	bool has_lob_aim = false, has_smoke_aim = false;
	double lob_x = 0, lob_y = 0, smoke_x = 0, smoke_y = 0;
	int gun_i = 0, target_i = -1;               // gun turrets: which barrel is next, who they shoot at
	// Survival
	Mods mods;
	double regen_delay = 5, stun_t = 0, contact_t = 0, burn_d = 0, burn_t = 0, veil = 0; // veil: 0 = seen, 1 = nearly invisible
	bool ghost = false, decor = false, minion = false; // ghost = cannot be touched or hit; decor = solid, but nobody aims at it
	int elite = 0;                              // 1 swift, 2 armored, 3 volatile
	bool revenge = false, fake = false, loose = false; // a boss that came back; a mirage of one; a boss without its front armor
	double think_t = 0, lock_t = 0;

	bool enemy_of(const Unit &o) const { return o.id != id && (team < 0 || o.team != team); }
	bool cloaked() const { return p_cloak > 0 && reveal_t <= 0; }
	double r() const { return cls.radius; }
};
struct Bullet {
	int owner; double x, y, vx, vy, dmg, r, life, splash, age = 0, retarget = 0;
	int bounces, target = -1; bool homing, alive = true; uint8_t color;    // color: 0 normal, 1 homing, 2 ricochet, 3 overcharged
	std::bitset<MAX_TANKS> rolled, hit;                                     // which bots already decided whether to dodge it; who it went through
	int pierce = 0; bool frag = false;
};
struct Point { double x, y; };
// A shell in a high arc, or a smoke canister. Flies over everything and only matters where it lands.
struct Lob { int id; double x0, y0, x1, y1, t, total; int src, team; bool smoke; double r, dmg, height; };
struct Smoke { double x, y, r, t, max; int team; double seed; };
// an area that is about to be hit: a line with a radius around it
struct Hazard { double x0, y0, x1, y1, r; };
struct Mine { int owner; double x, y, arm = 0.9, t = 0; bool alive = true, spotted = false, beeped = false; };
struct Item { int uid, type; double x, y; int spot; double t, life; bool active = true; };
struct Scrap { int uid; double x, y, t = 0, life = 14; };
struct Spot { double x, y, timer; int last = -1, item = -1; };
struct Lamp { double x, y, r; bool off = false, bare = false; };            // bare = the light belongs to a building

inline double dist2(double ax, double ay, double bx, double by) { const double dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }
inline double dist(double ax, double ay, double bx, double by) { return std::sqrt(dist2(ax, ay, bx, by)); }
// first contact of a moving point with a circle, 0 to 1, or -1
inline double seg_circle_t(double x0, double y0, double dx, double dy, double cx, double cy, double r) {
	const double fx = x0 - cx, fy = y0 - cy, c = fx * fx + fy * fy - r * r;
	if (c <= 0) return 0;
	const double a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), disc = b * b - 4 * a * c;
	if (a < 1e-12 || disc < 0) return -1;
	const double t = (-b - std::sqrt(disc)) / (2 * a);
	return t >= 0 && t <= 1 ? t : -1;
}
inline double point_seg_dist2(double px, double py, double x0, double y0, double x1, double y1) {
	const double dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, t = clampd(l2 > 0 ? ((px - x0) * dx + (py - y0) * dy) / l2 : 0, 0, 1);
	return dist2(px, py, x0 + dx * t, y0 + dy * t);
}
// when does a shell of speed s meet a target at (dx, dy) moving with (vx, vy)? -1 = never
inline double intercept_time(double dx, double dy, double vx, double vy, double s) {
	const double a = vx * vx + vy * vy - s * s, b = 2 * (dx * vx + dy * vy), c = dx * dx + dy * dy;
	if (std::fabs(a) < 1e-6) return b < 0 ? -c / b : -1;
	const double disc = b * b - 4 * a * c;
	if (disc < 0) return -1;
	const double sq = std::sqrt(disc), t1 = (-b - sq) / (2 * a), t2 = (-b + sq) / (2 * a), lo = std::min(t1, t2), t = lo > 0 ? lo : std::max(t1, t2);
	return t > 0 ? t : -1;
}

class Battle;
enum GoalType { G_NONE, G_ATTACK, G_ITEM, G_RETREAT, G_INVESTIGATE, G_REGROUP, G_ROAM, G_ZONE, G_SUPPORT, G_WORK };
struct Goal { GoalType type = G_NONE; double score = 0; int target = -1, item = -1; double x = 0, y = 0; int zone = -1; bool hold = false; };
struct Memory { bool known = false, visible = false; double first_seen = 0, seen = 0, x = 0, y = 0, vx = 0, vy = 0; };

// One bot's head. The code is in bots.hpp.
struct Bot {
	int me = 0;
	Skill skill;
	Personality pers;
	std::vector<Memory> mem;
	Goal goal;
	std::vector<PathPoint> path;
	size_t path_i = 0;
	bool has_path = false, attacking = false;
	double path_gx = -9999, path_gy = -9999, path_t = 0;
	int path_ver = -1, target = -1;
	double think_t = 0, perceive_t = 0, aim_phase = 0, aim_seed = 0, dodge_t = 0, dodge_x = 0, dodge_y = 0, strafe_dir = 1, strafe_t = 1;
	double stuck_check = 0.6, last_x = 0, last_y = 0, unstick_t = 0, unstick_dir = 0, cover_until = 0, bank_check = 0, bank = 0, abil_check = 0;
	int stuck_count = 0, last_attacker = -1;
	double last_attack_t = -99, heard_x = 0, heard_y = 0, heard_t = -99;
	bool cover_mode = false, has_cover = false, has_retreat = false, has_roam = false, has_bank = false, has_heard = false;
	Point cover_pt{}, retreat_pt{}, roam_pt{};
	std::vector<float> danger;
	std::vector<int> danger_idx;
	std::vector<Goal> options;
	int ward = -1, zone_pt_of = -1;             // the ally a Guardian looks after; the spot inside a sector
	Point zone_pt{}, lob_pt{};
	double zone_pt_t = 0, lob_t = 0;
	bool has_lob = false;

	void init(Battle &g, int tank, const Skill &s, const Personality &p);
	void reset(Battle &g);
	void update(Battle &g, double dt);
	void hear(Battle &g, const Unit &src);
	void on_damaged(Battle &g, int src);
	void on_teleport();
	Point move_to(Battle &g, double x, double y, double dt, double arrive = 24);

private:
	void perceive(Battle &g);
	void scan_threats(Battle &g);
	void decide(Battle &g);
	void set_goal(Battle &g, const Goal &o);
	double item_value(const Unit &t, int type) const;
	Point pick_roam(Battle &g);
	Point pick_retreat(Battle &g);
	double preferred_range(const Unit &t) const;
	const std::vector<float> *danger_grid(Battle &g);
	Point zone_move(Battle &g, double dt);
	Point follow_path(Battle &g);
	bool find_cover(Battle &g, const Memory &threat, Point &out);
	void act(Battle &g, double dt);
	Point combat_move(Battle &g, int target, double dt);
	void check_stuck(Battle &g, double dt, double want);
	int pick_shoot_target(Battle &g) const;
	int find_barrel_shot(Battle &g) const;
	bool find_bank_shot(Battle &g, const Memory &m, double target_r, double &angle);
	void aim_and_fire(Battle &g, int target, double dt);
	void use_abilities(Battle &g, int target, double dt);
};

// What the person holding the phone is doing. Aim help and tap shots are worked out here, because they need to know who is visible.
struct PlayerInput {
	double mx = 0, my = 0, aim = 0;
	bool aiming = false, fire = false, ability = false, tap = false, assist = true, mouse = false;
	int extra = 0;                              // Survival: the buttons of the second (1) and third (2) ability
	double cone = 0.2, reach = 0;               // reach = how far away the mouse points, for the Howitzer
};

class Battle {
	friend class Features;                      // the things on the map that can be used (features.hpp) are part of the rules
public:
	const Data &data;
	Config cfg;
	World world;
	Rng rng;
	std::vector<Unit> tanks;
	std::vector<Bot> bots;             // same index as tanks; only used where tank.bot is set
	std::vector<Bullet> bullets;
	std::vector<Mine> mines;
	std::vector<Item> items;
	std::vector<Scrap> scraps;
	std::vector<Spot> spots;
	std::vector<Lob> lobs;
	std::vector<Smoke> smokes;
	std::vector<Hazard> hazards;
	double sight = 1, night_range = 560; // bad weather makes everybody see less far; how far you see an unlit tank at night
	std::vector<Event> events;
	std::vector<Lamp> lamps;
	std::vector<char> visible;         // enemies the player can see right now
	bool record = true;                // simulations switch the event list off
	double time = 0, countdown = 3.6, time_left = 0, end_t = 0, time_scale = 1;
	int state = COUNTDOWN, score[2] = { 0, 0 };
	int player = -1, star = -1;        // star = the tank the menu camera follows
	PlayerInput input;

	explicit Battle(const Data &d) : data(d) {}
	virtual ~Battle() = default;

	bool team_mode() const { return cfg.mode != FFA; }

	// ---------- setup ----------
	virtual std::string start(const Config &c, const Json &map) {
		cfg = c; rng.s = c.seed;
		const int w = map["w"].i(), h = map["h"].i();
		if (w < 4 || h < 4 || int(map["tiles"].size()) != h) return "the map has no tiles";
		std::vector<uint8_t> tiles;
		for (const Json &row : map["tiles"].arr) { if (int(row.str.size()) != w) return "a map row has the wrong length"; for (char ch : row.str) tiles.push_back(uint8_t(ch - '0')); }
		world.full_brick_hp = map["brick_hp"].n(80);
		world.load(w, h, tiles.data());
		for (const Json &p : map["props"].arr) world.add_prop(p["tx"].i(), p["ty"].i(), p["type"].str == "tree" ? TREE : p["type"].str == "crate" ? CRATE : BARREL);
		for (const Json &l : map["teleporters"].arr) world.tele_to[l[0].i()] = l[1].i();
		for (const Json &b : map["boosts"].arr) world.boost_dir[b[0].i()] = b[1].n();
		world.terrain_changed();
		const char *side[3] = { "blue", "red", "ffa" };
		for (int s = 0; s < 3; s++) { spawns_[s].clear(); for (const Json &p : map["spawns"][side[s]].arr) spawns_[s].push_back({ p["x"].n(), p["y"].n() }); }
		if (cfg.mode == FRONT) std::swap(spawns_[0], spawns_[1]); // on this map the blue side starts in the west
		if (cfg.mode != SURVIVAL && (cfg.mode == FFA ? spawns_[2].empty() : spawns_[0].empty() || spawns_[1].empty())) return "the map has no starting places for this mode";
		lamps.clear();
		tanks.clear(); bots.clear(); bullets.clear(); mines.clear(); items.clear(); scraps.clear(); spots.clear(); events.clear(); lobs.clear(); smokes.clear(); hazards.clear(); sight = 1;
		for (const Json &p : map["item_spots"].arr) spots.push_back({ p["x"].n(), p["y"].n(), rng.range(1, 4) });
		time = 0; countdown = 3.6; time_left = cfg.time_limit; end_t = 0; time_scale = 1; score[0] = score[1] = 0;
		state = cfg.attract ? PLAYING : COUNTDOWN;
		last_beep_ = 4; last_tick_ = 99; warned_ = first_blood_ = false; adapt_ = 0.38; adapt_t_ = 14; chat_t_ = 0; vis_t_ = 0; leader_ = -1; next_uid_ = 1; star = -1; star_t_ = 0;
		time_up = false;
		input = PlayerInput(); tap_shot_ = 0;
		const std::string wrong = prepare(map);
		if (!wrong.empty()) return wrong;
		if (cfg.night) compute_lights(map);
		start_tanks();
		visible.assign(tanks.size(), 0);
		return "";
	}
	bool time_up = false;

	Skill skill_for(const Unit &t) const {
		if (cfg.difficulty < 4) return data.skills[size_t(cfg.difficulty < 0 ? 1 : cfg.difficulty)];
		if (team_mode() && player >= 0 && t.team == tanks[player].team) return data.skill_at(0.42);
		return data.skill_at(adapt_);
	}

	// ---------- one step ----------
	virtual void update(double dt) {
		if (state == ENDED) end_t += dt;
		dt *= time_scale;
		time += dt;
		if (state == COUNTDOWN) {
			countdown -= dt;
			const int n = int(std::ceil(countdown - 0.6));
			if (n < last_beep_ && n >= 1 && n <= 3) { last_beep_ = n; emit(EV_COUNT, 0, 0, n); }
			if (countdown <= 0.6) { state = PLAYING; emit(EV_COUNT, 0, 0, 0); }
		} else if (state == PLAYING && !cfg.attract) {
			time_left -= dt;
			if (!warned_ && time_left <= 60 && cfg.time_limit > 90) { warned_ = true; emit(EV_NEWS, 0, 0, N_MINUTE); }
			if (time_left <= 10 && time_left > 0) { const int s = int(std::ceil(time_left)); if (s != last_tick_) { last_tick_ = s; emit(EV_TICK, 0, 0, s); } }
			if (time_left <= 0) { time_left = 0; end_match(true); }
		}
		if (state == ENDED) time_scale = std::min(1.0, 0.25 + end_t * 0.35);
		if (player >= 0) apply_player(dt);
		for (Unit &t : tanks) if (t.bot && t.alive) bots[t.id].update(*this, dt);
		think_extra(dt);
		for (Unit &t : tanks) {
			if (t.alive) update_tank(t, dt * pace(t));
			else if (state != ENDED && (t.respawn_t -= dt) <= 0) ready_to_respawn(t);
		}
		collide_tanks();
		update_bullets(dt);
		update_mines(dt);
		update_items(dt);
		update_props(dt);
		update_scraps(dt);
		chat_t_ -= dt;
		if ((vis_t_ -= dt) <= 0) { vis_t_ = 0.1; update_visibility(); }
		update_adaptive(dt);
		if (state != COUNTDOWN) mode_update(dt);
		if (cfg.attract) update_star(dt);
	}

	// ---------- questions bots and drawing ask ----------
	bool can_see(const Unit &from, const Unit &o, double d) const {
		if (o.ghost || (o.veil > 0.6 && d > 110)) return false;
		if (d > 110) for (const Smoke &s : smokes) if (point_seg_dist2(s.x, s.y, from.x, from.y, o.x, o.y) < s.r * s.r * 0.64) return false;
		if (o.cloaked()) return d < 110;
		if (o.in_bush && o.reveal_t <= 0 && d > 150) return false;
		return !(cfg.night && d > night_range && o.reveal_t <= 0 && !lit_[size_t(world.index_at(o.x, o.y))]);
	}
	// 0 to 1: how visible a tank is for the player
	double alpha(const Unit &t) const {
		if (t.fake) return 0.86;
		if (t.veil > 0) return 1 - 0.94 * t.veil;
		const bool friendly = player < 0 || t.id == player || !tanks[player].enemy_of(t);
		if (t.cloaked()) return friendly ? 0.35 : visible[t.id] ? 0.3 : 0;
		if (t.in_bush && t.reveal_t <= 0) {
			if (friendly) return 0.6;
			if (tanks[player].alive && !visible[t.id]) return 0;
		}
		return 1;
	}
	int focus_count(int team, int enemy, int except) const {
		int n = 0;
		for (const Unit &t : tanks) if (t.id != except && t.alive && t.team == team && t.bot && bots[t.id].target == enemy) n++;
		return n;
	}
	virtual bool team_centre(int team, int except, Point &out) const {
		double x = 0, y = 0; int n = 0;
		for (const Unit &t : tanks) if (t.id != except && t.alive && t.team == team) { x += t.x; y += t.y; n++; }
		if (n) out = { x / n, y / n };
		return n > 0;
	}
	Point random_open_point() {
		for (int k = 0; k < 200; k++) {
			const int tx = 1 + rng.below(world.w - 2), ty = 1 + rng.below(world.h - 2), i = ty * world.w + tx;
			if (world.walkable(i) && world.tiles[i] != LAVA && world.tiles[i] != TELE) return { tx * TILE + TILE / 2, ty * TILE + TILE / 2 };
		}
		return { world.w * TILE / 2, world.h * TILE / 2 };
	}
	bool pickup_there(int uid) const {
		for (const Item &i : items) if (i.uid == uid) return i.active;
		for (const Scrap &s : scraps) if (s.uid == uid) return true;
		return false;
	}
	const std::vector<Point> &team_spawns(int team) const { return spawns_[team]; }
	struct Intel { double x = 0, y = 0, t = -99; };
	const Intel &intel(int team, int enemy) const { return intel_[team][enemy]; }
	void radio(int team, const Unit &enemy) { if (team >= 0) intel_[team][enemy.id] = { enemy.x, enemy.y, time }; }
	Point muzzle(const Unit &t) const { const double l = t.def->barrel + 2; return { t.x + std::cos(t.turret) * l, t.y + std::sin(t.turret) * l }; }
	int frags(const Unit &t) const { return t.stats.kills - t.stats.suicides; }
	virtual std::vector<int> standings() const {
		std::vector<int> o;
		for (const Unit &t : tanks) o.push_back(t.id);
		std::stable_sort(o.begin(), o.end(), [&](int a, int b) {
			const Stats &p = tanks[a].stats, &q = tanks[b].stats;
			if (frags(tanks[a]) != frags(tanks[b])) return frags(tanks[a]) > frags(tanks[b]);
			return p.deaths != q.deaths ? p.deaths < q.deaths : p.damage > q.damage;
		});
		return o;
	}
	void say(const Unit &t, int group, int line) { if (chat_t_ > 0 || !t.alive || line < 0) return; emit(EV_SAY, t.x, t.y, group, line, 0, t.id); chat_t_ = 2.2; }
	void emit(int type, double x, double y, double a = 0, double b = 0, double c = 0, int id = -1, int id2 = -1) {
		if (record && events.size() < 4096) events.push_back({ float(type), float(x), float(y), float(a), float(b), float(c), float(id), float(id2) });
	}

	// ---------- damage, also used by tests ----------
	double hurt(Unit &t, double amount, int src, int kind) {
		if (!t.alive || amount <= 0 || (t.spawn_prot > 0 && kind != K_LAVA)) return 0;
		if (src >= 0 && src != t.id && !tanks[src].enemy_of(t)) return 0;
		double dmg = mod_damage(t, amount, src, kind);
		if (kind == K_EVENT) dmg = std::min(dmg, t.max_hp * 0.8); // an event never destroys a tank with full health
		if (dmg <= 0) return 0;
		if (t.shield > 0) {
			const double ab = std::min(t.shield, dmg);
			t.shield -= ab; dmg -= ab;
			if (kind != K_LAVA) emit(EV_SHIELD_HIT, t.x, t.y, 0, 0, 0, t.id);
			on_absorb(t, ab);
			if (t.shield <= 0) t.shield = t.shield_t = 0;
			if (dmg <= 0) return 0;
		}
		t.hp -= dmg; t.last_damage_t = time;
		if (kind != K_LAVA && kind != K_BURN) t.flash = 0.1;
		if (src >= 0 && src != t.id) {
			const int by = tanks[src].turret_of >= 0 ? tanks[src].turret_of : src; // what a gun turret does counts for its builder
			t.hurt_log.push_back({ by, time });
			if (t.hurt_log.size() > 12) t.hurt_log.erase(t.hurt_log.begin());
			tanks[by].stats.damage += dmg;
		}
		if (t.bot) bots[t.id].on_damaged(*this, src);
		if (t.hp <= 0) {
			t.hp = 0;
			int killer = src;
			if (killer < 0 || killer == t.id) { // drove into lava while running away? the last attacker gets the point
				killer = -1;
				for (size_t i = t.hurt_log.size(); i-- > 0;) if (time - t.hurt_log[i].t < 6 && tanks[t.hurt_log[i].by].enemy_of(t)) { killer = t.hurt_log[i].by; break; }
			}
			killed(t, killer, kind);
		}
		return dmg;
	}
	void give(Unit &t, int type) {
		if (type == P_REPAIR) t.hp = std::min(t.max_hp, t.hp + std::max(55.0, t.max_hp * 0.45));
		else if (type == P_SHIELD) { t.shield = std::max(60.0, t.max_hp * 0.5); t.shield_t = data.power_time[type]; t.shield_by = -1; }
		else if (power_weapon(type) != W_NONE) { t.weapon = power_weapon(type); t.weapon_t = data.power_time[type]; }
		else (type == P_SPEED ? t.p_speed : type == P_RAPID ? t.p_rapid : type == P_DAMAGE ? t.p_damage : t.p_cloak) = data.power_time[type];
		if (type == P_CLOAK) t.reveal_t = 0;
		emit(EV_PICKUP, t.x, t.y, type, 0, 0, t.id);
		if (t.bot && type != P_REPAIR && rng.chance(0.22)) say(t, L_PICKUP, type);
	}
	void explode(double x, double y, double radius, double dmg, int src, int kind) {
		emit(EV_EXPLOSION, x, y, radius, kind);
		for (Unit &t : tanks) {
			if (!t.alive || t.ghost) continue;
			const double d = dist(x, y, t.x, t.y);
			if (d > radius + t.r() || ((kind == K_MINE || kind == K_STRIKE || kind == K_BOOM) && src == t.id)) continue;
			const double f = clampd(1 - std::max(0.0, d - t.r()) / radius, 0.3, 1);
			if (src < 0 || src == t.id || tanks[src].enemy_of(t)) { const int by = src == t.id ? -1 : src; hurt_event(t, hurt(t, dmg * f, by, kind), by, x, y, kind); }
			const double k = 340 * f / t.def->mass, dd = d > 0 ? d : 1;
			t.vx += (t.x - x) / dd * k; t.vy += (t.y - y) / dd * k; t.slide_t = std::max(t.slide_t, 0.2);
		}
		for (size_t i = 0; i < world.props.size(); i++) {
			Prop &p = world.props[i];
			if (!p.alive || dist(x, y, p.x, p.y) > radius + 18) continue;
			if (p.type == BARREL) { if (p.fuse <= 0) { p.fuse = 0.1 + rng.range(0, 0.14); p.last_hit_by = src; } }
			else if (p.type == CRATE) damage_prop(int(i), dmg * 1.5, src);
		}
		const int tr = int(std::ceil(radius / TILE)), cx = int(std::floor(x / TILE)), cy = int(std::floor(y / TILE));
		for (int ty = cy - tr; ty <= cy + tr; ty++) for (int tx = cx - tr; tx <= cx + tr; tx++)
			if ((world.tile(tx, ty) == BRICK || world.tile(tx, ty) == GLASS) && dist(x, y, tx * TILE + TILE / 2, ty * TILE + TILE / 2) < radius + 24) hit_brick(tx, ty, dmg);
		blast_object(x, y, radius, dmg, src);
		for (Mine &m : mines) if (m.alive && dist(x, y, m.x, m.y) < radius * 0.8) { m.alive = false; explode(m.x, m.y, 95, 58, m.owner, K_MINE); }
	}
	virtual void end_match(bool by_time) {
		if (state == ENDED) return;
		state = ENDED; end_t = 0; time_up = by_time;
		emit(EV_END, 0, 0, by_time ? 1 : 0);
	}

protected:
	// ---------- what the big modes will replace ----------
	virtual std::string prepare(const Json &) { return ""; } // before lamps and tanks: things that belong to the map
	virtual void mode_update(double) {}
	virtual void ready_to_respawn(Unit &t) { spawn(t, false); }
	virtual double mod_damage(const Unit &, double dmg, int, int) { return dmg; }
	virtual void think_extra(double) {}                // gun turrets decide here
	virtual void hit_object(int, int, double, int) {}  // a shell hits a tile of a battlefield event
	virtual void blast_object(double, double, double, double, int) {}
	virtual void steam(double x, double y, double r, double seconds) { smokes.push_back({ x, y, r, seconds, seconds, -2, x + y * 7 }); }
	int owner_of(int by) const { return by >= 0 && tanks[size_t(by)].turret_of >= 0 ? tanks[size_t(by)].turret_of : by; } // what a gun turret does counts for its builder
	virtual void heavy_hit(double, double, double, int) {} // a shell with a big splash came down here
	virtual bool special_fire(Unit &) { return false; } // true = this tank does not shoot straight
	virtual void role_ability(Unit &) {}
	virtual void ability_used(Unit &) {}
	virtual double pace(const Unit &) const { return 1; } // how fast time runs for this tank and its shells
	virtual void on_absorb(Unit &, double) {}
	virtual bool before_kill(Unit &, int &) { return false; } // true = it was not a real tank
	virtual void after_kill(Unit &) {}
	virtual void score_kill(const Unit &, int killer) { if (team_mode() && killer >= 0) score[tanks[killer].team]++; }
	virtual void start_tanks() { spawn_tanks(); }
	virtual void spawn(Unit &t, bool first) { spawn_best(t, first); }
	virtual void check_win() { check_kills(); }
	virtual void after_hit(Bullet *, Unit &, int, double) {}  // a shell or rail of this tank hit somebody: bullet or null, victim, shooter, damage
	virtual void on_touch(Unit &, Unit &) {}
	virtual void crate_loot(const Prop &p) { if (rng.chance(0.42)) items.push_back({ next_uid_++, roll_power(-1), p.x, p.y, -1, 0, 15 }); }
	virtual bool may_collect(const Unit &) const { return true; }
	virtual void collect(Unit &t, int type) { give(t, type); }

public:
	// ---------- questions of the bots, answered by the big modes ----------
	virtual double target_bias(const Unit &, const Unit &) const { return 1; }
	virtual double shoot_bias(const Unit &) const { return 0; } // points for or against shooting at this one
	virtual void mode_goals(Bot &, std::vector<Goal> &, int) {}
	virtual Point support_move(Bot &, double) { return { 0, 0 }; }
	virtual bool bot_ability(Bot &, int) { return false; }
	virtual bool bot_lob(const Unit &, const Skill &, Point &) { return false; }
	virtual bool zone_circle(int, double &, double &, double &) const { return false; }
	virtual bool object_shot(const Bot &, Point &) const { return false; } // something worth shooting at next to an enemy
	virtual bool uses_objects(const Bot &b) const { return b.skill.bank > 0; }

protected:
	std::vector<Point> spawns_[3];                     // blue, red, free for all
	std::vector<Intel> intel_[2];
	std::vector<char> lit_;                            // night maps: is this tile near a lamp or lava?
	int last_beep_ = 4, last_tick_ = 99, leader_ = -1, next_uid_ = 1;
	bool warned_ = false, first_blood_ = false;
	int kill_kind_ = 0;
	double adapt_ = 0.38, adapt_t_ = 14, chat_t_ = 0, vis_t_ = 0, star_t_ = 0, tap_shot_ = 0, tap_angle_ = 0;

	// Puts the lamps of a night map in the same places as the web version.
	virtual void compute_lights(const Json &map) {
		const std::string &map_id = map["id"].str;
		uint32_t h = 2166136261u;
		for (char ch : map_id + "lamps") h = (h ^ uint8_t(ch)) * 16777619u;
		Rng r;
		r.s = h;
		lamps.clear();
		auto far_from_all = [&](double x, double y, double d) { for (const Lamp &l : lamps) if (dist(l.x, l.y, x, y) < d) return false; return true; };
		for (int ty = 1; ty < world.h - 1; ty++) for (int tx = 1; tx < world.w - 1; tx++) {
			if (world.tile(tx, ty) != WALL) continue;
			int open = 0;
			for (const auto &d : { std::pair<int, int>(1, 0), std::pair<int, int>(-1, 0), std::pair<int, int>(0, 1), std::pair<int, int>(0, -1) }) { const uint8_t t = world.tile(tx + d.first, ty + d.second); if (t == FLOOR || t == BUSH) open++; }
			if (!open || r.next() > 0.35) continue;
			const double x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2 - WALL_HEIGHT;
			if (far_from_all(x, y, 6 * TILE)) lamps.push_back({ x, y, 240 });
		}
		for (int tx = 4; tx < world.w - 2; tx += 9) for (int ty : { 0, world.h - 1 }) {
			const double x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2 - WALL_HEIGHT;
			if (far_from_all(x, y, 4 * TILE)) lamps.push_back({ x, y, 230 });
		}
		light_tiles();
	}
	void light_tiles() {
		lit_.assign(world.tiles.size(), 0);
		for (int ty = 0; ty < world.h; ty++) for (int tx = 0; tx < world.w; tx++) {
			bool l = false;
			for (const Lamp &p : lamps) if (dist(tx * TILE + TILE / 2, ty * TILE + TILE / 2, p.x, p.y) < p.r * 0.75) { l = true; break; }
			for (int dy = -2; dy <= 2 && !l; dy++) for (int dx = -2; dx <= 2 && !l; dx++) l = world.tile(tx + dx, ty + dy) == LAVA;
			lit_[size_t(ty * world.w + tx)] = l;
		}
	}
	Unit make_unit(int cls, int team, int color, int skin) {
		Unit t;
		t.id = int(tanks.size()); t.cls_i = cls; t.def = &data.classes[size_t(cls)]; t.cls = t.def->move; t.half_w = t.def->half_w;
		t.team = team; t.color = color; t.skin = skin; t.hp = t.max_hp = t.def->hp; t.ability_max = t.def->ability_cd; t.reload = t.def->fire_cd;
		t.dash_speed = t.cls.speed * 3.3;
		return t;
	}
	std::vector<int> shuffled(int n) {
		std::vector<int> v;
		for (int i = 0; i < n; i++) v.push_back(i);
		for (int i = n - 1; i > 0; i--) std::swap(v[size_t(i)], v[size_t(rng.below(i + 1))]);
		return v;
	}
	void spawn_tanks() {
		const std::vector<int> names = shuffled(data.bot_names);
		std::vector<int> colors = shuffled(data.ffa_colors);
		player = -1;
		if (!cfg.attract) {
			Unit t = make_unit(cfg.player_class, team_mode() ? 0 : -1, team_mode() ? 0 : cfg.player_color, cfg.player_skin);
			t.player = true; t.name = -1; player = t.id;
			colors.erase(std::remove(colors.begin(), colors.end(), t.color), colors.end());
			tanks.push_back(t);
		}
		for (int i = 0; i < cfg.bots; i++) {
			int team = -1;
			if (team_mode()) { int n[2] = { 0, 0 }; for (const Unit &t : tanks) n[t.team]++; team = n[0] < n[1] ? 0 : 1; }
			const double r = rng.next();
			const int cls = r < 0.38 ? 1 : r < 0.69 ? 0 : 2;
			const int skin = rng.chance(0.55) ? 0 : 1 + rng.below(4);
			Unit t = make_unit(cls, team, team_mode() ? team : colors[size_t(i) % colors.size()], skin);
			t.bot = true; t.name = names[size_t(i) % names.size()];
			tanks.push_back(t);
		}
		for (auto &list : intel_) list.assign(tanks.size(), Intel());
		bots.resize(tanks.size());
		for (Unit &t : tanks) if (t.bot) { const Personality &p = data.personalities[size_t(rng.below(int(data.personalities.size())))]; bots[t.id].init(*this, t.id, skill_for(t), p); }
		for (Unit &t : tanks) spawn(t, true);
	}
	void spawn_best(Unit &t, bool first) {
		const std::vector<Point> &pts = team_mode() ? spawns_[t.team] : spawns_[2];
		Point best = pts[0];
		double bs = -1e9;
		for (const Point &p : pts) {
			double md = 3000; bool taken = false;
			for (const Unit &o : tanks) {
				if (o.id == t.id || !o.alive) continue;
				const double d = dist(p.x, p.y, o.x, o.y);
				if (d < 70) taken = true;
				if (t.enemy_of(o)) md = std::min(md, d);
			}
			const double s = md + rng.range(0, 260) - (taken ? 5000 : 0);
			if (s > bs) { bs = s; best = p; }
		}
		place(t, best.x, best.y, std::atan2(world.h * TILE / 2 - best.y, world.w * TILE / 2 - best.x), first);
	}
	// puts a tank on the field, fresh from the factory
	void place(Unit &t, double x, double y, double a, bool first) {
		t.x = x; t.y = y; t.vx = t.vy = 0; t.angle = t.turret = t.input.aim = a;
		t.hp = t.max_hp; t.alive = true; t.spawn_prot = 2.5; t.fire_t = 0.3; t.ability_t = std::min(t.ability_t, 1.5);
		t.p_speed = t.p_rapid = t.p_damage = t.p_cloak = t.shield = t.shield_t = t.weapon_t = 0; t.weapon = W_NONE;
		t.dash_t = t.slide_t = t.recoil = t.flash = t.reveal_t = 0; t.reverse = false; t.tele_lock = -1; t.hurt_log.clear(); t.last_damage_t = -99;
		t.slow_t = t.mark_t = t.lance_t = 0; t.heal_target = t.shield_by = -1; t.has_lob_aim = t.has_smoke_aim = false;
		t.input.fire = t.input.ability = false; t.in_bush = false;
		if (t.bot) bots[t.id].reset(*this);
		if (!first) emit(EV_SPAWN, t.x, t.y, 0, 0, 0, t.id);
	}

	// ---------- the person playing ----------
	double lead_angle(const Unit &p, const Unit &t) const {
		const double sp = p.weapon == W_RAILGUN ? 1e5 : p.def->bullet_speed;
		double ti = intercept_time(t.x - p.x, t.y - p.y, t.vx, t.vy, sp);
		if (ti < 0) ti = dist(p.x, p.y, t.x, t.y) / sp;
		return std::atan2(t.y + t.vy * ti * 0.85 - p.y, t.x + t.vx * ti * 0.85 - p.x);
	}
	double assisted(const Unit &p, double a, double cone) const {
		const Unit *best = nullptr;
		double bs = 1e9;
		for (const Unit &t : tanks) {
			if (!t.alive || !p.enemy_of(t) || !visible[t.id]) continue;
			const double d = dist(p.x, p.y, t.x, t.y);
			if (d > (p.def->reach > 0 ? p.def->reach : 780) || d < 1) continue;
			const double off = std::fabs(ang_diff(a, std::atan2(t.y - p.y, t.x - p.x)));
			if (off < cone + std::atan2(t.r() * 1.2, d) && off < bs) { bs = off; best = &t; }
		}
		return best ? ang_norm(a + ang_diff(a, lead_angle(p, *best)) * 0.7) : a;
	}
	void apply_player(double dt) {
		Unit &p = tanks[player];
		if (p.bot) return;
		Input &in = p.input;
		if (!p.alive || state == ENDED) { in.mx = in.my = 0; in.fire = in.ability = false; tap_shot_ = 0; input.tap = input.ability = false; return; }
		in.mx = input.mx; in.my = input.my; in.fire = false;
		if (input.aiming) { in.aim = input.assist && !input.mouse ? assisted(p, input.aim, input.cone) : input.aim; in.fire = input.fire; }
		if (input.tap) { // a quick tap: turn to the nearest enemy and fire once
			input.tap = false;
			const Unit *best = nullptr;
			double bd = p.def->reach > 0 ? p.def->reach : 820;
			for (const Unit &t : tanks) { const double d = dist(p.x, p.y, t.x, t.y); if (t.alive && p.enemy_of(t) && visible[t.id] && d < bd && world.los(p.x, p.y, t.x, t.y)) { bd = d; best = &t; } }
			tap_shot_ = p.def->turret_k < 1 ? 0.9 : 0.45;
			tap_angle_ = best ? lead_angle(p, *best) : p.turret;
		}
		if (tap_shot_ > 0) {
			tap_shot_ -= dt;
			if (!input.aiming) { in.aim = tap_angle_; if (std::fabs(ang_diff(p.turret, tap_angle_)) < 0.12) { in.fire = true; tap_shot_ = std::min(tap_shot_, 0.04); } }
		}
		if (input.ability) { in.ability = true; input.ability = false; }
	}

	// ---------- tanks ----------
	void update_tank(Unit &t, double dt) {
		t.fire_t -= dt; t.ability_t -= dt; t.spawn_prot -= dt; t.reveal_t -= dt; t.flash -= dt;
		t.recoil = std::max(0.0, t.recoil - dt * (t.recoil > 4 ? 60 : 26));
		t.heat = std::max(0.0, t.heat - dt * 0.42);
		for (double *p : { &t.p_speed, &t.p_rapid, &t.p_damage, &t.p_cloak }) if (*p > 0) *p -= dt;
		if (t.shield_t > 0 && (t.shield_t -= dt) <= 0) t.shield = 0;
		if (t.weapon != W_NONE && (t.weapon_t -= dt) <= 0) t.weapon = W_NONE;
		if (t.multi_t > 0 && (t.multi_t -= dt) <= 0) t.multi = 0;
		if (time - t.last_damage_t > t.regen_delay && t.hp < t.max_hp) t.hp = std::min(t.max_hp, t.hp + t.max_hp * t.regen * dt);
		if (t.slow_t > 0) t.slow_t -= dt;
		if (t.stun_t > 0) t.stun_t -= dt;
		if (t.contact_t > 0) t.contact_t -= dt;

		const uint8_t under = world.tiles[world.index_at(t.x, t.y)];
		t.in_bush = under == BUSH;
		t.frozen = state != PLAYING || t.stun_t > 0;
		t.speed_k = (t.p_speed > 0 ? 1.4 : 1) * t.bonus_k * (t.slow_t > 0 ? t.slow_k : 1) * t.road_k * t.mods.speed; t.turn_k = t.p_speed > 0 ? 1.2 : 1;
		t.turret_speed = (t.player && !t.bot ? (input.mouse ? 40 : 16) : bots[t.id].skill.turret) * t.def->turret_k;
		const double ox = t.x, oy = t.y;
		world.drive(t, dt);
		if (t.boosted) emit(EV_BOOST, t.x, t.y, world.boost_dir[world.index_at(ox, oy)], 0, 0, t.id);
		if (t.teleported) { emit(EV_TELEPORT, t.x, t.y, ox, oy, 0, t.id); if (t.bot) bots[t.id].on_teleport(); }
		if (under == LAVA && !t.frozen && !t.flying) {
			hurt(t, 24 * dt, -1, K_LAVA);
			if ((t.lava_sfx -= dt) <= 0) { t.lava_sfx = 0.4; emit(EV_SIZZLE, t.x, t.y, 0, 0, 0, t.id); }
		}
		if (!t.alive) return;
		if (!t.frozen) {
			if (t.input.fire && t.fire_t <= 0) fire(t);
			if (t.input.ability) { if (t.ability_t <= 0) use_ability(t); else if (t.player) emit(EV_DENIED, t.x, t.y); }
		}
		t.input.ability = false;
	}
	// the muzzle, pulled back when the barrel pokes into a wall
	Point safe_muzzle(const Unit &t) const {
		Point m = muzzle(t);
		const Hit h = world.raycast(t.x, t.y, m.x, m.y);
		if (h.hit) { const double k = std::max(0.0, h.t - 0.04); m = { t.x + (m.x - t.x) * k, t.y + (m.y - t.y) * k }; }
		return m;
	}
	void fire(Unit &t) {
		if (special_fire(t)) return;
		double cd = t.def->fire_cd;
		if (t.weapon == W_RAILGUN) cd = std::max(0.95, cd * 1.6); else if (t.weapon == W_HOMING) cd *= 1.15;
		if (t.p_rapid > 0) cd *= 0.5;
		cd *= t.mods.cd;
		t.fire_t = t.reload = cd; t.spawn_prot = 0; t.reveal_t = 1.2;
		const double k = (t.p_damage > 0 ? 1.75 : 1) * t.mods.dmg, a = t.turret;
		const Point m = safe_muzzle(t);
		t.recoil = t.def->recoil; t.heat = std::min(1.0, t.heat + t.def->fire_cd * 0.5);
		t.vx -= std::cos(a) * t.def->kick; t.vy -= std::sin(a) * t.def->kick;
		t.stats.shots++;
		emit(EV_SHOT, m.x, m.y, a, t.weapon, 0, t.id);
		if (t.weapon == W_RAILGUN) fire_rail(t, m.x, m.y, a, 62 * k);
		else if (t.mods.twin > 0) for (int i = t.weapon == W_TRIPLE ? -1 : 0; i <= (t.weapon == W_TRIPLE ? 1 : 0); i++) for (int o : { -6, 6 })
			shoot(t, m.x - std::sin(a) * o, m.y + std::cos(a) * o, a + i * 0.2, t.def->dmg * k * (t.weapon == W_TRIPLE ? 0.8 : 1) * (0.56 + t.mods.twin * 0.1));
		else if (t.weapon == W_TRIPLE) for (int i = -1; i <= 1; i++) shoot(t, m.x, m.y, a + i * 0.2, t.def->dmg * k * 0.8);
		else {
			double side = 0;
			if (t.def->guns > 0) side = (t.gun_i ^= 1) ? t.def->guns : -t.def->guns; // the gun turret has two barrels that take turns
			shoot(t, m.x - std::sin(a) * side, m.y + std::cos(a) * side, a, t.def->dmg * k);
		}
		shot_heard(t);
	}
	virtual void use_ability(Unit &t) {
		t.ability_t = t.ability_max = t.def->ability_cd * t.mods.abil;
		ability_used(t);
		perform(t, t.def->ability);
	}
	void perform(Unit &t, int what) {
		if (what == A_DASH) {
			t.dash_dir = std::hypot(t.input.mx, t.input.my) > 0.2 ? std::atan2(t.input.my, t.input.mx) : t.angle;
			t.dash_t = 0.28;
			emit(EV_DASH, t.x, t.y, t.dash_dir, 0, 0, t.id);
		} else if (what == A_BARRAGE) {
			t.spawn_prot = 0; t.reveal_t = 1.2;
			const double k = (t.p_damage > 0 ? 1.75 : 1) * t.mods.dmg, a = t.turret;
			const Point m = safe_muzzle(t);
			for (int i = -2; i <= 2; i++) shoot(t, m.x, m.y, a + i * 0.15, t.def->dmg * 0.8 * k);
			t.stats.shots += 5; t.recoil = 8; t.vx -= std::cos(a) * 60; t.vy -= std::sin(a) * 60;
			emit(EV_BARRAGE, m.x, m.y, a, 0, 0, t.id);
			shot_heard(t);
		} else if (what == A_MINE) add_mine(t, t.x - std::cos(t.angle) * (t.r() + 10), t.y - std::sin(t.angle) * (t.r() + 10));
		else role_ability(t);
	}
	void shot_heard(const Unit &s) { for (Unit &t : tanks) if (t.bot && t.alive && t.id != s.id && t.enemy_of(s) && dist2(t.x, t.y, s.x, s.y) < 750 * 750) bots[t.id].hear(*this, s); }

	void collide_tanks() {
		for (size_t i = 0; i < tanks.size(); i++) {
			Unit &a = tanks[i];
			if (!a.alive || a.ghost || a.flying) continue;
			for (size_t j = i + 1; j < tanks.size(); j++) {
				Unit &b = tanks[j];
				if (!b.alive || b.ghost || b.flying) continue;
				const double dx = b.x - a.x, dy = b.y - a.y, rr = a.r() + b.r(), d2 = dx * dx + dy * dy;
				if (d2 >= rr * rr || d2 < 1e-6) continue;
				const double d = std::sqrt(d2), pen = rr - d, nx = dx / d, ny = dy / d, sum = a.def->mass + b.def->mass, ta = b.def->mass / sum, tb = a.def->mass / sum;
				a.x -= nx * pen * ta; a.y -= ny * pen * ta; b.x += nx * pen * tb; b.y += ny * pen * tb;
				const double rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
				on_touch(a, b);
				if (rv < 0) { const double imp = -rv * 0.6; a.vx -= nx * imp * ta; a.vy -= ny * imp * ta; b.vx += nx * imp * tb; b.vy += ny * imp * tb; }
			}
		}
		for (Unit &t : tanks) if (t.alive && !t.ghost && !t.flying) world.collide(t, t.r());
	}

	// ---------- shells ----------
	void shoot(const Unit &t, double x, double y, double a, double dmg) {
		const bool homing = t.weapon == W_HOMING;
		const double sp = t.def->bullet_speed * t.mods.bs * (homing ? 0.62 : 1);
		Bullet b{ t.id, x, y, std::cos(a) * sp, std::sin(a) * sp, dmg, t.def->bullet_r, homing ? 2.3 : t.def->bullet_life, t.def->splash };
		b.homing = homing; b.bounces = t.weapon == W_RICOCHET ? 3 : 0;
		b.color = homing ? 1 : b.bounces ? 2 : t.p_damage > 0 ? 3 : t.def->machine && t.team == 1 ? 5 : 0;
		b.pierce = t.mods.pierce;
		bullets.push_back(b);
	}
	int homing_target(const Bullet &b) const {
		int best = -1; double bs = 1e9;
		const double ba = std::atan2(b.vy, b.vx);
		for (const Unit &t : tanks) {
			if (!t.alive || t.ghost || t.decor || !tanks[b.owner].enemy_of(t) || t.cloaked()) continue;
			const double d = dist(b.x, b.y, t.x, t.y), da = std::fabs(ang_diff(ba, std::atan2(t.y - b.y, t.x - b.x)));
			if (d > 680 || da > 1.4 || d + da * 200 >= bs || !world.los(b.x, b.y, t.x, t.y)) continue;
			bs = d + da * 200; best = t.id;
		}
		return best;
	}
	void update_bullets(double step) {
		bullets.erase(std::remove_if(bullets.begin(), bullets.end(), [](const Bullet &b) { return !b.alive; }), bullets.end());
		for (size_t i = 0; i < bullets.size(); i++) {
			Bullet &b = bullets[i];
			const Unit &own = tanks[b.owner];
			const double dt = step * pace(own);
			b.life -= dt; b.age += dt;
			if (b.life <= 0) { b.alive = false; emit(EV_FADE, b.x, b.y); if (b.splash > 0) splash(b, b.x, b.y, -1); continue; }
			if (b.homing) {
				if ((b.retarget -= dt) <= 0) { b.target = homing_target(b); b.retarget = 0.2; }
				const double sp = std::min(660.0, std::hypot(b.vx, b.vy) + 520 * dt);
				double a = std::atan2(b.vy, b.vx);
				if (b.target >= 0 && tanks[b.target].alive && b.age > 0.1) a = rotate_toward(a, std::atan2(tanks[b.target].y - b.y, tanks[b.target].x - b.x), 3.6 * dt);
				b.vx = std::cos(a) * sp; b.vy = std::sin(a) * sp;
			}
			double nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
			for (int iter = 0; iter < 3 && b.alive; iter++) {
				const double dx = nx - b.x, dy = ny - b.y;
				double hit_t = 1; int hit_tank = -1, hit_mine = -1;
				const Hit wall = world.raycast(b.x, b.y, nx, ny);
				if (wall.hit) hit_t = wall.t;
				for (const Unit &t : tanks) {
					if (!t.alive || t.ghost || t.id == b.owner || b.hit[size_t(t.id)] || !own.enemy_of(t)) continue;
					const double at = seg_circle_t(b.x, b.y, dx, dy, t.x, t.y, t.r() + b.r);
					if (at >= 0 && at < hit_t) { hit_t = at; hit_tank = t.id; }
				}
				for (size_t k = 0; k < mines.size(); k++) {
					const Mine &m = mines[k];
					if (!m.alive || m.owner == b.owner || !own.enemy_of(tanks[m.owner])) continue;
					const double at = seg_circle_t(b.x, b.y, dx, dy, m.x, m.y, 10 + b.r);
					if (at >= 0 && at < hit_t) { hit_t = at; hit_mine = int(k); hit_tank = -1; }
				}
				const double hx = b.x + dx * hit_t, hy = b.y + dy * hit_t;
				if (hit_tank >= 0) {
					shell_hits_tank(b, tanks[hit_tank], hx, hy);
					if (!b.alive) break;
					b.x = hx; b.y = hy; // a tungsten core flies on
					continue;
				}
				if (hit_mine >= 0) { b.alive = false; detonate(mines[size_t(hit_mine)]); break; }
				if (!wall.hit) { b.x = nx; b.y = ny; break; }
				if (b.bounces > 0 && (wall.prop < 0 || world.props[wall.prop].type == TREE)) {
					b.bounces--;
					const double dot = b.vx * wall.nx + b.vy * wall.ny;
					if (wall.nx == 0 && wall.ny == 0) { b.vx = -b.vx; b.vy = -b.vy; } else { b.vx -= 2 * dot * wall.nx; b.vy -= 2 * dot * wall.ny; }
					b.x = hx + wall.nx * 1.5; b.y = hy + wall.ny * 1.5;
					nx = b.x + b.vx * dt * (1 - hit_t); ny = b.y + b.vy * dt * (1 - hit_t);
					b.rolled.reset();
					emit(EV_BOUNCE, b.x, b.y, wall.nx, wall.ny);
					continue;
				}
				b.alive = false;
				if (wall.prop >= 0) { damage_prop(wall.prop, b.dmg, b.owner); emit(EV_PROP_HIT, hx, hy, wall.nx, wall.ny, 0, wall.prop); }
				else { emit(EV_WALL_HIT, hx, hy, wall.nx, wall.ny); if (wall.tile == BRICK || wall.tile == GLASS) hit_brick(wall.tx, wall.ty, own.mods.drill ? 1e4 : b.dmg); else if (wall.tile == OBJECT) hit_object(wall.tx, wall.ty, b.dmg, b.owner); }
				if (b.splash > 0) splash(b, hx, hy, -1);
			}
		}
		// shells can shoot each other down
		for (size_t i = 0; i < bullets.size(); i++) for (size_t j = i + 1; bullets[i].alive && j < bullets.size(); j++) {
			Bullet &a = bullets[i], &b = bullets[j];
			const double rr = a.r + b.r + 3;
			if (!b.alive || dist2(a.x, a.y, b.x, b.y) >= rr * rr || a.owner == b.owner || !tanks[a.owner].enemy_of(tanks[b.owner])) continue;
			a.alive = b.alive = false;
			emit(EV_CLASH, (a.x + b.x) / 2, (a.y + b.y) / 2);
		}
	}
	void hurt_event(const Unit &t, double dealt, int src, double from_x, double from_y, int kind) {
		if (dealt <= 0) return;
		const double sx = src >= 0 ? tanks[src].x : from_x, sy = src >= 0 ? tanks[src].y : from_y;
		emit(EV_HURT, t.x, t.y, std::atan2(sy - t.y, sx - t.x), dealt, kind, t.id, src);
	}
	void shell_hits_tank(Bullet &b, Unit &t, double x, double y) {
		if (b.pierce > 0) { b.pierce--; b.hit.set(size_t(t.id)); } else b.alive = false;
		const int kind = b.frag ? K_FRAG : b.homing ? K_MISSILE : K_SHELL;
		const double dealt = hurt(t, b.dmg, b.owner, kind), v = std::hypot(b.vx, b.vy), sp = v > 0 ? v : 1;
		tanks[b.owner].stats.hits++;
		t.vx += b.vx / sp * 70 / t.def->mass; t.vy += b.vy / sp * 70 / t.def->mass;
		emit(EV_HIT, x, y, std::atan2(-b.vy, -b.vx), b.color, 0, t.id);
		if (b.splash > 0) splash(b, x, y, t.id);
		hurt_event(t, dealt, b.owner, b.x, b.y, kind);
		after_hit(&b, t, b.owner, dealt);
	}
	void splash(const Bullet &b, double x, double y, int except) {
		emit(EV_SPLASH, x, y, b.splash);
		if (b.splash >= 40) heavy_hit(x, y, b.dmg, b.owner);
		for (Unit &t : tanks) {
			if (!t.alive || t.ghost || t.id == except || !tanks[b.owner].enemy_of(t)) continue;
			const double d = dist(x, y, t.x, t.y);
			if (d > b.splash + t.r()) continue;
			hurt_event(t, hurt(t, b.dmg * 0.4 * (1 - std::max(0.0, d - t.r()) / b.splash), b.owner, K_SHELL), b.owner, x, y, K_SHELL);
		}
	}
	void fire_rail(Unit &own, double x, double y, double a, double dmg, bool lance = false) {
		const double ex = x + std::cos(a) * 1400, ey = y + std::sin(a) * 1400;
		const Hit hit = world.raycast(x, y, ex, ey);
		const double hx = hit.hit ? x + (ex - x) * hit.t : ex, hy = hit.hit ? y + (ey - y) * hit.t : ey;
		bool any = false;
		for (Unit &t : tanks) {
			if (!t.alive || t.ghost || !own.enemy_of(t) || point_seg_dist2(t.x, t.y, x, y, hx, hy) >= (t.r() + 6) * (t.r() + 6)) continue;
			const double dealt = hurt(t, dmg, own.id, K_RAIL);
			emit(EV_HIT, t.x, t.y, a + PI, 4, 0, t.id);
			t.vx += std::cos(a) * 120 / t.def->mass; t.vy += std::sin(a) * 120 / t.def->mass;
			hurt_event(t, dealt, own.id, x, y, K_RAIL);
			after_hit(nullptr, t, own.id, dealt);
			any = true;
		}
		for (Mine &m : mines) if (m.alive && m.owner != own.id && own.enemy_of(tanks[m.owner]) && point_seg_dist2(m.x, m.y, x, y, hx, hy) < 200) detonate(m);
		if (any) own.stats.hits++;
		if (hit.hit) {
			if (hit.prop >= 0) damage_prop(hit.prop, dmg, own.id);
			else { emit(EV_WALL_HIT, hx, hy, hit.nx, hit.ny); if (hit.tile == BRICK || hit.tile == GLASS) hit_brick(hit.tx, hit.ty, dmg); else if (hit.tile == OBJECT) hit_object(hit.tx, hit.ty, dmg, own.id); }
		}
		emit(EV_RAIL, x, y, hx, hy, lance ? 1 : own.def->machine ? 2 : 0, own.id);
	}

	// ---------- mines, bricks, crates, barrels ----------
	void add_mine(const Unit &t, double x, double y) {
		int n = 0; Mine *oldest = nullptr;
		for (Mine &m : mines) if (m.alive && m.owner == t.id) { n++; if (!oldest) oldest = &m; }
		if (n >= 3) oldest->alive = false;
		mines.push_back({ t.id, x, y });
		emit(EV_MINE_DROP, x, y, 0, 0, 0, t.id);
	}
	void update_mines(double dt) {
		mines.erase(std::remove_if(mines.begin(), mines.end(), [](const Mine &m) { return !m.alive; }), mines.end());
		for (Mine &m : mines) {
			if (!m.alive) continue;
			m.t += dt; m.arm -= dt;
			if (m.arm > 0) continue;
			if (!m.beeped) { m.beeped = true; emit(EV_MINE_ARMED, m.x, m.y); }
			for (const Unit &t : tanks) {
				if (!t.alive || t.ghost || t.flying || !tanks[m.owner].enemy_of(t)) continue;
				const double d = dist(m.x, m.y, t.x, t.y);
				if (d < 150) m.spotted = true;
				if (d < 30 + t.r()) { detonate(m); break; }
			}
		}
	}
	void detonate(Mine &m) { if (!m.alive) return; m.alive = false; explode(m.x, m.y, 95, 58, m.owner, K_MINE); }
	void hit_brick(int tx, int ty, double dmg) {
		const double x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
		if (world.tile(tx, ty) == GLASS) { if (world.damage_brick(tx, ty, dmg)) emit(EV_GLASS, x, y, 1, ty * world.w + tx); return; }
		if (world.damage_brick(tx, ty, dmg)) emit(EV_BRICK, x, y, tx, ty);
		else emit(EV_BRICK_HURT, x, y, tx, ty, world.brick_hp[size_t(ty * world.w + tx)] / world.full_brick_hp);
	}
	void damage_prop(int i, double dmg, int by) {
		Prop &p = world.props[size_t(i)];
		if (!p.alive || p.type == TREE) return;
		if (by >= 0) p.last_hit_by = by;
		if (p.type == BARREL) { if (p.fuse <= 0) p.fuse = 0.06; return; }
		if ((p.hp -= dmg) > 0) { emit(EV_PROP_HURT, p.x, p.y, p.hp / World::prop_hp(p.type), 0, 0, i); return; }
		world.set_prop_alive(i, false);
		p.respawn_t = 40;
		emit(EV_PROP_GONE, p.x, p.y, p.type, 0, 0, i);
		crate_loot(p);
	}
	virtual bool keep_free(double, double) const { return false; } // something lies here that a crate must not grow back over
	void update_props(double dt) {
		for (size_t i = 0; i < world.props.size(); i++) {
			Prop &p = world.props[i];
			if (p.type == TREE) continue;
			if (p.alive) {
				if (p.fuse <= 0 || (p.fuse -= dt) > 0) continue;
				p.fuse = 0; p.respawn_t = 35;
				world.set_prop_alive(int(i), false);
				emit(EV_PROP_GONE, p.x, p.y, p.type, 0, 0, int(i));
				explode(p.x, p.y, 128, 56, p.last_hit_by, K_BARREL);
			} else if ((p.respawn_t -= dt) <= 0) {
				bool blocked = keep_free(p.x, p.y);
				for (const Unit &t : tanks) if (t.alive && dist(t.x, t.y, p.x, p.y) < t.r() + 40) { blocked = true; break; }
				if (blocked) { p.respawn_t = 2; continue; }
				p.hp = World::prop_hp(p.type); p.fuse = 0; p.last_hit_by = -1;
				world.set_prop_alive(int(i), true);
				emit(EV_PROP_BACK, p.x, p.y, 0, 0, 0, int(i));
			}
		}
	}

	// ---------- items ----------
	int roll_power(int except) {
		double sum = 0;
		for (int p = 0; p < P_COUNT; p++) if (p != except) sum += data.power_weight[p];
		double r = rng.next() * sum;
		for (int p = 0; p < P_COUNT; p++) if (p != except && (r -= data.power_weight[p]) <= 0) return p;
		return P_REPAIR;
	}
	// a Howitzer has no use for most weapons, and a gun turret for nothing
	bool can_pick_up(const Unit &t, int type) const { return t.turret_of < 0 && !(t.def->lob_r > 0 && power_weapon(type) != W_NONE && type != P_TRIPLE); }
	void update_items(double dt) {
		for (size_t i = 0; i < spots.size(); i++) {
			Spot &s = spots[i];
			if (s.item >= 0 || (s.timer -= dt) > 0) continue;
			s.last = roll_power(s.last); s.item = next_uid_++;
			items.push_back({ s.item, s.last, s.x, s.y, int(i), 0, FOREVER });
			emit(EV_ITEM, s.x, s.y, s.last);
		}
		for (Item &it : items) {
			it.t += dt;
			if (it.life < FOREVER && (it.life -= dt) <= 0) { it.active = false; continue; }
			for (Unit &t : tanks) {
				if (!t.alive || dist2(t.x, t.y, it.x, it.y) >= (t.r() + 18) * (t.r() + 18) || !can_pick_up(t, it.type) || !may_collect(t)) continue;
				collect(t, it.type);
				it.active = false;
				if (it.spot >= 0) { spots[size_t(it.spot)].timer = rng.range(15, 22); spots[size_t(it.spot)].item = -1; }
				break;
			}
		}
		items.erase(std::remove_if(items.begin(), items.end(), [](const Item &i) { return !i.active; }), items.end());
	}
	void update_scraps(double dt) {
		for (Scrap &s : scraps) {
			s.life -= dt; s.t += dt;
			if (s.t <= 0.4) continue;
			for (Unit &t : tanks) if (t.alive && t.turret_of < 0 && t.hp < t.max_hp && dist2(t.x, t.y, s.x, s.y) < (t.r() + 16) * (t.r() + 16)) { t.hp = std::min(t.max_hp, t.hp + 22); emit(EV_SCRAP, s.x, s.y, 0, 0, 0, t.id); s.life = 0; break; }
		}
		scraps.erase(std::remove_if(scraps.begin(), scraps.end(), [](const Scrap &s) { return s.life <= 0; }), scraps.end());
	}

	// ---------- kills and winning ----------
	void killed(Unit &v, int killer, int kind) {
		kill_kind_ = kind;
		if (before_kill(v, killer)) return;
		v.alive = false; v.respawn_t = cfg.attract ? 2.5 : 3.2; v.killed_by = killer;
		const int prev_streak = v.stats.streak;
		v.stats.deaths++; v.stats.streak = 0;
		if (v.bot) bots[v.id].target = -1;
		const double sx = v.x + rng.range(-8, 8), sy = v.y + rng.range(-8, 8);
		scraps.push_back({ next_uid_++, sx, sy });
		bool helped = false;
		if (killer >= 0) {
			Unit &k = tanks[killer];
			k.stats.kills++; k.stats.streak++; k.stats.best = std::max(k.stats.best, k.stats.streak); k.stats.score += 100;
			score_kill(v, killer);
			k.multi = k.multi_t > 0 ? k.multi + 1 : 1; k.multi_t = 3.5;
			std::bitset<MAX_TANKS> done;
			for (const HurtLog &e : v.hurt_log) {
				if (e.by == killer || time - e.t >= 8 || done[size_t(e.by)] || !tanks[e.by].enemy_of(v)) continue;
				done.set(size_t(e.by)); tanks[e.by].stats.assists++; tanks[e.by].stats.score += 50;
				if (e.by == player) helped = true;
			}
			const bool revenge = k.last_killer == v.id;
			if (revenge) k.last_killer = -1;
			v.last_killer = killer;
			if (!first_blood_) { first_blood_ = true; if (!cfg.attract) emit(EV_NEWS, 0, 0, N_FIRST_BLOOD, 0, 0, killer); }
			if (k.player) {
				const int st = k.stats.streak;
				if (k.multi >= 2) emit(EV_NEWS, 0, 0, N_MULTI, std::min(5, k.multi), 0, v.id);
				else if (st == 3 || st == 5 || st == 7 || st == 10 || st == 15) emit(EV_NEWS, 0, 0, N_STREAK, st, 0, v.id);
				else if (revenge) emit(EV_NEWS, 0, 0, N_REVENGE, 0, 0, v.id);
				else if (prev_streak >= 3) emit(EV_NEWS, 0, 0, N_SHUTDOWN, 0, 0, v.id);
				else emit(EV_NEWS, 0, 0, N_DESTROYED, 0, 0, v.id);
			} else if (!cfg.attract && cfg.mode != FRONT && k.stats.streak == 5) emit(EV_NEWS, 0, 0, N_DOMINATING, 0, 0, killer);
			if (k.bot && rng.chance(0.32)) {
				if (revenge) say(k, L_REVENGE, rng.below(data.lines_revenge));
				else if (k.stats.streak >= 3 && rng.chance(0.5)) say(k, L_STREAK, rng.below(data.lines_streak));
				else say(k, L_KILL, rng.below(data.lines_kill));
			}
		} else { if (kind != K_EVENT) { v.stats.suicides++; v.stats.score -= 50; } score_kill(v, -1); }
		emit(EV_KILL, v.x, v.y, kind, killer >= 0 ? tanks[killer].weapon : 0, helped ? 1 : 0, v.id, killer);
		after_kill(v);
		check_lead();
		check_win();
	}
	void check_lead() {
		if (cfg.mode != FFA || player < 0) return;
		const std::vector<int> st = standings();
		const int now = st.size() < 2 || frags(tanks[st[0]]) > frags(tanks[st[1]]) ? st[0] : -1;
		if (now == leader_) return;
		if (now == player) emit(EV_NEWS, 0, 0, N_LEAD); else if (leader_ == player) emit(EV_NEWS, 0, 0, N_LOST_LEAD);
		leader_ = now;
	}
	void check_kills() {
		if (state == ENDED) return;
		bool done = score[0] >= cfg.score_limit || score[1] >= cfg.score_limit;
		if (cfg.mode == FFA) for (const Unit &t : tanks) done = done || frags(t) >= cfg.score_limit;
		if (!done) return;
		if (cfg.attract) { score[0] = score[1] = 0; for (Unit &t : tanks) t.stats = Stats(); }
		else end_match(false);
	}

	// ---------- once in a while ----------
	virtual void update_visibility() {
		std::fill(visible.begin(), visible.end(), char(0));
		if (player < 0 || !tanks[player].alive) return;
		const Unit &p = tanks[player];
		for (const Unit &o : tanks) {
			if (!o.alive || o.ghost || o.decor || !p.enemy_of(o)) continue;
			const double d = dist(p.x, p.y, o.x, o.y);
			if (d < 1150 * sight && can_see(p, o, d) && world.los(p.x, p.y, o.x, o.y)) { visible[o.id] = 1; if (team_mode()) radio(p.team, o); }
		}
	}
	void update_adaptive(double dt) {
		if (cfg.difficulty != 4 || player < 0 || state != PLAYING || (adapt_t_ -= dt) > 0) return;
		adapt_t_ = 12;
		double sum = 0; int n = 0;
		for (const Unit &t : tanks) if (t.bot && t.enemy_of(tanks[player])) { sum += t.stats.kills - t.stats.deaths * 0.9; n++; }
		const double delta = tanks[player].stats.kills - tanks[player].stats.deaths * 0.9 - sum / std::max(1, n);
		adapt_ = clampd(adapt_ + (delta > 1.5 ? 0.07 : delta < -1.5 ? -0.07 : 0), 0.08, 1);
		for (const Unit &t : tanks) if (t.bot) bots[t.id].skill = skill_for(t);
	}
	void update_star(double dt) {
		star_t_ -= dt;
		if (star >= 0 && tanks[star].alive && star_t_ > 0) return;
		std::vector<int> alive, busy;
		for (const Unit &t : tanks) if (t.alive && t.turret_of < 0) { alive.push_back(t.id); if (t.bot && bots[t.id].attacking) busy.push_back(t.id); }
		const std::vector<int> &from = busy.empty() ? alive : busy;
		star = from.empty() ? -1 : from[size_t(rng.below(int(from.size())))];
		star_t_ = rng.range(6, 10);
	}
};
} // namespace tt
#include "bots.hpp"
