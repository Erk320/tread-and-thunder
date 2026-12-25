class_name S
# Names for the numbers in the list that BattleCore.frame() returns. Same order as core/src/battle_core.cpp and battle.hpp;
# tests/battle_smoke.gd checks that both sides agree on the sizes.
const LAYOUT := [28, 40, 4, 6, 6, 5, 4, 36] # head, tank, bullet, mine, item, scrap, spot, number of event types

# the head of the list
enum { TIME, STATE, COUNTDOWN, TIME_LEFT, SCORE_BLUE, SCORE_RED, TANKS, BULLETS, MINES, ITEMS, SCRAPS, SPOTS, VERSION, PLAYER, STAR, TIME_SCALE, STEPS, END_T, AIMING, AIM_X, AIM_Y, FX_LOW, FX_MID, FX_HIGH, FX_LIGHT }
const HEAD := 28
enum { WAITING, PLAYING, ENDED }

# one tank
enum { X, Y, ANGLE, TURRET, TREAD_L, TREAD_R, SPEED, HP, MAX_HP, SHIELD, ALIVE, RESPAWN, PROTECT, RECOIL, FLASH, HEAT, ALPHA, SEEN, FIRE_T, RELOAD,
	ABILITY_T, ABILITY_MAX, WEAPON, WEAPON_T, P_SPEED, P_RAPID, P_DAMAGE, P_CLOAK, SHIELD_T, DASH_T, KILLS, DEATHS, ASSISTS, SCORE, FRAGS, STREAK, KILLED_BY }
const PER_TANK := 40
const PER_BULLET := 4
const PER_MINE := 6
const PER_ITEM := 6
const PER_SCRAP := 5
const PER_SPOT := 4

# events: type, x, y, a, b, c, id, id2
enum { EV_NONE, EV_SHOT, EV_BARRAGE, EV_DASH, EV_MINE_DROP, EV_MINE_ARMED, EV_HIT, EV_HURT, EV_SHIELD_HIT, EV_WALL_HIT, EV_PROP_HIT, EV_BOUNCE, EV_CLASH, EV_FADE, EV_SPLASH, EV_EXPLOSION,
	EV_RAIL, EV_BRICK, EV_PROP_GONE, EV_PROP_BACK, EV_ITEM, EV_PICKUP, EV_SCRAP, EV_KILL, EV_SPAWN, EV_TELEPORT, EV_BOOST, EV_SIZZLE, EV_DENIED, EV_COUNT, EV_TICK, EV_NEWS, EV_SAY, EV_END, EV_BRICK_HURT, EV_PROP_HURT, EV_TOTAL }
const PER_EVENT := 8
enum { NEWS_MINUTE, NEWS_FIRST_BLOOD, NEWS_DOMINATING, NEWS_MULTI, NEWS_STREAK, NEWS_REVENGE, NEWS_SHUTDOWN, NEWS_DESTROYED, NEWS_LEAD, NEWS_LOST_LEAD }
enum { KIND_SHELL, KIND_MISSILE, KIND_RAIL, KIND_MINE, KIND_BARREL, KIND_LAVA }
enum { NO_WEAPON, TRIPLE, HOMING, RICOCHET, RAILGUN }

# flags for BattleCore.frame()
const AIMING_FLAG := 1
const FIRE := 2
const ABILITY := 4
const TAP := 8
const ASSIST := 16
const MOUSE := 32
const PAD := 64

const POWERS := ["repair", "shield", "speed", "triple", "rapid", "homing", "ricochet", "damage", "cloak", "railgun"]
