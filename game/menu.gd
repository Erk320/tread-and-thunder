class_name Menu
extends CanvasLayer
# All screens outside the battle: start, battle setup, how to play, settings, pause and result.
signal play
signal resume
signal restart
signal leave # back to the start screen
signal give_up # stop a Survival run and keep its cores
signal changed # a setting that something else has to react to
signal practice(which: int) # one boss of Survival: 0 to 4, or 5 to 9 for its return
signal start_mission(id: String)
signal event_test(kind: int) # hidden page: start a battlefield event now, -1 = all
const MAPS := ["dunes", "frost", "foundry", "monsoon", "switchyard", "breakwater", "glasshouse"]
const TANKS := ["scout", "striker", "titan"]
const LEVELS := ["easy", "normal", "hard", "insane", "adaptive"]
const LEVEL_NAMES := ["Recruit", "Veteran", "Elite", "Legend", "Adaptive"]
const LEVEL_TEXT := ["Slow to react and easy to hit.", "A fair fight.", "Leads its shots and uses cover.", "Hardly ever misses.", "Gets better or worse with you."]
const GOALS := { ffa = [10, 15, 20, 25, 30], tdm = [20, 30, 40, 50, 75] }
const TIMES := [180, 300, 420, 600]
const TICKETS := [250, 500, 800]
const FRONT_KILLS := [100, 150, 250]
const HARDNESS := ["Weaker machines, a quarter fewer cores.", "The way it is meant to be.", "Tougher machines, 30% more cores.", "No mercy, 60% more cores.", "Close to Veteran, 10% more cores."]
const EVENT_NAMES := ["Fuel truck", "Church tower", "Logs", "Silos", "Bridge", "Rain front"]
var _heading_taps := 0
var view_practice := -1 # the boss of the practice that just ended
var record := false # was the last run the best so far
var playing_mission := "" # "" = no mission
var page := ""
var _tab := "skin" # of the garage
var _from := "main" # where the garage was opened
var _back_to := "main"
var _root := Control.new()

func _ready() -> void:
	layer = 5
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_child(_root)
	_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_root.theme = Ui.theme()
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	get_viewport().size_changed.connect(func(): if page and page != "result": show_page(page))

func hide_all() -> void:
	page = ""
	for c in _root.get_children(): c.queue_free()

func show_page(id: String) -> void:
	hide_all()
	page = id
	match id:
		"main": _main()
		"setup": _setup()
		"help": _help()
		"settings": _settings()
		"things": _things()
		"credits": _credits()
		"licences": _licences()
		"pause": _pause()
		"events": _events()
		"run_events": _run_events()
		"armory": _armory()
		"bosses": _bosses()
		"campaign": _campaign()
		"garage": _garage()
		"welcome": _welcome()
		"wait":
			_shade(0.8)
			var l := Ui.label(tr("Loading"), 34, Ui.CREAM, Ui.title)
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
			_root.add_child(l)
			l.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	if Input.get_connected_joypads(): _focus.call_deferred()

func _focus() -> void:
	for b in _root.find_children("*", "Button", true, false):
		if not b.is_queued_for_deletion() and b.visible: b.grab_focus(); return

# false = there was nothing to go back from
func back() -> bool:
	match page:
		"setup", "help", "campaign": Settings.save(); show_page("main")
		"settings": Settings.save(); show_page(_back_to)
		"credits": show_page("settings")
		"licences": show_page("credits")
		"pause": resume.emit()
		"events", "run_events": show_page("pause")
		"armory", "bosses": Settings.save(); show_page("setup")
		"garage": Settings.save(); show_page(_from)
		"welcome": Settings.welcomed = true; Settings.save(); show_page("main")
		"result": leave.emit()
		_: return false
	return true

func _shade(a: float) -> void:
	var r := ColorRect.new()
	r.color = Color(0.05, 0.045, 0.03, a)
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(r)

func _place(c: Control, r: Rect2) -> void:
	_root.add_child(c)
	c.position = r.position
	c.size = r.size

# a sheet of paper with a heading; returns the box to fill
func _sheet(heading: String, width: float, height: float, extra: Control = null, closes := true) -> BoxContainer:
	var room := Ui.room(get_viewport()).grow(-10)
	var sz := Vector2(minf(width, room.size.x), minf(height, room.size.y))
	var p := PanelContainer.new()
	var top := Ui.row([], 12)
	if closes: top.add_child(Ui.button("‹  " + tr("Back"), back, "Button", Vector2(104, 48)))
	var h := Ui.label(heading, 30, Ui.INK, Ui.title)
	h.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(h)
	if extra: top.add_child(extra)
	var body := Ui.row([], 8, true)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	p.add_child(Ui.row([top, body], 10, true))
	_place(p, Rect2(room.get_center() - sz / 2, sz))
	return body

func _text(text: String, size := 17, colour := Ui.INK2) -> Label:
	var l := Ui.label(text, size, colour, Ui.medium)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l

func summary() -> String:
	if Settings.mode == "surv": return "%s, %s%s" % [tr("Survival"), tr(LEVEL_NAMES[LEVELS.find(Settings.difficulty)]), ", " + tr("best wave %d") % Settings.best_wave if Settings.best_wave else ""]
	if Settings.mode == "front": return "%s, %s, %s" % [tr("Frontline"), tr("%d against %d") % [Settings.front_size, Settings.front_size], tr(LEVEL_NAMES[LEVELS.find(Settings.difficulty)])]
	return "%s, %s, %s, %s" % [tr("Free-for-all") if Settings.mode == "ffa" else tr("Team deathmatch"), tr(Art.json("maps/" + Settings.map).name), tr("%d bots") % Settings.bots if Settings.bots > 1 else tr("1 bot"), tr(LEVEL_NAMES[LEVELS.find(Settings.difficulty)])]

# ---------- start ----------
func _main() -> void:
	var room := Ui.room(get_viewport()).grow(-24)
	var g := TextureRect.new() # darker on the left, where the buttons are
	var fade := GradientTexture2D.new()
	fade.gradient = Gradient.new()
	fade.gradient.colors = PackedColorArray([Color(0.05, 0.045, 0.03, 0.88), Color(0.05, 0.045, 0.03, 0)])
	g.texture = fade
	g.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	g.set_anchors_preset(Control.PRESET_FULL_RECT)
	g.anchor_right = 0.75
	_root.add_child(g)
	var logo := Ui.row([Ui.label("TREAD", 70, Ui.CREAM, Ui.title), Ui.label("&", 50, Ui.RED, Ui.title), Ui.label("THUNDER", 70, Ui.CREAM, Ui.title)], 14)
	_place(logo, Rect2(room.position, Vector2(640, 80)))
	_place(Ui.label(tr("Tank battles against bots that see, hear and plan"), 21, Color(Ui.CREAM, 0.85), Ui.medium), Rect2(room.position + Vector2(3, 78), Vector2(600, 30)))
	var go := Ui.button(tr("Play"), func(): play.emit(), "Primary", Vector2(350, 78))
	go.add_theme_font_override("font", Ui.title)
	go.add_theme_font_size_override("font_size", 38)
	var info := Ui.label(summary(), 18, Color(Ui.CREAM, 0.9))
	var road := Ui.button(tr("Campaign"), show_page.bind("campaign"), "", Vector2(350, 60))
	road.add_theme_font_size_override("font_size", 24)
	var list := Ui.row([go, info, road,
		Ui.row([Ui.wide(Ui.button(tr("Battle setup"), show_page.bind("setup"))), Ui.wide(Ui.button(tr("My tank"), _to_garage.bind("main")))]),
		Ui.row([Ui.wide(Ui.button(tr("How to play"), show_page.bind("help"))), Ui.wide(Ui.button(tr("Settings"), func(): _back_to = "main"; show_page("settings")))])], 10, true)
	list.size = list.get_combined_minimum_size()
	_place(list, Rect2(Vector2(room.position.x, room.end.y - 324), Vector2(350, 324)))
	# who is playing: rank, level, the way to the next one
	var lv := Progress.info(Settings.xp)
	var chip := PanelContainer.new()
	chip.add_theme_stylebox_override("panel", Ui.box(Color(0.08, 0.075, 0.06, 0.72), 9, Color.TRANSPARENT, 0, Vector2(16, 10)))
	var next := _next_unlock(lv.level)
	chip.add_child(Ui.row([Ui.row([_badge(lv.level), Ui.row([Ui.label(tr(Progress.rank(lv.level)), 21, Ui.CREAM), Ui.label(tr("%d XP to level %d") % [lv.need - lv.into, lv.level + 1], 17, Color(Ui.CREAM, 0.75), Ui.medium)], -3, true)], 12),
		_bar(float(lv.into) / lv.need), Ui.label(tr("Next: %s") % next if next else tr("Everything is unlocked"), 17, Ui.GOLD, Ui.medium)], 6, true))
	_place(chip, Rect2(Vector2(room.end.x - 290, room.position.y), Vector2(290, 0)))

func _to_garage(from: String) -> void:
	_from = from
	show_page("garage")

# the level in a shield; gold from level 30
func _badge(level: int, size := 48.0) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(size, size)
	c.draw.connect(func():
		var k := size / 48.0
		var shape := PackedVector2Array([Vector2(24, 1), Vector2(45, 8), Vector2(43, 30), Vector2(24, 47), Vector2(5, 30), Vector2(3, 8)])
		c.draw_set_transform(Vector2.ZERO, 0, Vector2.ONE * k)
		c.draw_colored_polygon(shape, Color("8a5a10") if level >= 30 else Color("20201a"))
		c.draw_set_transform(Vector2(24, 24) * k * 0.12, 0, Vector2.ONE * k * 0.88)
		c.draw_colored_polygon(shape, Ui.GOLD if level >= 30 else Ui.RED)
		c.draw_set_transform(Vector2.ZERO)
		c.draw_string(Ui.title, Vector2(0, 32 * k), str(level), HORIZONTAL_ALIGNMENT_CENTER, size, int(22 * k), Color("4a2c00") if level >= 30 else Color.WHITE))
	return c

func _bar(part: float, colour := Ui.GOLD, dark := true) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, 8)
	c.draw.connect(func():
		c.draw_rect(Rect2(Vector2.ZERO, c.size), Color(0, 0, 0, 0.5 if dark else 0.25))
		c.draw_rect(Rect2(Vector2.ZERO, Vector2(c.size.x * clampf(part, 0, 1), c.size.y)), colour))
	return c

func _next_unlock(level: int) -> String:
	for n in range(level + 1, 31):
		for q in Art.json("tanks").skins: if int(q.get("level", 0)) == n: return tr("%s skin at level %d") % [tr(q.name), n]
		for k in Progress.LOOKS: for o in Progress.options(k): if int(o[1]) == n: return tr("%s (%s) at level %d") % [tr(o[0]), tr(Progress.data().looks[k].name).to_lower(), n]
	return ""

# the very first start
func _welcome() -> void:
	_shade(0.5)
	var body := _sheet(tr("Welcome, driver"), 620, 300, null, false)
	body.add_child(_text(tr("A short training shows you how to drive, aim and use what lies around. It takes about two minutes."), 21, Ui.INK))
	body.add_child(_text(tr("You can also start it later: it is the first entry of the campaign."), 18))
	var gap := Control.new()
	gap.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(gap)
	body.add_child(Ui.row([Ui.wide(Ui.button(tr("Skip"), back, "", Vector2(0, 58))), Ui.wide(Ui.button(tr("Start the training"), func(): Settings.welcomed = true; start_mission.emit("training"), "Primary", Vector2(0, 58)), 2)], 12))

# ---------- campaign ----------
func _stars(have: int, size := 22.0, dark := Color(0, 0, 0, 0.3)) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(size * 3 + 6, size)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(func(): for i in 3: _star(c, Vector2(size * (i + 0.5) + i * 3, size / 2), size / 2, Ui.GOLD if have >> i & 1 else dark, have >> i & 1))
	return c

static func _star(c: CanvasItem, at: Vector2, r: float, colour: Color, edge: bool) -> void:
	var p := PackedVector2Array()
	for i in 10: p.append(at + Vector2.from_angle(-PI / 2 + i * PI / 5) * (r if i % 2 == 0 else r * 0.46))
	c.draw_colored_polygon(p, colour)
	if edge:
		p.append(p[0])
		c.draw_polyline(p, Color("6e4a00"), 1.4, true)

func _campaign() -> void:
	_shade(0.45)
	var all := Campaign.all()
	var at := Campaign.number(Settings.mission)
	if at < 0 or not Campaign.open(at): at = Campaign.next()
	var m: Dictionary = all[at]
	var go := Ui.button(tr("Start"), func(): Settings.save(); start_mission.emit(m.id), "Primary", Vector2(190, 50))
	var sum := Ui.row([_stars(1, 24).duplicate(), Ui.label("%d / %d" % [Campaign.total(), (all.size() - 1) * 3], 22)], 6)
	sum.get_child(0).queue_free()
	var body := _sheet(tr("The Long Road"), 1090, 500, Ui.row([sum, go], 18))
	var left := Ui.row([], 4, true)
	for act in range(1, 4):
		left.add_child(Ui.label(["", tr("Act 1: The machines wake"), tr("Act 2: Holding on"), tr("Act 3: Switch it off")][act], 17, Ui.INK2))
		var line := Ui.row([], 8)
		for i in all.size():
			var a := int(all[i].act)
			if a == act or (a == 0 and act == 3): line.add_child(Ui.wide(_mission_card(i, i == at)))
		if act == 3: line.move_child(line.get_child(0), -1) # the training fills the last place
		left.add_child(line)
	var right := Ui.row([], 7, true)
	right.add_child(Ui.label(tr(m.name), 27, Ui.INK, Ui.title))
	right.add_child(_text(tr(m.brief), 19, Ui.INK))
	var data: Dictionary = Art.json("tanks")
	var id: String = m.tank if m.tank else Settings.mission_tank
	var pic := Garage.new()
	pic.custom_minimum_size = Vector2(130, 84)
	pic.show_tank(id, Settings.skin if Progress.has_skin(Art.skin(Settings.skin)) else "standard", Color(data.ffa_colors[Settings.color]), 1.55)
	var facts := Ui.row([Ui.label("%s, %s" % [tr(data.tanks[id].name), tr(Art.json("maps/" + m.map).name)], 19), _text(tr("About %d minutes") % int(m.minutes), 17), _text(tr("You learn: %s") % tr(m.teaches).to_lower() if m.teaches else "", 17)], 0, true)
	right.add_child(Ui.row([pic, Ui.wide(facts)], 10))
	if not m.tank: right.add_child(_stepper(tr("Your tank"), data.order, "mission_tank", func(v): return tr(data.tanks[v].name)))
	if at > 0:
		var goals := [tr("Finish the mission"), tr("Lose no tank"), tr(m.bonus.text)]
		for i in 3:
			var one := _stars(0, 22)
			var got := Campaign.medals(at) >> i & 1
			one = Control.new()
			one.custom_minimum_size = Vector2(24, 22)
			one.draw.connect(func(): _star(one, Vector2(12, 11), 11, Ui.GOLD if got else Color(0, 0, 0, 0.25), got))
			right.add_child(Ui.row([one, Ui.label(goals[i], 19, Ui.INK if got else Ui.INK2)], 8))
	right.add_child(_stepper(tr("Difficulty"), LEVELS, "difficulty", func(v): return tr(LEVEL_NAMES[LEVELS.find(v)])))
	body.add_child(Ui.row([Ui.wide(left, 1.5), Ui.wide(right)], 20))

func _mission_card(i: int, on: bool) -> Button:
	var m: Dictionary = Campaign.all()[i]
	var open := Campaign.open(i)
	var c := _card((("%d  " % i) if i else "") + tr(m.name) if open else tr("Locked"), on, _pick.bind("mission", m.id), 104)
	c.disabled = not open
	var pic := _picture(load("res://art/previews/%s.webp" % m.map), Vector2(80, 40))
	if not open: pic.modulate = Color(0.45, 0.43, 0.4, 0.6)
	elif float(m.get("night", 0)) > 0: pic.modulate = Color(0.5, 0.55, 0.78)
	_inside(c, pic, 25)
	if i > 0 and open:
		var s := _stars(Campaign.medals(i), 21, Color(0, 0, 0, 0.55))
		pic.add_child(s)
		s.position = Vector2(5, 5)
	return c

func _result_mission(view: BattleView) -> void:
	var r: Dictionary = view.core.mission_result()
	var m := view.mission
	var at := Campaign.number(m.id)
	var foot := Ui.row([Ui.button(tr("Main menu"), func(): leave.emit(), "", Vector2(130, 50)), Ui.button(tr("Campaign"), func(): leave.emit(); show_page("campaign"), "", Vector2(130, 50))])
	if r.won and at + 1 < Campaign.all().size():
		foot.add_child(Ui.button(tr("Play again"), func(): restart.emit(), "", Vector2(120, 50)))
		foot.add_child(Ui.button(tr("Next mission"), func(): Settings.mission = Campaign.all()[at + 1].id; leave.emit(); show_page("campaign"), "Primary", Vector2(170, 50)))
	else: foot.add_child(Ui.button(tr("Play again") if r.won else tr("Try again"), func(): restart.emit(), "Primary", Vector2(170, 50)))
	var body := _sheet(tr(m.name) + ": " + (tr("complete") if r.won else tr("failed")), 1000, 440, foot, false)
	if r.won: for l in m.get("end", []):
		body.add_child(Ui.row([Ui.label(tr(l[0]), 18, Color("8a2f1c"), Ui.title), Ui.wide(_text(tr(l[1]), 20, Ui.INK))], 12))
	else: body.add_child(_text(tr("No tank was left, or what you had to protect was lost. The spare tanks are full again when you start over."), 20, Ui.INK))
	if at > 0:
		var line := Ui.row([], 12)
		var now := ((1 if r.won else 0) | (2 if r.won and r.deaths == 0 else 0) | (4 if r.won and r.bonus else 0))
		var goals := [tr("Mission finished"), tr("No tank lost") if r.deaths == 0 else tr("%d tanks lost") % r.deaths if r.deaths > 1 else tr("1 tank lost"), tr(m.bonus.text)]
		for i in 3:
			var p := PanelContainer.new()
			p.add_theme_stylebox_override("panel", Ui.box(Color("cfbe90"), 7, Color.TRANSPARENT, 0, Vector2(12, 10)))
			var got := now >> i & 1
			var one := Control.new()
			one.custom_minimum_size = Vector2(0, 44)
			one.draw.connect(func(): _star(one, one.size / 2, 22, Ui.GOLD if got else Color(0, 0, 0, 0.2), got))
			var t := Ui.label(goals[i], 19, Ui.INK if got else Ui.INK2)
			t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			p.add_child(Ui.row([one, t], 4, true))
			line.add_child(Ui.wide(p))
		body.add_child(line)
	body.add_child(_text(tr("%s, %d machines destroyed") % [Hud.clock(r.time), r.kills], 18))
	body.add_child(_gain())

# what the battle brought: points, level, unlocks
func _gain(narrow := false) -> Control:
	var g := Progress.last
	var box := Ui.row([], 4, true)
	if not g: return box
	var a := Progress.info(g.before)
	var b := Progress.info(g.after)
	var bar := _bar(0, Color("d9560f"), false)
	bar.queue_free()
	bar = Control.new()
	bar.custom_minimum_size = Vector2(0, 12)
	var from: float = 0.0 if g.up else float(a.into) / a.need
	var to: float = float(b.into) / b.need
	var t := { v = from }
	bar.draw.connect(func():
		bar.draw_rect(Rect2(Vector2.ZERO, bar.size), Color(0, 0, 0, 0.22))
		bar.draw_rect(Rect2(Vector2.ZERO, Vector2(bar.size.x * t.v, bar.size.y)), Color("d9560f"))
		bar.draw_rect(Rect2(Vector2.ZERO, Vector2(bar.size.x * from, bar.size.y)), Color("8a3a10")))
	var move := bar.create_tween()
	move.tween_method(func(v: float): t.v = v; bar.queue_redraw(), from, to, 0.9).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT).set_delay(0.25)
	var how := []
	for l in g.lines: how.append("%s %d" % [l[0], l[1]])
	var head := Ui.row([Ui.label(tr("+%d XP") % g.gained, 26), Ui.wide(Ui.label(tr("Level %d") % b.level + ("  " + tr("Level up!") if g.up else ""), 20, Color("a92c1a") if g.up else Ui.INK2))], 12)
	if not narrow: head.add_child(Ui.label(",  ".join(how), 16, Ui.INK2, Ui.medium))
	box.add_child(head)
	box.add_child(bar)
	if g.fresh:
		var names: Array = g.fresh.map(func(o): return "%s (%s)" % [tr(o[1]), o[0].to_lower()])
		var text := _text(tr("Unlocked: %s") % ", ".join(names), 18, Color("a92c1a"))
		if narrow: box.add_child(text)
		else: box.add_child(Ui.row([Ui.wide(text), Ui.button(tr("Try it on"), func(): leave.emit(); _to_garage("main"), "", Vector2(130, 44))], 10))
		Sound.play_here("upgrade")
	return box

# ---------- my tank: skins and other looks ----------
func _garage() -> void:
	_shade(0.5)
	Progress.check()
	var lv := Progress.info(Settings.xp)
	var top := Ui.row([_badge(lv.level, 42), Ui.row([Ui.label(tr("%d XP to level %d") % [lv.need - lv.into, lv.level + 1], 17, Ui.INK2, Ui.medium), _bar(float(lv.into) / lv.need, Color("d9560f"), false)], 2, true)], 10)
	var body := _sheet(tr("My tank"), 1090, 500, top)
	var data: Dictionary = Art.json("tanks")
	var left := Ui.row([], 8, true)
	var show := Garage.new()
	show.custom_minimum_size = Vector2(0, 176)
	var plate := PanelContainer.new()
	plate.add_theme_stylebox_override("panel", Ui.box(Color("7d7458"), 8, Color("5b5442"), 2, Vector2.ZERO))
	plate.add_child(show)
	left.add_child(plate)
	show.show_tank(Settings.mission_tank, Settings.skin, Color(data.ffa_colors[Settings.color]), 2.7)
	left.add_child(_stepper(tr("Shown on"), data.order, "mission_tank", func(v): return tr(data.tanks[v].name)))
	left.add_child(_paints(false))
	left.add_child(_text(tr("In team battles you wear the colour of your side. All of this is only for looks.") , 16))
	var right := Ui.row([], 8, true)
	var tabs := Ui.row([], 6)
	for t in [["skin", tr("Skins")], ["more", tr("Flag, horn and more")]]:
		var b := Button.new()
		b.text = t[1]
		b.theme_type_variation = "Card"
		b.toggle_mode = true
		b.button_pressed = _tab == t[0]
		b.custom_minimum_size.y = 46
		b.pressed.connect(func(): _tab = t[0]; Sound.play_here("click", 0.8); show_page.call_deferred("garage"))
		tabs.add_child(Ui.wide(b))
	right.add_child(tabs)
	if _tab == "skin":
		var grid := GridContainer.new()
		grid.columns = 5
		for k in ["h_separation", "v_separation"]: grid.add_theme_constant_override(k, 7)
		for q in data.skins:
			var open := Progress.has_skin(q)
			var c := _card(tr(q.name), q.id == Settings.skin, _pick.bind("skin", q.id), 82)
			if not open:
				c.disabled = true
				(c.get_child(0) as Label).text = tr("Level %d") % int(q.level) if q.has("level") else tr(q.name)
				(c.get_child(0) as Label).add_theme_color_override("font_color", Ui.INK2)
			var n := Art.tank("striker", q.id, Color(data.ffa_colors[Settings.color]))
			n.scale = Vector2.ONE * 1.02
			Garage.set_live(n, 0.7, 0.8, 0.5)
			if not open: n.modulate = Color(0.62, 0.6, 0.55, 0.75)
			var hold := Control.new()
			hold.resized.connect(func(): n.position = hold.size / 2 - Vector2(5, 0))
			hold.add_child(n)
			_inside(c, hold, 25)
			grid.add_child(Ui.wide(c))
		var scroll := _long(right)
		scroll.add_child(grid)
		scroll.add_child(_text(tr("Special skins:"), 17, Ui.INK))
		for q in data.skins: if q.has("from"): scroll.add_child(_text("%s: %s%s" % [tr(q.name), tr(q.from), "  ✓" if Progress.has_skin(q) else ""], 17))
	else:
		var rows := _long(right)
		for k in Progress.LOOKS: rows.add_child(_look(k))
		rows.add_child(_text(tr("Tap your own tank to sound the horn. Headlights show on dark maps."), 17))
	body.add_child(Ui.row([Ui.wide(left), Ui.wide(right, 1.75)], 20))
	(body.get_child(-1) as Control).size_flags_vertical = Control.SIZE_EXPAND_FILL

func _look(k: String) -> Control:
	var line := Ui.row([Ui.label(tr(Progress.data().looks[k].name), 19)], 6)
	(line.get_child(0) as Label).custom_minimum_size.x = 118
	for i in Progress.options(k).size():
		var o: Array = Progress.options(k)[i]
		var open := Progress.has_look(k, i)
		var b := Button.new()
		b.text = tr(o[0]) if open else tr("Level %d") % int(o[1])
		b.theme_type_variation = "Card"
		b.toggle_mode = true
		b.button_pressed = Settings.read(k) == i
		b.disabled = not open
		b.custom_minimum_size.y = 44
		b.add_theme_font_size_override("font_size", 17)
		b.pressed.connect(func(): _pick(k, i); if k == "horn" and i: Sound.play_here("honk_%d" % i))
		line.add_child(Ui.wide(b))
	return line

# ---------- setup ----------
func _setup() -> void:
	_shade(0.45)
	var body := _sheet(tr("Battle setup"), 1090, 500, Ui.button(tr("Start"), func(): Settings.save(); play.emit(), "Primary", Vector2(190, 50)))
	var left := Ui.row([], 8, true)
	var right := Ui.row([], 8, true)
	var both := Ui.row([Ui.wide(left, 1.32), Ui.wide(right)], 18)
	both.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_child(both)
	left.add_child(_choice([["ffa", tr("Free-for-all")], ["tdm", tr("Team deathmatch")], ["front", tr("Frontline")], ["surv", tr("Survival")]], "mode", 50, 19))
	if Settings.mode == "front": _setup_front(left, right); return
	if Settings.mode == "surv": _setup_surv(left, right); return
	var maps := GridContainer.new()
	maps.columns = 4
	for k in ["h_separation", "v_separation"]: maps.add_theme_constant_override(k, 8)
	for m in MAPS:
		var c := _card(tr(Art.json("maps/" + m).name), m == Settings.map, _pick.bind("map", m), 84)
		var pic := TextureRect.new()
		pic.texture = load("res://art/previews/%s.webp" % m)
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		_inside(c, pic, 25)
		maps.add_child(Ui.wide(c))
	left.add_child(maps)
	left.add_child(Ui.label(tr(Art.json("maps/" + Settings.map).blurb), 17, Ui.INK2, Ui.medium))
	var goals: Array = GOALS[Settings.mode]
	var key := "score_" + Settings.mode
	left.add_child(Ui.row([Ui.wide(_stepper(tr("Bots"), range(1, 12), "bots", str)), Ui.wide(_stepper(tr("Skill"), LEVELS, "difficulty", func(v): return tr(LEVEL_NAMES[LEVELS.find(v)])))], 16))
	left.add_child(Ui.row([Ui.wide(_stepper(tr("Kills to win"), goals, key, str)), Ui.wide(_stepper(tr("Time"), TIMES, "time_limit", func(v): return tr("%d min") % (v / 60)))], 16))
	left.add_child(Ui.label(tr(LEVEL_TEXT[LEVELS.find(Settings.difficulty)]), 17, Ui.INK2, Ui.medium))
	var data: Dictionary = Art.json("tanks")
	var colour := Color(data.team_colors[0]) if Settings.mode == "tdm" else Color(data.ffa_colors[Settings.color])
	var tanks := Ui.row([], 8)
	for t in TANKS:
		var c := _card(tr(data.tanks[t].name), t == Settings.tank, _pick.bind("tank", t), 128)
		var n := Art.tank(t, Settings.skin, colour)
		n.scale = Vector2.ONE * 1.35
		var hold := Control.new()
		hold.resized.connect(func(): n.position = hold.size / 2 - Vector2(6, 0))
		hold.add_child(n)
		_inside(c, hold, 27)
		tanks.add_child(Ui.wide(c))
	right.add_child(tanks)
	var d: Dictionary = data.tanks[Settings.tank]
	right.add_child(Ui.label(tr(d.desc), 17, Ui.INK2, Ui.medium))
	right.add_child(Ui.label("%s: %s" % [tr(d.abilityName), tr(data.ability_text[d.ability])], 17, Ui.INK))
	right.add_child(_paints(Settings.mode == "tdm"))
	if Settings.mode == "tdm": right.add_child(Ui.label(tr("In a team battle you wear blue."), 16, Ui.INK2, Ui.medium))
	right.add_child(_wear())

func _wear() -> Control: # the skin has a page of its own
	return Ui.button(tr("My tank: %s") % tr(Art.skin(Settings.skin).name), _to_garage.bind("setup"), "", Vector2(0, 46))

func _paints(off: bool) -> Control:
	var data: Dictionary = Art.json("tanks")
	var paints := GridContainer.new()
	paints.columns = 6
	for i in data.ffa_colors.size():
		var b := Button.new()
		b.toggle_mode = true
		b.button_pressed = i == Settings.color
		b.disabled = off
		b.custom_minimum_size = Vector2(0, 40)
		var c := Color(data.ffa_colors[i])
		for s in ["normal", "hover"]: b.add_theme_stylebox_override(s, Ui.box(c, 6, c.darkened(0.4), 2))
		for s in ["pressed", "hover_pressed"]: b.add_theme_stylebox_override(s, Ui.box(c, 6, Ui.INK, 4))
		b.add_theme_stylebox_override("disabled", Ui.box(Color(c, 0.3), 6))
		b.pressed.connect(_pick.bind("color", i))
		paints.add_child(Ui.wide(b))
	return paints

func _setup_front(left: BoxContainer, right: BoxContainer) -> void:
	var data: Dictionary = Art.json("tanks")
	var map: Dictionary = Art.json("maps/frontline")
	var pic := TextureRect.new()
	pic.texture = load("res://art/previews/frontline.webp")
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	pic.custom_minimum_size = Vector2(196, 116)
	var about := Ui.wide(Ui.row([Ui.label(tr(map.name), 24, Ui.INK, Ui.title), _text(tr(map.blurb)), _text(tr("Every battle something else happens here: things that can fall, roll or explode."))], 2, true))
	left.add_child(Ui.row([pic, about], 12))
	left.add_child(_choice([["zones", tr("Control sectors")], ["kills", tr("Deathmatch")]], "front_rule", 48))
	var zones := Settings.front_rule == "zones"
	left.add_child(_text(tr("Hold more sectors than the enemy and their tickets drain. Every tank lost costs one too.") if zones else tr("The side that destroys enough tanks first wins. Sectors do not count.")))
	left.add_child(_choice([[8, tr("%d against %d") % [8, 8]], [12, tr("%d against %d") % [12, 12]]], "front_size", 48))
	left.add_child(Ui.row([Ui.wide(_stepper(tr("Tickets"), TICKETS, "tickets", str) if zones else _stepper(tr("Kills to win"), FRONT_KILLS, "front_kills", str)), Ui.wide(_stepper(tr("Skill"), LEVELS, "difficulty", func(v): return tr(LEVEL_NAMES[LEVELS.find(v)])))], 16))
	left.add_child(_text(tr(LEVEL_TEXT[LEVELS.find(Settings.difficulty)])))
	var tanks := GridContainer.new()
	tanks.columns = 4
	for t in data.order:
		var c := _card(tr(data.tanks[t].name), t == Settings.front_tank, _pick.bind("front_tank", t), 88)
		var n := Art.tank(t, Settings.skin, Color(data.team_colors[0]))
		var hold := Control.new()
		hold.resized.connect(func(): n.position = hold.size / 2 - Vector2(6, 0))
		hold.add_child(n)
		_inside(c, hold, 25)
		tanks.add_child(Ui.wide(c))
	right.add_child(tanks)
	var d: Dictionary = data.tanks[Settings.front_tank]
	var role: Dictionary = data.roles[Settings.front_tank]
	right.add_child(Ui.label("%s: %s" % [tr(role.role), tr(role.trait)], 20))
	right.add_child(_text(tr(role.line) + " " + tr(role.best)))
	right.add_child(_text("%s: %s" % [tr(d.abilityName), tr(data.ability_text[d.ability])], 17, Ui.INK))
	right.add_child(_wear())

func _picture(tex: Texture2D, size: Vector2) -> TextureRect:
	var pic := TextureRect.new()
	pic.texture = tex
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED if size.x > 60 else TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	pic.custom_minimum_size = size
	return pic

func _core(size := 26.0) -> TextureRect:
	var pic := _picture(Art.icon("poi_core"), Vector2(size, size))
	pic.modulate = Color("9a4a12")
	return pic

func _setup_surv(left: BoxContainer, right: BoxContainer) -> void:
	var data: Dictionary = Art.json("tanks")
	var map: Dictionary = Art.json("maps/blackout")
	var about := Ui.wide(Ui.row([Ui.label(tr(map.name), 24, Ui.INK, Ui.title), _text(tr(map.blurb)), _text(tr("Every run something else can happen here, from a thunderstorm to a runaway train."))], 2, true))
	left.add_child(Ui.row([_picture(load("res://art/previews/blackout.webp"), Vector2(196, 116)), about], 12))
	left.add_child(_text(tr("Clear waves, fit a module after each one, and switch the landmarks back on. Every fifth wave brings a boss. After a boss you can fly out with a bonus of 50%.")))
	left.add_child(_stepper(tr("Difficulty"), LEVELS, "difficulty", func(v): return tr(LEVEL_NAMES[LEVELS.find(v)])))
	left.add_child(_text(tr(HARDNESS[LEVELS.find(Settings.difficulty)])))
	left.add_child(Ui.row([_core(34), Ui.wide(Ui.row([Ui.label(tr("%d cores") % Settings.cores, 22), _text(tr("Best wave %d, %d runs, %d times flown out") % [Settings.best_wave, Settings.runs, Settings.evacuations] if Settings.runs else tr("Cores buy upgrades that stay."))], -4, true)), Ui.button(tr("Armory"), show_page.bind("armory"), "Primary", Vector2(170, 56))], 12))
	var tanks := Ui.row([], 8)
	for t in TANKS:
		var c := _card(tr(data.tanks[t].name), t == Settings.surv_tank, _pick.bind("surv_tank", t), 128)
		var n := Art.tank(t, Settings.skin, Color(data.ffa_colors[Settings.color]))
		n.scale = Vector2.ONE * 1.35
		var hold := Control.new()
		hold.resized.connect(func(): n.position = hold.size / 2 - Vector2(6, 0))
		hold.add_child(n)
		_inside(c, hold, 27)
		tanks.add_child(Ui.wide(c))
	right.add_child(tanks)
	var d: Dictionary = data.tanks[Settings.surv_tank]
	right.add_child(_text(tr(d.desc)))
	right.add_child(_text("%s: %s" % [tr(d.abilityName), tr(data.ability_text[d.ability])], 17, Ui.INK))
	right.add_child(_paints(false))
	right.add_child(_wear())
	right.add_child(Ui.button(tr("Boss practice"), show_page.bind("bosses"), "", Vector2(0, 50)))

# upgrades that stay, paid with cores
func _armory() -> void:
	_shade(0.45)
	var purse := Ui.row([_core(30), Ui.label(tr("%d cores") % Settings.cores, 25)], 8)
	var body := _sheet(tr("Armory"), 1090, 500, purse)
	body.add_child(_text(tr("These upgrades stay for every Survival run. You earn cores by clearing waves, beating bosses and flying out in time.")))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 26)
	grid.add_theme_constant_override("v_separation", 7)
	var list: Dictionary = Art.json("survival").armory
	for i in list.size():
		var a: Dictionary = list.values()[i]
		var have: int = Settings.armory[i]
		var full: bool = have >= a.max
		var pips := Ui.row([], 4)
		for k in int(a.max):
			var p := ColorRect.new()
			p.color = Ui.RED if k < have else Color(Ui.INK, 0.22)
			p.custom_minimum_size = Vector2(22, 7)
			p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			pips.add_child(p)
		var note: String = tr(a.d) if not a.has("lv") else tr("Start with %s") % tr(a.lv[mini(have, a.lv.size() - 1)])
		var price := 0 if full else int(a.cost[have])
		var buy := Ui.button(tr("Full") if full else str(price), _buy.bind(i, price), "Primary" if not full and price <= Settings.cores else "", Vector2(74, 54))
		buy.disabled = full
		var head := Ui.row([Ui.label(tr(a.n), 20), pips], 12)
		grid.add_child(Ui.wide(Ui.row([Ui.wide(Ui.row([head, _text(note)], -1, true)), buy], 10)))
	body.add_child(grid)

func _buy(i: int, price: int) -> void:
	if price > Settings.cores: Sound.play_here("denied"); return
	Settings.cores -= price
	Settings.armory[i] += 1
	Settings.save()
	Sound.play_here("upgrade")
	show_page.call_deferred("armory")

func _pick(key: String, value: Variant) -> void:
	Sound.play_here("click", 0.8)
	Settings.write(key, value)
	changed.emit()
	show_page.call_deferred(page)

func _card(text: String, on: bool, done: Callable, height: float) -> Button:
	var b := Button.new()
	b.theme_type_variation = "Card"
	b.toggle_mode = true
	b.button_pressed = on
	b.custom_minimum_size.y = height
	b.pressed.connect(done)
	var l := Ui.label(text, 18) # the name stands at the bottom, the picture above it
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.add_child(l)
	l.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	l.offset_top = -29
	l.offset_bottom = -5
	return b

func _inside(card: Button, c: Control, foot: float) -> void:
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.clip_contents = true
	card.add_child(c)
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 5)
	c.offset_bottom = -foot - 3

# a row of buttons of which one is on
func _choice(list: Array, key: String, height := 48.0, font := 20) -> Control:
	var r := Ui.row([], 6)
	for v in list:
		var b := Button.new()
		b.text = v[1]
		b.theme_type_variation = "Card"
		b.toggle_mode = true
		b.button_pressed = Settings.read(key) == v[0]
		b.custom_minimum_size.y = height
		b.add_theme_font_size_override("font_size", font)
		b.pressed.connect(_pick.bind(key, v[0]))
		r.add_child(Ui.wide(b))
	return r

func _stepper(text: String, list: Array, key: String, name_of: Callable) -> Control:
	var at := maxi(0, list.find(Settings.read(key)))
	var value := Ui.label(name_of.call(list[at]), 21)
	value.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	value.custom_minimum_size.x = 74
	var less := Ui.button("‹", func(): _pick(key, list[at - 1]), "", Vector2(48, 48))
	var more := Ui.button("›", func(): _pick(key, list[at + 1]), "", Vector2(48, 48))
	less.disabled = at == 0
	more.disabled = at == list.size() - 1
	return Ui.row([Ui.wide(Ui.label(text, 19)), less, value, more], 4)

# ---------- how to play ----------
func _help() -> void:
	_shade(0.45)
	var body := _sheet(tr("How to play"), 1000, 490)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	body.add_child(scroll)
	var list := Ui.wide(Ui.row([], 8, true))
	scroll.add_child(list)
	for l in [["Drive", "Put your left thumb anywhere on the left half and push."], ["Aim and fire", "Put your right thumb on the right half and push. Past the small ring the tank fires."],
			["Quick shot", "Tap the right half to fire once at the nearest enemy you can see."], ["Special", "The round button next to the aim stick. Every tank has its own."],
			["Hide", "Bots cannot see you in bushes unless they are close or you fire."], ["Scores", "Tap the clock to see everybody's score."],
			["Frontline", "Stand in a sector to capture it. Tap a sector letter to send your squad there. Tap the small map to see all of it."],
			["Yellow marks", "In Frontline a small yellow arrow marks something you can set off by shooting it, or a bridge you can finish."],
			["Survival", "Machines leave scrap: drive over it, then buy gear at the depot in the middle. Park beside a landmark to switch it on. Tap a piece of gear to use it."],
			["Abilities", "In Survival you can carry three. Every few waves you choose another one or improve one you have. Each has its own button."],
			["Bosses", "If the health bar of a boss is grey, its armor is closed. Blue marks are generators you must destroy, golden marks are mirrors to hide behind."],
			["Run events", "A siren means something is coming. The place it hits is marked in red, on the ground and on the small map. Get out of there and look what it leaves behind."]]:
		var a := Ui.label(tr(l[0]), 21)
		a.custom_minimum_size.x = 150
		var b := Ui.label(tr(l[1]), 20, Ui.INK2, Ui.medium)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		list.add_child(Ui.row([a, Ui.wide(b)], 12))
	list.add_child(Ui.label(tr("Power-ups"), 24, Ui.INK, Ui.title))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 16)
	var items: Dictionary = Art.json("items").powerups
	for id in S.POWERS:
		var pic := TextureRect.new()
		pic.texture = Art.icon("item_" + id)
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.custom_minimum_size = Vector2(44, 44)
		var about := Ui.label(tr(items[id].desc), 18, Ui.INK2, Ui.medium)
		var name_ := Ui.label(tr(items[id].name), 20)
		name_.custom_minimum_size.x = 100
		grid.add_child(Ui.wide(Ui.row([pic, name_, about], 10)))
	list.add_child(grid)

# ---------- settings ----------
func _settings() -> void:
	_shade(0.45)
	var body := _sheet(tr("Settings"), 1000, 490)
	var a := Ui.row([], 9, true)
	var b := Ui.row([], 9, true)
	body.add_child(Ui.row([Ui.wide(a), Ui.wide(b)], 30))
	a.add_child(_slider(tr("Sounds"), "sound", 0, 1))
	a.add_child(_slider(tr("Music"), "music", 0, 1))
	a.add_child(_switch(tr("All sound off"), "mute"))
	a.add_child(_switch(tr("Vibration"), "vibrate"))
	b.add_child(_slider(tr("Shaking picture"), "shake", 0, 1))
	b.add_child(_switch(tr("Help with aiming"), "aim_help"))
	b.add_child(_switch(tr("Left-handed: swap the sticks"), "left_handed"))
	b.add_child(_slider(tr("Size of the sticks"), "stick_size", 0.75, 1.35))
	b.add_child(_slider(tr("Sticks higher up"), "stick_up", 0, 1))
	b.add_child(_slider(tr("Sticks further in"), "stick_in", 0, 1))
	a.add_child(Ui.row([Ui.wide(Ui.label(tr("Effects"), 20), 0.6), Ui.wide(_choice([[0, tr("Few")], [1, tr("Medium")], [2, tr("Many")]], "effects", 46))]))
	a.add_child(_switch(tr("120 pictures a second (uses more battery)"), "smooth"))
	b.add_child(_switch(tr("Show pictures per second"), "show_fps"))
	a.add_child(Ui.button(tr("Credits"), show_page.bind("credits")))

# ---------- credits. The same list is in CREDITS.md ----------
const CREDITS := [["Game, maps, bots and pictures", "Made for this project and drawn by its own code."],
	["Music and sounds", "Composed and calculated by scripts of this project. No recordings and no samples were used."],
	["Letters", "Black Ops One. Copyright 2022 The PinyonScript Project Authors. SIL Open Font License 1.1."],
	["", "Barlow Condensed. Copyright 2017 The Barlow Project Authors. SIL Open Font License 1.1."],
	["Engine", "Godot Engine and godot-cpp, by Juan Linietsky, Ariel Manzur and the Godot contributors. MIT License."]]

func _long(body: Control) -> Control: # a list that can be pushed up and down
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	body.add_child(scroll)
	var list := Ui.wide(Ui.row([], 10, true))
	scroll.add_child(list)
	return list

func _credits() -> void:
	_shade(0.45)
	var list := _long(_sheet(tr("Credits"), 1000, 490))
	for l in CREDITS:
		var a := Ui.label(tr(l[0]) if l[0] else "", 21)
		a.custom_minimum_size.x = 290
		list.add_child(Ui.row([a, Ui.wide(_text(tr(l[1]), 20))], 12))
	list.add_child(Ui.label("Tread & Thunder  %s" % ProjectSettings.get_setting("application/config/version"), 20, Ui.INK2, Ui.medium))
	list.add_child(Ui.button(tr("All licence texts"), show_page.bind("licences"), "", Vector2(280, 52)))

func _licences() -> void: # the engine knows the exact texts of everything inside it; one of them is the licence of our letters
	_shade(0.45)
	var list := _long(_sheet(tr("All licence texts"), 1000, 490))
	list.add_child(_text("Godot Engine\n" + Engine.get_license_text(), 15))
	for part in Engine.get_copyright_info():
		var lines := PackedStringArray([part.name])
		for f in part.parts: lines.append("© %s.  %s" % [", ".join(f.copyright), f.license])
		list.add_child(_text("\n".join(lines), 15))
	var texts := Engine.get_license_info()
	for id in texts: list.add_child(_text(id + "\n" + texts[id], 14))

func _slider(text: String, key: String, from: float, to: float) -> Control:
	var s := HSlider.new()
	s.min_value = from
	s.max_value = to
	s.step = 0.05
	s.value = Settings.read(key)
	s.custom_minimum_size = Vector2(190, 46)
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	s.value_changed.connect(func(v): Settings.write(key, v); changed.emit())
	s.drag_ended.connect(func(_c): Sound.play_here("click"))
	return Ui.row([Ui.wide(Ui.label(text)), s], 10)

func _switch(text: String, key: String) -> Control:
	var on: bool = Settings.read(key)
	return Ui.row([Ui.wide(Ui.label(text)), Ui.button(tr("On") if on else tr("Off"), func(): _pick(key, not on), "Primary" if on else "", Vector2(84, 46))], 10)

# ---------- pause and result ----------
func _pause() -> void:
	_shade(0.55)
	_heading_taps = 0
	var hidden := Button.new() # five taps on the right half of the heading open the test page
	hidden.flat = true
	hidden.custom_minimum_size = Vector2(180, 44)
	hidden.focus_mode = Control.FOCUS_NONE
	hidden.pressed.connect(func(): _heading_taps += 1; if _heading_taps >= 5: show_page("things" if playing_mission else { front = "events", surv = "run_events" }.get(Settings.mode, "things")))
	var body := _sheet(tr("Paused"), 400, 360, hidden, false)
	body.add_child(Ui.button(tr("Continue"), func(): resume.emit(), "Primary", Vector2(0, 62)))
	body.add_child(Ui.button(tr("Settings"), func(): _back_to = "pause"; show_page("settings")))
	body.add_child(Ui.button(tr("Start again"), func(): restart.emit()))
	if playing_mission: body.add_child(Ui.button(tr("Leave the mission"), func(): leave.emit()))
	elif Settings.mode == "surv": body.add_child(Ui.button(tr("End the practice") if view_practice >= 0 else tr("End the run and keep the cores"), func(): give_up.emit()))
	else: body.add_child(Ui.button(tr("Leave the battle"), func(): leave.emit()))

func _events() -> void:
	_shade(0.55)
	var body := _sheet(tr("Test: battlefield events"), 560, 430)
	body.add_child(_text(tr("Starts an event now. Only events that this battle has can start.")))
	var grid := GridContainer.new()
	grid.columns = 2
	for i in EVENT_NAMES.size(): grid.add_child(Ui.wide(Ui.button(tr(EVENT_NAMES[i]), func(): event_test.emit(i))))
	body.add_child(grid)
	body.add_child(Ui.button(tr("All of them"), func(): event_test.emit(-1), "Primary"))
	var all := Settings.events == 63
	body.add_child(Ui.row([Ui.wide(Ui.label(tr("All six events in the next battle"))), Ui.button(tr("On") if all else tr("Off"), func(): Settings.events = -1 if all else 63; show_page("events"), "Primary" if all else "", Vector2(84, 46))], 10))

# every boss on its own, to learn how it fights
func _bosses() -> void:
	_shade(0.45)
	var body := _sheet(tr("Boss practice"), 1090, 500)
	body.add_child(_text(tr("Straight to one boss, with modules and abilities like in a real run. It costs nothing and earns nothing.")))
	var info: Dictionary = Art.json("runs").bosses
	for back_ in 2:
		body.add_child(Ui.label(tr("When they come back, stronger and with a new trick") if back_ else tr("The first time"), 20))
		var line := Ui.row([], 8)
		for i in info.order.size():
			var id: String = info.order[i]
			var known: Dictionary = BattleView.about(id)
			var c := _card(tr(info.returns[id].name if back_ else known.name), false, func(): Settings.save(); practice.emit(i + back_ * 5), 132)
			c.toggle_mode = false
			var g: Dictionary = Art.about(id).geom
			var n := Art.tank(id, "standard", Color.WHITE)
			n.scale = Vector2.ONE * 66.0 / maxf(g.L, g.W)
			if back_: n.modulate = Color(1.15, 0.62, 0.55)
			var hold := Control.new()
			hold.resized.connect(func(): n.position = hold.size / 2 - Vector2(6, 0))
			hold.add_child(n)
			_inside(c, hold, 27)
			line.add_child(Ui.wide(c))
		body.add_child(line)

func _run_events() -> void:
	_shade(0.55)
	var body := _sheet(tr("Test: run events"), 560, 400)
	body.add_child(_text(tr("Starts an event now. One that is already going on is stopped.")))
	var grid := GridContainer.new()
	grid.columns = 2
	for i in S.RUN_EVENTS.size(): grid.add_child(Ui.wide(Ui.button(tr(Art.json("runs").events[S.RUN_EVENTS[i]].name), func(): event_test.emit(i))))
	body.add_child(grid)

# Free for all and team deathmatch: everything on this map that can be used
func _things() -> void:
	_shade(0.55)
	var list: Array = Art.json("maps/" + (Campaign.mission(playing_mission).map if playing_mission else Settings.map)).get("features", [])
	var body := _sheet(tr("Test page"), 620, 420, Ui.button(tr("Back"), func(): show_page("pause")))
	var grid := GridContainer.new()
	grid.columns = 3
	for i in list.size(): grid.add_child(Ui.wide(Ui.button("%d  %s" % [i + 1, (list[i].type as String).capitalize()], func(): event_test.emit(i))))
	body.add_child(grid)

# Survival: how far it went and what it brought
func _result_run(res: Dictionary, body: BoxContainer) -> void:
	var why := tr("Flown out in time.") if res.evac else tr("Destroyed by: %s.") % tr(BattleView.about(S.MACHINES[res.killer]).name) if res.killer >= 0 else tr("The run is over.")
	if view_practice >= 0:
		body.add_child(_text(tr("%s in %s") % [tr("Beaten"), Hud.clock(res.time)] if res.killer < 0 and res.bosses else why, 22, Ui.INK))
		body.add_child(_text(tr("Practice does not change your record or your cores.")))
		body.add_child(Ui.button(tr("Another boss"), func(): leave.emit(); show_page("bosses"), "", Vector2(220, 56)))
		return
	body.add_child(_text(why + ("  " + tr("That is your best wave so far!") if record else ""), 20, Ui.INK))
	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	for f in [[tr("Wave"), str(res.wave)], [tr("Waves cleared"), str(res.cleared)], [tr("Machines destroyed"), str(res.kills)], [tr("Bosses beaten"), str(res.bosses)], [tr("Landmarks"), tr("%d of 6") % res.found],
			[tr("Scrap collected"), str(res.scrap)], [tr("Time"), Hud.clock(res.time)], [tr("Best wave"), str(Settings.best_wave)]]:
		var p := PanelContainer.new()
		p.add_theme_stylebox_override("panel", Ui.box(Color("cfbe90"), 7, Color.TRANSPARENT, 0, Vector2(14, 7)))
		p.add_child(Ui.row([Ui.label(f[0], 17, Ui.INK2, Ui.medium), Ui.label(f[1], 29)], -3, true))
		grid.add_child(Ui.wide(p))
	body.add_child(grid)
	var names := []
	for i in S.RUN_EVENTS.size(): if int(res.events) >> i & 1: names.append(tr(Art.json("runs").events[S.RUN_EVENTS[i]].name))
	body.add_child(_text(tr("What happened in the valley: %s") % (", ".join(names) if names else tr("nothing unusual")), 18))
	body.add_child(Ui.row([_core(40), Ui.wide(Ui.row([Ui.label(tr("+%d cores") % res.cores, 28), _text(tr("%d in the bank") % Settings.cores, 18)], -4, true)), Ui.button(tr("Open the armory"), func(): leave.emit(); show_page("armory"), "", Vector2(200, 56))], 12))
	body.add_child(_gain())

# Frontline: both sides next to each other, and what the player did
func _result_front(view: BattleView, res: PackedFloat32Array, body: BoxContainer) -> void:
	var zones := view.front(S.F_KILLS_RULE) == 0
	var top := Ui.row([], 26)
	var mine := func(k: int) -> int: return int(res[view.player * S.PER_RESULT + k])
	for f in [[tr("Damage"), str(mine.call(S.T_DAMAGE))], [tr("Hits"), "%d%%" % (100 * mine.call(S.T_HITS) / maxi(1, mine.call(S.T_SHOTS)))], [tr("Sectors"), str(mine.call(S.T_CAPTURES))], [tr("Repaired"), str(mine.call(S.T_REPAIRED))],
			[tr("Spotted"), str(mine.call(S.T_SPOTTED))], [tr("Best streak"), str(mine.call(S.T_BEST))], [tr("Time"), Hud.clock(view.settings.time_limit - view.state[S.TIME_LEFT])]]:
		top.add_child(Ui.wide(Ui.row([Ui.label(f[0], 16, Ui.INK2, Ui.medium), Ui.label(f[1], 24)], 0, true)))
	body.add_child(top)
	if Progress.last: body.add_child(_gain())
	var both := Ui.row([], 34)
	var data: Dictionary = Art.json("tanks")
	for side in 2:
		var table := GridContainer.new()
		table.columns = 5
		table.add_theme_constant_override("h_separation", 14)
		table.add_theme_constant_override("v_separation", -2)
		var rows := range(view.names.size()).filter(func(i): return view.roster[i * S.PER_ROSTER + S.R_TEAM] == side and view.roster[i * S.PER_ROSTER + S.R_NAME] > -2)
		rows.sort_custom(func(a, b): return res[a * S.PER_RESULT + S.T_SCORE] > res[b * S.PER_RESULT + S.T_SCORE])
		var sum := int(view.front(S.F_KILLS + side))
		var heading := tr("Blue") if side == 0 else tr("Red")
		heading += "  ·  " + (tr("%d tickets") % int(view.front(S.F_TICKETS + side)) + "  ·  " if zones else "") + tr("%d kills") % sum
		table.add_child(Ui.wide(Ui.label(heading, 18, Ui.TEAM[side].darkened(0.25))))
		for h in [tr("Kills"), tr("Lost"), tr("Sectors"), tr("Score")]: table.add_child(Ui.label(h, 15, Ui.INK2))
		for i in rows:
			var c := Ui.INK if i != view.player else Color("a92c1a")
			var icon := TextureRect.new()
			icon.texture = Art.icon("role_" + data.order[int(res[i * S.PER_RESULT + S.T_CLASS])])
			icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			icon.custom_minimum_size = Vector2(18, 18)
			icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			icon.modulate = Ui.INK
			table.add_child(Ui.wide(Ui.row([icon, Ui.label(view.names[i], 18, c)], 8)))
			for k in [S.T_KILLS, S.T_DEATHS, S.T_CAPTURES, S.T_SCORE]: table.add_child(Ui.label(str(maxi(0, int(res[i * S.PER_RESULT + k]))), 18, c))
		both.add_child(Ui.wide(table))
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.add_child(Ui.wide(both))
	body.add_child(scroll)

func show_result(view: BattleView) -> void:
	hide_all()
	page = "result"
	_shade(0.5)
	if view.mission:
		_result_mission(view)
		if Input.get_connected_joypads(): _focus.call_deferred()
		return
	if view.run:
		var run: Dictionary = view.core.run_result()
		var below := Ui.row([Ui.button(tr("Main menu"), func(): leave.emit(), "", Vector2(130, 50)), Ui.button(tr("Play again"), func(): restart.emit(), "Primary", Vector2(170, 50))])
		_result_run(run, _sheet((tr("Boss beaten") if run.bosses and run.killer < 0 else tr("Try again")) if view_practice >= 0 else tr("Evacuated") if run.evac else tr("Overrun") if run.killer >= 0 else tr("Run ended"), 1000, 490, below, false))
		if Input.get_connected_joypads(): _focus.call_deferred()
		return
	var order: PackedInt32Array = view.core.standings()
	var res: PackedFloat32Array = view.core.results()
	var me := view.player
	var team: bool = view.roster[1] >= 0
	var blue := int(view.state[S.SCORE_BLUE])
	var red := int(view.state[S.SCORE_RED])
	var place := order.find(me) + 1
	var text := (tr("Victory") if blue > red else tr("Draw") if blue == red else tr("Defeat")) if team else (tr("Victory") if place == 1 else tr("Place %d of %d") % [place, order.size()])
	var foot := Ui.row([Ui.button(tr("Main menu"), func(): leave.emit(), "", Vector2(130, 50)), Ui.button(tr("Change setup"), func(): leave.emit(); show_page("setup"), "", Vector2(150, 50)), Ui.button(tr("Play again"), func(): restart.emit(), "Primary", Vector2(170, 50))])
	var body := _sheet(text, 1040, 490, foot, false)
	if view.extra: _result_front(view, res, body); return
	if team: body.add_child(Ui.label(tr("Blue %d, Red %d") % [blue, red], 22))
	var mine := func(k: int) -> int: return int(res[me * S.PER_RESULT + k])
	var table := GridContainer.new()
	table.columns = 5
	table.add_theme_constant_override("h_separation", 22)
	table.add_theme_constant_override("v_separation", 1)
	for h in [tr("Tank"), tr("Kills"), tr("Lost"), tr("Assists"), tr("Score")]: table.add_child(Ui.label(h, 16, Ui.INK2))
	for i in order:
		var c := Ui.INK if i != me else Color("a92c1a")
		var n := Ui.wide(Ui.label(view.names[i], 19, c))
		var dot := ColorRect.new()
		dot.color = view.colours[i]
		dot.custom_minimum_size = Vector2(12, 12)
		dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		table.add_child(Ui.wide(Ui.row([dot, n], 8)))
		for k in 4: table.add_child(Ui.label(str(maxi(0, int(res[i * S.PER_RESULT + k]))), 19, c))
	var facts := Ui.row([], 6, true)
	for f in [[tr("Hits"), "%d%%" % (100 * mine.call(6) / maxi(1, mine.call(5)))], [tr("Damage"), str(mine.call(4))], [tr("Best streak"), str(mine.call(7))], [tr("Time"), Hud.clock(view.settings.time_limit - view.state[S.TIME_LEFT])]]:
		facts.add_child(Ui.row([Ui.wide(Ui.label(f[0], 20, Ui.INK2, Ui.medium)), Ui.label(f[1], 24)]))
	facts.custom_minimum_size.x = 250
	facts.add_child(_gain(true))
	var all := Ui.row([Ui.wide(table), facts], 40)
	body.add_child(all)
	if Input.get_connected_joypads(): _focus.call_deferred()
