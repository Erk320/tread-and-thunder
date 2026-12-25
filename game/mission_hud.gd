class_name MissionHud
extends SurvHud
# The display of a campaign mission: what to do now, how far it is, who talks on the radio, spare tanks and the extra task.
var plan := {}
var _step := -1
var _new_t := 0.0 # the task was just changed

func m(k: int) -> float:
	return view.state[int(v(S.V_MISSION)) + k]

func start() -> void:
	super()
	_places = []
	_gates = []
	plan = view.mission
	_step = -1
	_begin(0)

func _begin(step: int) -> void:
	if step == _step: return
	_step = step
	_new_t = 2.5
	var s: Dictionary = plan.steps[step]
	for l in s.get("say", []): hud.line(hud.tr(l[1]), hud.tr(l[0]), 3.0 + l[1].length() * 0.055)
	for g in s.get("spawn", []) + s.get("waves", []).map(func(w): return [w[1]]): # a machine that was never met before
		var i := S.MACHINES.find(g[0])
		if Settings.seen >> i & 1 or i in _tips or not BattleView.about(g[0]).get("tip", ""): continue
		Settings.seen |= 1 << i
		_tips.append(i)

func event(e: PackedFloat32Array, i: int) -> void:
	match int(e[i]):
		S.EV_MISSION:
			var b := int(e[i + 4])
			match int(e[i + 3]):
				0: _begin(b)
				1: hud.say(hud.tr("Tank lost"), hud.tr("%d left") % b if b else hud.tr("This is the last one"), DANGER, 2.0, 38)
				2: hud.say(hud.tr("Truck lost"), "", DANGER, 2.0, 38)
				3: toast(hud.tr("Extra task: %d of %d") % [b, int(m(S.M_BONUS_NEED))], 2.6, Ui.GOLD)
		S.EV_BOSS_DOWN: hud.say(hud.tr("%s destroyed") % boss_name(S.MACHINES[int(e[i + 3])], false), "", Ui.GOLD, 2.4)
		S.EV_BOSS_ARMOR, S.EV_SPLIT, S.EV_CRIT, S.EV_LOOSE: super(e, i)

func tick(dt: float) -> void:
	super(dt)
	_new_t = maxf(0, _new_t - dt)

func dialog() -> int:
	return 0

func key(_i: int) -> void: pass
func next() -> void: pass
func shop() -> void: pass
func pad(d: Vector2i) -> void:
	if d != Vector2i.ZERO: big = not big

# ---------- drawing ----------
# The training tells everybody about the controls that are in their hands.
const LESSON_KEYS := { drive = "Drive with W, A, S and D", shoot = "Aim with the mouse. Hold its button to fire", ability = "Press Q or the right mouse button" }
const LESSON_PAD := { drive = "Drive with the left stick", shoot = "Aim with the right stick, fire with the trigger", ability = "Press the right shoulder button" }

func _goal() -> String:
	var s: Dictionary = plan.steps[clampi(_step, 0, plan.steps.size() - 1)]
	var other: Dictionary = {} if controls.device == Controls.TOUCH else LESSON_KEYS if controls.device == Controls.KEYS else LESSON_PAD
	return hud.tr(other.get(s.get("do", ""), s.goal))

# a thumb that shows the way, until the player does it
func _draw_lesson() -> void:
	if int(plan.act) or controls.device != Controls.TOUCH: return
	var what: String = plan.steps[clampi(_step, 0, plan.steps.size() - 1)].get("do", "")
	var t: float = fmod(hud._t, 1.8) / 1.8
	if what in ["drive", "shoot"]:
		var st: Dictionary = controls.drive if what == "drive" else controls.aim
		if st.finger >= 0: return
		var way: Vector2 = Vector2(1, -0.35) if what == "drive" else Vector2(0.9, -0.5)
		var push := clampf(sin(t * PI) * 1.6, 0, 1)
		var at: Vector2 = st.home + way.normalized() * controls.radius * 0.95 * push
		hud.draw_arc(st.home, controls.radius + 8 + 6 * sin(hud._t * 4), 0, TAU, 48, Color(Ui.GOLD, 0.8), 4, true)
		hud.draw_line(st.home, at, Color(Ui.GOLD, 0.6), 7, true)
		hud.draw_circle(at, 25, Color(0, 0, 0, 0.35))
		hud.draw_circle(at, 22, Color(Ui.GOLD, 0.92))
	elif what == "ability":
		var at: Vector2 = controls.ability_at[0]
		for i in 2: hud.draw_arc(at, controls.ability_r + 6 + 34 * fmod(t + i * 0.5, 1.0), 0, TAU, 40, Color(Ui.GOLD, 0.9 * (1 - fmod(t + i * 0.5, 1.0))), 5, true)

func draw(alive: bool) -> void:
	_marked.clear()
	if alive: _draw_target(); _draw_lesson()
	_draw_spare()
	if _tips and alive and not hud._lines_said: _draw_tip()
	if not _toast.is_empty(): hud.write(_toast.text, Vector2(hud.size.x / 2, hud.size.y * 0.66), 19, Color(_toast.colour, clampf(_toast.t * 2, 0, 1)), 1, 6)

func _draw_target() -> void:
	var st := view.state
	var at := Vector2(m(S.M_X), m(S.M_Y))
	var kind := int(m(S.M_TYPE))
	if kind == S.CONVOY: # the trucks, and then where they want to go
		var o := S.HEAD + int(st[int(v(S.V_MISSION)) + S.M_HEAD]) * S.PER_TANK
		if m(S.M_HALTED) > 0: _mark(Vector2(st[o], st[o + 1]), GREEN, hud.tr("Trucks"))
	elif kind == S.GUARD:
		at = Vector2(st[S.HEAD + int(m(S.M_POST)) * S.PER_TANK], st[S.HEAD + int(m(S.M_POST)) * S.PER_TANK + 1])
		_mark(at, GREEN, _far(at))
	if at.x > 0 and kind in [S.GO, S.RACE, S.STAY, S.CONVOY, S.KILL, S.DO]: _mark(at, DANGER if kind == S.KILL else Ui.GOLD, _far(at))
	var warn := view.at_warnings
	for i in int(v(S.V_WARNINGS)):
		var q := _spot(Vector2(st[warn + i * S.PER_WARNING], st[warn + i * S.PER_WARNING + 1]))
		_triangle(q[0] - (Vector2(0, 40) if q[1] else Vector2.ZERO), DANGER)

func _draw_spare() -> void:
	var x := hud.room.end.x - 4
	var y := hud.room.position.y + 78
	var n := int(m(S.M_SPARE))
	var w := hud.write(hud.tr("%d spare") % n, Vector2(x, y), 20, Ui.CREAM if n else Color("ff8a6a"), 2, 5)
	hud.draw_texture_rect(Art.icon("role_" + str(view._tanks[view.player].id)), Rect2(x - w - 30, y - 20, 24, 24), false, Ui.CREAM if n else Color("ff8a6a"))
	if m(S.M_BONUS_NEED) > 0 and plan.bonus.type in ["crates", "burn", "far"]:
		var done := m(S.M_BONUS_NOW) >= m(S.M_BONUS_NEED)
		w = hud.write("%d/%d" % [mini(int(m(S.M_BONUS_NOW)), int(m(S.M_BONUS_NEED))), int(m(S.M_BONUS_NEED))], Vector2(x, y + 27), 18, GREEN if done else Ui.GOLD, 2, 5)
		_star(Vector2(x - w - 15, y + 21), 8, GREEN if done else Ui.GOLD)

func _star(at: Vector2, r: float, c: Color) -> void:
	var p := PackedVector2Array()
	for i in 10: p.append(at + Vector2.from_angle(-PI / 2 + i * PI / 5) * (r if i % 2 == 0 else r * 0.45))
	hud.draw_colored_polygon(p, c)

func draw_tags(st: PackedFloat32Array) -> void:
	super(st)
	var heal := int(m(S.M_HEAL))
	if heal >= 0:
		var a := view.to_screen(view.tank_at(view.player))
		var b := view.to_screen(view.tank_at(heal))
		hud.draw_line(a, b, Color(GREEN, 0.35 + 0.2 * sin(hud._t * 8)), 5, true)
		hud.draw_line(a, b, Color(0.9, 1, 0.9, 0.6), 1.6, true)

func draw_panel(st: PackedFloat32Array) -> void:
	controls.score_box = Rect2()
	var c := Vector2(hud.room.get_center().x, hud.room.position.y)
	var goal := _goal()
	var kind := int(m(S.M_TYPE))
	var right := ""
	var part := -1.0
	var bar := Ui.GOLD
	match kind:
		S.KILL: right = hud.tr("%d left") % int(m(S.M_TARGETS))
		S.STAY: part = m(S.M_PROGRESS)
		S.GUARD: right = Hud.clock(m(S.M_NEED) * (1 - m(S.M_PROGRESS))); part = m(S.M_POST_PART); bar = GREEN if part > 0.6 else AMBER if part > 0.3 else DANGER
		S.CONVOY: right = hud.tr("%d of %d") % [int(m(S.M_TRUCKS)), int(m(S.M_TRUCKS_ALL))]; part = m(S.M_PROGRESS)
		S.RACE: right = Hud.clock(m(S.M_LEFT)); part = m(S.M_LEFT) / maxf(1, m(S.M_NEED)); bar = DANGER if part < 0.3 else Ui.GOLD
		S.DO: part = minf(1, m(S.M_PROGRESS))
	var wide := Ui.bold.get_string_size(goal, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x
	var w := maxf(260, wide + 28 + (Ui.bold.get_string_size(right, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x + 18 if right else 0.0))
	var r := Rect2(c.x - w / 2, c.y, w, 46 if part >= 0 else 34)
	hud.panel(r, Color(0.3, 0.23, 0.06, 0.8) if _new_t > 0 and fmod(_new_t, 0.5) > 0.25 else DARK)
	hud.write(goal, r.position + Vector2(14, 24), 20, Ui.CREAM, 0, 0)
	if right: hud.write(right, Vector2(r.end.x - 14, c.y + 24), 20, DANGER if kind == S.RACE and part < 0.3 else Ui.GOLD, 2, 0)
	if part >= 0:
		hud.draw_rect(Rect2(r.position + Vector2(14, 33), Vector2(w - 28, 6)), Color(0, 0, 0, 0.5))
		hud.draw_rect(Rect2(r.position + Vector2(14, 33), Vector2((w - 28) * clampf(part, 0, 1), 6)), bar)
	if kind == S.CONVOY and m(S.M_HALTED) > 0: hud.write(hud.tr("The trucks are waiting"), Vector2(c.x, r.end.y + 20), 17, AMBER, 1, 5)
	if v(S.V_BOSS) >= 0: _draw_boss(st, Vector2(c.x, r.end.y + 5))

func draw_map(r: Rect2, large: bool) -> void:
	var st := view.state
	var k := r.size.x / view.map.size().x
	var q := 1.7 if large else 1.0
	hud.draw_texture_rect(hud._map_pic, r, false)
	var at := Vector2(m(S.M_X), m(S.M_Y))
	var kind := int(m(S.M_TYPE))
	if at.x > 0 and kind != S.KILL: hud.draw_arc(r.position + at * k, maxf(5 * q, m(S.M_R) * k), 0, TAU, 24, Color(Ui.GOLD, 0.6 + 0.4 * sin(hud._t * 5)), 2 * q, true)
	var from := int(v(S.V_MISSION)) + S.M_HEAD + int(m(S.M_CONVOY))
	if large: for i in int(m(S.M_CRATES)): _star(r.position + Vector2(st[from + i * 2], st[from + i * 2 + 1]) * k, 7, Ui.GOLD)
	for i in int(v(S.V_WARNINGS)): hud.dot(r.position + Vector2(st[view.at_warnings + i * S.PER_WARNING], st[view.at_warnings + i * S.PER_WARNING + 1]) * k, 5 * q, Color(1, 0.23, 0.12, 0.5 + 0.5 * sin(hud._t * 14)))
	for i in range(3, view.names.size()):
		var o := S.HEAD + i * S.PER_TANK
		if st[o + S.ALIVE] <= 0: continue
		var bits := int(st[o + S.BITS])
		if bits & (S.SCENERY | S.MIRAGE) or (i >= 11 and st[o + S.SEEN] <= 0 and not bits & (S.ON_MAP | S.BOSS)): continue
		hud.dot(r.position + Vector2(st[o], st[o + 1]) * k, (5.0 if bits & S.BOSS else 2.8) * q, Color("ff5146") if i >= 11 else GREEN)
	var me := S.HEAD + view.player * S.PER_TANK
	if st[me + S.ALIVE] > 0:
		var p := r.position + Vector2(st[me], st[me + 1]) * k
		var n := Vector2.from_angle(st[me + S.ANGLE]) * q
		hud.draw_colored_polygon([p + n * 7, p + n.orthogonal() * 4.5 - n * 4, p - n.orthogonal() * 4.5 - n * 4], Color.WHITE)

func draw_big() -> void:
	var asp := view.map.size().x / view.map.size().y
	var h := minf(hud.room.size.y - 60, (hud.room.size.x - 40) / asp)
	var r := Rect2(hud.room.get_center().x - h * asp / 2, hud.room.get_center().y - h / 2 + 16, h * asp, h)
	hud.draw_rect(Rect2(Vector2.ZERO, hud.size), Color(0.03, 0.03, 0.02, 0.5))
	hud.panel(r.grow_individual(9, 38, 9, 9), Color(0.08, 0.075, 0.06, 0.95), 10)
	hud.write(hud.tr(plan.name), r.position + Vector2(2, -11), 24, Ui.CREAM, 0, 0, Ui.title)
	hud.write(hud.tr("Tap to close"), Vector2(r.end.x, r.position.y - 12), 18, Color(Ui.CREAM, 0.75), 2, 0)
	draw_map(r, true)
	controls.taps.append([Rect2(Vector2.ZERO, hud.size), _close])
