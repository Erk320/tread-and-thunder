class_name FrontHud
extends RefCounted
# The part of the display that only Frontline has: tickets and sectors, squad, awards, warnings, big map, score list and deploy screen.
# Draws on the Hud's canvas. Things that can be tapped go into controls.taps, which is filled again for every picture.
const SQUAD := Color("9be87a")
const HEAL := Color("58d07c")
const AMBER := Color("ffb02e")
const DANGER := Color("ff5a3e")
const AWARDS := ["Tank destroyed", "Sector neutralized", "Sector captured", "Sector defended", "Sector attacked", "Repairs", "Repaired the winner", "Shield wave", "Shield held", "Spotted for others", "Slowed for others", "Turret destroyed", "Bridge finished"]
const ALARMS := { S.TRUCK: "The fuel truck is about to blow", S.TOWER: "The church tower is falling", S.LOGS: "The logs are coming loose", S.SILO: "The silos are bursting", S.BRIDGE: "Engineers are finishing a bridge", S.WEATHER: "A rain front is coming" }
const SAFE := [S.SILO, S.BRIDGE, S.WEATHER] # events that hurt nobody
const USES := { S.TRUCK: "Shoot the fuel truck to blow it up", S.TOWER: "Shoot the church: the tower blocks the road", S.LOGS: "Shoot the logs: they roll away from you", S.SILO: "Shoot the silos: the dust hides you", S.BRIDGE: "Stand here to finish the bridge" }
const GO_LINES := ["On my way to %s", "Moving to %s", "%s, got it"]
const FREE_LINES := ["Back to the usual plan", "We pick our own way again"]
var hud: Hud
var view: BattleView
var controls: Controls
var big := false # is the big map open
var deploying := false
var _ground: Texture2D = load("res://art/previews/frontline_map.webp")
var _zones: Array = []
var _letters: Array = []
var _squads: Array = Art.json("frontline").squad_names
var _awards: Array[Dictionary] = []
var _toast := {}
var _perks: Dictionary = Art.json("frontline").zone_perks
var _known := {} # kinds of event objects the player has already been told about
var _hint := {}
var _alarms := {} # site -> seconds in total
var _mouse_free := false

func _init(h: Hud) -> void:
	hud = h
	view = h.view
	controls = h.controls

func start() -> void:
	_zones = view.map.data.zones.map(func(z): return hud.tr(z.n))
	_letters = view.map.data.zones.map(func(z): return z.id)
	for d in [_known, _toast, _hint, _alarms]: d.clear()
	_awards.clear()
	big = false
	deploying = false

func holding() -> bool:
	return view.front(S.F_KILLS_RULE) == 0

func zone_at(i: int) -> Vector2:
	return Vector2(view.state[view.at_zones + i * S.PER_ZONE], view.state[view.at_zones + i * S.PER_ZONE + 1])

func _owner(i: int) -> int:
	return int(view.state[view.at_zones + i * S.PER_ZONE + S.Z_OWNER])

static func _paint(owner: int) -> Color:
	return Color("cfc4a2") if owner < 0 else Ui.TEAM[owner] as Color

func is_mate(i: int) -> bool: # in the player's squad
	var me := view.player * S.PER_ROSTER
	var o := i * S.PER_ROSTER
	return view.roster[o + S.R_TEAM] == view.roster[me + S.R_TEAM] and view.roster[o + S.R_SQUAD] == view.roster[me + S.R_SQUAD] and view.roster[o + S.R_TURRET_OF] < 0 and view.roster[o + S.R_SQUAD] >= 0

func _near(at: Vector2) -> String:
	var best := 0
	for i in _zones.size(): if zone_at(i).distance_to(at) < zone_at(best).distance_to(at): best = i
	return hud.tr("near %s") % _zones[best]

func _far(at: Vector2) -> String:
	return hud.tr("%d m") % roundi(at.distance_to(view.tank_at(view.player)) / 10)

func toast(text: String, at := Vector2.INF, time := 4.0, colour := Color("ffe9a8")) -> void:
	_toast = { text = text, at = at, t = time, colour = colour }

# ---------- things that happened ----------
func event(e: PackedFloat32Array, i: int) -> void:
	var at := Vector2(e[i + 1], e[i + 2])
	var a := e[i + 3]
	var b := e[i + 4]
	var id := int(e[i + 6])
	match int(e[i]):
		S.EV_ZONE:
			var n: String = _zones[id]
			if a == 0: hud.say(hud.tr("%s is ours") % n, hud.tr(_perks[_letters[id]]), Ui.BLUE_TEXT, 2.0, 36); Sound.play_here("capture")
			elif a == 1: hud.say(hud.tr("Red took %s") % n, "", Ui.RED_TEXT, 1.6, 36); Sound.play_here("lost")
			elif b == 0: hud.say(hud.tr("Lost %s") % n, "", Ui.RED_TEXT, 1.4, 36); Sound.play_here("lost", 0.7)
		S.EV_WARN:
			var ours := id == 0
			hud.say((hud.tr("Blue: %d tickets left") if ours else hud.tr("Red: %d tickets left")) % int(a), hud.tr("Keep the pressure on") if not ours else hud.tr("Hold more sectors to stop the drain") if b < 2 else hud.tr("Take sectors now"), Ui.BLUE_TEXT if ours else Ui.RED_TEXT, 2.2, 36)
			Sound.play_here("announce")
		S.EV_ARTILLERY:
			var n: String = _zones[int(e[i + 7])]
			hud.say((hud.tr("Our artillery on %s") if id == 0 else hud.tr("Enemy artillery on %s")) % n, hud.tr("Move in when it lifts") if id == 0 else hud.tr("Clear out"), Ui.BLUE_TEXT if id == 0 else Ui.RED_TEXT, 2.2, 36)
			Sound.play_here("siren")
		S.EV_PLANE: toast(hud.tr("Supply drop"), at, 7.0)
		S.EV_ORDER:
			if a > 0: toast(hud.tr("Squad: go to %s") % _zones[id], Vector2.INF, 2.2, SQUAD)
			else: toast(hud.tr("Squad: do as you like"), Vector2.INF, 2.2, SQUAD)
			Sound.play_here("beep", 0.7)
		S.EV_TIP:
			var d: Dictionary = Art.json("tanks")
			var k: String = d.order[int(a)]
			hud.say(hud.tr(d.tanks[k].name), hud.tr(d.role_tips[k]), Ui.CREAM, 3.0, 36)
		S.EV_AWARD:
			for w in _awards: if w.what == int(b) and w.t > 1.2: w.n += int(a); w.t = 2.6; return
			_awards.push_front({ what = int(b), n = int(a), t = 2.6 })
			if _awards.size() > 4: _awards.pop_back()
		S.EV_HEALED: hud._floats.append({ who = -1, n = 0, text = "+%d" % roundi(a), at = at, t = 0.9, all = 0.9, colour = Color("7fd8ff") if b > 0 else HEAL, size = 18, dx = randf_range(-14, 14) })
		S.EV_TURRET_GONE: if id == view.player: toast(hud.tr("Your turret is gone"), Vector2.INF, 2.5)
		S.EV_SITE_ALARM:
			var kind := int(a)
			_alarms[id] = b
			hud.say(hud.tr(ALARMS[kind]), hud.tr("Everybody will see less far") if kind == S.WEATHER else "%s  ·  %s" % [_near(at), _far(at)], AMBER if kind in SAFE else DANGER, 2.4, 34)
			Sound.play_here("beep")
		S.EV_SITE_GO:
			if int(a) == S.BRIDGE: hud.say(hud.tr("A new bridge is open"), _near(at), Ui.GOLD, 2.2, 34)
		S.EV_SITE_WORK:
			if int(e[i + 7]) == 0: toast(hud.tr("Your side is finishing a bridge"), at, 3.0)
			else: toast(hud.tr("Red is finishing a bridge"), at, 4.0, Ui.RED_TEXT)

func line(group: int, n: int) -> String: # what a squad mate answers to an order
	if group == 4: return hud.tr(GO_LINES[n % 10 % GO_LINES.size()]) % _zones[clampi(n / 10, 0, 4)]
	return hud.tr(FREE_LINES[n % FREE_LINES.size()])

func tick(dt: float) -> void:
	for i in range(_awards.size() - 1, -1, -1):
		_awards[i].t -= dt
		if _awards[i].t <= 0: _awards.remove_at(i)
	for d in [_toast, _hint]:
		if d.is_empty(): continue
		d.t -= dt
		if d.t <= 0: d.clear()

# before the sticks are laid out: which of the big screens is open
func open_screens() -> void:
	var me := S.HEAD + view.player * S.PER_TANK
	var over := int(view.state[S.STATE]) == S.ENDED
	deploying = view.front(S.F_DEPLOY) > 0 and view.state[me + S.RESPAWN] < 2.9 and not over
	if deploying or over: big = false
	controls.sticks = not deploying and not big
	var free := (deploying or big) and controls.device == Controls.KEYS
	if free != _mouse_free:
		_mouse_free = free
		if controls.active: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if free or controls.device != Controls.KEYS else Input.MOUSE_MODE_HIDDEN

func order(i: int) -> void:
	if holding() and i >= 0 and i < _zones.size(): view.core.order(i)

# the cross on a game controller, and its A button while a big screen is open
func pad(d: Vector2i) -> void:
	if deploying:
		var tank := posmod(int(view.front(S.F_DEPLOY_TANK)) + d.x, 7)
		var places := [-1]
		for i in _zones.size(): if int(view.front(S.F_OPEN_ZONES)) >> i & 1: places.append(i)
		var place: int = places[posmod(maxi(0, places.find(int(view.front(S.F_DEPLOY_ZONE)))) + d.y, places.size())]
		view.core.deploy(place, tank, d == Vector2i.ZERO)
	elif d.x: order(posmod(int(view.front(S.F_SQUAD_ZONE)) + d.x, _zones.size()))
	elif d.y: big = not big

# ---------- drawing ----------
func draw(alive: bool) -> void:
	var st := view.state
	_draw_places(st, alive)
	_draw_squad(st)
	_draw_awards()
	if not _toast.is_empty():
		var text: String = _toast.text
		if _toast.at != Vector2.INF: text += "  ·  " + _far(_toast.at)
		hud.write(text, Vector2(hud.size.x / 2, hud.room.end.y - 92), 18, Color(_toast.colour, clampf(_toast.t * 2, 0, 1)), 1, 5)
	if not alive: return
	var by := int(view.front(S.F_HEALED_BY))
	if by >= 0:
		var c := Vector2(hud.room.get_center().x, hud.room.end.y)
		hud.draw_rect(Rect2(c.x - 133, c.y - 30, 266, 32), Color(HEAL, 0.55 + 0.35 * sin(hud._t * 9)), false, 3)
		hud.write(hud.tr("Repaired by %s") % view.names[by], c + Vector2(0, -36), 15, Color("a9ffc6"), 1)
	_draw_capture(st)

func _circle(at: Vector2, r: float, i: int, st: PackedFloat32Array) -> void:
	var o := view.at_zones + i * S.PER_ZONE
	var owner := int(st[o + S.Z_OWNER])
	var fight := st[o + S.Z_CONTESTED] > 0
	hud.dot(at, r + 4, Color(0.055, 0.05, 0.04, 0.72))
	if fight or st[o + S.Z_FLASH] > 0: hud.dot(at, r + 4, Color(1, 1, 1, 0.4 + 0.35 * sin(hud._t * 10) if fight else st[o + S.Z_FLASH]))
	hud.dot(at, r, _paint(owner))
	var part := absf(st[o + S.Z_PROG])
	if part < 0.995 and part > 0.02: hud.ring(at, r + 2, part, Ui.TEAM[0 if st[o + S.Z_PROG] >= 0 else 1], 3.6)
	hud.write(_letters[i], at + Vector2(0, r * 0.45), int(r * 1.25), Color("2a271f") if owner < 0 else Color.WHITE, 1, 0, Ui.title)
	if holding() and int(view.front(S.F_SQUAD_ZONE)) == i: hud.hoop(at, r + 7, SQUAD)

func draw_panel(st: PackedFloat32Array) -> void:
	var c := Vector2(hud.room.get_center().x, hud.room.position.y)
	var r := Rect2(c.x - 150, c.y, 300, 44)
	controls.score_box = r
	hud.panel(r)
	var zones := holding()
	var full := view.front(S.F_TICKETS_MAX) if zones else float(view.settings.score_limit)
	for side in 2:
		var x := r.position.x + 12 if side == 0 else r.end.x - 12
		var have := view.front((S.F_TICKETS if zones else S.F_KILLS) + side)
		var bar := Rect2(r.position.x + 12 if side == 0 else r.end.x - 112, c.y + 33, 100, 6)
		var part := clampf(have / full, 0, 1) * 100
		hud.draw_rect(bar, Color(0, 0, 0, 0.5))
		hud.draw_rect(Rect2(bar.position.x if side == 0 else bar.end.x - part, bar.position.y, part, 6), Ui.TEAM[side])
		var drain := zones and int(view.front(S.F_BLEED)) == side
		hud.write(str(int(ceil(have))), Vector2(x, c.y + 28), 27, Color(Ui.BLUE_TEXT if side == 0 else Ui.RED_TEXT, 0.7 + 0.3 * sin(hud._t * 7) if drain else 1.0), 0 if side == 0 else 2, 0)
		if drain: # one arrow for every sector the others have more
			for i in mini(3, int(absf(view.front(S.F_OWN) - view.front(S.F_OWN_RED)))):
				var at := Vector2(bar.end.x - 6 - i * 11 if side == 0 else bar.position.x + 6 + i * 11, c.y + 20 + sin(hud._t * 5 + i) * 2)
				hud.draw_colored_polygon([at + Vector2(-5, -4), at + Vector2(5, -4), at + Vector2(0, 5)], Ui.GOLD)
	hud.write(hud.tr("tickets") if zones else hud.tr("first to %d") % int(view.settings.score_limit), c + Vector2(0, 16), 14, Color(Ui.CREAM, 0.7), 1, 0, Ui.medium)
	hud.write(Hud.clock(st[S.TIME_LEFT]), c + Vector2(0, 35), 19, Ui.CREAM, 1, 0)
	if not zones: return
	for i in _letters.size():
		var at := Vector2(c.x + (i - 2) * 46, c.y + 66)
		_circle(at, 14, i, st)
		if not deploying and not big: controls.taps.append([Rect2(at - Vector2(23, 20), Vector2(46, 42)), order.bind(i)])

func _draw_capture(st: PackedFloat32Array) -> void:
	if not holding(): return
	var me := view.tank_at(view.player)
	for i in _letters.size():
		var o := view.at_zones + i * S.PER_ZONE
		if zone_at(i).distance_to(me) >= st[o + S.Z_R]: continue
		var owner := int(st[o + S.Z_OWNER])
		var prog := st[o + S.Z_PROG]
		var fight := st[o + S.Z_CONTESTED] > 0
		var text := ""
		if fight: text = hud.tr("Contested  ·  %d against %d") % [st[o + S.Z_BLUE], st[o + S.Z_RED]]
		elif absf(prog) > 0.995 and owner >= 0: text = hud.tr("%s secured") % _zones[i]
		elif prog < 0: text = hud.tr("Neutralizing %s") % _zones[i]
		else: text = (hud.tr("Securing %s") if owner == 0 else hud.tr("Capturing %s")) % _zones[i]
		var r := Rect2(hud.room.get_center().x - 105, hud.room.position.y + 90, 210, 32)
		hud.panel(r, Color(0.08, 0.075, 0.06, 0.72))
		hud.write(text, Vector2(r.get_center().x, r.position.y + 18), 16, Ui.GOLD if fight else Color.WHITE, 1, 0)
		hud.draw_rect(Rect2(r.position + Vector2(10, 23), Vector2(190, 5)), Color(0, 0, 0, 0.5))
		hud.draw_rect(Rect2(r.position + Vector2(10, 23), Vector2(190 * absf(prog), 5)), Ui.TEAM[0 if prog >= 0 else 1])

func _draw_squad(st: PackedFloat32Array) -> void:
	var s := int(view.front(S.F_SQUAD))
	if s < 0: return
	var x := hud.room.position.x
	var y := hud.room.position.y + hud.map_height + 26
	var zone := int(view.front(S.F_SQUAD_ZONE))
	var text: String = hud.tr("%s squad") % _squads[0][s]
	if zone >= 0 and holding(): text += "  ·  " + (hud.tr("defend %s") if _owner(zone) == 0 else hud.tr("take %s")) % _letters[zone]
	hud.write(text, Vector2(x, y), 16, SQUAD, 0, 4)
	for i in view.names.size():
		if i == view.player or not is_mate(i): continue
		y += 19
		var o := S.HEAD + i * S.PER_TANK
		var alive := st[o + S.ALIVE] > 0
		var c := Color("e8f5dc") if alive else Color(0.9, 0.86, 0.75, 0.45)
		hud.draw_texture_rect(Art.icon("role_" + view.kind_of(i)), Rect2(x, y - 14, 17, 17), false, c)
		hud.draw_rect(Rect2(x + 22, y - 9, 32, 7), Color(0, 0, 0, 0.55))
		if alive: hud.draw_rect(Rect2(x + 23, y - 8, 30 * st[o + S.HP] / st[o + S.MAX_HP], 5), SQUAD)
		hud.write(view.names[i], Vector2(x + 60, y - 1), 15, c, 0, 4)

func _draw_awards() -> void:
	for i in _awards.size():
		var w := _awards[i]
		var k := minf(1, (2.6 - w.t) * 7)
		var a := minf(1, w.t * 2) * (1 - i * 0.2)
		var at := Vector2(hud.size.x / 2 + 92 - (1 - k) * 20, hud.size.y * 0.6 + i * 21)
		hud.write("+%d" % w.n, at, 17 if i else 21, Color(Ui.GOLD, a), 2, 5)
		hud.write(hud.tr(AWARDS[w.what]), at + Vector2(8, 0), 16 if i else 18, Color(1, 1, 1, a), 0, 5)

# A place on the battlefield: where it is on the screen, or the point of the screen's edge in its direction. Returns [point, is it inside].
func _spot(at: Vector2, margin := 34.0) -> Array:
	var p := view.to_screen(at)
	var inner := hud.room.grow(-margin)
	if hud.get_rect().grow(-20).has_point(p): return [p, true]
	var mid := inner.get_center()
	var d := p - mid
	var q := mid + d * minf(inner.size.x / 2 / maxf(absf(d.x), 1), inner.size.y / 2 / maxf(absf(d.y), 1))
	var c := hud.room.get_center().x
	# not under the score panel, the squad list or the health bar
	if absf(q.x - c) < 176 and q.y < hud.room.position.y + 104: q.y = hud.room.position.y + 106
	elif absf(q.x - c) < 160 and q.y > hud.room.end.y - 44: q.x = c + (160 if q.x > c else -160)
	elif q.x < hud.room.position.x + 196 and q.y < hud.room.position.y + hud.map_height + 100: q.x = hud.room.position.x + 198
	return [q, false]

func _draw_places(st: PackedFloat32Array, alive: bool) -> void:
	var me := view.tank_at(view.player)
	if holding() and alive: for i in _letters.size():
		var q := _spot(zone_at(i))
		if q[1]: continue
		var goal := int(view.front(S.F_SQUAD_ZONE)) == i
		var r := 14.0 if goal else 11.0
		var c := Color(_paint(_owner(i)), 1.0 if goal else 0.65)
		hud.draw_rect(Rect2(q[0] - Vector2(r, r), Vector2(r, r) * 2), c)
		hud.draw_rect(Rect2(q[0] - Vector2(r, r), Vector2(r, r) * 2), SQUAD if goal else Color(0, 0, 0, 0.6), false, 2.5 if goal else 1.5)
		hud.write(_letters[i], q[0] + Vector2(0, r * 0.52), int(r * 1.45), Color("2a271f") if _owner(i) < 0 else Color.WHITE, 1, 0, Ui.title)
		if goal: hud.write(_far(zone_at(i)), q[0] + Vector2(0, r + 15), 14, Color.WHITE, 1)
	for i in int(view.front(S.F_DROPS)):
		var at := Vector2(st[view.at_drops + i * S.PER_DROP], st[view.at_drops + i * S.PER_DROP + 1])
		var q := _spot(at)
		if q[1] or not alive: continue
		hud.draw_rect(Rect2(q[0] - Vector2(8, 7), Vector2(16, 14)), Color.WHITE)
		hud.draw_rect(Rect2(q[0] - Vector2(8, 7), Vector2(16, 14)), Color.BLACK, false, 2)
	_draw_repairs(st, me, alive)
	for i in int(view.front(S.F_SITES)): _draw_site(st, view.at_sites + i * S.PER_SITE, me, alive, i)
	if not _hint.is_empty() and alive: hud.write(_hint.text, Vector2(hud.size.x / 2, hud.size.y * 0.7), 19, Color(AMBER.lightened(0.3), clampf(_hint.t * 2, 0, 1)), 1, 6)

# a Guardian sees who needs it; a damaged tank sees where the next Guardian is
func _draw_repairs(st: PackedFloat32Array, me: Vector2, alive: bool) -> void:
	if not alive: return
	var guardian := view.kind_of(view.player) == "guardian"
	var mine := S.HEAD + view.player * S.PER_TANK
	var best := -1
	var need := []
	for i in view.names.size():
		var o := S.HEAD + i * S.PER_TANK
		if i == view.player or st[o + S.ALIVE] <= 0 or view.roster[i * S.PER_ROSTER + S.R_TEAM] != 0 or view.roster[i * S.PER_ROSTER + S.R_TURRET_OF] >= 0: continue
		var d := me.distance_to(view.tank_at(i))
		if guardian and st[o + S.HP] < st[o + S.MAX_HP] * 0.6 and d < 1300: need.append([d, i])
		if view.kind_of(i) == "guardian" and d < 1500 and (best < 0 or d < me.distance_to(view.tank_at(best))): best = i
	if guardian:
		need.sort()
		for n in need.slice(0, 3):
			var q := _spot(view.tank_at(n[1]))
			var o: int = S.HEAD + n[1] * S.PER_TANK
			var p: Vector2 = q[0] + (Vector2(24, -22) if q[1] else Vector2.ZERO)
			_cross(p)
			if not q[1]: hud.write("%d%%" % roundi(100 * st[o + S.HP] / st[o + S.MAX_HP]), p + Vector2(0, 25), 14, Color("c9ffd9"), 1)
	elif st[mine + S.HP] < st[mine + S.MAX_HP] * 0.5 and best >= 0 and me.distance_to(view.tank_at(best)) > 230:
		var q := _spot(view.tank_at(best))
		if q[1]: return
		_cross(q[0])
		hud.write(hud.tr("Repairs"), q[0] + Vector2(0, 25), 14, Color("c9ffd9"), 1)

func _cross(p: Vector2) -> void:
	hud.dot(p, 11, Color("2f9a58"))
	hud.draw_rect(Rect2(p - Vector2(6.5, 2.2), Vector2(13, 4.4)), Color.WHITE)
	hud.draw_rect(Rect2(p - Vector2(2.2, 6.5), Vector2(4.4, 13)), Color.WHITE)

# amber = something can be done here, red with a number = get away
func _draw_site(st: PackedFloat32Array, o: int, me: Vector2, alive: bool, i: int) -> void:
	var now := int(st[o + S.P_STATE])
	if now >= S.SITE_MOVING: return
	var kind := int(st[o + S.P_KIND])
	var at := Vector2(st[o + S.P_X], st[o + S.P_Y])
	if now == S.SITE_ALARM:
		if at.distance_to(me) > 1500: return
		var q := _spot(at)
		var p: Vector2 = q[0] - (Vector2(0, 46) if q[1] else Vector2.ZERO)
		var k := 1.0 + 0.14 * sin(hud._t * 14)
		var c := AMBER if kind in SAFE else DANGER
		hud.draw_colored_polygon([p + Vector2(0, -19) * k, p + Vector2(19, 13) * k, p + Vector2(-19, 13) * k], Color(0, 0, 0, 0.7))
		hud.draw_colored_polygon([p + Vector2(0, -15) * k, p + Vector2(15, 11) * k, p + Vector2(-15, 11) * k], c)
		hud.write("!", p + Vector2(0, 9), 21, Color.WHITE, 1, 0)
		hud.write(str(int(ceil(st[o + S.P_T]))), p + Vector2(0, 31), 19, Color.WHITE, 1, 5)
		return
	if not alive or at.distance_to(me) > 620: return
	var p := view.to_screen(at) - Vector2(0, 44 + 4 * sin(hud._t * 4))
	if not hud.get_rect().grow(-20).has_point(p): return
	hud.draw_colored_polygon([p + Vector2(-9, -8), p + Vector2(9, -8), p + Vector2(0, 5)], Color(0, 0, 0, 0.6))
	hud.draw_colored_polygon([p + Vector2(-7, -7), p + Vector2(7, -7), p + Vector2(0, 3)], AMBER)
	if st[o + S.P_HP] < 1:
		hud.draw_rect(Rect2(p + Vector2(-23, -18), Vector2(46, 7)), Color(0, 0, 0, 0.6))
		hud.draw_rect(Rect2(p + Vector2(-22, -17), Vector2(44 * st[o + S.P_HP], 5)), AMBER)
	if at.distance_to(me) < 430 and not _known.has(kind) and int(st[S.STATE]) == S.PLAYING:
		_known[kind] = true
		_hint = { text = hud.tr(USES[kind]), t = 4.0 }

# ---------- map ----------
func draw_map(r: Rect2, large: bool) -> void:
	var st := view.state
	var k := r.size.x / view.map.size().x
	var q := 1.7 if large else 1.0
	if large:
		hud.draw_texture_rect(_ground, r, false, Color(0.66, 0.66, 0.64))
		for b in view.extra.bridges: hud.draw_rect(Rect2(r.position + Vector2(b[0], b[1]) * 64 * k, Vector2(b[2], b[3]) * 64 * k), Color("9b8a64"))
	else: hud.draw_texture_rect(hud._map_pic, r, false)
	if holding(): for i in _letters.size():
		var o := view.at_zones + i * S.PER_ZONE
		var at := r.position + zone_at(i) * k
		var c := _paint(_owner(i))
		hud.dot(at, st[o + S.Z_R] * k, Color(c, 0.3))
		hud.hoop(at, st[o + S.Z_R] * k, Color(c, 0.9))
	if holding() and not large: _draw_letters(r.position, k, q)
	for i in int(view.front(S.F_SITES)):
		var o := view.at_sites + i * S.PER_SITE
		var state := int(st[o + S.P_STATE])
		if state >= S.SITE_MOVING: continue
		var at := r.position + Vector2(st[o + S.P_X], st[o + S.P_Y]) * k
		var b := 3.2 * q * (1.6 if state == S.SITE_ALARM and sin(hud._t * 12) > 0 else 1.0)
		hud.draw_colored_polygon([at + Vector2(0, -b), at + Vector2(b, 0), at + Vector2(0, b), at + Vector2(-b, 0)], DANGER if state == S.SITE_ALARM else AMBER)
	for i in int(view.front(S.F_DROPS)):
		var at := r.position + Vector2(st[view.at_drops + i * S.PER_DROP], st[view.at_drops + i * S.PER_DROP + 1]) * k
		hud.draw_rect(Rect2(at - Vector2(2.6, 2.6) * q, Vector2(5.2, 5.2) * q), Color.WHITE)
	for i in int(view.front(S.F_STRIKES)):
		var o := view.at_strikes + i * S.PER_STRIKE
		hud.hoop(r.position + Vector2(st[o], st[o + 1]) * k, 4 * q, Color(DANGER if st[o + 2] > 0 else Ui.BLUE_TEXT, 0.7))
	for i in int(view.front(S.F_INTEL)): # heard over the radio
		var o := view.at_intel + i * S.PER_INTEL
		hud.dot(r.position + Vector2(st[o], st[o + 1]) * k, 2.4 * q, Color(DANGER, 1 - st[o + 2] / 2.2))
	for i in view.names.size():
		var t := S.HEAD + i * S.PER_TANK
		if i == view.player or st[t + S.ALIVE] <= 0 or st[t + S.SEEN] <= 0: continue
		var p := r.position + Vector2(st[t], st[t + 1]) * k
		var turret := view.roster[i * S.PER_ROSTER + S.R_TURRET_OF] >= 0
		hud.dot(p, (2.2 if turret else 3.2) * q, Color(0, 0, 0, 0.7))
		hud.dot(p, (1.5 if turret else 2.5) * q, SQUAD if is_mate(i) else hud.name_colour(i))
	if view.front(S.F_RADAR) > 0:
		var left := view.front(S.F_RADAR)
		hud.draw_arc(r.get_center(), minf((1.6 - left) * r.size.x * 0.45, r.size.y / 2), 0, TAU, 32, Color(0.75, 0.88, 1, minf(1, left) * 0.6), 1.5, true)
	if holding() and large: _draw_letters(r.position, k, q) # on top of the tanks, so they can always be read
	var me := S.HEAD + view.player * S.PER_TANK
	if st[me + S.ALIVE] > 0:
		var p := r.position + Vector2(st[me], st[me + 1]) * k
		var n := Vector2.from_angle(st[me + S.ANGLE]) * q
		hud.draw_colored_polygon([p + n * 7, p + n.orthogonal() * 4.5 - n * 4, p - n.orthogonal() * 4.5 - n * 4], Color.WHITE)

func _draw_letters(from: Vector2, k: float, q: float) -> void:
	for i in _letters.size():
		var at := from + zone_at(i) * k
		var b := 6.5 * q
		var fight: bool = view.state[view.at_zones + i * S.PER_ZONE + S.Z_CONTESTED] > 0 and sin(hud._t * 10) > 0
		hud.draw_rect(Rect2(at - Vector2(b, b), Vector2(b, b) * 2), Color.WHITE if fight else _paint(_owner(i)))
		if int(view.front(S.F_SQUAD_ZONE)) == i: hud.draw_rect(Rect2(at - Vector2(b, b), Vector2(b, b) * 2).grow(1), SQUAD, false, 1.6 * q)
		hud.write(_letters[i], at + Vector2(0, b * 0.62), int(b * 1.75), Color("2a271f") if _owner(i) < 0 or fight else Color.WHITE, 1, 0, Ui.title)

func _close() -> void:
	big = false

func draw_big() -> void:
	var asp := view.map.size().x / view.map.size().y
	var w := minf(hud.room.size.x - 40, (hud.room.size.y - 60) * asp)
	var r := Rect2(hud.room.get_center().x - w / 2, hud.room.get_center().y - w / asp / 2 + 16, w, w / asp)
	hud.draw_rect(Rect2(Vector2.ZERO, hud.size), Color(0.03, 0.03, 0.02, 0.5))
	hud.panel(r.grow_individual(9, 38, 9, 9), Color(0.08, 0.075, 0.06, 0.95), 10)
	hud.write(hud.tr(view.map.data.name), r.position + Vector2(2, -11), 24, Ui.CREAM, 0, 0, Ui.title)
	hud.write(hud.tr("Tap a sector to send your squad there") if holding() else hud.tr("Tap to close"), Vector2(r.end.x, r.position.y - 12), 18, Color(Ui.CREAM, 0.75), 2, 0)
	draw_map(r, true)
	if holding(): for i in _letters.size():
		var at := r.position + zone_at(i) * (w / view.map.size().x)
		hud.write(_zones[i], at + Vector2(0, 30), 17, Color.WHITE, 1, 5)
		controls.taps.append([Rect2(at - Vector2(34, 30), Vector2(68, 68)), func(): order(i); _close()])
	controls.taps.append([Rect2(Vector2.ZERO, hud.size), _close])

# ---------- everybody's score, side by side ----------
func draw_scores() -> void:
	var st := view.state
	var rows := [[], []]
	for i in hud._order: rows[view.roster[i * S.PER_ROSTER + S.R_TEAM]].append(i)
	var h := 27.0
	var w := minf(1010, hud.room.size.x)
	var r := Rect2(hud.size.x / 2 - w / 2, 0, w, h * (rows[0].size() + 1) + 58)
	r.position.y = maxf(hud.room.position.y, hud.size.y / 2 - r.size.y / 2)
	h = minf(h, (hud.room.size.y - 58) / (rows[0].size() + 1))
	hud.panel(r, Color(0.08, 0.075, 0.06, 0.93), 10)
	var held := view.front(S.F_OWN) if holding() else 0.0
	for side in 2:
		var x := r.position.x + 16 + side * w / 2
		var end := x + w / 2 - 32
		var y := r.position.y + 30
		var kills := int(view.front(S.F_KILLS + side))
		hud.write(hud.tr("Blue") if side == 0 else hud.tr("Red"), Vector2(x, y), 24, Ui.BLUE_TEXT if side == 0 else Ui.RED_TEXT, 0, 0, Ui.title)
		hud.write(hud.tr("%d kills") % kills + ("   " + hud.tr("%d tickets") % int(view.front(S.F_TICKETS + side)) if holding() else ""), Vector2(end, y), 18, Color(Ui.CREAM, 0.8), 2, 0)
		y += 22
		for k in [[hud.tr("Kills"), 128], [hud.tr("Lost"), 80], [hud.tr("Score"), 0]]: hud.write(k[0], Vector2(end - k[1], y), 14, Color(Ui.CREAM, 0.6), 2, 0)
		for i in rows[side]:
			y += h
			var o: int = S.HEAD + i * S.PER_TANK
			var c := SQUAD if i != view.player and is_mate(i) else Color.WHITE if i == view.player else hud.name_colour(i)
			if i == view.player: hud.draw_rect(Rect2(x - 8, y - h * 0.74, end - x + 16, h - 1), Color(Ui.GOLD, 0.18))
			if st[o + S.ALIVE] <= 0: c.a = 0.55
			hud.draw_texture_rect(Art.icon("role_" + view.kind_of(i)), Rect2(x, y - 16, 19, 19), false, c)
			hud.write(view.names[i], Vector2(x + 26, y), 18, c, 0, 0)
			hud.write(str(int(st[o + S.KILLS])), Vector2(end - 128, y), 18, Ui.CREAM, 2, 0)
			hud.write(str(int(st[o + S.DEATHS])), Vector2(end - 80, y), 18, Ui.CREAM, 2, 0)
			hud.write(str(maxi(0, int(st[o + S.SCORE]))), Vector2(end, y), 18, Ui.CREAM, 2, 0)

# ---------- where to come back, and in which tank ----------
func draw_deploy() -> void:
	var st := view.state
	var data: Dictionary = Art.json("tanks")
	var room := hud.room
	var place := int(view.front(S.F_DEPLOY_ZONE))
	var tank := int(view.front(S.F_DEPLOY_TANK))
	var open := int(view.front(S.F_OPEN_ZONES))
	var pick := func(zone: int, cls: int, go := false): Sound.play_here("click"); view.core.deploy(zone, cls, go)
	if place >= 0 and not open >> place & 1: place = -1 # the sector is under attack by now
	hud.draw_rect(Rect2(Vector2.ZERO, hud.size), Color(0.04, 0.035, 0.025, 0.72))
	# left: the map
	var asp := view.map.size().x / view.map.size().y
	var w := minf(room.size.x * 0.46, (room.size.y - 134) * asp)
	var r := Rect2(room.position + Vector2(8, 54), Vector2(w, w / asp))
	hud.write(hud.tr("Where to come back"), r.position + Vector2(0, -14), 24, Ui.CREAM, 0, 0, Ui.title)
	hud.panel(r.grow(6), Color(0.08, 0.075, 0.06, 0.9), 8)
	draw_map(r, true)
	if holding(): for i in _letters.size():
		var at := r.position + zone_at(i) * (w / view.map.size().x)
		var can := open >> i & 1 == 1
		if can: hud.draw_arc(at, 19 + sin(hud._t * 5) * 1.5, 0, TAU, 28, Ui.GOLD if place == i else Color(1, 1, 1, 0.55), 4 if place == i else 2, true)
		if can: controls.taps.append([Rect2(at - Vector2(36, 36), Vector2(72, 72)), pick.bind(i, tank)])
	var friends := 0
	if place >= 0: for i in view.names.size():
		var o := S.HEAD + i * S.PER_TANK
		friends += int(view.roster[i * S.PER_ROSTER + S.R_TEAM] == 0 and view.roster[i * S.PER_ROSTER + S.R_TURRET_OF] < 0 and st[o + S.ALIVE] > 0 and zone_at(place).distance_to(view.tank_at(i)) < 260)
	var foot := r.end.y + 14
	_button(Rect2(r.position.x, foot, 110, 50), hud.tr("Base"), place < 0, pick.bind(-1, tank))
	var note := hud.tr("%s, %d of your side are there") % [_zones[place], friends] if place >= 0 else hud.tr("From the base. Blue sectors also work, unless they are under attack.") if holding() else hud.tr("From the base")
	hud.draw_multiline_string(Ui.medium, Vector2(r.position.x + 122, foot + 21), note, HORIZONTAL_ALIGNMENT_LEFT, w - 122, 18, 2, Ui.CREAM)
	# right: the tanks
	var x := r.end.x + 26
	var each := (room.end.x - x - 3 * 8) / 4
	hud.write(hud.tr("In which tank"), Vector2(x, r.position.y - 14), 24, Ui.CREAM, 0, 0, Ui.title)
	for i in 7:
		var id: String = data.order[i]
		var c := Rect2(x + (i % 4) * (each + 8), r.position.y - 4 + (i / 4) * 88, each, 80)
		var on := i == tank
		hud.panel(c, Color("f1e6c8") if on else Color(0.2, 0.19, 0.15, 0.95), 7)
		if on: hud.draw_rect(c.grow(-1), Ui.RED, false, 3)
		hud.draw_texture_rect(Art.icon("role_" + id), Rect2(c.get_center().x - 19, c.position.y + 8, 38, 38), false, Ui.INK if on else Ui.CREAM)
		hud.write(hud.tr(data.tanks[id].name), Vector2(c.get_center().x, c.end.y - 11), 18, Ui.INK if on else Ui.CREAM, 1, 0)
		if id == "guardian" and view.front(S.F_NO_GUARDIAN) > 0: # nobody in the squad can repair
			_cross(Vector2(c.end.x - 13, c.position.y + 13))
		controls.taps.append([c, pick.bind(place, i)])
	var id: String = data.order[tank]
	var y := r.position.y + 190
	var info: Dictionary = data.roles[id]
	hud.write("%s: %s" % [hud.tr(info.role), hud.tr(info.trait)], Vector2(x, y), 20, Ui.GOLD, 0, 0)
	hud.draw_multiline_string(Ui.medium, Vector2(x, y + 22), hud.tr(info.line) + " " + hud.tr(info.best), HORIZONTAL_ALIGNMENT_LEFT, room.end.x - x, 18, 3, Ui.CREAM)
	hud.draw_multiline_string(Ui.medium, Vector2(x, y + 88), "%s: %s" % [hud.tr(data.tanks[id].abilityName), hud.tr(data.ability_text[data.tanks[id].ability])], HORIZONTAL_ALIGNMENT_LEFT, room.end.x - x, 18, 2, Color(Ui.CREAM, 0.8))
	# go
	var left := st[S.HEAD + view.player * S.PER_TANK + S.RESPAWN]
	var late := 12 - view.front(S.F_DEPLOY_T)
	var text := hud.tr("Deploy") if left <= 0 else hud.tr("Deploy in %d") % int(ceil(left))
	if late < 5 and left <= 0: text = hud.tr("Deploy (%d)") % maxi(1, int(ceil(late)))
	var b := Rect2(x, room.end.y - 72, room.end.x - x, 66)
	hud.panel(b, Ui.RED if left <= 0 else Ui.RED.darkened(0.35), 9)
	hud.write(text, b.get_center() + Vector2(0, 12), 34, Color.WHITE, 1, 0, Ui.title)
	controls.taps.append([b, pick.bind(place, tank, true)])

func _button(r: Rect2, text: String, on: bool, done: Callable) -> void:
	hud.panel(r, Color("f1e6c8") if on else Color(0.2, 0.19, 0.15, 0.95), 7)
	if on: hud.draw_rect(r.grow(-1), Ui.RED, false, 3)
	hud.write(text, r.get_center() + Vector2(0, 8), 22, Ui.INK if on else Ui.CREAM, 1, 0)
	controls.taps.append([r, done])
