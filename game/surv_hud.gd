class_name SurvHud
extends RefCounted
# The part of the display that only Survival has: waves, scrap, gear, landmarks, warnings, the explored map, and the screens for modules, the workshop and evacuation.
# Draws on the Hud's canvas. Things that can be tapped go into controls.taps, which is filled again for every picture.
const DANGER := Color("ff5a3e")
const AMBER := Color("ffb02e")
const GREEN := Color("7ee08a")
const SCRAP := Color("f3dc9a")
const CELL := Color("7ff0ff")
const DARK := Color(0.08, 0.075, 0.06, 0.72)
const ELITES := [Color.WHITE, Color("4fd8ff"), Color("ffd23a"), Color("ff7a3e")]
const FOUND := ["Get it transmitting to spot machines and call supplies", "Start it to light the valley", "Its howitzer still turns", "Reopen it for free repairs", "There may be something worth salvaging", "It needs three power cells from around the valley"]
const AWAKE := ["Machines now show on the map, and supplies drop every wave", "Road lamps are lit and the depot guns are online", "The howitzer fires on crowds near you", "Park here to repair at any time", "Two airstrikes and a prototype module", "Sealed since before the war"]
const WORKING := ["Raising the signal", "Starting the windmill", "Loading the howitzer", "Opening the repair bay", "Salvaging the bomber", "Opening the vault"]
const SPECIAL := ["Swift", "Armored", "Volatile"]
const TIERS := [{}, { n = "Standard", c = "d8b04a" }, { n = "Strong", c = "5fb8ff" }, { n = "Outstanding", c = "ff7ab8" }] # abilities, by quality
const POWER := Color("5fc8ff") # generators of the Warden
const MIRROR := Color("ffe08a")
const TIP_RETURN := 1000 # a tip about a boss that came back
const ON_THE_MOVE := [S.CRASH, S.TORNADO, S.SINKHOLE, S.TRAIN] # events with a place to stay away from
var hud: Hud
var view: BattleView
var controls: Controls
var big := false # is the big map open
var _ground: Texture2D = load("res://art/previews/blackout_map.webp") if ResourceLoader.exists("res://art/previews/blackout_map.webp") else null
var _data: Dictionary = Art.json("survival")
var _runs: Dictionary = Art.json("runs")
var _modules: Array = _data.modules.keys()
var _places: Array = []
var _gates: Array = []
var _fog: ImageTexture
var _seen := PackedByteArray()
var _seen_ver := -1
var _tips: Array[int] = [] # machines that were seen for the first time
var _tip_t := 0.0
var _toast := {}
var _open_t := 0.0 # how long a screen has been open: no taps in the first moment
var _was := 0
var _focus := 0
var _slot := 0
var _swap := -1 # the ability that was chosen while all three places are taken
var _choices := [] # [Rect2, what to do] of the open screen
var _boss_hp := 1.0
var _mouse_free := false
var _marked: Array[Vector2] = [] # the points of _mark in this frame
var _under := 0.0 # where the numbers on the right end

func _init(h: Hud) -> void:
	hud = h
	view = h.view
	controls = h.controls

func start() -> void:
	_places = view.map.data.get("pois", [])
	_gates = view.map.data.get("gates", [])
	_tips.clear()
	_toast.clear()
	_seen_ver = -1
	_fog = null
	big = false
	_was = 0
	_boss_hp = 1.0

func v(k: int) -> float:
	return view.state[view.at_run + k]

func level(m: int) -> int:
	return int(v(S.V_LEVELS + m))

func _on(poi: int) -> bool:
	return v(S.V_POIS + poi * S.PER_POI + 1) > 0

func _found(poi: int) -> bool:
	return v(S.V_POIS + poi * S.PER_POI + 2) > 0

func _place(poi: int) -> Vector2:
	return Vector2(_places[poi].x, _places[poi].y) * 64

func _rarity(m: int) -> Dictionary:
	return _data.rarity[_data.modules[_modules[m]].rarity]

func _far(at: Vector2) -> String:
	return hud.tr("%d m") % roundi(at.distance_to(view.tank_at(view.player)) / 10)

func _explored(at: Vector2) -> bool:
	var i := (int(at.y / 64) * view.map.w + int(at.x / 64)) * 2 + 1
	return i >= 0 and i < _seen.size() and _seen[i] == 0

func toast(text: String, time := 4.0, colour := Color("ffe9a8")) -> void:
	_toast = { text = text, t = time, colour = colour }

func wave_title(i: int) -> String:
	if i < _data.waves.size(): return hud.tr(_data.waves[i].n)
	i -= _data.waves.size()
	if i < _data.late_wave_themes.size(): return hud.tr(_data.late_wave_themes[i].n)
	i -= _data.late_wave_themes.size()
	var order: Array = _runs.bosses.order
	return boss_name(order[i % order.size()], i >= order.size())

func _tip_first(tip: int) -> void: # what a boss does cannot wait
	_tips.erase(tip)
	_tips.push_front(tip)
	_tip_t = 0

func boss_name(id: String, revenge: bool) -> String:
	return hud.tr(_runs.bosses.returns[id].name if revenge else BattleView.about(id).name)

func _ability(i: int) -> Dictionary:
	return _runs.abilities[S.ABILITIES[i]]

func act(what: int, value := 0) -> void:
	if not view.core.act(what, value) and what == S.USE_ROD: Sound.play_here("denied")

# ---------- things that happened ----------
func event(e: PackedFloat32Array, i: int) -> void:
	var at := Vector2(e[i + 1], e[i + 2])
	var a := int(e[i + 3])
	var b := int(e[i + 4])
	var id := int(e[i + 6])
	match int(e[i]):
		S.EV_WAVE:
			hud._news.clear()
			hud.say(hud.tr("Wave %d") % a, wave_title(b), Color("ff9a7a"), 2.0)
		S.EV_WAVE_CLEAR: hud.say(hud.tr("Wave cleared"), hud.tr("+%d scrap") % b, GREEN, 1.5)
		S.EV_BOSS:
			hud.say(boss_name(S.MACHINES[a], b > 0), hud.tr("It is back, and it has learned") if b else hud.tr("Boss"), DANGER, 2.6)
			_boss_hp = 1.0
			if b: _tip_first(TIP_RETURN + a)
			elif view.settings.get("practice", -1) >= 0: _tip_first(a)
		S.EV_LEARNED: toast(hud.tr("%s, level %d") % [hud.tr(_ability(a).name), int(e[i + 5])] if e[i + 5] > 1 else hud.tr("New ability: %s") % hud.tr(_ability(a).name), 2.6, Color(TIERS[int(_ability(a).tier)].c))
		S.EV_BOSS_ARMOR:
			if a == 0: hud.say(hud.tr("The armor is open"), hud.tr("Attack!"), GREEN, 1.8, 40)
			elif b > 0: toast(hud.tr("Its armor is closed. Destroy %d shield generators.") % b, 5.0, POWER)
			else: toast(hud.tr("Its armor is closed. Lure its gaze into a mirror."), 4.5, MIRROR)
		S.EV_SPLIT: toast(hud.tr("Two of them are mirages"), 4.0, Color("ff9ab8"))
		S.EV_LOOSE: hud.say(hud.tr("It throws off its armor"), hud.tr("Open from every side now, but fast"), DANGER, 2.4, 38)
		S.EV_BOSS_DOWN: hud.say(hud.tr("%s destroyed") % boss_name(S.MACHINES[a], id >= 0 and int(view.state[S.HEAD + id * S.PER_TANK + S.BITS]) & S.REVENGE), hud.tr("+%d cores") % b, Ui.GOLD, 2.4)
		S.EV_NEW_MACHINE:
			if a in S.BOSS_MACHINES: _tip_first(a)
			elif not a in _tips: _tips.append(a)
		S.EV_NOTE:
			var text: String = [hud.tr("No free slot: +%d scrap") % b if a == 0 else "", hud.tr("Early start: +%d scrap") % b if a == 1 else "", hud.tr("%d in a row: +%d scrap") % [int(e[i + 5]), b] if a == 2 else "", hud.tr("The armor is full"), hud.tr("It drove off")][a]
			_float(text, at, Ui.GOLD if a < 3 else Ui.CREAM)
		S.EV_GEAR: _float(hud.tr(hud._items[S.thing(a)].name), at - Vector2(0, 20), Color(hud._items[S.thing(a)].color))
		S.EV_POI_FOUND: hud.say(hud.tr(_places[id].name), hud.tr(FOUND[id]), Ui.CREAM, 2.6, 38)
		S.EV_POI_ON: hud.say(hud.tr(_places[id].name), hud.tr(AWAKE[id]), GREEN, 2.8, 38)
		S.EV_CELL: toast(hud.tr("Power cell: %d of 3 for the vault") % a if a < 3 else hud.tr("That is enough to open the vault") if a == 3 else hud.tr("Another power cell: +40 scrap"), 3.5, CELL)
		S.EV_GATE: if b == 1: toast(hud.tr("Railguards roll out of the tunnel"), 3.0, Color("ffb39f"))
		S.EV_SPARE: hud.say(hud.tr("Second wind"), hud.tr("One more in reserve") if a > 0 else "", Color("ff9a90"), 1.8)
		S.EV_FITTED: toast(hud.tr("%s, level %d") % [hud.tr(_data.modules[_modules[a]].name), b], 2.4, Color(_rarity(a).c))
		S.EV_SYNERGY: hud.say(hud.tr(_data.synergies[a].n), hud.tr(_data.synergies[a].d), Ui.GOLD, 2.6, 40)
		S.EV_CRIT: _float("x3", at, Ui.GOLD)
		S.EV_RUN_HINT: toast(hud.tr(_event(a).hint) + " ...", 4.5, Color("c9d3e3"))
		S.EV_RUN_ALARM: hud.say(hud.tr(_event(a).name), hud.tr(_event(a).alarm), AMBER if a in [S.STORM, S.FOG] else DANGER, 3.6, 42)
		S.EV_RUN_GO: toast(hud.tr(_event(a).go), 6.5)
		S.EV_RUN_END: toast(hud.tr(_event(a).won if b == 1 else _event(a).lost if b == 2 else _event(a).over), 5.5)
		S.EV_RUN_PRIZE:
			if b >= 0: hud.say(hud.tr(_runs.prototypes[S.PROTOTYPES[b]].name), hud.tr(_runs.prototypes[S.PROTOTYPES[b]].text), Color("8ff0ff"), 3.6, 40)

func _event(i: int) -> Dictionary:
	return _runs.events[S.RUN_EVENTS[i]]

func _machine(i: int) -> Dictionary:
	var m := BattleView.about(S.MACHINES[i]).duplicate()
	m.name = hud.tr(m.name)
	return m

func _float(text: String, at: Vector2, colour: Color) -> void:
	hud._floats.append({ who = -1, n = 0, text = text, at = at, t = 1.3, all = 1.3, colour = colour, size = 20, dx = 0 })

func tick(dt: float) -> void:
	if not _toast.is_empty():
		_toast.t -= dt
		if _toast.t <= 0: _toast.clear()
	if _tips and not dialog():
		_tip_t += dt
		if _tip_t > 6.5: _tips.pop_front(); _tip_t = 0
	_open_t += dt

func dialog() -> int:
	return int(v(S.V_DIALOG))

# before the sticks are laid out: is a screen open?
func open_screens() -> void:
	var over := int(view.state[S.STATE]) == S.ENDED
	var now := dialog()
	if now != _was:
		_was = now
		_open_t = 0
		_focus = 0
		_swap = -1
		if now: big = false; controls.release(); Sound.play_here("click", 0.7)
	if over: big = false
	controls.sticks = now == 0 and not big
	var free := (now > 0 or big) and controls.device == Controls.KEYS
	if free != _mouse_free:
		_mouse_free = free
		if controls.active: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if free or controls.device != Controls.KEYS else Input.MOUSE_MODE_HIDDEN
	if int(v(S.V_EXPLORED)) != _seen_ver or not _fog:
		_seen_ver = int(v(S.V_EXPLORED))
		_seen = view.core.explored()
		var im := Image.create_from_data(view.map.w, view.map.h, false, Image.FORMAT_LA8, _seen)
		if _fog: _fog.update(im)
		else: _fog = ImageTexture.create_from_image(im)

# closes what can be closed; false = nothing was open, or it needs an answer
func back() -> bool:
	if big: big = false; return true
	if _swap >= 0: _swap = -1; _focus = 0; return true
	if dialog() in [S.SHOP, S.EVAC]: act(S.CLOSE); return true
	return false

# keys 1 to 6: a gear slot, or the lightning rod
func key(i: int) -> void:
	if dialog() == S.LEARN_ONE and i < 3 and i < _choices.size() and _open_t > 0.35: _choices[i][1].call()
	elif dialog() == S.DRAFT and i < 3 and _open_t > 0.35: act(S.CHOOSE, i)
	elif dialog() == 0: act(S.USE_SLOT, i) if i < int(v(S.V_SLOTS)) else act(S.USE_ROD)

func next() -> void: # key N
	if v(S.V_CAN_START) > 0: act(S.NEXT_WAVE)

func shop() -> void: # key B
	if dialog() == S.SHOP: act(S.CLOSE)
	else: act(S.OPEN_SHOP)

# the cross on a game controller, and its A button while a screen is open
func pad(d: Vector2i) -> void:
	if dialog():
		if d == Vector2i.ZERO:
			if _focus < _choices.size() and _open_t > 0.35: _choices[_focus][1].call()
		elif _choices: _focus = posmod(_focus + d.x + d.y, _choices.size())
	elif big: big = false
	elif d.x: _slot = posmod(_slot + d.x, int(v(S.V_SLOTS)) + (1 if int(v(S.V_PROTO)) & 1 else 0))
	elif d.y > 0: key(_slot)
	elif v(S.V_NEAR) > 0: shop()
	elif v(S.V_CAN_START) > 0: next()
	else: big = true

# ---------- drawing ----------
func draw(alive: bool) -> void:
	_draw_places(alive)
	if alive: _draw_action(); _draw_slots()
	_draw_modules()
	_draw_purse()
	if _tips and alive: _draw_tip()
	if v(S.V_BRAKE) > 0: hud.draw_rect(Rect2(Vector2.ZERO, hud.size), Color(0.35, 0.65, 1, 0.09 * minf(1, v(S.V_BRAKE) * 2)))
	if not _toast.is_empty():
		hud.write(_toast.text, Vector2(hud.size.x / 2, hud.size.y * 0.66), 19, Color(_toast.colour, clampf(_toast.t * 2, 0, 1)), 1, 6)

# health above the machines that were hit, and the name of special ones
func draw_tags(st: PackedFloat32Array) -> void:
	for i in range(1, view.names.size()):
		var o := S.HEAD + i * S.PER_TANK
		if st[o + S.ALIVE] <= 0 or st[o + S.SEEN] <= 0 or st[o + S.ALPHA] < 0.6: continue
		var bits := int(st[o + S.BITS])
		if bits & (S.GHOST | S.SCENERY | S.BOSS): continue
		if bits & S.MIRAGE: continue
		var part := st[o + S.HP] / st[o + S.MAX_HP]
		var elite := int(st[o + S.ELITE])
		if part > 0.995 and elite == 0: continue
		var r: float = view._tanks[i].r
		var at := view.to_screen(Vector2(st[o], st[o + 1])) - Vector2(0, (r + 16) * view.zoom)
		if at.x < -60 or at.x > hud.size.x + 60 or at.y < -10 or at.y > hud.size.y + 60: continue
		var w := clampf(r * 1.7, 24, 52)
		if part < 0.995:
			hud.draw_rect(Rect2(at.x - w / 2 - 1, at.y - 1, w + 2, 6), Color(0, 0, 0, 0.6))
			hud.draw_rect(Rect2(at.x - w / 2, at.y, w * part, 4), GREEN if i < 11 else Color("ff6a3a"))
		if elite: hud.write(hud.tr(SPECIAL[elite - 1]), at - Vector2(0, 5), 14, ELITES[elite], 1, 4)

# arrows at the edge for machines just outside the picture
func draw_edges(st: PackedFloat32Array) -> void:
	var inner := hud.room.grow(-16)
	var mid := inner.get_center()
	var radio := _on(S.MAST)
	for i in range(11, view.names.size()):
		var o := S.HEAD + i * S.PER_TANK
		if st[o + S.ALIVE] <= 0: continue
		var bits := int(st[o + S.BITS])
		if bits & (S.SCENERY | S.MIRAGE) or view._tanks[i].id == "generator" or (st[o + S.SEEN] <= 0 and not bits & (S.ON_MAP | S.BOSS) and not radio): continue
		var at := view.to_screen(Vector2(st[o], st[o + 1]))
		if hud.get_rect().grow(12).has_point(at): continue
		var d := at - mid
		if d.length() > 1300 and not bits & (S.ON_MAP | S.BOSS): continue
		var p := mid + d * minf(inner.size.x / 2 / maxf(absf(d.x), 1), inner.size.y / 2 / maxf(absf(d.y), 1))
		var n := d.normalized()
		var k := 1.5 if bits & S.BOSS else 1.0
		var a := maxf(clampf(1.25 - d.length() / 1300, 0.3, 0.95), 0.8 if bits & (S.ON_MAP | S.BOSS) else 0.0)
		hud.draw_colored_polygon([p + n * 11 * k, p + n.orthogonal() * 8 * k - n * 5 * k, p - n.orthogonal() * 8 * k - n * 5 * k], Color(0, 0, 0, a * 0.6))
		hud.draw_colored_polygon([p + n * 8 * k, p + n.orthogonal() * 5.5 * k - n * 3.5 * k, p - n.orthogonal() * 5.5 * k - n * 3.5 * k], Color(DANGER if bits & S.BOSS else Ui.RED_TEXT, a))

# the wave at the top, a boss or an event below it
func draw_panel(st: PackedFloat32Array) -> void:
	var c := Vector2(hud.room.get_center().x, hud.room.position.y)
	var r := Rect2(c.x - 150, c.y, 300, 46)
	controls.score_box = Rect2()
	hud.panel(r)
	var wave := int(v(S.V_WAVE))
	if int(v(S.V_PHASE)) == S.REST:
		var left := v(S.V_REST)
		var can := v(S.V_CAN_START) > 0
		hud.write(hud.tr("Wave %d next") % (wave + 1) if wave else hud.tr("Scout the valley"), r.position + Vector2(12, 21), 19, Ui.CREAM, 0, 0, Ui.title)
		hud.write(hud.tr("Machines in %s") % Hud.clock(left), r.position + Vector2(12, 38), 16, Color("ff8a6a") if left < 6 else Color(Ui.CREAM, 0.8), 0, 0)
		var b := Rect2(r.end.x - 92, c.y + 6, 84, 32)
		hud.panel(b, Ui.RED if can else Ui.RED.darkened(0.5), 6)
		hud.write(hud.tr("Start"), b.get_center() + Vector2(0, 7), 20, Color(1, 1, 1, 1.0 if can else 0.5), 1, 0)
		if can and not dialog() and not big: controls.taps.append([b.grow_individual(8, 8, 8, 14), next])
		hud.draw_rect(Rect2(r.position.x + 4, r.end.y - 4, (r.size.x - 8) * clampf(left / v(S.V_REST_MAX), 0, 1), 2.5), Color("e8c35a"))
	else:
		var left := int(v(S.V_LEFT))
		var part := clampf(1 - left / maxf(1, v(S.V_TOTAL)), 0, 1)
		hud.write(hud.tr("Wave %d") % wave, r.position + Vector2(12, 24), 22, Color("ff9a7a"), 0, 0, Ui.title)
		hud.write(hud.tr("%d left") % left, Vector2(r.end.x - 12, c.y + 24), 20, Ui.CREAM, 2, 0)
		hud.draw_rect(Rect2(r.position + Vector2(12, 32), Vector2(276, 7)), Color(0, 0, 0, 0.5))
		hud.draw_rect(Rect2(r.position + Vector2(12, 32), Vector2(276 * part, 7)), Color("ff7a4a"))
	var y := r.end.y + 5
	if v(S.V_BOSS) >= 0: y = _draw_boss(st, Vector2(c.x, y))
	_draw_event(Vector2(c.x, y))

# health of a boss, and what opens its armor; returns where the next thing can go
func _draw_boss(st: PackedFloat32Array, c: Vector2) -> float:
	var y := c.y
	var boss := int(v(S.V_BOSS))
	var o := S.HEAD + boss * S.PER_TANK
	var part := st[o + S.HP] / st[o + S.MAX_HP]
	var bits := int(st[o + S.BITS])
	var shut := bits & S.SHUT > 0
	var what: String = S.MACHINES[int(st[o + S.CLASS]) - S.MACHINE_CLASS]
	_boss_hp = maxf(part, _boss_hp - 0.004)
	var b := Rect2(c.x - 200, y, 400, 34)
	hud.panel(b)
	hud.write(boss_name(what, bits & S.REVENGE), b.position + Vector2(10, 17), 17, Color("ffb39f"), 0, 0, Ui.title)
	hud.write("%d%%" % ceili(part * 100), Vector2(b.end.x - 10, y + 17), 16, Ui.CREAM, 2, 0)
	hud.draw_rect(Rect2(b.position + Vector2(10, 21), Vector2(380, 8)), Color(0, 0, 0, 0.6))
	hud.draw_rect(Rect2(b.position + Vector2(10, 21), Vector2(380 * _boss_hp, 8)), Color("fff1c8"))
	hud.draw_rect(Rect2(b.position + Vector2(10, 21), Vector2(380 * part, 8)), Color("7d8b99") if shut else Color("e2502e"))
	if what in ["warden", "basilisk", "colossus"]:
		var left := int(v(S.V_PARTS))
		var text := hud.tr("Armor closed: %d generators left") % left if shut and what != "basilisk" else hud.tr("Armor closed: use a mirror") if shut else hud.tr("Open for %d seconds") % ceili(v(S.V_OPEN)) if what == "basilisk" else hud.tr("Armor open")
		hud.write(text, Vector2(c.x + 60, y + 17), 15, (POWER if what != "basilisk" else MIRROR) if shut else GREEN, 1, 0)
	hud.draw_rect(Rect2(c.x - 1, y + 21, 2, 8), Color(0, 0, 0, 0.7))
	return b.end.y + 5

# what goes on in the valley right now, and how long
func _draw_event(c: Vector2) -> void:
	var which := int(v(S.V_EVENT))
	if which < 0: return
	var stage := int(v(S.V_STAGE))
	var t := v(S.V_EVENT_T)
	var name := hud.tr(_event(which).name)
	var part := -1.0
	var colour := AMBER
	if stage == S.ST_ALARM:
		name = "%s  %d" % [name, ceili(t)]
		if which in ON_THE_MOVE: colour = DANGER
	elif stage == S.ST_GOING and which == S.TORNADO: part = 1 - t / float(_event(which).time); colour = DANGER
	elif stage == S.ST_GOING and which == S.TRAIN and v(S.V_TRAIN_END) == 0: part = clampf(v(S.V_TRAIN) / view.map.size().x, 0, 1); colour = DANGER
	elif stage == S.ST_AFTER or which == S.CRASH or which == S.SINKHOLE: return
	if v(S.V_LEVER) > 0 and which == S.TRAIN and v(S.V_TRAIN_END) == 0: name = hud.tr("The points are set") if v(S.V_LEVER) >= 1 else hud.tr("Pulling the lever")
	var w := 50 + Ui.bold.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x
	var r := Rect2(c.x - w / 2, c.y, w, 28 if part < 0 else 32)
	var hot := stage == S.ST_ALARM and sin(hud._t * 9) > 0
	hud.panel(r, Color(0.36, 0.1, 0.05, 0.85) if hot and colour == DANGER else DARK)
	hud.draw_texture_rect(Art.icon("event_" + S.RUN_EVENTS[which]), Rect2(r.position + Vector2(9, 4), Vector2(20, 20)), false, colour)
	hud.write(name, r.position + Vector2(36, 20), 18, Color.WHITE if hot else Ui.CREAM, 0, 0)
	if part >= 0: hud.draw_rect(Rect2(r.position + Vector2(8, 26), Vector2((w - 16) * part, 3)), colour)

func _draw_purse() -> void:
	var x := hud.room.end.x - 4
	var y := hud.room.position.y + 76
	var pop := v(S.V_POP)
	var n := str(int(v(S.V_SCRAP)))
	var size := int(25 + 5 * pop)
	var w := hud.write(n, Vector2(x, y), size, SCRAP, 2, 5)
	hud.draw_texture_rect(Art.icon("poi_scrap"), Rect2(x - w - 25, y - 18, 20, 20), false, SCRAP)
	y += 24
	w = hud.write(str(int(v(S.V_CORES))), Vector2(x, y), 20, Color("ffcf8a"), 2, 5)
	hud.draw_texture_rect(Art.icon("poi_core"), Rect2(x - w - 23, y - 16, 18, 18), false, Color("ffcf8a"))
	var lives := int(v(S.V_LIVES))
	for i in lives: hud.draw_texture_rect(Art.icon("module_wind"), Rect2(x - 20 - i * 21, y + 7, 19, 19), false, Color("ff9a90"))
	if lives: y += 23
	if v(S.V_CELLS) > 0 and not _on(S.VAULT):
		y += 23
		hud.write(hud.tr("%d of 3 cells") % mini(3, int(v(S.V_CELLS))), Vector2(x, y), 17, CELL, 2, 4)
	var bits := int(v(S.V_PROTO))
	for i in range(1, 4): if bits >> i & 1: # the rod has its own button
		y += 26
		hud.draw_texture_rect(Art.icon("proto_" + S.PROTOTYPES[i]), Rect2(x - 22, y - 16, 22, 22), false, Color("8ff0ff"))
	if v(S.V_COMBO) > 4:
		y += 26
		hud.write(hud.tr("%d in a row") % int(v(S.V_COMBO)), Vector2(x, y), 20, Ui.GOLD, 2, 5)
		hud.draw_rect(Rect2(x - 70 * clampf(v(S.V_COMBO_T) / 2.6, 0, 1), y + 5, 70 * clampf(v(S.V_COMBO_T) / 2.6, 0, 1), 3), Ui.GOLD)
	_under = y + 14

func _icon(m: int, r: Rect2) -> void: # a fitted module with one bar for each level
	var c := Color(_rarity(m).c)
	hud.panel(r, Color(0.07, 0.066, 0.05, 0.78), 5)
	hud.draw_texture_rect(Art.icon("module_" + _modules[m]), r.grow(-r.size.x * 0.15), false, Color("f1e6c8"))
	for k in level(m): hud.draw_rect(Rect2(r.position.x + 1 + k * r.size.x / 5, r.end.y + 1.5, r.size.x / 5 - 1.5, 3), c)

func _draw_modules() -> void:
	var at := hud.room.position + Vector2(-3, hud.map_height + 13)
	var n := 0
	for m in _modules.size():
		if level(m) == 0: continue
		_icon(m, Rect2(at + Vector2(n % 5 * 32, n / 5 * 37), Vector2(28, 28)))
		n += 1

# gear in a row above the health bar, big enough for a thumb
func _draw_slots() -> void:
	var st := view.state
	var n := int(v(S.V_SLOTS))
	var rod := int(v(S.V_PROTO)) & 1
	var s := 50.0
	var x := hud.room.get_center().x - (n + rod) * (s + 7) / 2 + 3.5
	var y := hud.room.end.y - 36 - s
	for i in n:
		var r := Rect2(x + i * (s + 7), y, s, s)
		var type := int(st[view.at_slots + i * S.PER_SLOT])
		var many := int(st[view.at_slots + i * S.PER_SLOT + 1])
		hud.panel(r, DARK if type >= 0 else Color(0.08, 0.075, 0.06, 0.4), 8)
		if controls.device == Controls.PAD and _slot == i: hud.draw_rect(r, Ui.GOLD, false, 2.5)
		if controls.device == Controls.KEYS: hud.write(str(i + 1), r.position + Vector2(5, 14), 13, Color(Ui.CREAM, 0.6), 0, 0)
		if type < 0: continue
		hud.draw_texture_rect(Art.icon("item_" + S.thing(type)), r.grow(-6), false)
		if many > 1:
			hud.dot(r.end - Vector2(8, 8), 10, Color("17150f"))
			hud.write(str(many), r.end - Vector2(8, 3), 15, Color("ffe9a8"), 1, 0)
		if not big and not dialog(): controls.taps.append([r.grow_individual(3.5, 6, 3.5, 4), key.bind(i)])
	if rod:
		var r := Rect2(x + n * (s + 7), y, s, s)
		var ready := v(S.V_ROD) > 0
		hud.panel(r, Color(0.1, 0.3, 0.45, 0.85) if ready else Color(0.08, 0.075, 0.06, 0.4), 8)
		if ready: hud.draw_rect(r, Color(0.56, 0.94, 1, 0.55 + 0.35 * sin(hud._t * 5)), false, 2)
		if controls.device == Controls.PAD and _slot == n: hud.draw_rect(r, Ui.GOLD, false, 2.5)
		hud.draw_texture_rect(Art.icon("proto_rod"), r.grow(-9), false, Color(0.75, 0.97, 1, 1.0 if ready else 0.35))
		if ready and not big and not dialog(): controls.taps.append([r.grow_individual(3.5, 6, 3.5, 4), key.bind(n)])

# what can be done here: a landmark that starts, or the workshop
func _draw_action() -> void:
	var c := Vector2(hud.room.get_center().x, hud.room.end.y - 128)
	var p := int(v(S.V_NEAR_POI))
	if p >= 0:
		var locked := p == S.VAULT and v(S.V_CELLS) < 3
		var r := Rect2(c.x - 115, c.y, 230, 30)
		hud.panel(r, DARK, 15)
		if not locked: hud.panel(Rect2(r.position + Vector2(3, 3), Vector2(maxf(24, 224 * v(S.V_POIS + p * S.PER_POI)), 24)), Color("c89a2e"), 12)
		hud.write(hud.tr("The vault needs %d more power cells") % (3 - int(v(S.V_CELLS))) if locked else hud.tr(WORKING[p]), r.get_center() + Vector2(0, 6), 17, Color.WHITE, 1, 4)
	elif v(S.V_NEAR) > 0 and not dialog() and not big:
		var r := Rect2(c.x - 100, c.y - 8, 200, 40)
		hud.panel(r, Color("d9ab3a"), 8)
		hud.write(hud.tr("Open the wagon shop") if v(S.V_NEAR) > 1 else hud.tr("Open the workshop"), r.get_center() + Vector2(0, 7), 20, Color("241d0a"), 1, 0)
		controls.taps.append([r.grow(7), shop])

# the point of the screen's edge towards a place; [point, is the place inside]
func _spot(at: Vector2, margin := 34.0) -> Array:
	var p := view.to_screen(at)
	if hud.get_rect().grow(-20).has_point(p): return [p, true]
	var inner := hud.room.grow(-margin)
	var mid := inner.get_center()
	var d := p - mid
	var q := mid + d * minf(inner.size.x / 2 / maxf(absf(d.x), 1), inner.size.y / 2 / maxf(absf(d.y), 1))
	var c := hud.room.get_center().x
	# not under the wave, the map or the gear
	if absf(q.x - c) < 215 and q.y < hud.room.position.y + 95: q.y = hud.room.position.y + 128
	elif absf(q.x - c) < 170 and q.y > hud.room.end.y - 100: q.y = hud.room.end.y - 150
	elif q.x < hud.room.position.x + 190 and q.y < hud.room.position.y + hud.map_height + 60: q.x = hud.room.position.x + 206
	elif q.x > hud.room.end.x - 80 and q.y < hud.room.position.y + 130: q.x = hud.room.end.x - 92
	return [q, false]

func _mark(at: Vector2, colour: Color, text: String) -> void:
	var q := _spot(at)
	if q[1]: return
	var p: Vector2 = q[0]
	hud.draw_colored_polygon([p + Vector2(0, -11), p + Vector2(11, 0), p + Vector2(0, 11), p + Vector2(-11, 0)], Color(0, 0, 0, 0.65))
	hud.draw_colored_polygon([p + Vector2(0, -8), p + Vector2(8, 0), p + Vector2(0, 8), p + Vector2(-8, 0)], colour)
	# two places in the same direction: the later one goes above, so the words stay readable
	var low := not _marked.any(func(o): return absf(o.x - p.x) < 62 and absf(o.y - p.y) < 24)
	_marked.append(p)
	if text: hud.write(text, p + Vector2(0, 25 if low else -15), 15, Color.WHITE, 1, 4)

func _draw_places(alive: bool) -> void:
	_marked.clear()
	if not alive: return
	var st := view.state
	var me := view.tank_at(view.player)
	for i in int(v(S.V_CACHES)):
		var o := view.at_caches + i * S.PER_CACHE
		if st[o + 4] <= 0 or int(st[o + 2]) in [S.CA_NORMAL]: continue
		var at := Vector2(st[o], st[o + 1])
		_mark(at, Color("8ff0ff") if int(st[o + 2]) == S.CA_PRIZE else Color("e8c35a"), _far(at))
	for i in range(11, view.names.size()): # what it takes to open the armor of a boss
		var o := S.HEAD + i * S.PER_TANK
		if st[o + S.ALIVE] <= 0: continue
		if view._tanks[i].id == "generator": _mark(Vector2(st[o], st[o + 1]), POWER, _far(Vector2(st[o], st[o + 1])))
		elif view._tanks[i].id == "mirror" and me.distance_to(Vector2(st[o], st[o + 1])) < 1100: _mark(Vector2(st[o], st[o + 1]), MIRROR, "")
	if int(v(S.V_PHASE)) == S.REST:
		if v(S.V_WAVE) > 0: _mark(Vector2(32.5, 26) * 64, GREEN, hud.tr("Depot"))
		if v(S.V_WAGON_SHOP) > 0: _mark(Vector2(v(S.V_TRAIN), view.run.places.track.z), Ui.GOLD, hud.tr("Wagon shop"))
		for i in 6: if _found(i) and not _on(i) and (i != S.VAULT or v(S.V_CELLS) >= 3): _mark(_place(i), AMBER, hud.tr(_places[i].name))
	for i in 6: # a landmark in the dark that nobody has visited
		if _found(i) or _place(i).distance_to(me) > 1500: continue
		var q := _spot(_place(i), 26)
		if not q[1]: hud.write("?", q[0] + Vector2(0, 8), 25, Color(SCRAP, 0.55 + 0.2 * sin(hud._t * 2)), 1, 5, Ui.title)
	for i in int(v(S.V_WARNINGS)):
		var o := view.at_warnings + i * S.PER_WARNING
		var q := _spot(Vector2(st[o], st[o + 1]))
		_triangle(q[0] - (Vector2(0, 40) if q[1] else Vector2.ZERO), DANGER)
	# the lever of the railway, or how to get away from what comes
	if int(v(S.V_EVENT)) == S.TRAIN and v(S.V_TRAIN_END) == 0 and v(S.V_LEVER) < 1:
		var at := Vector2(_event(S.TRAIN).lever[0], _event(S.TRAIN).lever[1]) * 64
		if v(S.V_TRAIN) < at.x: _mark(at, AMBER, hud.tr("Lever"))
		if int(v(S.V_STAGE)) == S.ST_GOING: _mark(Vector2(v(S.V_TRAIN), view.run.places.track.z), DANGER, hud.tr("Engine"))
	if int(v(S.V_EVENT)) == S.TORNADO and int(v(S.V_STAGE)) == S.ST_GOING:
		var q := _spot(Vector2(v(S.V_TX), v(S.V_TY)))
		if not q[1]: _triangle(q[0], AMBER); hud.write(_far(Vector2(v(S.V_TX), v(S.V_TY))), q[0] + Vector2(0, 30), 15, Color.WHITE, 1, 4)

func _triangle(p: Vector2, c: Color) -> void:
	var k := 1.0 + 0.14 * sin(hud._t * 14)
	hud.draw_colored_polygon([p + Vector2(0, -19) * k, p + Vector2(19, 13) * k, p + Vector2(-19, 13) * k], Color(0, 0, 0, 0.7))
	hud.draw_colored_polygon([p + Vector2(0, -15) * k, p + Vector2(15, 11) * k, p + Vector2(-15, 11) * k], c)
	hud.write("!", p + Vector2(0, 9), 21, Color.WHITE, 1, 0)

# a machine you meet for the first time: what it looks like and what to do
func _draw_tip() -> void:
	var id: String = S.MACHINES[_tips[0] % TIP_RETURN]
	var m := _machine(_tips[0] % TIP_RETURN)
	if _tips[0] >= TIP_RETURN:
		m.name = boss_name(id, true)
		m.tip = _runs.bosses.returns[id].tip
	var w := 262.0
	var k := minf(1, _tip_t * 5) * minf(1, (6.5 - _tip_t) * 4)
	var tall := Ui.medium.get_multiline_string_size(hud.tr(m.tip), HORIZONTAL_ALIGNMENT_LEFT, w - 84, 16).y
	var h := maxf(66, tall + 36)
	var r := Rect2(hud.room.end.x - 86 - w, hud.room.position.y - (1 - k) * (h + 30), w, h) # between the wave and the scrap, clear of the ability buttons
	hud.panel(r, Color(0.08, 0.075, 0.06, 0.85), 8)
	var info := Art.about(id)
	var size := minf(1.5, 54.0 / maxf(info.geom.W, info.geom.L))
	hud.draw_set_transform(Vector2(r.position.x + 38, r.get_center().y), -0.5)
	for part in ["hull", "turret"]:
		if not info.has(part): continue
		var box := Vector2(info[part].w, info[part].get("h", info[part].w)) * size
		hud.draw_texture_rect((Art.lit(Art.folder(id) + part) as CanvasTexture).diffuse_texture, Rect2(-box / 2, box), false)
	hud.draw_set_transform(Vector2.ZERO)
	hud.write(m.name, r.position + Vector2(76, 22), 18, Color("ff9a7a"), 0, 0, Ui.title)
	hud.draw_multiline_string(Ui.medium, r.position + Vector2(76, 40), hud.tr(m.tip), HORIZONTAL_ALIGNMENT_LEFT, w - 84, 16, 4, Ui.CREAM)

# ---------- map ----------
func draw_map(r: Rect2, large: bool) -> void:
	var st := view.state
	var k := r.size.x / view.map.size().x
	var q := 1.7 if large else 1.0
	if large and _ground: hud.draw_texture_rect(_ground, r, false, Color(0.72, 0.72, 0.7))
	else: hud.draw_texture_rect(hud._map_pic, r, false)
	if _fog: hud.draw_texture_rect(_fog, r, false)
	var from := r.position
	var run := view.run
	var which := int(v(S.V_EVENT))
	var stage := int(v(S.V_STAGE))
	if which >= 0 and run.line.size() > 1 and stage in [S.ST_ALARM, S.ST_GOING] and which in [S.CRASH, S.TORNADO, S.SINKHOLE]:
		var way := PackedVector2Array()
		for p in run.line: way.append(from + p * k)
		hud.draw_polyline(way, Color(DANGER if which != S.TORNADO else AMBER, 0.6 + 0.4 * sin(hud._t * 6)), 2.2 * q)
	if which == S.TORNADO and stage == S.ST_GOING: hud.dot(from + Vector2(v(S.V_TX), v(S.V_TY)) * k, 4.5 * q, Color(1, 1, 1, 0.6 + 0.4 * sin(hud._t * 12)))
	if which == S.TRAIN and v(S.V_TRAIN_END) == 0:
		var y: float = from.y + run.places.track.z * k
		hud.draw_line(Vector2(from.x + run.places.track.x * k, y), Vector2(from.x + run.places.track.y * k, y), Color(AMBER, 0.7), 1.4 * q)
		if stage == S.ST_GOING: hud.draw_rect(Rect2(from.x + clampf(v(S.V_TRAIN) - 420, run.places.track.x, run.places.track.y) * k, y - 2.5 * q, 460 * k, 5 * q), DANGER)
	for t in run.tunnels: hud.dot(from + Vector2(t % view.map.w + 0.5, t / view.map.w + 0.5) * 64 * k, 3.4 * q, Color("c79bff"))
	var closed := int(v(S.V_GATES))
	if large: for i in _gates.size():
		var at := from + Vector2(_gates[i].x, _gates[i].y) * 64 * k
		if closed >> i & 1: hud.write("x", at + Vector2(0, 6), 22, Color("a9a48f"), 1, 4)
		else: hud.draw_colored_polygon([at + Vector2(0, -7), at + Vector2(7, 5), at + Vector2(-7, 5)], Color(DANGER, 0.75))
	hud.dot(from + Vector2(32.5, 23.5) * 64 * k, 4.6 * q, Color(0, 0, 0, 0.7))
	hud.dot(from + Vector2(32.5, 23.5) * 64 * k, 3.6 * q, Ui.GOLD)
	for i in 6:
		if not _found(i) and not _explored(_place(i)): continue
		var at := from + _place(i) * k
		var b := 4.6 * q
		hud.draw_colored_polygon([at + Vector2(0, -b - 1.5), at + Vector2(b + 1.5, 0), at + Vector2(0, b + 1.5), at + Vector2(-b - 1.5, 0)], Color(0, 0, 0, 0.8))
		hud.draw_colored_polygon([at + Vector2(0, -b), at + Vector2(b, 0), at + Vector2(0, b), at + Vector2(-b, 0)], GREEN if _on(i) else AMBER)
	var radio := _on(S.MAST)
	for i in int(v(S.V_CACHES)):
		var o := view.at_caches + i * S.PER_CACHE
		if st[o + 4] <= 0: continue
		var at := Vector2(st[o], st[o + 1])
		var kind := int(st[o + 2])
		if kind == S.CA_NORMAL and not (_explored(at) and (radio or large)): continue
		var c := Color("d8b04a") if kind == S.CA_NORMAL else Color("8ff0ff") if kind == S.CA_PRIZE else Color.WHITE
		hud.draw_rect(Rect2(from + at * k - Vector2(2, 2) * q, Vector2(4, 4) * q), c)
	for i in int(v(S.V_CELL_LIST)):
		var o := view.at_cells + i * S.PER_CELL
		if st[o + 2] == 0 and _explored(Vector2(st[o], st[o + 1])): hud.dot(from + Vector2(st[o], st[o + 1]) * k, 2.8 * q, Color("4fe0ff"))
	for i in int(v(S.V_WARNINGS)): hud.dot(from + Vector2(st[view.at_warnings + i * S.PER_WARNING], st[view.at_warnings + i * S.PER_WARNING + 1]) * k, 5 * q, Color(1, 0.23, 0.12, 0.5 + 0.5 * sin(hud._t * 14)))
	for i in range(1, view.names.size()):
		var o := S.HEAD + i * S.PER_TANK
		if st[o + S.ALIVE] <= 0: continue
		var bits := int(st[o + S.BITS])
		if view._tanks[i].id in ["generator", "mirror"]:
			var c := POWER if view._tanks[i].id == "generator" else MIRROR
			hud.draw_rect(Rect2(from + Vector2(st[o], st[o + 1]) * k - Vector2(3, 3) * q, Vector2(6, 6) * q), Color(0, 0, 0, 0.7))
			hud.draw_rect(Rect2(from + Vector2(st[o], st[o + 1]) * k - Vector2(2, 2) * q, Vector2(4, 4) * q), c)
			continue
		if bits & (S.SCENERY | S.MIRAGE) or (i >= 11 and st[o + S.SEEN] <= 0 and not radio and not bits & (S.ON_MAP | S.BOSS)) or i < 3: continue
		hud.dot(from + Vector2(st[o], st[o + 1]) * k, (5.0 if bits & S.BOSS else 2.6) * q, Color("ff5146") if i >= 11 else Color("b8d070"))
	var me := S.HEAD + view.player * S.PER_TANK
	if st[me + S.ALIVE] > 0:
		var p := from + Vector2(st[me], st[me + 1]) * k
		var n := Vector2.from_angle(st[me + S.ANGLE]) * q
		hud.draw_colored_polygon([p + n * 7, p + n.orthogonal() * 4.5 - n * 4, p - n.orthogonal() * 4.5 - n * 4], Color.WHITE)

func _close() -> void:
	big = false

func draw_big() -> void:
	var asp := view.map.size().x / view.map.size().y
	var h := hud.room.size.y - 60
	var r := Rect2(hud.room.get_center().x - h * asp / 2, hud.room.get_center().y - h / 2 + 16, h * asp, h)
	hud.draw_rect(Rect2(Vector2.ZERO, hud.size), Color(0.03, 0.03, 0.02, 0.5))
	hud.panel(r.grow_individual(9, 38, 9, 9), Color(0.08, 0.075, 0.06, 0.95), 10)
	hud.write(hud.tr(view.map.data.name), r.position + Vector2(2, -11), 24, Ui.CREAM, 0, 0, Ui.title)
	hud.write(hud.tr("Tap to close"), Vector2(r.end.x, r.position.y - 12), 18, Color(Ui.CREAM, 0.75), 2, 0)
	draw_map(r, true)
	var k := r.size.x / view.map.size().x
	hud.write(hud.tr("Depot"), r.position + Vector2(32.5, 23.5) * 64 * k + Vector2(0, 22), 16, Color("ffe9a8"), 1, 5)
	for i in 6: if _found(i) or _explored(_place(i)): hud.write(hud.tr(_places[i].name) + ("  %d/3" % mini(3, int(v(S.V_CELLS))) if i == S.VAULT and not _on(i) else ""), r.position + _place(i) * k + Vector2(0, 24), 16, Color("b6f2be") if _on(i) else Color("ffd9a0"), 1, 5)
	controls.taps.append([Rect2(Vector2.ZERO, hud.size), _close])

# ---------- screens that stop the battle ----------
func draw_dialog() -> void:
	_choices.clear()
	hud.draw_rect(Rect2(Vector2.ZERO, hud.size), Color(0.04, 0.035, 0.025, 0.74 * minf(1, _open_t * 5)))
	match dialog():
		S.DRAFT: _draw_draft()
		S.SHOP: _draw_shop()
		S.EVAC: _draw_evac()
		S.LEARN_ONE: _draw_learn()
	_focus = clampi(_focus, 0, maxi(0, _choices.size() - 1))
	if controls.device == Controls.PAD and _choices: hud.draw_rect((_choices[_focus][0] as Rect2).grow(3), Ui.GOLD, false, 3)
	if _open_t > 0.35: controls.taps.append_array(_choices)

func _head(text: String, sub: String) -> void:
	var c := Vector2(hud.size.x / 2, hud.room.position.y + 36)
	hud.write(text.to_upper(), c, 34, Ui.CREAM, 1, 0, Ui.title)
	hud.write(sub, c + Vector2(0, 27), 19, Color(Ui.CREAM, 0.8), 1, 0)

func _button(r: Rect2, text: String, can: bool, done: Callable, colour := Color(0.2, 0.19, 0.15, 0.97), ink := Ui.CREAM, size := 21) -> void:
	hud.panel(r, colour if can else colour.darkened(0.35), 8)
	hud.write(text, r.get_center() + Vector2(0, size * 0.36), size, Color(ink, 1.0 if can else 0.45), 1, 0)
	if can: _choices.append([r, func(): Sound.play_here("click"); done.call()])

func _draw_draft() -> void:
	var title := int(v(S.V_TITLE))
	_head([hud.tr("Choose a module"), hud.tr("Extra module"), hud.tr("Crashed bomber"), hud.tr("Vault opened"), hud.tr("Vault opened"), hud.tr("Special cargo")][title],
		[hud.tr("Wave %d cleared") % int(v(S.V_WAVE)), hud.tr("Pick one of three"), hud.tr("Something in the bomb bay still works"), hud.tr("140 scrap, 5 cores and a prototype module"), hud.tr("There is a second crate"), hud.tr("The transport carried something rare")][title])
	var w := 268.0
	var h := 262.0
	var gap := 18.0
	var n := 0
	for i in 3: n += int(v(S.V_CHOICE + i) >= 0)
	var x := hud.size.x / 2 - (n * w + (n - 1) * gap) / 2
	var y := hud.room.position.y + 80
	for i in n:
		var m := int(v(S.V_CHOICE + i))
		var info: Dictionary = _data.modules[_modules[m]]
		var rare := _rarity(m)
		var c := Color(rare.c)
		var r := Rect2(x + i * (w + gap), y + 26 * pow(1 - minf(1, maxf(0, _open_t * 4 - i * 0.35)), 2), w, h)
		hud.panel(r, Color("2b2922"), 11)
		hud.draw_rect(Rect2(r.position + Vector2(11, 0), Vector2(w - 22, 4)), c)
		hud.write(hud.tr(rare.n), r.position + Vector2(16, 27), 16, c, 0, 0)
		var lv := level(m)
		hud.write(hud.tr("New") if lv == 0 else hud.tr("Level %d to %d") % [lv, lv + 1], Vector2(r.end.x - 16, r.position.y + 27), 16, Color(Ui.CREAM, 0.75), 2, 0)
		var at := Vector2(r.get_center().x, r.position.y + 74)
		hud.dot(at, 37, Color(c, 0.16))
		hud.hoop(at, 37, Color(c, 0.8))
		hud.draw_texture_rect(Art.icon("module_" + _modules[m]), Rect2(at - Vector2(24, 24), Vector2(48, 48)), false, Color("f6ecd2"))
		hud.write(hud.tr(info.name), at + Vector2(0, 66), 25, Color.WHITE, 1, 0)
		hud.draw_multiline_string(Ui.medium, Vector2(r.position.x + 18, at.y + 92), hud.tr(info.text[mini(lv, info.text.size() - 1)]), HORIZONTAL_ALIGNMENT_CENTER, w - 36, 19, 3, Color(Ui.CREAM, 0.92))
		var note := _pair(m)
		if note[0]: hud.draw_multiline_string(Ui.bold, Vector2(r.position.x + 14, r.end.y - 28), note[0], HORIZONTAL_ALIGNMENT_CENTER, w - 28, 16, 2, note[1])
		_choices.append([r, func(): act(S.CHOOSE, i)])
	# what is fitted already, a new draw, or scrap instead
	var foot := y + h + 20
	var cost := int(v(S.V_REROLL))
	var free := int(v(S.V_REROLLS))
	var left := hud.size.x / 2 - 420
	_button(Rect2(hud.size.x / 2 + 30, foot, 190, 50), hud.tr("Other cards: free (%d)") % free if free > 0 else hud.tr("Other cards: %d scrap") % cost, free > 0 or v(S.V_SCRAP) >= cost, func(): act(S.REROLL); _open_t = 0.0, Color("3b3a30"), Ui.CREAM, 19)
	_button(Rect2(hud.size.x / 2 + 232, foot, 188, 50), hud.tr("Take 25 scrap instead"), true, func(): act(S.SKIP), Color("3b3a30"), Ui.CREAM, 19)
	var k := 0
	for m in _modules.size():
		if level(m) == 0: continue
		_icon(m, Rect2(left + k * 38, foot + 4, 33, 33))
		k += 1
	if k == 0: hud.write(hud.tr("You have %d scrap") % int(v(S.V_SCRAP)), Vector2(left, foot + 32), 19, SCRAP, 0, 0)

# one card with an ability on it
func _ability_card(r: Rect2, which: int, corner: String, done: Callable) -> void:
	var better := which >= S.UPGRADE
	var info := _ability(which % S.UPGRADE)
	var c := Color(TIERS[int(info.tier)].c)
	hud.panel(r, Color("2b2922"), 11)
	hud.draw_rect(Rect2(r.position + Vector2(11, 0), Vector2(r.size.x - 22, 4)), c)
	hud.write(hud.tr(TIERS[int(info.tier)].n), r.position + Vector2(16, 27), 16, c, 0, 0)
	hud.write(corner, Vector2(r.end.x - 16, r.position.y + 27), 16, Color(Ui.CREAM, 0.75), 2, 0)
	var at := Vector2(r.get_center().x, r.position.y + 74)
	hud.dot(at, 37, c.darkened(0.45))
	hud.hoop(at, 37, Color(c, 0.9))
	hud.draw_texture_rect(Art.icon("ability_" + S.ABILITIES[which % S.UPGRADE]), Rect2(at - Vector2(25, 25), Vector2(50, 50)), false, Color("f6ecd2"))
	hud.write(hud.tr(info.name), at + Vector2(0, 66), 25, Color.WHITE, 1, 0)
	hud.draw_multiline_string(Ui.medium, Vector2(r.position.x + 18, at.y + 92), hud.tr("Hits a third harder or lasts longer, and is ready sooner") if better else hud.tr(info.text), HORIZONTAL_ALIGNMENT_CENTER, r.size.x - 36, 19, 3, Color(Ui.CREAM, 0.92))
	hud.write(hud.tr("Every %d seconds") % roundi(info.cd), Vector2(r.get_center().x, r.end.y - 14), 17, Color(Ui.CREAM, 0.6), 1, 0)
	_choices.append([r, done])

func _kit_level(which: int) -> int:
	for i in int(v(S.V_KITS)): if int(v(S.V_KIT + i * S.PER_KIT)) == which: return int(v(S.V_KIT + i * S.PER_KIT + 3))
	return 0

# a new ability: take one, and if all three places are full say which one goes
func _draw_learn() -> void:
	var w := 268.0
	var h := 262.0
	var gap := 18.0
	var y := hud.room.position.y + 80
	var kits := int(v(S.V_KITS))
	var foot := y + h + 20
	if _swap >= 0:
		_head(hud.tr("Which one do you give up?"), hud.tr("%s takes its place") % hud.tr(_ability(int(v(S.V_CHOICE + _swap))).name))
		var from := hud.size.x / 2 - (kits * w + (kits - 1) * gap) / 2
		for i in kits:
			var lv := int(v(S.V_KIT + i * S.PER_KIT + 3))
			_ability_card(Rect2(from + i * (w + gap), y, w, h), int(v(S.V_KIT + i * S.PER_KIT)), hud.tr("Level %d") % lv if lv > 1 else "", func(): act(S.LEARN, _swap + i * 10))
		_button(Rect2(hud.size.x / 2 - 110, foot, 220, 50), hud.tr("Back"), true, func(): _swap = -1; _focus = 0; _open_t = 0.2, Color("3b3a30"), Ui.CREAM, 20)
		return
	_head(hud.tr("Choose an ability"), hud.tr("It gets its own button. Only for this run.") if kits < 3 else hud.tr("You carry three. A new one replaces one of them."))
	var n := 0
	for i in 3: n += int(v(S.V_CHOICE + i) >= 0)
	var x := hud.size.x / 2 - (n * w + (n - 1) * gap) / 2
	for i in n:
		var which := int(v(S.V_CHOICE + i))
		var lv := _kit_level(which - S.UPGRADE)
		var r := Rect2(x + i * (w + gap), y + 26 * pow(1 - minf(1, maxf(0, _open_t * 4 - i * 0.35)), 2), w, h)
		_ability_card(r, which, hud.tr("Level %d to %d") % [lv, lv + 1] if which >= S.UPGRADE else hud.tr("New"), func():
			if which < S.UPGRADE and kits >= 3: _swap = i; _focus = 0; _open_t = 0.2; Sound.play_here("click")
			else: act(S.LEARN, i))
	var cost := int(v(S.V_REROLL))
	var free := int(v(S.V_REROLLS))
	_button(Rect2(hud.size.x / 2 + 30, foot, 190, 50), hud.tr("Other cards: free (%d)") % free if free > 0 else hud.tr("Other cards: %d scrap") % cost, free > 0 or v(S.V_SCRAP) >= cost, func(): act(S.REROLL); _open_t = 0.0, Color("3b3a30"), Ui.CREAM, 19)
	_button(Rect2(hud.size.x / 2 + 232, foot, 188, 50), hud.tr("Take 25 scrap instead"), true, func(): act(S.SKIP), Color("3b3a30"), Ui.CREAM, 19)
	var left := hud.size.x / 2 - 420
	hud.write(hud.tr("You have"), Vector2(left, foot + 32), 18, Color(Ui.CREAM, 0.7), 0, 0)
	for i in kits:
		var info := _ability(int(v(S.V_KIT + i * S.PER_KIT)))
		var at := Vector2(left + 106 + i * 56, foot + 25)
		hud.dot(at, 23, Color(TIERS[int(info.tier)].c).darkened(0.35))
		hud.draw_texture_rect(Art.icon("ability_" + S.ABILITIES[int(v(S.V_KIT + i * S.PER_KIT))]), Rect2(at - Vector2(16, 16), Vector2(32, 32)), false)

# does this module complete a combination, or is it half of one?
func _pair(m: int) -> Array:
	var id: String = _modules[m]
	for s in _data.synergies:
		if not id in s.need or level(m) > 0: continue
		var other: String = s.need[1 if s.need[0] == id else 0]
		if level(_modules.find(other)) > 0: return ["%s: %s" % [hud.tr(s.n), hud.tr(s.d)], Ui.GOLD]
	for s in _data.synergies:
		if not id in s.need: continue
		var other: String = s.need[1 if s.need[0] == id else 0]
		if level(_modules.find(other)) == 0: return [hud.tr("Together with %s: %s") % [hud.tr(_data.modules[other].name), hud.tr(s.n)], Color(Ui.CREAM, 0.55)]
	return ["", Color.WHITE]

func _draw_shop() -> void:
	var wagon := v(S.V_WAGON) > 0
	var scrap := int(v(S.V_SCRAP))
	var me := S.HEAD + view.player * S.PER_TANK
	var r := Rect2(hud.size.x / 2 - 500, hud.room.position.y + 4, 1000, hud.room.size.y - 8)
	hud.panel(r, Color("24221b"), 12)
	hud.write((hud.tr("Wagon shop") if wagon else hud.tr("Workshop")).to_upper(), r.position + Vector2(22, 40), 32, Ui.CREAM, 0, 0, Ui.title)
	hud.write(hud.tr("Everything at half price, one of each") if wagon else hud.tr("The clock stands still while you shop"), r.position + Vector2(22, 66), 18, Color(Ui.CREAM, 0.7), 0, 0)
	_button(Rect2(r.end.x - 218, r.position.y + 14, 200, 52), hud.tr("Back to the valley"), true, func(): act(S.CLOSE), Ui.RED, Color.WHITE, 22)
	var w := hud.write(str(scrap), Vector2(r.end.x - 246, r.position.y + 50), 32, SCRAP, 2, 0)
	hud.draw_texture_rect(Art.icon("poi_scrap"), Rect2(r.end.x - 246 - w - 32, r.position.y + 25, 26, 26), false, SCRAP)
	var top := r.position.y + 88
	var tall := (r.end.y - top - 18 - 12) / 2
	# left: the tank itself
	var part := st_part(me)
	var a := Rect2(r.position.x + 20, top, 340, tall)
	hud.panel(a, Color("35332a"), 9)
	hud.draw_texture_rect(Art.icon("item_repair"), Rect2(a.position + Vector2(14, 14), Vector2(48, 48)), false)
	hud.write(hud.tr("Repair the hull"), a.position + Vector2(74, 35), 23, Color.WHITE, 0, 0)
	hud.write(hud.tr("%d of %d armor") % [ceili(view.state[me + S.HP]), roundi(view.state[me + S.MAX_HP])], a.position + Vector2(74, 58), 18, Color(Ui.CREAM, 0.75), 0, 0)
	hud.draw_rect(Rect2(a.position + Vector2(16, 74), Vector2(308, 9)), Color(0, 0, 0, 0.5))
	hud.draw_rect(Rect2(a.position + Vector2(16, 74), Vector2(308 * part, 9)), Color("56b04a"))
	_price(Rect2(a.position + Vector2(16, tall - 60), Vector2(308, 46)), 0, scrap, part < 0.999)
	a.position.y += tall + 12
	hud.panel(a, Color("35332a"), 9)
	hud.draw_texture_rect(Art.icon("module_auto"), Rect2(a.position + Vector2(18, 18), Vector2(40, 40)), false, Color("ffb03a"))
	hud.write(hud.tr("Extra module"), a.position + Vector2(74, 35), 23, Color.WHITE, 0, 0)
	hud.draw_multiline_string(Ui.medium, a.position + Vector2(74, 58), hud.tr("Pick one of three. The price rises each time."), HORIZONTAL_ALIGNMENT_LEFT, 254, 17, 2, Color(Ui.CREAM, 0.75))
	_price(Rect2(a.position + Vector2(16, tall - 60), Vector2(308, 46)), 1, scrap, true)
	# right: gear to carry
	var wares: Array = _data.shop
	var wide := (r.end.x - 20 - (r.position.x + 374) - 12) / 2
	var each := (r.end.y - top - 18 - 3 * 9) / 4
	for i in wares.size():
		var id: String = wares[i][0]
		var b := Rect2(r.position.x + 374 + (i % 2) * (wide + 12), top + (i / 2) * (each + 9), wide, each)
		hud.panel(b, Color("35332a"), 9)
		hud.draw_texture_rect(Art.icon("item_" + id), Rect2(b.position + Vector2(8, each / 2 - 24), Vector2(48, 48)), false)
		hud.write(hud.tr(hud._items[id].name), b.position + Vector2(64, each / 2 + (-4 if _held(id) else 7)), 20, Color.WHITE, 0, 0)
		var have := _held(id)
		hud.write(hud.tr("You have %d") % have if have else "", b.position + Vector2(64, each / 2 + 18), 16, Color(Ui.CREAM, 0.7), 0, 0)
		_price(Rect2(b.end.x - 98, b.position.y + each / 2 - 22, 88, 44), i + 2, scrap, true)

func st_part(me: int) -> float:
	return clampf(view.state[me + S.HP] / view.state[me + S.MAX_HP], 0, 1)

func _held(id: String) -> int:
	var n := 0
	for i in int(v(S.V_SLOTS)): if int(view.state[view.at_slots + i * S.PER_SLOT]) >= 0 and S.thing(int(view.state[view.at_slots + i * S.PER_SLOT])) == id: n += int(view.state[view.at_slots + i * S.PER_SLOT + 1])
	return n

func _price(r: Rect2, what: int, scrap: int, useful: bool) -> void:
	var c := int(v(S.V_PRICES + what))
	if c < 0: hud.write(hud.tr("Sold"), r.get_center() + Vector2(0, 7), 20, Color(Ui.CREAM, 0.5), 1, 0); return
	if not useful: hud.write(hud.tr("Nothing to repair"), r.get_center() + Vector2(0, 7), 19, Color(Ui.CREAM, 0.5), 1, 0); return
	_button(r, str(c) if r.size.x < 200 else hud.tr("%d scrap") % c, c <= scrap, func(): view.core.act(S.BUY, what), Color("d9ab3a"), Color("241d0a"), 23)

func _draw_evac() -> void:
	_head(hud.tr("Evacuation is ready"), hud.tr("A transport can lift you out now, or you can stay for bigger waves and more cores"))
	var now := int(v(S.V_CORES)) + int(v(S.V_WAVE) * 0.8)
	var k: float = _runs.difficulty[Menu.LEVELS.find(view.settings.difficulty)].cores
	var c := hud.size / 2
	for i in 2:
		var r := Rect2(c.x - 410 + i * 430, c.y - 90, 390, 190)
		hud.panel(r, Color("2b2922"), 12)
		hud.write(hud.tr("Fly out with %d cores") % roundi(now * k * 1.5) if i == 0 else hud.tr("Stay and fight"), Vector2(r.get_center().x, r.position.y + 48), 27, Ui.GOLD if i == 0 else Color.WHITE, 1, 0)
		hud.draw_multiline_string(Ui.medium, Vector2(r.position.x + 24, r.position.y + 78), hud.tr("Ends the run with a bonus of 50%") if i == 0 else hud.tr("Even if you are destroyed, you keep the %d cores you have") % roundi(now * k), HORIZONTAL_ALIGNMENT_CENTER, 342, 19, 2, Color(Ui.CREAM, 0.85))
		_button(Rect2(r.position.x + 70, r.end.y - 66, 250, 50), hud.tr("Fly out") if i == 0 else hud.tr("Stay"), true, (func(): act(S.EVACUATE)) if i == 0 else (func(): act(S.CLOSE)), Color("d9ab3a") if i == 0 else Ui.RED, Color("241d0a") if i == 0 else Color.WHITE, 25)
