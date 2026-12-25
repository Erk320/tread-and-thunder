class_name Progress
# Experience, levels and what they unlock (data/progress.json, skins in data/tanks.json). Only looks: nothing here makes a tank stronger.
const LOOKS := ["flag", "tracks", "lamp", "horn", "boom", "wreck"]
const LAMPS := [Color(1, 0.93, 0.8), Color(1, 0.72, 0.32), Color(0.62, 1, 0.6), Color(0.6, 0.86, 1), Color(0.86, 0.66, 1)]
static var last := {} # what the last battle brought, for the result page

static func data() -> Dictionary:
	return Art.json("progress")

# { level, into, need } for this many points
static func info(xp: int) -> Dictionary:
	var level := 1
	var need := int(data().first)
	while xp >= need:
		xp -= need
		level += 1
		need += int(data().step)
	return { level = level, into = xp, need = need }

static func level() -> int:
	return info(Settings.xp).level

static func rank(lv: int) -> String:
	var r: Array = data().ranks
	return r[mini((lv - 1) / 2, r.size() - 1)]

# does the player have this skin
static func has_skin(s: Dictionary) -> bool:
	if s.has("level"): return level() >= int(s.level)
	var all := Campaign.all()
	match s.id:
		"sandstorm": return _act(1)
		"aurora": return _act(2)
		"machine": return _act(3)
		"laurel": return Campaign.total() >= (all.size() - 1) * 3
		"tempest": return Settings.lived & 63 == 63
	return true

static func _act(n: int) -> bool:
	var all := Campaign.all()
	for i in all.size(): if int(all[i].act) == n and not Campaign.medals(i) & Campaign.DONE: return false
	return true

static func how(s: Dictionary) -> String:
	return Ui.tr_("Level %d") % int(s.level) if s.has("level") else Ui.tr_(s.from)

static func options(look: String) -> Array:
	return data().looks[look].options

static func has_look(look: String, i: int) -> bool:
	return level() >= int(options(look)[i][1])

# everything the player has now, as names; used to find out what is new
static func owned() -> Array:
	var list := []
	for s in Art.json("tanks").skins: if has_skin(s): list.append([Ui.tr_("Skin"), s.name])
	for k in LOOKS: for i in options(k).size(): if has_look(k, i): list.append([Ui.tr_(data().looks[k].name), options(k)[i][0]])
	return list

# a saved choice that is not open (or no longer known) falls back to the plain one
static func check() -> void:
	if not has_skin(Art.skin(Settings.skin)): Settings.skin = "standard"
	Settings.skin = Art.skin(Settings.skin).id
	for k in LOOKS: if Settings.read(k) >= options(k).size() or not has_look(k, Settings.read(k)): Settings.write(k, 0)

# after a battle: counts the points, saves, and keeps what is new for the result page
static func bank(view: BattleView, mission: String, practice: bool) -> void:
	last = {}
	if practice or view.settings.get("attract", false): return
	var before := owned()
	var xp: Dictionary = data().xp
	var from := Settings.xp
	var lines := [] # [what for, points]
	var medals := 0
	if view.mission:
		var r: Dictionary = view.core.mission_result()
		if r.won: lines.append([Ui.tr_("Mission complete"), int(xp.mission)])
		medals = Campaign.bank(mission, r)
		var n := (medals & 1) + (medals >> 1 & 1) + (medals >> 2 & 1)
		if n: lines.append([Ui.tr_("New medals"), n * int(xp.medal)])
		lines.append([Ui.tr_("Machines destroyed"), mini(60, r.kills * 2)])
	elif view.run:
		var r: Dictionary = view.core.run_result()
		lines.append([Ui.tr_("Waves"), int(r.cleared * xp.wave)])
		lines.append([Ui.tr_("Bosses"), int(r.bosses * xp.boss)])
		if r.evac: lines.append([Ui.tr_("Evacuated"), int(xp.evac)])
	else:
		var res: PackedFloat32Array = view.core.results()
		var mine := func(k: int) -> int: return int(res[view.player * S.PER_RESULT + k])
		var time: float = view.state[S.TIME]
		lines.append([Ui.tr_("Finished"), int(xp.finish * clampf(time / xp.short, 0, 1))])
		if view.won() > 0: lines.append([Ui.tr_("Victory"), int(xp.win * clampf(time / 60, 0, 1))])
		elif view.won() == 0: lines.append([Ui.tr_("Draw"), int(xp.win * 0.5 * clampf(time / 60, 0, 1))])
		lines.append([Ui.tr_("Kills"), int(mine.call(S.T_KILLS) * xp.kill)])
		lines.append([Ui.tr_("Assists"), int(mine.call(S.T_ASSISTS) * xp.assist)])
		lines.append([Ui.tr_("Sectors"), int(mine.call(S.T_CAPTURES) * xp.capture)])
		lines.append([Ui.tr_("Repaired"), int(mine.call(S.T_REPAIRED) / xp.repaired_per)])
	lines = lines.filter(func(l): return l[1] > 0)
	var sum := 0
	for l in lines: sum += l[1]
	sum = roundi(sum * xp.hardness[maxi(0, Menu.LEVELS.find(view.settings.difficulty))])
	Settings.xp += sum
	Settings.battles += 1
	var fresh := owned().filter(func(o): return not o in before)
	last = { gained = sum, lines = lines, before = from, after = Settings.xp, fresh = fresh, medals = medals, up = info(Settings.xp).level > info(from).level }
	Settings.save()
