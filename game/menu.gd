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
signal event_test(kind: int) # hidden page: start a battlefield event now, -1 = all
const MAPS := ["dunes", "frost", "foundry", "monsoon"]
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
var page := ""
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
		"credits": _credits()
		"licences": _licences()
		"pause": _pause()
		"events": _events()
		"run_events": _run_events()
		"armory": _armory()
		"bosses": _bosses()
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
		"setup", "help": Settings.save(); show_page("main")
		"settings": Settings.save(); show_page(_back_to)
		"credits": show_page("settings")
		"licences": show_page("credits")
		"pause": resume.emit()
		"events", "run_events": show_page("pause")
		"armory", "bosses": Settings.save(); show_page("setup")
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
	var go := Ui.button(tr("Play"), func(): play.emit(), "Primary", Vector2(330, 84))
	go.add_theme_font_override("font", Ui.title)
	go.add_theme_font_size_override("font_size", 40)
	var info := Ui.label(summary(), 18, Color(Ui.CREAM, 0.9))
	var list := Ui.row([go, info, Ui.button(tr("Battle setup"), show_page.bind("setup"), "", Vector2(330, 56)),
		Ui.row([Ui.wide(Ui.button(tr("How to play"), show_page.bind("help"))), Ui.wide(Ui.button(tr("Settings"), func(): _back_to = "main"; show_page("settings")))])], 10, true)
	list.size = list.get_combined_minimum_size()
	_place(list, Rect2(Vector2(room.position.x, room.end.y - 266), Vector2(330, 266)))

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
	var maps := Ui.row([], 8)
	for m in MAPS:
		var c := _card(tr(Art.json("maps/" + m).name), m == Settings.map, _pick.bind("map", m), 138)
		var pic := TextureRect.new()
		pic.texture = load("res://art/previews/%s.webp" % m)
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		_inside(c, pic, 27)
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
	var skins := []
	for s in data.skins: skins.append([s.id, tr(s.name)])
	right.add_child(_choice(skins, "skin", 44, 17))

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
	var skins := []
	for s in data.skins: skins.append([s.id, tr(s.name)])
	right.add_child(_choice(skins, "skin", 44, 17))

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
	var skins := []
	for s in data.skins: skins.append([s.id, tr(s.name)])
	right.add_child(_choice(skins, "skin", 44, 17))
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
	hidden.pressed.connect(func(): _heading_taps += 1; if _heading_taps >= 5 and Settings.mode in ["front", "surv"]: show_page("events" if Settings.mode == "front" else "run_events"))
	var body := _sheet(tr("Paused"), 400, 360, hidden, false)
	body.add_child(Ui.button(tr("Continue"), func(): resume.emit(), "Primary", Vector2(0, 62)))
	body.add_child(Ui.button(tr("Settings"), func(): _back_to = "pause"; show_page("settings")))
	body.add_child(Ui.button(tr("Start again"), func(): restart.emit()))
	if Settings.mode == "surv": body.add_child(Ui.button(tr("End the practice") if view_practice >= 0 else tr("End the run and keep the cores"), func(): give_up.emit()))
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

# Frontline: both sides next to each other, and what the player did
func _result_front(view: BattleView, res: PackedFloat32Array, body: BoxContainer) -> void:
	var zones := view.front(S.F_KILLS_RULE) == 0
	var top := Ui.row([], 26)
	var mine := func(k: int) -> int: return int(res[view.player * S.PER_RESULT + k])
	for f in [[tr("Damage"), str(mine.call(S.T_DAMAGE))], [tr("Hits"), "%d%%" % (100 * mine.call(S.T_HITS) / maxi(1, mine.call(S.T_SHOTS)))], [tr("Sectors"), str(mine.call(S.T_CAPTURES))], [tr("Repaired"), str(mine.call(S.T_REPAIRED))],
			[tr("Spotted"), str(mine.call(S.T_SPOTTED))], [tr("Best streak"), str(mine.call(S.T_BEST))], [tr("Time"), Hud.clock(view.settings.time_limit - view.state[S.TIME_LEFT])]]:
		top.add_child(Ui.wide(Ui.row([Ui.label(f[0], 16, Ui.INK2, Ui.medium), Ui.label(f[1], 24)], 0, true)))
	body.add_child(top)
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
	if view.run:
		var run: Dictionary = view.core.run_result()
		var below := Ui.row([Ui.button(tr("Main menu"), func(): leave.emit(), "", Vector2(130, 50)), Ui.button(tr("Play again"), func(): restart.emit(), "Primary", Vector2(170, 50))])
		_result_run(run, _sheet((tr("Boss beaten") if run.bosses and run.killer < 0 else tr("Try again")) if view_practice >= 0 else tr("Evacuated") if run.evac else tr("Overrun") if run.killer >= 0 else tr("Run ended"), 1000, 440, below, false))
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
	var all := Ui.row([Ui.wide(table), facts], 40)
	body.add_child(all)
	if Input.get_connected_joypads(): _focus.call_deferred()
