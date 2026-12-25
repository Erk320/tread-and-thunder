// Survival: waves of machines, modules, gear, landmarks and the workshop.
// Ported from web-version/src/08b_survival.js; keep the numbers of the first twelve machines identical to that file.
// The minds of the machines are in machines.hpp, the random events of a run in run_events.hpp. Plain C++, no Godot.
#pragma once
#include "battle.hpp"
#include "flow.hpp"

namespace tt {
enum Phase { PH_REST, PH_WAVE };
enum DialogType { DLG_NONE, DLG_DRAFT, DLG_SHOP, DLG_EVAC, DLG_ABILITY };
enum DraftTitle { DT_WAVE, DT_WORKSHOP, DT_BOMBER, DT_VAULT, DT_VAULT_2, DT_CARGO };
enum Act { ACT_CHOOSE, ACT_REROLL, ACT_SKIP, ACT_BUY, ACT_CLOSE, ACT_EVACUATE, ACT_SHOP, ACT_SLOT, ACT_WAVE, ACT_ROD, ACT_LEAVE, ACT_LEARN };
enum Poi { POI_MAST, POI_POWER, POI_BATTERY, POI_REPAIR, POI_BOMBER, POI_VAULT, POI_COUNT };
inline const char *const POI_IDS[POI_COUNT] = { "mast", "power", "battery", "repair", "bomber", "vault" };
enum StrikeLook { SL_ROCKET, SL_BOMB, SL_HOWITZER, SL_BLAST, SL_LIGHTNING, SL_ROD, SL_KITE };
enum CacheKind { CA_NORMAL, CA_SUPPLY, CA_PRIZE, CA_HIDDEN };
enum Elite { EL_NONE, EL_SWIFT, EL_ARMORED, EL_VOLATILE };
enum GroupWhen { WHEN_ANY, WHEN_GOING, WHEN_WRECK };
enum Stage { ST_NONE, ST_ALARM, ST_GOING, ST_AFTER };

struct Dialog {
	int type = DLG_NONE, title = 0, rarity = 0, rerolled = 0; double delay = 0;
	bool back = false, wagon = false;        // back = open the workshop again afterwards; wagon = the train's shop at half price
	std::vector<int> choices;
};
struct Impact { double x, y, r, dmg, t, max; int src, look; double fx, fy; };   // fx, fy = where it came from
struct Metal { double x, y, vx, vy, life = 40, t = 0; int n = 1; bool pull = false; };
struct Landmark { int id = 0; double x = 0, y = 0, prog = 0, need = 3.2, gx = 0, gy = 0; bool on = false, found = false; };
struct Cache { double x, y; int kind = CA_NORMAL, which = 0; bool on = false; double back = 0, fall = 0; };
struct Cell { double x, y; bool taken = false; };
struct Slot { int type = -1, n = 0; };
struct Gate { double x = 0, y = 0; bool closed = false; };
struct Group { std::vector<int> ids; bool boss = false; int when = WHEN_ANY; bool revenge = false; };
struct Warning { double x, y, t, max; Group g; int gate; };
struct Arc { std::vector<Pt> pts; double t; };
struct Fire { double x, y, r, seed; int until; double life = 1e9; };             // burns until this wave is over, or for so many seconds
struct Plate { int owner; double x, y, vx, vy, t = 0; bool landed = false; };
struct Pool { double x, y, rx, ry; };
struct Kit { int a = A_NONE; double t = 0, max = 1; int level = 1; };           // one ability the player carries
struct Well { double x, y, t, max, r, k; };                                     // a gravity well; k = damage when it bursts
struct BossPick { int m; bool revenge; };
constexpr int UPGRADE = 100;                                                    // a card that improves an ability you have: UPGRADE + Ability

// what one machine is thinking
struct Mind {
	int tg = -1, ph = 0, burst = 0, shots = 0, seq = 0, n_links = 0, links[6] = {}, plate = -1;
	double look_t = 0, cd = 1, ph_t = 0, side = 1, side_t = 1, sh_t = 0, move = 0, un = 0, ua = 0, sc = 0.6, lx = 0, ly = 0, aim = 0, spin = 0, near_d = -1, far_t = 0, ux = 1, uy = 0, life = 0, hit_t = 0;
	bool post2 = false;                         // campaign: has to be destroyed in this step
	double sleep = 0;                           // campaign: stays where it is until somebody comes this near
	double laser = -1, fan = 0, tell = -1, tell_len = 0, defl = 0;              // for drawing: 0 to 1 while it gets ready
	bool los = false, lock = false, marked = false, post = false;
	double hx = 0, hy = 0, open = 0;            // where a machine that cannot move stands; seconds until the armor closes again
	int stage = 0, combo = 0, jump = -1;
	bool shut = false;                          // the armor of a puzzle boss is closed
};
struct Plan { int which, wave; };
struct RunResult { bool done = false, evac = false; int wave = 0, cleared = 0, kills = 0, scrap = 0, cores = 0, bosses = 0, found = 0, killer = -1, events_seen = 0; };

struct RunConfig {
	int armory[AR_COUNT] = {};
	int deck = (1 << RE_COUNT) - 1;          // run events that can still be drawn; the menu remembers this between runs
	int event = -1;                          // -1 = draw, -2 = none, otherwise this one
	int event_wave = 0;                      // tests: when it comes, 0 = the first wave it is made for
	int practice = -1;                       // boss practice: 0 to 4, or 5 to 9 for its return
};

class Survival : public Battle {
public:
	static constexpr int DRONES = 1, SENTRIES = 3, MACHINES = 11, POOL = MACHINES + 64, CAP = 26, KITS = 3;
	RunConfig run;
	std::vector<Mind> minds;                 // same index as tanks
	std::vector<int> mobs;                   // living machines of the wave, renewed every step
	int phase = PH_REST, wave = 0, wave_name = 0, total = 0, scrap = 0, scrap_earned = 0, cores = 0, kills = 0, combo = 0, bosses_down = 0, lives = 0, rerolls = 0, bought = 0, cells_held = 0, near_poi = -1;
	double rest_t = 32, rest_max = 32, wave_t = 0, intensity = 0, darkness = 0.18, barrier = 0, barrier_max = 0, magnet = 95, scrap_pop = 0, combo_t = 0;
	int levels[MO_COUNT] = {}, slot_max = 3;
	bool syn[SY_COUNT] = {}, proto[PR_COUNT] = {}, rod_ready = false, wagon_shop = false;
	uint32_t wagon_sold = 0;
	std::vector<Slot> slots;
	Dialog dialog;
	std::vector<Dialog> dialogs;
	std::vector<Group> queue;
	std::vector<Warning> warnings;
	std::vector<Impact> strikes;
	std::vector<Metal> metals;
	std::vector<Landmark> pois;
	std::vector<Cache> caches;
	std::vector<Cell> cells;
	std::vector<Gate> gates;
	std::vector<Arc> arcs;
	std::vector<Fire> fires;
	std::vector<Plate> plates;
	struct PlaneFly { double x, y, a, t, v; };
	std::vector<PlaneFly> planes;
	std::vector<uint8_t> explored; int explored_ver = 0;
	Point depot{}, depot_yard{};
	double gun_aim = -2.3, gun_recoil = 0;
	RunResult result;
	// abilities
	Kit kit[KITS];
	int kits = 1;
	std::vector<Well> wells;
	std::vector<Smoke> screens;              // smoke of the player: hides, but does not blind
	double beam_t = 0, beam_len = 0, brake_t = 0, iron_t = 0, heal_t = 0;
	int seen_machines = 0;                   // one bit per machine met in this run
	// run events
	std::vector<Plan> plan;
	int ev = -1, ev_stage = ST_NONE, ev_spot = 0, ev_wave = 0, ev_seen = 0; // which event is on, how far it is, which of its places
	double ev_t = 0;                         // seconds left of the alarm, or since it started
	double rain = 0, fog = 0, flood = 0, wind = 0, quake = 0, tx = 0, ty = 0, tdir = 0, bolt_t = 0, train_x = 0, train_v = 0, lever = 0, bigger = 0;
	bool train_stopped = false, train_gone = false;
	int engine = -1, wagons[3] = { -1, -1, -1 };
	std::vector<Pool> pools;
	std::vector<Pt> ev_line;                 // the marked line on the ground
	std::vector<int> cars;                   // tiles where the wagons came to rest: x of the left tile, 1000 added for the engine
	int roofs_open = 0, bridge_x0 = -1, bridge_x1 = -1, track_row = 16;
	double track_from = 0, track_to = 0, track_y = 0;

	explicit Survival(const Data &d) : Battle(d), S(d.surv), flow_(false), flow_big_(true) {}

	// ---------- setup ----------
	std::string start(const Config &c, const Json &map) override {
		Config q = c;
		valley = !mission() && map["gates"].size() > 0 && map["pois"].size() == POI_COUNT;
		q.mode = SURVIVAL; q.time_limit = 0; q.score_limit = 1 << 30; q.attract = false; q.night = by_night();
		if (!valley && !mission()) return "this map has no gates and landmarks";
		map_ = &map;
		const std::string wrong = Battle::start(q, map);
		map_ = nullptr;
		if (!wrong.empty()) return wrong;
		state = PLAYING; countdown = 0; time_left = 1e9; warned_ = first_blood_ = true;
		return "";
	}
	void update(double dt) override {
		if (dialog.type != DLG_NONE && state == PLAYING) return;                // the battle waits while you choose
		if (slow_mo_ > 0 && (slow_mo_ -= dt) <= 0) time_scale = 1;
		Battle::update(dt);
	}
	std::vector<int> standings() const override { return { player }; }
	bool valley = true;                      // false = a mission of the campaign (mission.hpp) on any map
	virtual bool mission() const { return false; }
	bool is_mob(const Unit &t) const { return t.alive && t.team == 1 && !t.decor && t.id != engine; }
	int machine(const Unit &t) const { return t.cls_i - MACHINE_CLASS; }
	int lv(int m) const { return levels[m]; }
	bool on(int poi) const { return pois[size_t(poi)].on; }
	bool night_eyes() const { return proto[PR_THERMAL]; }
	const Unit &me() const { return tanks[size_t(player)]; }
	bool near_depot() const { return me().alive && dist(me().x, me().y, depot_yard.x, depot_yard.y) < 175; }
	bool near_wagon() const {
		if (!wagon_shop || !me().alive) return false;
		for (int c : cars) if (dist(me().x, me().y, (c % 1000 + 1) * TILE, track_y) < 150) return true;
		return false;
	}
	bool event_busy() const { return ev >= 0 && (ev == RE_TORNADO || ev == RE_TRAIN || ev == RE_SINKHOLE) && (ev_stage == ST_ALARM || (ev_stage == ST_GOING && ev != RE_SINKHOLE)); }
	// is this place inside the player's headlight?
	bool in_headlight(double x, double y, double reach = 460) const {
		const Unit &p = me();
		const double d = dist(p.x, p.y, x, y);
		return p.alive && (d < 70 || (d < reach && std::fabs(ang_diff(p.turret, std::atan2(y - p.y, x - p.x))) < 0.36 && world.los(p.x, p.y, x, y)));
	}
	bool lit(double x, double y) const { return lit_[size_t(world.index_at(x, y))] != 0; }
	int poi_struct_x(int id) const { return struct_at_[id].first; }
	int poi_struct_y(int id) const { return struct_at_[id].second; }
	int queued() const { size_t n = 0; for (const Group &g : queue) n += g.ids.size(); for (const Warning &w : warnings) n += w.g.ids.size(); return int(n); }

	// ---------- what the player taps ----------
	bool act(int what, int v) {
		if (state != PLAYING) return false;
		if (what == ACT_LEAVE) { end_run(false, -1); return true; } // the player stops: the cores are kept
		if (what == ACT_CHOOSE && dialog.type == DLG_DRAFT && v >= 0 && v < int(dialog.choices.size())) { choose(dialog.choices[size_t(v)]); return true; }
		if (what == ACT_REROLL && (dialog.type == DLG_DRAFT || dialog.type == DLG_ABILITY)) {
			const int c = reroll_cost();
			if (c > scrap) return false;
			if (c == 0) rerolls--; else { scrap -= c; dialog.rerolled++; }
			dialog.choices = dialog.type == DLG_ABILITY ? roll_abilities(dialog.rarity) : roll_choices(dialog.rarity);
			return true;
		}
		if (what == ACT_LEARN && dialog.type == DLG_ABILITY) return learn(v % 10, v / 10);
		if (what == ACT_SKIP && (dialog.type == DLG_DRAFT || dialog.type == DLG_ABILITY)) { add_scrap(25); close_dialog(); return true; }
		if (what == ACT_BUY && dialog.type == DLG_SHOP) { const bool ok = buy(v); emit(ok ? EV_BOUGHT : EV_REFUSED, me().x, me().y, v); return ok; }
		if (what == ACT_CLOSE && (dialog.type == DLG_SHOP || dialog.type == DLG_EVAC)) { if (dialog.wagon && wagon_sold) wagon_shop = false; close_dialog(); return true; }
		if (what == ACT_EVACUATE && dialog.type == DLG_EVAC) { close_dialog(); end_run(true, -1); return true; }
		if (dialog.type != DLG_NONE) return false;
		if (what == ACT_SHOP && (near_depot() || near_wagon())) { dialog = Dialog(); dialog.type = DLG_SHOP; dialog.wagon = near_wagon(); return true; }
		if (what == ACT_SLOT) return use_slot(v);
		if (what == ACT_WAVE && phase == PH_REST && dialogs.empty() && !event_busy()) { start_wave(); return true; }
		if (what == ACT_ROD) return call_lightning();
		return false;
	}
	int reroll_cost() const { return rerolls > 0 ? 0 : 15 + dialog.rerolled * 15; }
	int fix_price() const { return int(std::ceil((me().max_hp - me().hp) * 0.22 * (dialog.wagon ? 0.5 : 1))); }
	int draft_price() const { return dialog.wagon ? (60 + 30 * bought) / 2 : 60 + 30 * bought; }
	// what: 0 repair the hull, 1 extra module, 2 and up = the list in survival.json
	int price(int what) const {
		if (dialog.wagon && (wagon_sold >> what & 1)) return -1;
		if (what == 0) return fix_price();
		if (what == 1) return draft_price();
		if (what < 2 || what - 2 >= int(S.shop.size())) return -1;
		const int c = S.shop[size_t(what - 2)].second;
		return dialog.wagon ? c / 2 : c;
	}
	int held(int type) const { int n = 0; for (const Slot &s : slots) if (s.type == type) n += s.n; return n; }

	// ---------- also used by tests and by the test menu ----------
	void force_event(int which) { // starts it right away
		if (ev >= 0) end_event();
		begin_event(which);
	}
	void set_wave(int w) { wave = w; }
	void add_scrap(int n) { scrap += n; scrap_earned += std::max(0, n); if (n > 0) scrap_pop = 1; }
	void fit(int m) { levels[m]++; if (m == MO_WIND) lives++; recalc(false); }
	int spawn_mob(int m, double x, double y, bool minion = false, bool revenge = false);
	void give_ability(int a, int slot, int level = 1) { kit[slot] = { a, 0, 1, level }; kits = std::max(kits, slot + 1); if (slot == 0) tanks[size_t(player)].ability_t = 0; }
	int parts_left() const { int n = 0; for (int i : mobs) n += tanks[size_t(i)].alive && machine(tanks[size_t(i)]) == M_GENERATOR; return n; }
	bool in_practice() const { return run.practice >= 0; }

protected:
	const SurvivalData &S;
	FlowField flow_, flow_big_;
	const Json *map_ = nullptr;
	Hardness D;
	std::pair<int, int> struct_at_[POI_COUNT];
	std::vector<float> avoid_;               // fires and pits: machines go around them
	double flow_t_ = 0, burn_t_ = 0, react_t_ = 0, arc_t_ = 0, barrier_t_ = 0, quiet_t_ = 0, explore_t_ = 0, bat_t_ = 6, dir_t_ = 0, spawn_t_ = 0, slow_mo_ = 0, rail_sound_ = 0;
	int director_ = 0, last_tick_s_ = 99, avoid_ver_ = -1;
	enum { D_BUILD, D_PEAK, D_FADE, D_RELAX };

	void start_tanks() override {
		const Json &m = *map_;
		D = S.hard[size_t(clampd(cfg.difficulty, 0, 4))];
		for (int k = 0; k < MO_COUNT; k++) levels[k] = 0;
		for (bool &b : syn) b = false;
		for (bool &b : proto) b = false;
		phase = PH_REST; wave = 0; wave_name = 0; total = 0; cores = kills = combo = bosses_down = bought = cells_held = 0; near_poi = -1;
		rest_t = rest_max = 32; wave_t = intensity = barrier = barrier_max = scrap_pop = combo_t = 0; darkness = 0.18; seen_machines = 0;
		scrap = 20 + 30 * run.armory[AR_FUNDS]; scrap_earned = 0; rerolls = run.armory[AR_REROLL]; lives = run.armory[AR_RESERVE];
		slots.assign(4, Slot()); slot_max = 3; dialog = Dialog(); dialogs.clear(); queue.clear(); warnings.clear(); fragments_.clear(); strikes.clear(); metals.clear(); arcs.clear(); fires.clear(); plates.clear(); planes.clear(); caches.clear(); cells.clear(); gates.clear(); pois.clear();
		flow_t_ = burn_t_ = react_t_ = arc_t_ = barrier_t_ = quiet_t_ = explore_t_ = dir_t_ = spawn_t_ = slow_mo_ = 0; bat_t_ = 6; director_ = D_BUILD; last_tick_s_ = 99; gun_aim = -2.3; gun_recoil = 0;
		result = RunResult(); rod_ready = wagon_shop = false; wagon_sold = 0;
		avoid_.assign(world.tiles.size(), 0); avoid_ver_ = -1;
		depot = depot_yard = { -1e6, -1e6 };
		if (!valley) for (int k = 0; k < POI_COUNT; k++) { Landmark l; l.id = k; l.x = l.y = -1e6; pois.push_back(l); }
		else {
		depot = { m["depot"]["x"].n() * TILE, m["depot"]["y"].n() * TILE };
		depot_yard = { 32.5 * TILE, 26 * TILE };
		for (const Json &g : m["gates"].arr) gates.push_back({ g["x"].n() * TILE, g["y"].n() * TILE, false });
		const char *look[POI_COUNT] = { "mast", "windmill", "battery", "repairbay", "bomber", "vault" };
		for (int k = 0; k < POI_COUNT; k++) {
			Landmark l;
			l.id = k; l.need = k == POI_VAULT ? 3 : 3.2;
			for (const Json &p : m["pois"].arr) if (p["id"].str == POI_IDS[k]) { l.x = p["x"].n() * TILE; l.y = p["y"].n() * TILE; }
			for (const Json &s : m["structs"].arr) if (s["type"].str == look[k]) { struct_at_[k] = { s["tx"].i(), s["ty"].i() }; l.gx = (s["tx"].n() + s["w"].n() / 2) * TILE; l.gy = (s["ty"].n() + s["h"].n() / 2) * TILE; }
			pois.push_back(l);
		}
		std::vector<int> order = shuffled(int(m["cells"].size()));
		for (int k = 0; k < 4; k++) { const Json &c = m["cells"][order[size_t(k)]]; cells.push_back({ c[0].n() * TILE, c[1].n() * TILE }); }
		for (const Json &c : m["caches"].arr) caches.push_back({ c[0].n() * TILE, c[1].n() * TILE });
		order = shuffled(int(caches.size()));
		for (int k = 0; k < 10; k++) caches[size_t(order[size_t(k)])].on = true;
		}
		explored.assign(world.tiles.size(), 0); explored_ver = 0;
		if (valley) build_track();

		// every tank that can ever exist gets its place now, so numbers and references stay valid for the whole run
		tanks.reserve(size_t(POOL));
		Unit p = make_unit(cfg.player_class, 0, cfg.player_color, cfg.player_skin);
		p.player = true; p.name = -1; player = 0;
		tanks.push_back(p);
		for (int k = 1; k < POOL; k++) {
			Unit t = make_machine(k < SENTRIES ? M_DRONE : k < MACHINES ? M_SENTRY : M_SKITTER, k);
			tanks.push_back(t);
		}
		for (auto &list : intel_) list.assign(tanks.size(), Intel());
		bots.assign(tanks.size(), Bot()); minds.assign(tanks.size(), Mind()); died_.assign(tanks.size(), -99.0); mobs.clear();
		Unit &me = tanks[0];
		recalc(true);
		if (!valley) { reveal(world.w * 32, world.h * 32, 99); start_kit(me); start_mission(); return; }
		place(me, depot_yard.x, depot_yard.y + 40, PI / 2, true);
		const int kit = run.armory[AR_POCKETS];
		if (kit > 0) add_item(P_REPAIR, 1, true);
		if (kit > 1) add_item(G_AIRSTRIKE, 1, true);
		if (kit > 2) add_item(G_SENTRY, 1, true);
		reveal(me.x, me.y, 8);
		clear_out({}, 0); // a cache under a tree moves next to it
		start_kit(me);
		draw_events();
		if (in_practice()) start_practice();
	}
	std::vector<double> died_;
	// what a mission of the campaign does in its own way
	virtual bool by_night() const { return true; }
	virtual void start_mission() {}
	virtual void think_ally(Unit &t, double dt) { think_sentry(t, dt); }
	virtual Point flow_to() const { return { me().x, me().y }; }          // where the machines are heading
	virtual double lure(const Unit &o, double player_d) const { (void)o; return std::min(380.0, player_d * 0.6); } // from how far this friend draws them away from the player
	virtual double want_dark() const { return std::min(0.92, (phase == PH_WAVE ? 0.7 : wave == 0 ? 0.5 + (0.12 - 0.5) * clampd(rest_t / rest_max, 0, 1) : 0.3) + rain * S.ev[RE_STORM]["dark"].n() + fog * S.ev[RE_FOG]["dark"].n()); }
	virtual void loot(Unit &v) {
		const ClassDef &c = *v.def;
		if (!v.minion || rng.chance(0.3)) drop_metal(v.x, v.y, c.scrap * (v.elite ? 2.2 : 1) * (1 + 0.12 * lv(MO_MAGNET)) * D.scrap, v.r());
		if (!v.minion && !c.boss) { const double k = v.elite ? 0.3 : c.cost > 3 ? 0.1 : 0.035; if (rng.chance(k)) drop_item(v.x, v.y); }
	}
	virtual void boss_loot(Unit &v, int m) {
		const int core = 4 + wave / 5 * 2 + (v.revenge ? 4 : 0);
		cores += core; time_scale = 0.35; slow_mo_ = 0.9;
		for (int k = 0; k < 3; k++) { const double x = v.x + rng.range(-70, 70), y = v.y + rng.range(-70, 70); drop_item(x, y); }
		emit(EV_BOSS_DOWN, v.x, v.y, m, core, 0, v.id);
	}
	Unit make_machine(int m, int id) {
		Unit t;
		t.id = id; t.cls_i = MACHINE_CLASS + m; t.def = &S.machines[size_t(m)]; t.cls = t.def->move; t.half_w = t.def->half_w;
		t.team = m == M_SENTRY || m == M_DRONE ? 0 : 1; t.color = t.team ? 1 : cfg.player_color;
		t.hp = t.max_hp = t.def->hp; t.reload = t.def->fire_cd; t.dash_speed = t.def->dash; t.regen = 0; t.respawn_t = 1e9; t.name = -2;
		return t;
	}
	// a free place in the list; best one that held the same machine before, so its pictures can be used again
	int free_slot(int m) const {
		const int from = m == M_DRONE ? DRONES : m == M_SENTRY ? SENTRIES : MACHINES, to = m == M_DRONE ? SENTRIES : m == M_SENTRY ? MACHINES : POOL;
		int best = -1; double bs = -1e18;
		for (int i = from; i < to; i++) {
			if (tanks[size_t(i)].alive || time - died_[size_t(i)] < 0.3) continue;
			const double s = (machine(tanks[size_t(i)]) == m ? 1e6 : 0) - died_[size_t(i)] * 1e-3;
			if (s > bs) { bs = s; best = i; }
		}
		return best;
	}

	// ---------- light ----------
	void compute_lights(const Json &m) override {
		lamps.clear();
		for (const Json &s : m["structs"].arr) for (const GlowDef &g : S.glows) if (g.type == s["type"].str) { Lamp l{ s["tx"].n() * TILE + g.x, s["ty"].n() * TILE + g.y - 24, g.r }; l.bare = true; lamps.push_back(l); }
		for (const Json &r : m["roads"].arr) {
			double acc = 180;
			for (size_t i = 1; i < r["pts"].size(); i++) {
				const double x0 = r["pts"][int(i) - 1][0].n(), y0 = r["pts"][int(i) - 1][1].n(), x1 = r["pts"][int(i)][0].n(), y1 = r["pts"][int(i)][1].n(), l = std::hypot(x1 - x0, y1 - y0), L = l * TILE;
				for (double d = 0; d < L; d += 20) {
					acc += 20;
					if (acc < 430) continue;
					const double k = d / L, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, side = lamps.size() & 1 ? 1 : -1, out = side * (r["w"].n() / 2 + 14);
					const double x = (x0 + (x1 - x0) * k) * TILE + nx * out, y = (y0 + (y1 - y0) * k) * TILE + ny * out;
					if (!world.walkable(world.index_at(x, y))) continue;
					acc = 0;
					Lamp q{ x, y - 14, 230 };
					q.off = true;
					lamps.push_back(q);
				}
			}
		}
		relight();
	}
	void relight() {
		lit_.assign(world.tiles.size(), 0);
		for (const Lamp &l : lamps) {
			if (l.off) continue;
			const int r = int(std::ceil(l.r / TILE)), cx = int(l.x / TILE), cy = int((l.y + 24) / TILE);
			for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++) if (i * i + j * j <= r * r && cx + i >= 0 && cy + j >= 0 && cx + i < world.w && cy + j < world.h) lit_[size_t((cy + j) * world.w + cx + i)] = 1;
		}
	}
	void update_visibility() override {
		night_range = fog > 0.5 ? S.ev[RE_FOG]["near"].n(300) : 560;
		sight = 1 - fog * (1 - S.ev[RE_FOG]["sight"].n(0.5));
		Battle::update_visibility();
		if (!me().alive) return;
		for (int i : mobs) {
			const Unit &t = tanks[size_t(i)];
			if (!t.alive || t.ghost) continue;
			if (t.veil > 0.6) visible[size_t(i)] = 0;
			if (night_eyes() && dist(t.x, t.y, me().x, me().y) < S.proto[PR_THERMAL]["r"].n(700)) visible[size_t(i)] = 1;
			if (t.def->boss) visible[size_t(i)] = visible[size_t(i)] || dist(t.x, t.y, me().x, me().y) < 900;
		}
	}

	// ---------- modules ----------
	void recalc(bool full) {
		Unit &p = tanks[size_t(player)];
		const int *A = run.armory;
		p.mods = Mods();
		p.mods.dmg = (1 + 0.18 * lv(MO_HEAVY) + 0.06 * lv(MO_VELOCITY)) * (1 + 0.05 * A[AR_GUN]);
		p.mods.cd = std::pow(0.88, lv(MO_AUTO)); p.mods.bs = 1 + 0.2 * lv(MO_VELOCITY);
		p.mods.speed = (1 + 0.1 * lv(MO_TURBO)) * (1 + 0.04 * A[AR_ENGINE]); p.mods.abil = std::pow(0.82, lv(MO_OVER));
		p.mods.twin = lv(MO_TWIN); p.mods.pierce = lv(MO_PIERCE); p.mods.crit = 0.1 * lv(MO_CRIT); p.mods.drill = proto[PR_DRILL];
		const double mh = std::round(p.def->hp * (1 + 0.06 * A[AR_HULL]) + 25 * lv(MO_PLATE)), gain = mh - p.max_hp;
		p.max_hp = mh; p.hp = full ? mh : std::min(mh, p.hp + std::max(0.0, gain));
		p.regen = 0.02 + 0.014 * lv(MO_MECH); p.regen_delay = 6 - lv(MO_MECH); barrier_max = 22 * lv(MO_BARRIER);
		magnet = 95 * (1 + 0.7 * lv(MO_MAGNET)); slot_max = 3 + lv(MO_CARGO);
		while (int(slots.size()) < 4 + lv(MO_CARGO)) slots.push_back(Slot());
		for (int k = 0; k < SY_COUNT; k++) syn[k] = lv(S.synergy[k].first) > 0 && lv(S.synergy[k].second) > 0;
		for (int k = 0; k < std::min(2, lv(MO_DRONE)); k++) {
			Unit &d = tanks[size_t(DRONES + k)];
			if (d.alive) continue;
			d.ghost = d.flying = true; d.turret_of = player; bots[size_t(d.id)].skill.turret = 12;
			place(d, p.x, p.y - 60, 0, true);
			d.spawn_prot = 0;
		}
	}
	std::vector<int> roll_choices(int rarity) { // rarity: at least this good, if there is enough
		int owned = 0;
		for (int l : levels) owned += l > 0;
		const bool full = owned >= S.max_modules;
		const double luck = 1 + 0.35 * run.armory[AR_LUCK] + wave * 0.02;
		std::vector<int> pool, out;
		for (int m = 0; m < MO_COUNT; m++) if (lv(m) < S.modules[m].max && (!full || lv(m) > 0)) pool.push_back(m);
		if (rarity > 0) { std::vector<int> good; for (int m : pool) if (S.modules[m].rarity >= rarity) good.push_back(m); if (good.size() >= 2) pool = good; }
		const double share[3] = { 10, 8, 3 };
		while (out.size() < 3 && !pool.empty()) {
			std::vector<double> w;
			double sum = 0;
			for (int m : pool) {
				const int r = S.modules[m].rarity;
				double v = S.rarity_weight[r] / share[r] * (r ? luck : 1);
				if (lv(m)) v *= 1.5;
				for (const auto &s : S.synergy) if (!lv(m) && ((s.first == m && lv(s.second)) || (s.second == m && lv(s.first)))) v *= 1.6;
				w.push_back(v); sum += v;
			}
			double r = rng.next() * sum;
			size_t i = 0;
			while (i + 1 < pool.size() && (r -= w[i]) > 0) i++;
			out.push_back(pool[i]);
			pool.erase(pool.begin() + long(i));
		}
		return out;
	}
	void open_draft(int title, int rarity, double delay = 0.9) { Dialog d; d.type = DLG_DRAFT; d.title = title; d.rarity = rarity; d.delay = delay; dialogs.push_back(d); }
	void choose(int m) {
		bool before[SY_COUNT];
		for (int k = 0; k < SY_COUNT; k++) before[k] = syn[k];
		fit(m);
		emit(EV_FITTED, me().x, me().y, m, lv(m));
		for (int k = 0; k < SY_COUNT; k++) if (syn[k] && !before[k]) emit(EV_SYNERGY, me().x, me().y, k);
		close_dialog();
	}
	void close_dialog() {
		const Dialog d = dialog;
		dialog = Dialog();
		if (d.back) { Dialog s; s.type = DLG_SHOP; s.wagon = d.wagon; dialog = s; }
	}
	bool buy(int what) {
		const int c = price(what);
		if (c <= 0 || c > scrap) return false;
		if (what == 1) {
			const std::vector<int> list = roll_choices(0);
			if (list.empty()) return false;
			scrap -= c; bought++;
			const bool wagon = dialog.wagon;
			dialog = Dialog();
			dialog.type = DLG_DRAFT; dialog.title = DT_WORKSHOP; dialog.back = true; dialog.wagon = wagon; dialog.choices = list;
		} else if (what == 0) { scrap -= c; tanks[size_t(player)].hp = me().max_hp; }
		else { if (!add_item(S.shop[size_t(what - 2)].first, 1, true)) return false; scrap -= c; }
		if (dialog.wagon) wagon_sold |= 1u << what;
		return true;
	}

	// ---------- gear ----------
	bool add_item(int type, int n, bool quiet) {
		for (int k = 0; k < n; k++) {
			Slot *s = nullptr;
			for (Slot &q : slots) if (!s && q.type == type && q.n < slot_max) s = &q;
			for (Slot &q : slots) if (!s && q.type < 0) s = &q;
			if (!s) { if (!quiet) { add_scrap(8); emit(EV_NOTE, me().x, me().y, NOTE_FULL, 8); } return false; }
			s->n = s->type == type ? s->n + 1 : 1; s->type = type;
		}
		return true;
	}
	bool use_slot(int i) {
		if (i < 0 || i >= int(slots.size())) return false;
		Unit &p = tanks[size_t(player)];
		const int t = slots[size_t(i)].type;
		if (t < 0 || !p.alive) return false;
		if (t == P_REPAIR && p.hp >= p.max_hp - 1) { emit(EV_NOTE, p.x, p.y, NOTE_ARMOR_FULL); emit(EV_DENIED, p.x, p.y); return false; }
		if (t == G_AIRSTRIKE) call_strike();
		else if (t == G_SENTRY) place_sentry(p.x - std::cos(p.angle) * 44, p.y - std::sin(p.angle) * 44, 45, false);
		else if (t == G_EMP) {
			emit(EV_EMP, p.x, p.y, 430);
			for (int m : mobs) { Unit &o = tanks[size_t(m)]; if (o.alive && !o.ghost && dist(o.x, o.y, p.x, p.y) < 430) { o.stun_t = o.def->boss ? 1.4 : 3.5; hurt_event(o, hurt(o, 12, player, K_EMP), player, p.x, p.y, K_EMP); } }
		} else if (t == G_MINES) {
			for (int k = 0; k < 6; k++) { const double a = k / 6.0 * TAU + 0.3; Mine m{ player, p.x + std::cos(a) * 74, p.y + std::sin(a) * 74 }; m.arm = 0.6; mines.push_back(m); }
			emit(EV_MINE_DROP, p.x, p.y, 0, 0, 0, p.id);
		} else give(p, t);
		if (--slots[size_t(i)].n <= 0) slots[size_t(i)] = Slot();
		return true;
	}
	void place_sentry(double x, double y, double life, bool post) {
		int i = free_slot(M_SENTRY);
		if (i < 0) { for (int k = SENTRIES; k < MACHINES; k++) if (!minds[size_t(k)].post && (i < 0 || minds[size_t(k)].life < minds[size_t(i)].life)) i = k; if (i < 0) return; }
		if (!world.walkable(world.index_at(x, y))) { const int n = world.nearest_walkable(world.index_at(x, y), 4); if (n >= 0) { x = n % world.w * TILE + 32; y = n / world.w * TILE + 32; } }
		Unit &t = tanks[size_t(i)];
		if (machine(t) != M_SENTRY) { t = make_machine(M_SENTRY, i); t.team = 0; t.color = cfg.player_color; t.regen = 0; } // a truck of the campaign stood here
		t.turret_of = player; t.max_hp = t.def->hp * (1 + 0.06 * wave); t.mods = Mods(); t.mods.dmg = 1 + 0.05 * wave;
		bots[size_t(i)].skill.turret = 9;
		minds[size_t(i)] = Mind(); minds[size_t(i)].life = life; minds[size_t(i)].post = post;
		place(t, x, y, me().turret, true);
		t.spawn_prot = 0;
		emit(EV_SENTRY, x, y, 0, 0, 0, i);
	}
	void depot_guns() {
		for (int k = SENTRIES; k < MACHINES; k++) if (minds[size_t(k)].post) { tanks[size_t(k)].alive = false; minds[size_t(k)].post = false; died_[size_t(k)] = -99; }
		for (int k : { -1, 1 }) place_sentry(depot_yard.x + k * 150, depot_yard.y + 6, 1e9, true);
	}
	void call_strike() {
		const Unit &p = me(), *best = nullptr;
		double bs = 0;
		for (int m : mobs) {
			const Unit &t = tanks[size_t(m)];
			if (!t.alive || t.ghost || dist(t.x, t.y, p.x, p.y) > 900) continue;
			double s = 0;
			for (int o : mobs) { const Unit &q = tanks[size_t(o)]; if (q.alive && dist(q.x, q.y, t.x, t.y) < 190) s += q.def->boss ? 14 : q.def->cost; }
			if (s > bs) { bs = s; best = &t; }
		}
		const double cx = best ? best->x + best->vx * 0.8 : p.x + std::cos(p.turret) * 300, cy = best ? best->y + best->vy * 0.8 : p.y + std::sin(p.turret) * 300;
		const double a = std::atan2(cy - p.y, cx - p.x) + PI / 2, ca = std::cos(a), sa = std::sin(a);
		for (int i = -3; i <= 3; i++) { const double k = i % 2 ? -1 : 1, t = 1.15 + (i + 3) * 0.09; strikes.push_back({ cx + ca * i * 78 - sa * k * 26, cy + sa * i * 78 + ca * k * 26, 105, 70.0 + wave * 6, t, t, player, SL_BOMB, 0, 0 }); }
		planes.push_back({ cx - ca * 1500, cy - sa * 1500, a, 0, 1250 });
		emit(EV_AIRSTRIKE, cx, cy, a);
	}
	bool call_lightning() {
		if (!proto[PR_ROD] || !rod_ready || !me().alive) return false;
		const Json &q = S.proto[PR_ROD];
		const Unit &p = me(), *best = nullptr;
		double bs = 1e9, reach = q["reach"].n(620);
		for (int m : mobs) { // where you aim: the machine closest to that direction
			const Unit &t = tanks[size_t(m)];
			const double d = dist(p.x, p.y, t.x, t.y), off = std::fabs(ang_diff(p.turret, std::atan2(t.y - p.y, t.x - p.x)));
			if (t.alive && !t.ghost && d < reach && off < 0.5 && d * 0.3 + off * 600 < bs) { bs = d * 0.3 + off * 600; best = &t; }
		}
		const double x = best ? best->x + best->vx * 0.5 : p.x + std::cos(p.turret) * 330, y = best ? best->y + best->vy * 0.5 : p.y + std::sin(p.turret) * 330, t = q["delay"].n(0.55);
		strikes.push_back({ x, y, q["r"].n(125), q["dmg"].n(90) + q["dmg_wave"].n(9) * wave, t, t, player, SL_ROD, x, y });
		rod_ready = false;
		return true;
	}
	void lob_at(const Unit &src, double x, double y, double r, double dmg, double t, int look = SL_ROCKET) {
		x = clampd(x, 40, world.w * TILE - 40); y = clampd(y, 40, world.h * TILE - 40);
		strikes.push_back({ x, y, r, dmg, t, t, src.id, look, src.x, src.y });
		if (t < 1.6) emit(EV_LAUNCH, src.x, src.y, look, 0, 0, src.id);
	}
	void drop_metal(double x, double y, double value, double r) {
		const int v = std::max(1, int(std::round(value))), big = std::min(16, v / 5);
		std::vector<int> parts;
		for (int i = 0; i < big; i++) parts.push_back(int(std::ceil(double(v - v % 5) / big)));
		for (int i = 0; i < v % 5; i++) parts.push_back(1);
		for (int n : parts) { const double a = rng.range(0, TAU), s = rng.range(30, 90 + r * 2); Metal m{ x, y, std::cos(a) * s, std::sin(a) * s }; m.n = n; metals.push_back(m); }
		while (metals.size() > 140) { add_scrap(metals.front().n); metals.erase(metals.begin()); }
	}
	int roll_loot() {
		double sum = 0;
		for (const auto &l : S.loot) sum += l.second;
		double r = rng.next() * sum;
		for (const auto &l : S.loot) if ((r -= l.second) <= 0) return l.first;
		return P_REPAIR;
	}
	void drop_item(double x, double y) {
		if (!world.walkable(world.index_at(x, y))) { const int n = world.nearest_walkable(world.index_at(x, y), 3); if (n >= 0) { x = n % world.w * TILE + 32; y = n / world.w * TILE + 32; } }
		const int type = roll_loot();
		items.push_back({ next_uid_++, type, x, y, -1, 0, 30 });
		emit(EV_ITEM, x, y, type);
	}
	// ---------- abilities.hpp ----------
	void start_kit(const Unit &p);
	std::vector<int> roll_abilities(int round);
	int ability_round(int w) const { const int f = S.plan["first"].i(3), e = std::max(1, S.plan["every"].i(5)); return w >= f && (w - f) % e == 0 ? (w - f) / e : -1; }
	bool learn(int card, int slot);
	void use_ability(Unit &t) override { if (t.player) cast(t, 0); else Battle::use_ability(t); }
	void cast(Unit &p, int slot);
	void run_abilities(double dt);
	void bot_abilities(double dt);
	bool hidden(const Unit &from) const;
	double pace(const Unit &t) const override { return brake_t > 0 && t.team == 1 ? S.abil[A_BRAKE].q[t.def->boss ? "boss_pace" : "pace"].n(0.4) : 1; }
	double power_of(const Unit &p, const Kit &k) const { return p.mods.dmg * (p.p_damage > 0 ? 1.75 : 1) * (1 + S.plan["level_power"].n(0.35) * (k.level - 1)); }
	Kit casting_;                            // what beam and lance were started with
	int salvo_n_ = 0; double salvo_t_ = 0, beam_tick_ = 0, abil_check_ = 0, heal_rate_ = 0, smoke_k_ = 1;

	bool may_collect(const Unit &t) const override { return t.player; }
	void collect(Unit &t, int type) override { if (add_item(type, 1, false)) emit(EV_GEAR, t.x, t.y, type, 0, 0, t.id); }
	void crate_loot(const Prop &p) override { if (rng.chance(0.28)) drop_item(p.x, p.y); else drop_metal(p.x, p.y, 4, 10); }
	void ability_used(Unit &t) override {
		if (!t.player || !proto[PR_TURBINE]) return;
		const Json &q = S.proto[PR_TURBINE];
		const double r = q["r"].n(230);
		emit(EV_BLAST, t.x, t.y, r, 2);
		for (int m : mobs) {
			Unit &o = tanks[size_t(m)];
			const double d = dist(o.x, o.y, t.x, t.y);
			if (!o.alive || o.ghost || d > r + o.r()) continue;
			const double k = q["push"].n(620) / std::max(0.6, o.def->mass), dd = std::max(1.0, d);
			o.vx += (o.x - t.x) / dd * k; o.vy += (o.y - t.y) / dd * k; o.slide_t = 0.35;
			if (!o.def->boss) o.stun_t = std::max(o.stun_t, q["stun"].n(0.8));
			hurt_event(o, hurt(o, q["dmg"].n(12) * t.mods.dmg, t.id, K_BLAST), t.id, t.x, t.y, K_BLAST);
		}
	}

	// ---------- damage ----------
	double mod_damage(const Unit &t, double dmg, int src, int kind) override {
		if (t.decor) return 0;
		if (t.player || src == player) quiet_t_ = 0;
		if (t.player && iron_t > 0) { if (dmg > 1) emit(EV_SHIELD_HIT, t.x, t.y, 0, 0, 0, t.id); return 0; }
		Unit &p = tanks[size_t(player)];
		if (t.player) {
			if (src >= 0 && lv(MO_REACT) && react_t_ <= 0) { react_t_ = 5; blast(130, (26 + 22 * lv(MO_REACT)) * p.mods.dmg, 0); }
			if (barrier > 0) {
				const double a = std::min(barrier, dmg);
				barrier -= a; dmg -= a;
				emit(EV_SHIELD_HIT, t.x, t.y, 0, 0, 0, t.id);
				if (barrier <= 0 && syn[SY_AEGIS]) blast(190, 60 * p.mods.dmg, 1);
			}
			barrier_t_ = 5;
			intensity = std::min(1.2, intensity + dmg / t.max_hp * 1.2);
			return dmg;
		}
		if (t.team != 1 || src < 0) return dmg;
		const Unit &s = tanks[size_t(src)];
		Mind &m = minds[size_t(t.id)];
		const bool plate = machine(t) == M_STOWAWAY;
		if (machine(t) == M_GENERATOR && src == player) for (int i : mobs) if (machine(tanks[size_t(i)]) == M_WARDEN || machine(tanks[size_t(i)]) == M_COLOSSUS) minds[size_t(i)].jump = t.id;
		if (m.shut) { // the armor of a puzzle boss
			m.defl = 0.4;
			if (rng.chance(0.5)) { const double a = std::atan2(s.y - t.y, s.x - t.x); emit(EV_ARMOR, t.x + std::cos(a) * t.r(), t.y + std::sin(a) * t.r(), a, 0, 0, t.id); }
			return dmg * S.boss["closed"].n(0.04);
		}
		if (t.def->front > 0 && !t.loose && t.stun_t <= 0 && kind != K_BURN && kind != K_EMP && kind != K_ARC && !(src == player && s.mods.drill) && !(plate && m.plate >= 0)) {
			const double a = std::atan2(s.y - t.y, s.x - t.x);
			if (std::fabs(ang_diff(plate ? t.turret : t.angle, a)) < (plate ? 1.05 : 0.95)) {
				dmg *= t.def->front; m.defl = 0.4;
				if (rng.chance(0.5)) emit(EV_ARMOR, t.x + std::cos(a) * t.r(), t.y + std::sin(a) * t.r(), a, 0, 0, t.id);
			}
		}
		if (t.slow_t > 0 && syn[SY_SHATTER]) dmg *= 1.35;
		if (src == player && s.mods.crit > 0 && kind != K_BURN && kind != K_ARC && rng.chance(s.mods.crit)) { dmg *= 3; emit(EV_CRIT, t.x, t.y - t.r() - 26, 0, 0, 0, t.id); }
		return dmg;
	}
	void blast(double r, double dmg, int look) {
		const Unit &p = me();
		emit(EV_BLAST, p.x, p.y, r, look);
		const std::vector<int> list = mobs;
		for (int i : list) {
			Unit &m = tanks[size_t(i)];
			const double d = dist(m.x, m.y, p.x, p.y), dd = std::max(1.0, d);
			if (!m.alive || m.ghost || d >= r + m.r()) continue;
			m.vx += (m.x - p.x) / dd * 340 / m.def->mass; m.vy += (m.y - p.y) / dd * 340 / m.def->mass;
			hurt_event(m, hurt(m, dmg, player, K_BLAST), player, p.x, p.y, K_BLAST);
		}
	}
	void after_hit(Bullet *, Unit &t, int by, double dealt) override {
		if (by != player || t.team != 1 || !t.alive || t.decor) return;
		if (lv(MO_FIRE)) { t.burn_d = (4 + 4 * lv(MO_FIRE)) * std::sqrt(me().mods.dmg); t.burn_t = 3; }
		if (lv(MO_CRYO)) { t.slow_t = 2; t.slow_k = 1 - (0.2 + 0.1 * lv(MO_CRYO)) * (t.def->boss ? 0.4 : 1); }
		if (!lv(MO_ARC) || arc_t_ > 0) return;
		arc_t_ = 0.22;
		std::vector<int> hit = { t.id };
		Arc arc{ { { t.x, t.y } }, 0.18 };
		for (int k = 0; k < lv(MO_ARC) + 1 + (syn[SY_CONDUCT] ? 2 : 0); k++) {
			const Pt from = arc.pts.back();
			int b = -1; double bd = 190;
			for (int m : mobs) { const Unit &o = tanks[size_t(m)]; const double d = dist(from.x, from.y, o.x, o.y); if (o.alive && !o.ghost && d < bd && std::find(hit.begin(), hit.end(), m) == hit.end()) { bd = d; b = m; } }
			if (b < 0) break;
			hit.push_back(b); arc.pts.push_back({ tanks[size_t(b)].x, tanks[size_t(b)].y });
		}
		if (hit.size() < 2) return;
		arcs.push_back(arc);
		emit(EV_ARC, t.x, t.y);
		for (size_t k = 1; k < hit.size(); k++) { Unit &o = tanks[size_t(hit[k])]; hurt_event(o, hurt(o, std::max(4.0, dealt * 0.4), player, K_ARC), player, t.x, t.y, K_ARC); }
	}
	void blow_skitter(Unit &t) {
		if (!t.alive) return;
		t.alive = false; died_[size_t(t.id)] = time;
		explode(t.x, t.y, 62, t.def->dmg * t.mods.dmg, t.id, K_BOOM);
	}
	void on_touch(Unit &a, Unit &b) override {
		if (a.team == b.team) return;
		Unit &m = a.team == 1 ? a : b, &o = a.team == 1 ? b : a;
		if (!m.alive || !o.alive || m.decor || m.id == engine) return; // the train has its own rules
		if (machine(m) == M_SKITTER) { blow_skitter(m); return; }
		if (o.player && iron_t > 0) {
			if (m.contact_t > 0.35 || m.def->move.speed <= 0) return;
			const Json &q = S.abil[A_IRONCLAD].q;
			const double dx = m.x - o.x, dy = m.y - o.y, d = std::max(1.0, std::hypot(dx, dy)), k = 520 / std::max(0.7, m.def->mass);
			m.contact_t = 0.8; m.vx += dx / d * k; m.vy += dy / d * k; m.slide_t = 0.3;
			hurt_event(m, hurt(m, (q["ram"].n(90) + q["ram_wave"].n(7) * wave) * o.mods.dmg, o.id, K_RAM), o.id, o.x, o.y, K_RAM);
			emit(EV_HIT, (a.x + b.x) / 2, (a.y + b.y) / 2, -PI / 2, 0, 0, m.id);
			return;
		}
		if (o.player && lv(MO_RAM) && m.contact_t <= 0.35) {
			const double sp = std::hypot(o.vx - m.vx, o.vy - m.vy);
			if (sp > 90) { m.contact_t = 0.8; hurt_event(m, hurt(m, sp * 0.11 * lv(MO_RAM) * (syn[SY_WRECKBALL] ? 2 : 1) * o.mods.dmg, o.id, K_RAM), o.id, o.x, o.y, K_RAM); emit(EV_HIT, (a.x + b.x) / 2, (a.y + b.y) / 2, -PI / 2, 0, 0, m.id); return; }
		}
		if (m.def->contact > 0 && m.contact_t <= 0 && m.stun_t <= 0) {
			m.contact_t = 0.8;
			hurt_event(o, hurt(o, m.def->contact * m.mods.dmg * (m.dash_t > 0 ? 1.5 : 0.7) * (1 - 0.35 * (o.player ? lv(MO_RAM) : 0)), m.id, K_RAM), m.id, m.x, m.y, K_RAM);
			minds[size_t(m.id)].hit_t = 2.4;
		}
	}
	bool before_kill(Unit &v, int &killer) override {
		if (v.player) {
			if (lives <= 0) return false;
			lives--; v.hp = v.max_hp * 0.6; v.spawn_prot = 2.6; intensity = 0.5;
			blast(260, 90, 3);
			emit(EV_SPARE, v.x, v.y, lives);
			return true;
		}
		v.alive = false; v.respawn_t = 1e9; died_[size_t(v.id)] = time;
		const int kind = kill_kind_, m = machine(v);
		emit(EV_KILL, v.x, v.y, kind, 0, 0, v.id, killer);
		if (v.team == 0) return true;
		if (v.id == engine) { stop_train(true); return true; }
		Unit &p = tanks[size_t(player)];
		const ClassDef &c = *v.def;
		const bool chief = c.boss && !v.fake;
		if (v.fake) { emit(EV_BLAST, v.x, v.y, 90, 3); return true; } // only a mirage
		kills++; p.stats.kills++; p.stats.score += chief ? 200 : int(c.cost * 10); combo++; combo_t = 2.6;
		if (combo % 10 == 0) { const int b = int(std::round(4 + combo / 5.0)); add_scrap(b); emit(EV_NOTE, p.x, p.y - 48, NOTE_CHAIN, b, combo); }
		loot(v);
		if (v.elite == EL_VOLATILE) strikes.push_back({ v.x, v.y, 105, 24 * v.mods.dmg, 0.8, 0.8, v.id, SL_BLAST, v.x, v.y });
		if (lv(MO_FRAG) && kind != K_FRAG && bullets.size() < 150) {
			const int n = 3 + 2 * lv(MO_FRAG);
			const double o = rng.range(0, TAU);
			for (int k = 0; k < n; k++) {
				const double a = o + double(k) / n * TAU;
				Bullet b{ player, v.x, v.y, std::cos(a) * 520, std::sin(a) * 520, 7 + p.def->dmg * 0.3 * p.mods.dmg, 3, 0.32, 0 };
				b.bounces = 0; b.homing = false; b.color = 6; b.frag = true; b.hit.set(size_t(v.id));
				fragments_.push_back(b); // joins the others in the next step: this one may be in the middle of the list
			}
		}
		if (syn[SY_FIRESTORM] && v.burn_t > 0) {
			emit(EV_BLAST, v.x, v.y, 110, 4);
			const std::vector<int> list = mobs;
			for (int i : list) { Unit &o = tanks[size_t(i)]; if (o.alive && !o.ghost && dist(o.x, o.y, v.x, v.y) < 110 + o.r()) hurt_event(o, hurt(o, 24 * p.mods.dmg, player, K_BLAST), player, v.x, v.y, K_BLAST); }
		}
		machine_gone(v, m);
		if (chief) {
			bosses_down++;
			boss_loot(v, m);
			const std::vector<int> list = mobs;
			bool other = false; // two bosses: the helpers of the other one stay
			for (int i : list) other = other || (tanks[size_t(i)].alive && tanks[size_t(i)].def->boss && !tanks[size_t(i)].fake);
			if (!other) for (int i : list) { Unit &o = tanks[size_t(i)]; if (o.alive && o.minion) { o.ghost = false; hurt(o, 1e6, player, K_BLAST); } }
			if (m == M_BASILISK) for (Unit &o : tanks) if (o.alive && machine(o) == M_MIRROR) { o.alive = false; died_[size_t(o.id)] = time; emit(EV_MIRROR, o.x, o.y, 0, 0, 0, o.id); }
		}
		return true;
	}
	bool keep_free(double x, double y) const override {
		for (const Cache &c : caches) if (c.on && dist(c.x, c.y, x, y) < 60) return true;
		for (const Cell &c : cells) if (!c.taken && dist(c.x, c.y, x, y) < 60) return true;
		return false;
	}
	void after_kill(Unit &v) override { if (v.player) { v.respawn_t = 1e9; end_run(false, v.killed_by); } }
	void ready_to_respawn(Unit &t) override { t.respawn_t = 1e9; }
	void check_win() override {}
	void score_kill(const Unit &, int) override {}

	void end_run(bool evac, int killer) {
		if (state == ENDED) return;
		RunResult &r = result;
		r.done = true; r.evac = evac; r.wave = wave; r.cleared = phase == PH_WAVE ? wave - 1 : wave; r.kills = kills; r.scrap = scrap_earned; r.bosses = bosses_down; r.events_seen = ev_seen;
		r.killer = killer >= 0 ? machine(tanks[size_t(killer)]) : -1;
		r.cores = in_practice() ? 0 : int(std::round((cores + int(r.cleared * 0.8)) * D.cores * (evac ? 1.5 : 1)));
		for (const Landmark &l : pois) r.found += l.on;
		dialogs.clear(); dialog = Dialog();
		end_match(false);
		emit(EV_RUN_OVER, me().x, me().y, evac, r.cores);
	}

	// ---------- waves ----------
	void build_wave(std::vector<std::pair<int, int>> &out) {
		const int n = wave;
		out.clear();
		const double more = 1 + bigger;
		bigger = 0;
		if (n <= int(S.waves.size())) {
			wave_name = n - 1;
			for (const auto &g : S.waves[size_t(n - 1)].groups) out.push_back({ g.first, S.machines[size_t(g.first)].boss ? g.second : int(std::round(g.second * more)) });
			return;
		}
		const bool boss = n % S.boss_every == 0;
		const int th = rng.below(int(S.themes.size()));
		const std::vector<std::pair<int, double>> &w = S.themes[size_t(th)].weights;
		double budget = (36 + (n - 10) * 7) * (boss ? 0.6 : 1) * more, sum = 0;
		for (const auto &k : w) sum += k.second;
		while (budget > 0) {
			double r = rng.next() * sum;
			int id = M_RAIDER;
			for (const auto &k : w) if ((r -= k.second) <= 0) { id = k.first; break; }
			const int many = id == M_SKITTER ? 3 : 1;
			bool there = false;
			for (auto &g : out) if (g.first == id) { g.second += many; there = true; }
			if (!there) out.push_back({ id, many });
			budget -= S.machines[size_t(id)].cost * many;
		}
		if (!boss) { wave_name = int(S.waves.size()) + th; return; }
		const std::vector<BossPick> who = bosses_of(n);
		int place = 0;
		for (int k = 0; k < S.BOSSES; k++) if (S.bosses[k] == who[0].m) place = k;
		wave_name = int(S.waves.size()) + int(S.themes.size()) + place + (who[0].revenge ? S.BOSSES : 0);
	}
	// who waits at the end of these five waves
	std::vector<BossPick> bosses_of(int n) const {
		const int k = n / S.boss_every - 1;
		if (k < 0 || n % S.boss_every) return {};
		if (k < S.BOSSES) return { { S.bosses[k], false } };
		if (k < 2 * S.BOSSES) return { { S.bosses[k - S.BOSSES], true } };
		return { { S.bosses[k % S.BOSSES], true }, { k % 2 ? M_OVERSEER : M_JUGG, false } };
	}
	void start_wave() {
		if (phase == PH_WAVE) return;
		quiet_t_ = 0;
		if (rest_t > 4 && wave > 0) { const int b = int(std::round(rest_t * 0.8)); add_scrap(b); emit(EV_NOTE, me().x, me().y - 40, NOTE_EARLY, b); }
		wave++; phase = PH_WAVE; wave_t = 0; rod_ready = proto[PR_ROD];
		std::vector<std::pair<int, int>> groups;
		build_wave(groups);
		event_for_wave();
		add_event_machines(groups);
		std::vector<Group> bosses, rest;
		for (const auto &g : groups) {
			if (S.machines[size_t(g.first)].boss) continue;
			const int size = g.first == M_SKITTER ? 4 : g.first == M_RAIDER ? 2 : 1;
			for (int left = g.second; left > 0; left -= size) rest.push_back({ std::vector<int>(size_t(std::min(size, left)), g.first) });
		}
		for (const BossPick &b : bosses_of(wave)) { Group g; g.ids = { b.m }; g.boss = true; g.revenge = b.revenge; bosses.push_back(g); }
		queue.clear();
		for (int i : shuffled(int(rest.size()))) queue.push_back(rest[size_t(i)]);
		for (const Group &g : event_groups_) queue.insert(queue.begin() + long(std::min<size_t>(2, queue.size())), g);
		event_groups_.clear();
		for (const Group &g : bosses) queue.insert(queue.begin() + long(std::min<size_t>(1, queue.size())), g);
		total = queued(); director_ = D_BUILD; spawn_t_ = 0.4; intensity *= 0.4;
		emit(EV_WAVE, 0, 0, wave, wave_name);
		for (Cache &c : caches) if (!c.on && c.kind == CA_NORMAL && c.back <= wave) c.on = true;
		if (on(POI_MAST)) supply_drop();
		if (on(POI_POWER)) depot_guns();
	}
	std::vector<Group> event_groups_;
	void supply_drop() {
		flow_.build(world, me().x, me().y, avoid_); // only where you can drive to
		for (int k = 0; k < 60; k++) {
			const Point q = random_open_point();
			const double d = dist(q.x, q.y, me().x, me().y);
			if (d > 420 && d < 1100 && flow_.reaches(world, q.x, q.y)) { Cache c{ q.x, q.y }; c.kind = CA_SUPPLY; c.on = true; c.fall = 3.2; c.back = 1e9; caches.push_back(c); return; }
		}
	}
	int pick_gate() {
		std::vector<std::pair<double, int>> list;
		for (size_t i = 0; i < gates.size(); i++) { const double d = dist(gates[i].x, gates[i].y, me().x, me().y); if (!gates[i].closed && d > 680) list.push_back({ d, int(i) }); }
		std::sort(list.begin(), list.end());
		if (list.empty()) return -1;
		return list[size_t(std::min(int(list.size()) - 1, rng.below(3)))].second;
	}
	// the next group that may come now; false = nothing can come yet
	bool spawn_group() {
		for (size_t i = 0; i < queue.size(); i++) {
			if (queue[i].when != WHEN_ANY && ev_stage == ST_ALARM) continue;
			if (queue[i].when == WHEN_GOING && ev == RE_TRAIN && ev_stage == ST_GOING) continue; // the guards come when the rails are free
			const Group g = queue[i];
			if (spawn_event_group(g)) { queue.erase(queue.begin() + long(i)); return true; }
			const int gate = pick_gate();
			if (gate < 0) return false;
			queue.erase(queue.begin() + long(i));
			warnings.push_back({ gates[size_t(gate)].x, gates[size_t(gate)].y, 1.9, 1.9, g, gate });
			emit(EV_GATE, gates[size_t(gate)].x, gates[size_t(gate)].y, g.boss, 0, 0, gate);
			return true;
		}
		return false;
	}
	// A machine the player cannot see that stops getting closer comes back in through a nearby gate, so a wave can never stall.
	void regroup(double dt) {
		const Unit &p = me();
		quiet_t_ += dt;
		if (!p.alive) return;
		for (int i : mobs) {
			Unit &t = tanks[size_t(i)];
			Mind &m = minds[size_t(i)];
			if (!t.alive || t.flying || t.ghost || machine(t) == M_RAILGUARD || t.def->move.speed <= 0) continue;
			const double d = dist(t.x, t.y, p.x, p.y);
			if (d < 620 || m.near_d < 0 || d < m.near_d - 60) { m.near_d = d; m.far_t = 0; } else m.far_t += dt;
			if (m.far_t <= 18 && !(quiet_t_ > 28 && d > 430 && !world.los(t.x, t.y, p.x, p.y))) continue;
			const int g = pick_gate();
			if (g < 0) return;
			t.x = gates[size_t(g)].x; t.y = gates[size_t(g)].y; t.vx = t.vy = 0; m.near_d = dist(t.x, t.y, p.x, p.y); m.far_t = 0; quiet_t_ = 10; regrouped++;
			return;
		}
	}
	// Build, peak, fade, relax: machines come depending on how hard-pressed the player is, not by a stopwatch
	void direct(double dt) {
		regroup(dt);
		int near = 0;
		for (int i : mobs) if (dist(tanks[size_t(i)].x, tanks[size_t(i)].y, me().x, me().y) < 380) near += tanks[size_t(i)].def->boss ? 3 : 1;
		intensity = clampd(intensity + near * 0.018 * dt - (near ? 0.03 : 0.11) * dt, 0, 1.2);
		dir_t_ -= dt; spawn_t_ -= dt;
		const int n = int(mobs.size());
		if (director_ == D_BUILD) {
			if (intensity > 0.82) { director_ = D_PEAK; dir_t_ = 4; }
			else if (spawn_t_ <= 0 && !queue.empty()) {
				int coming = 0;
				for (const Warning &w : warnings) coming += int(w.g.ids.size());
				if (n + coming < std::min<double>(CAP, 9 + wave * 1.7) && spawn_group()) { spawn_t_ = std::max(1.3, 4.4 - wave * 0.16) * (1 + intensity * 0.8); if (n < 3) spawn_t_ *= 0.45; }
			}
		} else if (director_ == D_PEAK) { if (dir_t_ <= 0) { director_ = D_FADE; dir_t_ = 9; } }
		else if (director_ == D_FADE) { if (intensity < 0.4 || n < 3 || dir_t_ <= 0) { director_ = D_RELAX; dir_t_ = 4.5; } }
		else if (dir_t_ <= 0) director_ = D_BUILD;
	}
	void wave_clear() {
		phase = PH_REST; rest_t = rest_max = 24; last_tick_s_ = 99;
		const int bonus = 12 + wave * 2;
		add_scrap(bonus); cores += 1 + (wave > 10); tanks[size_t(player)].stats.score += wave * 50;
		emit(EV_WAVE_CLEAR, 0, 0, wave, bonus);
		if (in_practice()) { end_run(false, -1); return; }
		const bool boss = wave % S.boss_every == 0;
		if (boss) { Dialog d; d.type = DLG_EVAC; d.delay = 1.6; dialogs.push_back(d); }
		open_draft(DT_WAVE, boss ? 1 : 0);
		if (const int round = ability_round(wave); round >= 0) { Dialog d; d.type = DLG_ABILITY; d.rarity = round; d.delay = 0.45; dialogs.push_back(d); }
		event_wave_over();
	}

public:
	int regrouped = 0;

protected:
	// ---------- exploring the valley ----------
	void reveal(double x, double y, int r) {
		const int cx = int(x / TILE), cy = int(y / TILE);
		bool fresh = false;
		for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++) {
			const int X = cx + i, Y = cy + j;
			if (i * i + j * j > r * r || X < 0 || Y < 0 || X >= world.w || Y >= world.h) continue;
			uint8_t &q = explored[size_t(Y * world.w + X)];
			if (!q) { q = 1; fresh = true; }
		}
		if (fresh) explored_ver++;
	}
	void activate(Landmark &q) {
		q.on = true;
		emit(EV_POI_ON, q.x, q.y, 0, 0, 0, q.id);
		if (q.id == POI_MAST) reveal(me().x, me().y, 90);
		else if (q.id == POI_POWER) { for (Lamp &l : lamps) l.off = false; relight(); depot_guns(); }
		else if (q.id == POI_BOMBER) { add_item(G_AIRSTRIKE, 2, false); open_draft(DT_BOMBER, 2); }
		else if (q.id == POI_VAULT) { add_scrap(140); cores += 5; open_draft(DT_VAULT, 2); open_draft(DT_VAULT_2, 1, 0.5); }
	}
	virtual void explore(double dt) {
		Unit &p = tanks[size_t(player)];
		if (!p.alive) return;
		if ((explore_t_ -= dt) <= 0) { explore_t_ = 0.2; reveal(p.x, p.y, fog > 0.5 ? 4 : 7); }
		near_poi = -1;
		for (Landmark &q : pois) {
			const double d = dist(p.x, p.y, q.x, q.y);
			if (!q.found && d < 430) { q.found = true; add_scrap(12); emit(EV_POI_FOUND, q.x, q.y, 0, 0, 0, q.id); }
			if (q.id == POI_REPAIR && q.on && d < 130) p.hp = std::min(p.max_hp, p.hp + p.max_hp * 0.1 * dt);
			if (q.on) continue;
			if (d < 84) { near_poi = q.id; if ((q.id != POI_VAULT || cells_held >= 3) && (q.prog += dt / q.need) >= 1) activate(q); }
			else q.prog = std::max(0.0, q.prog - dt * 0.4);
		}
		for (Cell &c : cells) if (!c.taken && dist(p.x, p.y, c.x, c.y) < p.r() + 26) { c.taken = true; cells_held++; if (cells_held > 3) add_scrap(40); emit(EV_CELL, c.x, c.y, cells_held); }
		for (size_t i = 0; i < caches.size(); i++) {
			Cache &c = caches[i];
			if (!c.on) continue;
			if (c.fall > 0) { if ((c.fall -= dt) <= 0) emit(EV_LANDED, c.x, c.y); continue; }
			if (dist(p.x, p.y, c.x, c.y) >= p.r() + 26) continue;
			c.on = false; c.back = wave + 3;
			const Cache got = c; // drop_item may move the list
			emit(EV_CACHE, got.x, got.y, got.kind);
			if (got.kind == CA_PRIZE) { give_prize(got.which, got.x, got.y); continue; }
			const double k = (got.kind == CA_NORMAL ? 1 : 1.8) * (1 + 0.2 * run.armory[AR_SCAV]);
			drop_metal(got.x, got.y, (10 + wave * 1.2) * k, 20);
			drop_item(got.x + 34, got.y);
			if (got.kind != CA_NORMAL) drop_item(got.x - 34, got.y);
		}
		caches.erase(std::remove_if(caches.begin(), caches.end(), [](const Cache &c) { return c.kind != CA_NORMAL && !c.on; }), caches.end());
		if (phase == PH_REST && near_depot()) p.hp = std::min(p.max_hp, p.hp + p.max_hp * 0.07 * dt);
		if (on(POI_BATTERY)) howitzer(dt);
	}
	void howitzer(double dt) {
		const Landmark &b = pois[POI_BATTERY];
		bat_t_ -= dt; gun_recoil = std::max(0.0, gun_recoil - dt * 36);
		const Unit *best = nullptr;
		double bs = 0;
		for (int i : mobs) {
			const Unit &m = tanks[size_t(i)];
			if (!m.alive || m.ghost || dist(m.x, m.y, me().x, me().y) > 700) continue;
			double s = 0;
			for (int o : mobs) { const Unit &q = tanks[size_t(o)]; if (q.alive && dist(q.x, q.y, m.x, m.y) < 130) s += q.def->cost > 0 ? q.def->cost : 8; }
			if (s > bs) { bs = s; best = &m; }
		}
		if (!best) return;
		gun_aim = rotate_toward(gun_aim, std::atan2(best->y - b.gy, best->x - b.gx), 1.4 * dt);
		if (bat_t_ > 0) return;
		bat_t_ = 7.5; gun_recoil = 16;
		strikes.push_back({ best->x + best->vx * 1.1, best->y + best->vy * 1.1, 120, 60.0 + wave * 7, 1.3, 1.3, player, SL_HOWITZER, b.gx, b.gy });
		emit(EV_LAUNCH, b.gx, b.gy, SL_HOWITZER);
	}
	void smash(const Unit &t) { // bosses do not drive around trees and planks
		const double r = t.r() + 8;
		for (int y = int((t.y - r) / TILE); y <= int((t.y + r) / TILE); y++) for (int x = int((t.x - r) / TILE); x <= int((t.x + r) / TILE); x++) {
			if (x < 1 || y < 1 || x >= world.w - 1 || y >= world.h - 1) continue;
			if (world.tile(x, y) == BRICK) hit_brick(x, y, 1e4);
			const int i = world.prop_at[size_t(y * world.w + x)];
			if (i < 0 || dist(world.props[size_t(i)].x, world.props[size_t(i)].y, t.x, t.y) > r + 20) continue;
			if (world.props[size_t(i)].type == TREE) fell_tree(i);
			else if (world.props[size_t(i)].type == CRATE) damage_prop(i, 1e4, t.id);
			else if (world.props[size_t(i)].fuse <= 0) world.props[size_t(i)].fuse = 0.05;
		}
	}
	void fell_tree(int i) { const Prop p = world.props[size_t(i)]; if (!p.alive) return; world.set_prop_alive(i, false); emit(EV_PROP_GONE, p.x, p.y, TREE, 0, 0, i); }

	// ---------- every step ----------
	void list_mobs() { mobs.clear(); for (int i = MACHINES; i < POOL; i++) if (is_mob(tanks[size_t(i)])) mobs.push_back(i); }
	std::vector<Bullet> fragments_;
	void think_extra(double dt) override {
		bullets.insert(bullets.end(), fragments_.begin(), fragments_.end()); fragments_.clear();
		list_mobs(); fill_hazards();
		for (Unit &t : tanks) { t.bonus_k = 1; t.road_k = 1; t.grip = 1; if (t.alive && !t.flying) ground_effects(t); }
		for (int i = DRONES; i < MACHINES; i++) if (tanks[size_t(i)].alive) { if (i < SENTRIES) think_drone(tanks[size_t(i)], dt); else think_ally(tanks[size_t(i)], dt); }
		run_abilities(dt);
		const std::vector<int> list = mobs;
		for (int i : list) if (tanks[size_t(i)].alive) think(tanks[size_t(i)], dt * pace(tanks[size_t(i)]));
		keep_mirrors(dt);
	}
	void mode_update(double dt) override {
		list_mobs();
		react_t_ -= dt; arc_t_ -= dt; scrap_pop = std::max(0.0, scrap_pop - dt * 4);
		if (combo_t > 0 && (combo_t -= dt) <= 0) combo = 0;
		if (barrier_max > 0 && (barrier_t_ -= dt) <= 0) barrier = std::min(barrier_max, barrier + barrier_max * 0.5 * dt);
		const double want = want_dark();
		darkness += clampd(want - darkness, -0.09 * dt, 0.09 * dt);
		for (size_t i = 0; i < strikes.size(); i++) {
			if ((strikes[i].t -= dt * (strikes[i].src > 0 ? pace(tanks[size_t(strikes[i].src)]) : 1)) > 0) continue;
			const Impact s = strikes[i];
			strikes.erase(strikes.begin() + long(i--));
			land(s);
		}
		for (PlaneFly &q : planes) { q.t += dt; q.x += std::cos(q.a) * q.v * dt; q.y += std::sin(q.a) * q.v * dt; }
		planes.erase(std::remove_if(planes.begin(), planes.end(), [](const PlaneFly &q) { return q.t > 2.8; }), planes.end());
		for (Arc &a : arcs) a.t -= dt;
		arcs.erase(std::remove_if(arcs.begin(), arcs.end(), [](const Arc &a) { return a.t <= 0; }), arcs.end());
		if ((burn_t_ -= dt) <= 0) {
			burn_t_ = 0.4;
			const std::vector<int> list = mobs;
			for (int i : list) { Unit &m = tanks[size_t(i)]; if (m.alive && m.burn_t > 0) { m.burn_t -= 0.4; hurt(m, m.burn_d * 0.4, player, K_BURN); } }
		}
		update_metal(dt);
		update_plates(dt);
		if (state != PLAYING) return;
		explore(dt);
		if ((flow_t_ -= dt) <= 0 && !mobs.empty()) {
			flow_t_ = 0.32;
			const Point aim = flow_to();
			flow_.build(world, aim.x, aim.y, avoid_);
			bool big = false;
			for (int i : mobs) big = big || tanks[size_t(i)].r() > 40;
			if (big) flow_big_.build(world, aim.x, aim.y, avoid_);
		}
		for (int i : mobs) if (tanks[size_t(i)].alive && tanks[size_t(i)].r() > 40) smash(tanks[size_t(i)]);
		update_event(dt);
		for (size_t i = 0; i < warnings.size(); i++) {
			if ((warnings[i].t -= dt) > 0) continue;
			const Warning w = warnings[i];
			warnings.erase(warnings.begin() + long(i--));
			for (size_t k = 0; k < w.g.ids.size(); k++) { const double a = rng.range(0, TAU), r = k ? 34 : 0; spawn_mob(w.g.ids[k], w.x + std::cos(a) * r, w.y + std::sin(a) * r, false, w.g.revenge); }
		}
		if (state != PLAYING) return;
		list_mobs();
		run_battle(dt);
	}
	virtual void run_battle(double dt) {
		if (phase == PH_REST) {
			if (dialogs.empty() && !(event_busy() && rest_t < 4)) rest_t -= dt;
			const int s = int(std::ceil(rest_t));
			if (rest_t <= 3 && rest_t > 0 && s != last_tick_s_) { last_tick_s_ = s; emit(EV_TICK, 0, 0, s); }
			if (rest_t <= 0) start_wave();
		} else {
			wave_t += dt;
			direct(dt);
			if (queue.empty() && mobs.empty() && warnings.empty()) wave_clear();
			else if (queue.empty() && mobs.size() <= 3) for (int i : mobs) minds[size_t(i)].marked = true;
		}
		if (dialogs.empty() || !me().alive || (dialogs[0].delay -= dt) > 0) return;
		Dialog d = dialogs[0];
		dialogs.erase(dialogs.begin());
		if (d.type == DLG_DRAFT) { d.choices = roll_choices(d.rarity); if (d.choices.empty()) return; }
		if (d.type == DLG_ABILITY) { d.choices = roll_abilities(d.rarity); if (d.choices.empty()) return; }
		dialog = d;
	}
	void update_metal(double dt) {
		const Unit &p = me();
		const bool all = phase == PH_REST && wave > 0;
		for (Metal &s : metals) {
			s.t += dt; s.life -= dt;
			const double dx = p.x - s.x, dy = p.y - s.y, d = std::max(1e-6, std::hypot(dx, dy));
			if (p.alive && s.t > 0.35 && (d < magnet || all || s.pull)) { s.pull = true; const double v = 260 + s.t * 260; s.vx = dx / d * v; s.vy = dy / d * v; }
			else { const double k = std::exp(-4 * dt); s.vx *= k; s.vy *= k; }
			s.x += s.vx * dt; s.y += s.vy * dt;
			if (p.alive && s.t > 0.3 && d < p.r() + 16) { add_scrap(s.n); emit(EV_METAL, s.x, s.y, s.n); s.life = 0; }
		}
		metals.erase(std::remove_if(metals.begin(), metals.end(), [](const Metal &s) { return s.life <= 0; }), metals.end());
	}
	void land(const Impact &s) {
		if (s.look == SL_LIGHTNING || s.look == SL_ROD) {
			int tree = -1;
			for (size_t i = 0; i < world.props.size(); i++) if (world.props[i].alive && world.props[i].type == TREE && dist(world.props[i].x, world.props[i].y, s.x, s.y) < 40) tree = int(i);
			emit(EV_BOLT, s.x, s.y, s.r, tree >= 0);
			if (tree >= 0) fell_tree(tree);
			if (s.look == SL_LIGHTNING) { explode(s.x, s.y, s.r, s.dmg, -1, K_EVENT); last_bolt_ = { s.x, s.y }; return; }
		}
		explode(s.x, s.y, s.r, s.dmg, s.src, K_STRIKE);
	}
	Pt last_bolt_{};

	// ---------- a bot in the player's tank: simulated runs, and the picture behind the menu ----------
public:
	void autopilot(const Skill &s) {
		Unit &p = tanks[size_t(player)];
		p.bot = true;
		bots[size_t(player)].init(*this, player, s, data.personalities[0]);
	}
	void mode_goals(Bot &b, std::vector<Goal> &out, int) override {
		if (b.me != player) return;
		const Unit &p = me();
		auto offer = [&](GoalType type, double x, double y, double score) { Goal g; g.type = type; g.x = x; g.y = y; g.score = score * clampd(1.25 - dist(p.x, p.y, x, y) / 3200, 0.2, 1.2); out.push_back(g); };
		const double calm = phase == PH_REST ? 1 : 0.55;
		for (const Cache &c : caches) if (c.on && c.fall <= 0) offer(G_WORK, c.x, c.y, (c.kind == CA_PRIZE ? 95 : 52) * calm);
		for (const Cell &c : cells) if (!c.taken) offer(G_WORK, c.x, c.y, 50 * calm);
		for (const Landmark &q : pois) if (!q.on && (q.id != POI_VAULT || cells_held >= 3)) offer(G_WORK, q.x, q.y, 64 * calm);
		if (phase == PH_REST && p.hp < p.max_hp * 0.8 && wave > 0) offer(G_WORK, depot_yard.x, depot_yard.y, 90);
		if (ev == RE_TRAIN && !train_stopped && lever < 1 && train_x < 34 * TILE) offer(G_WORK, S.ev[RE_TRAIN]["lever"][0].n() * TILE, S.ev[RE_TRAIN]["lever"][1].n() * TILE, 80);
		for (int i : mobs) {
			const Unit &t = tanks[size_t(i)];
			if (machine(t) == M_GENERATOR) offer(G_WORK, t.x, t.y, 125);
			if (machine(t) != M_BASILISK || !minds[size_t(i)].shut) continue;
			const Unit *best = nullptr; double bd = 1e9; // get a mirror between you and its gaze
			for (const Unit &o : tanks) if (o.alive && machine(o) == M_MIRROR) { const double d = dist(o.x, o.y, p.x, p.y) + dist(o.x, o.y, t.x, t.y) * 0.3; if (d < bd) { bd = d; best = &o; } }
			if (best) { const double a = std::atan2(best->y - t.y, best->x - t.x); offer(G_WORK, best->x + std::cos(a) * 80, best->y + std::sin(a) * 80, 190); }
		}
		if (fog > 0.3) for (const Lamp &l : lamps) if (l.off && dist(l.x, l.y, p.x, p.y) < 900) offer(G_WORK, l.x, l.y + 40, 45);
	}
	double target_bias(const Unit &, const Unit &o) const override { return o.team == 1 && minds[size_t(o.id)].shut ? 0.2 : machine(o) == M_GENERATOR ? 1.6 : 1; }
	double shoot_bias(const Unit &o) const override { return o.team == 1 && minds[size_t(o.id)].shut ? -900 : machine(o) == M_GENERATOR ? 260 : 0; }
protected:
	void fill_hazards() { // where the bot should not stand
		hazards.clear();
		if (!me().bot) return;
		for (const Impact &s : strikes) if (s.src != player && s.t < 1.2) hazards.push_back({ s.x, s.y, s.x, s.y, s.r });
		for (const Fire &f : fires) hazards.push_back({ f.x, f.y, f.x, f.y, f.r + 10 });
		if (ev == RE_CRASH && (ev_stage == ST_ALARM || plane_front_ >= 0) && ev_line.size() == 2) hazards.push_back({ ev_line[0].x, ev_line[0].y, ev_line[1].x, ev_line[1].y, 100 });
		if (ev == RE_TORNADO && ev_stage == ST_GOING) { const Pt q = tornado_at(ev_t + 3); hazards.push_back({ tx, ty, q.x, q.y, 260 }); }
		if (ev == RE_SINKHOLE && ev_stage == ST_ALARM) for (size_t i = 1; i < ev_line.size(); i++) hazards.push_back({ ev_line[i - 1].x, ev_line[i - 1].y, ev_line[i].x, ev_line[i].y, 80 });
		if (ev == RE_TRAIN && ev_stage == ST_GOING && !train_stopped) hazards.push_back({ train_x, track_y, train_x + 500, track_y, 60 });
	}

	// ---------- machines.hpp ----------
	void think(Unit &t, double dt);
	void think_sentry(Unit &t, double dt);
	void think_drone(Unit &t, double dt);
	int nearest_mob(double x, double y, double range) const;
	int mob_target(const Unit &t) const;
	Pt go(const Unit &t, const Mind &m, double d) const;
	Pt hold(const Unit &t, const Mind &m, double d, double near, double far) const;
	bool charger(Unit &t, Mind &m, const Unit &tg, double d, double dt, double range, double wind_up, double length, Pt &out);
	void bullet(const Unit &t, double x, double y, double a, double dmg, double speed = 0, double life = 0, double r = 0, double splash = -1);
	void volley(Unit &t, int n, double spread, double base, double speed = 0);
	void rockets(Unit &t, const Unit &tg, int n);
	void summon(Unit &t, int id, int n);
	void machine_gone(Unit &v, int m);
	void update_plates(double dt);
	Pt mind_skitter(Unit &, Mind &, Unit &, double, double);
	Pt mind_raider(Unit &, Mind &, Unit &, double, double);
	Pt mind_lancer(Unit &, Mind &, Unit &, double, double);
	Pt mind_brute(Unit &, Mind &, Unit &, double, double);
	Pt mind_mortar(Unit &, Mind &, Unit &, double, double);
	Pt mind_mender(Unit &, Mind &, Unit &, double, double);
	Pt mind_carrier(Unit &, Mind &, Unit &, double, double);
	Pt mind_jugg(Unit &, Mind &, Unit &, double, double);
	Pt mind_overseer(Unit &, Mind &, Unit &, double, double);
	Pt mind_goliath(Unit &, Mind &, Unit &, double, double);
	Pt mind_stowaway(Unit &, Mind &, Unit &, double, double);
	Pt mind_stormcaller(Unit &, Mind &, Unit &, double, double);
	Pt mind_kite(Unit &, Mind &, Unit &, double, double);
	Pt mind_lurker(Unit &, Mind &, Unit &, double, double);
	Pt mind_burrower(Unit &, Mind &, Unit &, double, double);
	Pt mind_railguard(Unit &, Mind &, Unit &, double, double);

	// ---------- bosses.hpp ----------
	Pt mind_warden(Unit &, Mind &, Unit &, double, double);
	Pt mind_basilisk(Unit &, Mind &, Unit &, double, double);
	void mind_generator(Unit &, Mind &, Unit &, double, double);
	void mind_nest(Unit &, Mind &, Unit &, double, double);
	void mind_bastion(Unit &, Mind &, Unit &, double, double);
	Pt mind_colossus(Unit &, Mind &, Unit &, double, double);
	void raise_generators(Unit &t, Mind &m, int n);
	void set_armor(Unit &t, Mind &m, bool shut, int parts);
	bool post_place(double from, double to, double apart, int kind, Pt &out);
	void keep_mirrors(double dt);
	bool gaze(Unit &t, Mind &m, double dmg, bool show);
	void split(Unit &t);
	void start_practice();
	double mirror_t_ = 0;

	// ---------- run_events.hpp ----------
	void draw_events();
	void begin_event(int which);
	void event_goes();
	void end_event();
	void event_for_wave();
	void event_wave_over();
	void add_event_machines(std::vector<std::pair<int, int>> &groups);
	bool spawn_event_group(const Group &g);
	void update_event(double dt);
	void ground_effects(Unit &t);
	void give_prize(int which, double x, double y);
	void put_prize(int which, double x, double y);
	void clear_out(const std::vector<int> &tiles, double dmg);
	void rebuild_avoid();
	void build_track();
	void stop_train(bool shot);
	int ev_cleared_ = 0, quakes_ = 0;
	double avoid_t_ = 0, core_t_ = 0, plane_front_ = 0, train_stop_ = 0;
	std::bitset<MAX_TANKS> plane_hit_;
	void run_storm(double dt);
	void run_tornado(double dt);
	void run_train(double dt);
	bool rail_free(double x) const;

public:
	std::vector<int> wreck_tiles, pit_tiles, rock_tiles;
	int tunnel_a = -1, tunnel_b = -1;
	Pt tornado_at(double t) const;                   // where it will be t seconds after it touched down
	double tornado_time() const { return S.ev[RE_TORNADO]["time"].n(60); }
};
} // namespace tt
#include "machines.hpp"
#include "bosses.hpp"
#include "abilities.hpp"
#include "run_events.hpp"
#include "mission.hpp"
