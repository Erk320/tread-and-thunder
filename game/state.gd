class_name S
# Names for the numbers in the list that BattleCore.frame() returns. Same order as core/src/battle_core.cpp and battle.hpp;
# tests/battle_smoke.gd checks that both sides agree on the sizes.
const LAYOUT := [28, 42, 4, 6, 6, 5, 4, 117, 8, 14, 44, 10, 4, 3, 3, 21, 4, 4, 90, 49, 6, 4, 4, 4, 12] # head, tank, bullet, mine, item, scrap, spot, number of event types, roster, result, then Frontline: head, zone, strike, drop, plane, site, smoke, intel, then Survival: head, fixed lists, cache, warning, plate, then things on the map: head, thing

# the head of the list
enum { TIME, STATE, COUNTDOWN, TIME_LEFT, SCORE_BLUE, SCORE_RED, TANKS, BULLETS, MINES, ITEMS, SCRAPS, SPOTS, VERSION, PLAYER, STAR, TIME_SCALE, STEPS, END_T, AIMING, AIM_X, AIM_Y, FX_LOW, FX_MID, FX_HIGH, FX_LIGHT, FRONT, SURV, THINGS }
const HEAD := 28
enum { WAITING, PLAYING, ENDED }

# one tank
enum { X, Y, ANGLE, TURRET, TREAD_L, TREAD_R, SPEED, HP, MAX_HP, SHIELD, ALIVE, RESPAWN, PROTECT, RECOIL, FLASH, HEAT, ALPHA, SEEN, FIRE_T, RELOAD,
	ABILITY_T, ABILITY_MAX, WEAPON, WEAPON_T, P_SPEED, P_RAPID, P_DAMAGE, P_CLOAK, SHIELD_T, DASH_T, KILLS, DEATHS, ASSISTS, SCORE, FRAGS, STREAK, KILLED_BY, CLASS, MARKED, SLOWED, ELITE, BITS }
const PER_TANK := 42
enum { STUNNED = 1, BURNING = 2, PLATE_GONE = 4, GHOST = 8, SCENERY = 16, ON_MAP = 32, BOSS = 64, FLYING = 128, MIRAGE = 256, REVENGE = 512, SHUT = 1024, LOOSE = 2048, BRAKED = 4096 } # in BITS
const PER_BULLET := 4
const PER_MINE := 6
const PER_ITEM := 6
const PER_SCRAP := 5
const PER_SPOT := 4
enum { R_CLASS, R_TEAM, R_COLOUR, R_SKIN, R_NAME, R_PLAYER, R_SQUAD, R_TURRET_OF } # BattleCore.roster(), fixed for the whole battle
const PER_ROSTER := 8
enum { T_KILLS, T_DEATHS, T_ASSISTS, T_SCORE, T_DAMAGE, T_SHOTS, T_HITS, T_BEST, T_OWN_GOALS, T_REPAIRED, T_SHIELDED, T_SPOTTED, T_CAPTURES, T_CLASS } # BattleCore.results()
const PER_RESULT := 14

# Frontline: a block of its own that starts at state[FRONT] (0 = another mode)
enum { F_KILLS_RULE, F_SIZE, F_TICKETS_MAX, F_TICKETS, F_TICKETS_RED, F_KILLS, F_KILLS_RED, F_OWN, F_OWN_RED, F_BLEED, F_RADAR, F_WEATHER,
	F_DEPLOY, F_DEPLOY_ZONE, F_DEPLOY_TANK, F_DEPLOY_T, F_OPEN_ZONES, F_NO_GUARDIAN, F_SQUAD, F_SQUAD_ZONE, F_ORDER, F_ORDER_T, F_LOB, F_LOB_X, F_LOB_Y, F_HEALED_BY, F_HEALS,
	F_GUN_LIFE, F_MARKED, F_LANCE, F_OBJECTIVE, F_HELP, F_DRAWN, F_ZONES, F_STRIKES, F_DROPS, F_PLANES, F_SITES, F_SMOKES, F_INTEL }
const F_HEAD := 44
enum { Z_X, Z_Y, Z_R, Z_OWNER, Z_PROG, Z_BLUE, Z_RED, Z_FLASH, Z_CONTESTED, Z_MOVING }
const PER_ZONE := 10
const PER_STRIKE := 4
const PER_DROP := 3
const PER_PLANE := 3
enum { P_KIND, P_SIDE, P_STATE, P_HP, P_T, P_WARN, P_X, P_Y, P_DIR, P_FRONT, P_REACH, P_BOX = 15, P_WORK = 19 }
const PER_SITE := 21
const PER_SMOKE := 4
const PER_INTEL := 4
enum { SITE_READY, SITE_ALARM, SITE_MOVING, SITE_DONE }
enum { TRUCK, TOWER, LOGS, SILO, BRIDGE, WEATHER } # battlefield events
const TURRET_CLASS := 7

# Survival: a block of its own that starts at state[SURV] (0 = another mode)
enum { V_PHASE, V_WAVE, V_NAME, V_TOTAL, V_LEFT, V_SCRAP, V_POP, V_CORES, V_KILLS, V_COMBO, V_COMBO_T, V_BOSSES, V_LIVES, V_CELLS, V_NEAR_POI, V_REST, V_REST_MAX, V_DARK, V_BARRIER, V_BARRIER_MAX,
	V_DIALOG, V_TITLE, V_RARITY, V_WAGON, V_CHOICE, V_CHOICE_2, V_CHOICE_3, V_REROLL, V_REROLLS, V_SLOT_MAX, V_NEAR, V_PROTO, V_ROD, V_SYNERGY, V_EXPLORED, V_GUN_AIM, V_GUN_RECOIL, V_BOSS,
	V_EVENT, V_STAGE, V_EVENT_T, V_SPOT, V_RAIN, V_FOG, V_FLOOD, V_WIND, V_QUAKE, V_TX, V_TY, V_LEVER, V_TRAIN, V_CAN_START, V_ROOFS, V_WAGON_SHOP, V_BOUGHT, V_GATES, V_TRAIN_END,
	V_FALLING, V_FALL_X, V_FALL_Y, V_FALL_Z, V_FALL_A, V_DARK_LAMPS, V_SLOTS, V_CACHES, V_CELL_LIST, V_WARNINGS, V_PLANES, V_PLATES,
	V_KITS, V_KIT, V_OPEN = 82, V_PARTS, V_BRAKE, V_PRACTICE, V_BEAM, V_MISSION = 89 } # V_KIT: three times ability, seconds left, all seconds, level
const PER_KIT := 4
const V_HEAD := 90
const V_LEVELS := 90 # 21 numbers: the level of each module
const V_PRICES := 111 # 10 numbers
const V_POIS := 121 # 6 times progress, is it on, was it found
const V_LISTS := 139 # here the lists begin: slots, caches, cells, warnings, planes, plates
const PER_POI := 3
# a mission of the campaign: V_MISSION says where this begins. After it come the trucks (which tank) and the supply crates (x, y)
enum { M_STEP, M_STEPS, M_TYPE, M_X, M_Y, M_R, M_PROGRESS, M_LEFT, M_DEATHS, M_SPARE, M_BONUS_NOW, M_BONUS_NEED, M_TARGETS, M_TRUCKS, M_TRUCKS_ALL, M_POST, M_POST_PART, M_HALTED, M_WON, M_HEAL, M_WHAT, M_BONUS, M_NEED, M_CONVOY, M_CRATES }
enum { GO, KILL, STAY, GUARD, CONVOY, RACE, DO } # what a step asks for
const BO_POST := 6
const M_HEAD := 28
const PER_SLOT := 2 # type, how many
const PER_CACHE := 6 # x, y, kind, which event, is it there, height
const PER_CELL := 3 # x, y, taken
const PER_WARNING := 4 # x, y, seconds, gate
const PER_PLATE := 4 # x, y, seconds, landed
enum { REST, WAVE }
enum { NO_DIALOG, DRAFT, SHOP, EVAC, LEARN_ONE }
enum { CHOOSE, REROLL, SKIP, BUY, CLOSE, EVACUATE, OPEN_SHOP, USE_SLOT, NEXT_WAVE, USE_ROD, LEAVE, LEARN } # BattleCore.act()
enum { MAST, POWER, BATTERY, REPAIR_BAY, BOMBER, VAULT }
enum { CA_NORMAL, CA_SUPPLY, CA_PRIZE, CA_HIDDEN }
enum { STORM, CRASH, TORNADO, FOG, SINKHOLE, TRAIN } # run events
enum { ST_NONE, ST_ALARM, ST_GOING, ST_AFTER }
enum { NOTE_FULL, NOTE_EARLY, NOTE_CHAIN, NOTE_ARMOR_FULL, NOTE_WITHDRAWN }
const MACHINE_CLASS := 8
const MACHINES := ["skitter", "raider", "lancer", "brute", "mortar", "mender", "carrier", "jugg", "overseer", "goliath", "sentry", "drone", "stowaway", "stormcaller", "kite", "lurker", "burrower", "railguard", "engine", "wagon", "warden", "basilisk", "generator", "mirror", "truck", "post", "nest", "bastion", "colossus"]
const BOSS_MACHINES := [7, 8, 9, 20, 21, 28]
const ABILITIES := ["", "dash", "barrage", "mine", "shieldwave", "turret", "lance", "smoke", "shock", "salvo", "repair", "overdrive", "well", "beam", "brake", "ironclad"]
const UPGRADE := 100 # a card that improves an ability: this plus its number
const PROTOTYPES := ["rod", "turbine", "thermal", "drill"]
const RUN_EVENTS := ["storm", "crash", "tornado", "fog", "sinkhole", "train"]
const PLACES := ["mast", "power", "battery", "repair", "bomber", "vault"]

# things on the map that can be used: a block that starts at state[THINGS] (0 = this map has none)
const A_HEAD := 4 # how many, seconds everybody is seen (gong)
enum { X_KIND, X_STATE, X_T, X_MAX, X_HP, X_POS, X_NEXT, X_X, X_Y, X_FRONT, X_BURNING, X_LINK } # X_FRONT: train = how far, pump = radius of the oil, lighthouse = angle
const PER_FEATURE := 12
enum { PUMP, LEDGE, ICE, PLATE, LEVER, LAVA_SWITCH, SLUICE, CRANE, RAIL_TRAIN, GONG, BEAM, GLASS, STEAM }
enum { FS_READY, FS_ALARM, FS_ON, FS_REST }

# events: type, x, y, a, b, c, id, id2
enum { EV_NONE, EV_SHOT, EV_BARRAGE, EV_DASH, EV_MINE_DROP, EV_MINE_ARMED, EV_HIT, EV_HURT, EV_SHIELD_HIT, EV_WALL_HIT, EV_PROP_HIT, EV_BOUNCE, EV_CLASH, EV_FADE, EV_SPLASH, EV_EXPLOSION,
	EV_RAIL, EV_BRICK, EV_PROP_GONE, EV_PROP_BACK, EV_ITEM, EV_PICKUP, EV_SCRAP, EV_KILL, EV_SPAWN, EV_TELEPORT, EV_BOOST, EV_SIZZLE, EV_DENIED, EV_COUNT, EV_TICK, EV_NEWS, EV_SAY, EV_END, EV_BRICK_HURT, EV_PROP_HURT,
	EV_ZONE, EV_WARN, EV_ARTILLERY, EV_WHISTLE, EV_PLANE, EV_CRATE, EV_LOB, EV_SMOKE, EV_SHIELD_WAVE, EV_TURRET_UP, EV_TURRET_GONE, EV_LANCE, EV_ARMOR, EV_SPOTTED, EV_AWARD, EV_HEALED, EV_ORDER, EV_TIP,
	EV_SITE_HIT, EV_SITE_ALARM, EV_SITE_GO, EV_SITE_WORK,
	EV_WAVE, EV_WAVE_CLEAR, EV_BOSS, EV_BOSS_DOWN, EV_NEW_MACHINE, EV_METAL, EV_NOTE, EV_GEAR, EV_POI_FOUND, EV_POI_ON, EV_CELL, EV_CACHE, EV_LANDED, EV_GATE, EV_LAUNCH,
	EV_AIRSTRIKE, EV_CHARGE, EV_STALL, EV_SUMMON, EV_HATCH, EV_EMP, EV_BLAST, EV_ARC, EV_SPARE, EV_FITTED, EV_SYNERGY, EV_BOUGHT, EV_REFUSED, EV_CRIT, EV_SENTRY,
	EV_LAMP, EV_RUN_OVER, EV_WALL_GONE, EV_PROP_MOVED, EV_RUN_HINT, EV_RUN_ALARM, EV_RUN_GO, EV_RUN_END, EV_RUN_PRIZE, EV_BOLT, EV_QUAKE, EV_BURST, EV_THROW, EV_PLATE, EV_ROOF,
	EV_ABILITY, EV_LEARNED, EV_BOSS_ARMOR, EV_GAZE, EV_MIRROR, EV_SPLIT, EV_LOOSE,
	EV_FEATURE_HIT, EV_FEATURE_ALARM, EV_FEATURE_GO, EV_FEATURE_END, EV_FEATURE_READY, EV_MISSION, EV_GLASS, EV_TOTAL }
const PER_EVENT := 8
enum { NEWS_MINUTE, NEWS_FIRST_BLOOD, NEWS_DOMINATING, NEWS_MULTI, NEWS_STREAK, NEWS_REVENGE, NEWS_SHUTDOWN, NEWS_DESTROYED, NEWS_LEAD, NEWS_LOST_LEAD }
enum { KIND_SHELL, KIND_MISSILE, KIND_RAIL, KIND_MINE, KIND_BARREL, KIND_LAVA, KIND_STRIKE, KIND_EVENT }
enum { NO_WEAPON, TRIPLE, HOMING, RICOCHET, RAILGUN }

# flags for BattleCore.frame()
const AIMING_FLAG := 1
const FIRE := 2
const ABILITY := 4
const TAP := 8
const ASSIST := 16
const MOUSE := 32
const PAD := 64
const ABILITY_2 := 128 # only in Survival
const ABILITY_3 := 256

const POWERS := ["repair", "shield", "speed", "triple", "rapid", "homing", "ricochet", "damage", "cloak", "railgun"]
const GEAR := { 12: "airstrike", 13: "sentry", 14: "emp", 15: "mines" }

static func thing(type: int) -> String: # the name of a power-up or a piece of gear
	return POWERS[type] if type < POWERS.size() else GEAR.get(type, "repair")
