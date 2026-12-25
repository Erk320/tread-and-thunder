class_name Hud
extends Control
# Everything on top of the battle: names, health, score, map, feed, big messages, sticks and buttons. Drawn in one go, 1120 x 504 units on the phone.
const MULTI := ["", "", "Double kill", "Triple kill", "Quad kill", "Rampage"]
const STREAK := { 3: "Killing spree", 5: "Dominating", 7: "Unstoppable", 10: "Godlike", 15: "Legendary" }
var view: BattleView
var controls: Controls
var show_scores := false
var room := Rect2()
var front: FrontHud # only in Frontline
var run: SurvHud # only in Survival
var map_height := 0.0 # of the small map
var _dot := Pictures.dot()
var _hoop := Pictures.hoop()
var _t := 0.0
var _news: Array[Dictionary] = []
var _feed: Array[Dictionary] = []
var _floats: Array[Dictionary] = []
var _hurts: Array[Dictionary] = []
var _chats := {}
var _order := PackedInt32Array()
var _order_t := 0.0
var _count := 0
var _count_t := 0.0
var _hit := 0.0
var _wait := 1.0 # how long the wait after being destroyed was in total
var _lines_said: Array[Dictionary] = [] # short lines under the score: what a thing does, or somebody on the radio
var _look := 0.0
var _hp := 1.0 # health bar follows the real value
var _map_pic: ImageTexture
var _map_img: Image
var _items: Dictionary = Art.json("items").powerups
var _lines: Dictionary = Art.json("bots").lines

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	view.happened.connect(_events)
	view.map_changed.connect(func(): if _map_img: _paint_map(); _map_pic.update(_map_img))

func start() -> void:
	for list in [_news, _feed, _floats, _hurts, _lines_said]: list.clear()
	_chats.clear()
	show_scores = false
	_count = 0
	_hp = 1.0
	_order_t = 0
	_map_img = Image.create(view.map.w, view.map.h, false, Image.FORMAT_RGBA8)
	_paint_map()
	_map_pic = ImageTexture.create_from_image(_map_img)
	front = FrontHud.new(self) if view.extra else null
	if front: front.start()
	run = (MissionHud.new(self) if view.mission else SurvHud.new(self)) if view.run else null
	if run: run.start()

func _paint_map() -> void:
	for y in view.map.h: for x in view.map.w: _map_img.set_pixel(x, y, _map_colour(view.map.tile(x, y)))
	for b in view.map.data.bridges + (view.extra.bridges if view.extra else view.run.bridges if view.run else []): _map_img.fill_rect(Rect2i(b[0], b[1], b[2], b[3]), Color("9b8a64"))

func is_person(i: int) -> bool: # not a gun turret and not the artillery
	return view.roster[i * S.PER_ROSTER + S.R_NAME] > -2

static func _map_colour(t: int) -> Color:
	return [Color(0.27, 0.27, 0.21, 0.7), Color("b9b19a"), Color("b0633f"), Color("2f8fb0"), Color("f0702a"), Color("8fc6de"), Color("5f8a3c"), Color("c9a83a"), Color("b06af0"), Color("8d7f63"), Color("9fe0d4")][t]

func say(text: String, sub := "", colour := Color.WHITE, time := 1.6, big := 46) -> void:
	if _news.size() > 2: _news.remove_at(1)
	_news.append({ text = text, sub = sub, colour = colour, t = time, all = time, big = big })

# who = "" for a hint; the next line waits until this one was read
func line(text: String, who := "", time := 0.0) -> void:
	for l in _lines_said: if l.text == text: return
	var all := time if time > 0 else 2.4 + text.length() * 0.045
	_lines_said.append({ text = text, who = who, t = all, all = all })

func _draw_line() -> void:
	if not _lines_said: return
	var l := _lines_said[0]
	var a := minf(1, minf((l.all - l.t) * 5, l.t * 4))
	var w := minf(500, Ui.medium.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x + 8)
	var tall := Ui.medium.get_multiline_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, w, 18).y
	var named: float = 20.0 if l.who else 0.0
	var r := Rect2(size.x / 2 - w / 2 - 16, room.position.y + 58 - (1 - a) * 14, w + 32, tall + 18 + named)
	panel(r, Color(0.08, 0.075, 0.06, 0.84 * a), 8)
	draw_rect(Rect2(r.position + Vector2(0, 8), Vector2(3, r.size.y - 16)), Color(Ui.GOLD, a))
	if l.who: write(l.who, r.position + Vector2(16, 23), 16, Color(Ui.GOLD, a), 0, 0, Ui.title)
	draw_multiline_string(Ui.medium, r.position + Vector2(16, 24 + named), l.text, HORIZONTAL_ALIGNMENT_LEFT, w, 18, 5, Color(Ui.CREAM, a))

func name_colour(i: int) -> Color:
	var team := view.roster[i * S.PER_ROSTER + S.R_TEAM]
	return view.colours[i].lightened(0.3) if team < 0 else Ui.BLUE_TEXT if team == 0 else Ui.RED_TEXT

func _events(e: PackedFloat32Array) -> void:
	if not visible: return
	var me := view.player
	for i in range(0, e.size(), S.PER_EVENT):
		var id := int(e[i + 6])
		var by := int(e[i + 7])
		var at := Vector2(e[i + 1], e[i + 2])
		match int(e[i]):
			S.EV_HURT:
				if by == me and id != me:
					_hit = 0.15
					var joined := false
					for f in _floats:
						if f.who == id and f.t > f.all - 0.35: f.n += e[i + 4]; f.text = str(int(round(f.n))); f.at = at; f.t = f.all; joined = true; break
					if not joined: _floats.append({ who = id, n = e[i + 4], text = str(int(round(e[i + 4]))), at = at, t = 0.8, all = 0.8, colour = Ui.GOLD, size = 20, dx = randf_range(-14, 14) })
				elif id == me and by >= 0:
					var a := e[i + 3]
					var joined := false
					for h in _hurts:
						if absf(angle_difference(h.a, a)) < 0.3: h.t = 1.2; joined = true
					if not joined: _hurts.append({ a = a, t = 1.2 })
			S.EV_SHIELD_HIT:
				if by == me: _hit = 0.1
			S.EV_KILL:
				var kind := int(e[i + 3])
				if run: continue
				_feed.push_front({ killer = by, victim = id, kind = kind, t = 6.0 })
				if _feed.size() > 5: _feed.pop_back()
				if e[i + 5] > 0: _floats.append({ who = -1, n = 0, text = tr("Assist +50"), at = at, t = 1.2, all = 1.2, colour = Ui.BLUE_TEXT, size = 18, dx = 0 })
				if by == me and id != me: Sound.play_here("kill")
				_order_t = 0
			S.EV_PICKUP:
				var p: Dictionary = _items[S.thing(int(e[i + 3]))]
				if id == me: _floats.append({ who = -1, n = 0, text = tr(p.name), at = at - Vector2(0, 20), t = 1.4, all = 1.4, colour = Color(p.color), size = 22, dx = 0 })
			S.EV_BRICK:
				_map_img.set_pixel(int(e[i + 3]), int(e[i + 4]), _map_colour(0))
				_map_pic.update(_map_img)
			S.EV_COUNT:
				_count = int(e[i + 3])
				_count_t = 1.0
				if _count > 0: Sound.play_here("beep")
				else:
					Sound.play_here("go")
					_news.clear()
					say(tr("Fight!"), "", Ui.GOLD, 1.1)
			S.EV_TICK: Sound.play_here("beep", 0.8)
			S.EV_NEWS: _headline(int(e[i + 3]), int(e[i + 4]), id)
			S.EV_SAY:
				var group := int(e[i + 3])
				var line := int(e[i + 4])
				var text := ""
				if group > 3: text = front.line(group, line) if front else ""
				elif group < 3: text = _lines[["kill", "revenge", "streak"][group]][line]
				else: text = _lines.pickup.get(S.POWERS[line], "")
				if text: _chats[id] = { text = tr(text), t = 2.4 }
			_:
				if front: front.event(e, i)
				elif run: run.event(e, i)

func _headline(which: int, n: int, id: int) -> void:
	var who := view.names[id] if id >= 0 else ""
	var loud := true
	match which:
		S.NEWS_MINUTE: say(tr("1 minute left"), "", Ui.GOLD, 1.8)
		S.NEWS_FIRST_BLOOD: say(tr("First blood"), who, Color("ff5a4e"))
		S.NEWS_DOMINATING: say(tr("%s is dominating") % who, "", view.colours[id]); loud = false
		S.NEWS_MULTI: say(tr(MULTI[mini(5, n)]), "", Ui.GOLD)
		S.NEWS_STREAK: say(tr(STREAK.get(n, "Unstoppable")), tr("%d kills in a row") % n, Color("ff9a2e"), 1.8)
		S.NEWS_REVENGE: say(tr("Revenge"), tr("on %s") % who, Color("ff5a4e"), 1.4); loud = false
		S.NEWS_SHUTDOWN: say(tr("Shutdown"), tr("ended the streak of %s") % who, Color("4fb3ff"), 1.5); loud = false
		S.NEWS_DESTROYED: say(tr("Destroyed"), who, Color.WHITE, 1.0); loud = false
		S.NEWS_LEAD: say(tr("You took the lead"), "", Color("3ddc84"), 1.4); loud = false
		S.NEWS_LOST_LEAD: say(tr("Lost the lead"), "", Color("ff5a4e"), 1.4); loud = false
	if loud: Sound.play_here("announce")

func _process(dt: float) -> void:
	if not visible or not view.map: return
	room = Ui.room(get_viewport()).grow_individual(-14, -10, -14, -10)
	if front: front.open_screens()
	elif run: run.open_screens()
	controls.layout(room)
	controls.abilities = int(run.v(S.V_KITS)) if run else 1
	controls.pause_box = Rect2(room.end.x - 52, room.position.y, 52, 48) if not run or not run.dialog() else Rect2()
	if not get_tree().paused:
		_t += dt
		_hit = maxf(0, _hit - dt)
		_count_t = maxf(0, _count_t - dt)
		_order_t -= dt
		if _order_t <= 0: _order_t = 0.25; _order = PackedInt32Array(Array(view.core.standings()).filter(is_person)) if front else view.core.standings()
		if _news: _news[0].t -= dt * (2.0 if _news.size() > 1 else 1.0)
		if _news and _news[0].t <= 0: _news.pop_front()
		for list in [_feed, _floats, _hurts]:
			for i in range(list.size() - 1, -1, -1):
				list[i].t -= dt
				if list[i].t <= 0: list.remove_at(i)
		if _lines_said:
			_lines_said[0].t -= dt
			if _lines_said[0].t <= 0: _lines_said.pop_front()
		_look -= dt
		if _look <= 0 and view.things and (not run or view.mission) and int(view.state[S.STATE]) == S.PLAYING:
			_look = 0.4
			var what := view.things.near_hint(view.tank_at(view.player)) if not _lines_said else ""
			if what: Settings.told.append(what); Settings.save(); line(tr(ArenaView.HINTS[what]))
		if front: front.tick(dt)
		elif run: run.tick(dt)
		for id in _chats.keys():
			_chats[id].t -= dt
			if _chats[id].t <= 0: _chats.erase(id)
	queue_redraw()

# ---------- drawing ----------
# side: 0 left, 1 centre, 2 right. at.y is the line the letters stand on
func write(text: String, at: Vector2, size: int, colour := Ui.CREAM, side := 0, outline := 4, font: Font = Ui.bold) -> float:
	var w := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	var p := at - Vector2(w * side * 0.5, 0)
	if outline: draw_string_outline(font, p, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, outline, Color(0, 0, 0, 0.65 * colour.a))
	draw_string(font, p, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, colour)
	return w

var _boxes := {}
func panel(r: Rect2, colour := Color(0.08, 0.075, 0.06, 0.6), corner := 7) -> void:
	var key := "%s%d" % [colour.to_html(), corner]
	if not _boxes.has(key):
		if _boxes.size() > 64: _boxes.clear()
		_boxes[key] = Ui.box(colour, corner)
	draw_style_box(_boxes[key], r)

func dot(at: Vector2, r: float, colour: Color) -> void:
	draw_texture_rect(_dot, Rect2(at.x - r, at.y - r, r * 2, r * 2), false, colour)

func hoop(at: Vector2, r: float, colour: Color) -> void: # a thin circle
	draw_texture_rect(_hoop, Rect2(at.x - r, at.y - r, r * 2, r * 2), false, colour)

func ring(at: Vector2, r: float, part: float, colour: Color, width := 3.0) -> void:
	if part > 0: draw_arc(at, r, -PI / 2, -PI / 2 + TAU * minf(part, 1), 32, colour, width, true)

func _draw() -> void:
	controls.taps.clear()
	if not view or not view.map or view.player < 0: return
	var st := view.state
	var me := S.HEAD + view.player * S.PER_TANK
	var alive := st[me + S.ALIVE] > 0
	if run: run.draw_tags(st); run.draw_edges(st)
	else: _draw_tags(st); _draw_edges(st)
	for f in _floats:
		var k: float = 1.0 - f.t / f.all
		write(f.text, view.to_screen(f.at) + Vector2(f.dx, -34 - 40 * k), f.size, Color(f.colour, clampf(f.t * 4, 0, 1)), 1, 5)
	if alive:
		var at := view.to_screen(view.tank_at(view.player))
		for h in _hurts: draw_arc(at, 78, h.a - 0.42, h.a + 0.42, 14, Color(1, 0.24, 0.16, clampf(h.t, 0, 0.85)), 6, true)
	if front and front.deploying:
		front.draw_deploy()
		_draw_pause()
		return
	if run and run.dialog():
		run.draw_dialog()
		return
	if front: front.draw(alive)
	elif run: run.draw(alive)
	_draw_map(st)
	if front: front.draw_panel(st)
	elif run: run.draw_panel(st)
	else: _draw_score(st)
	_draw_feed()
	_draw_pause()
	if alive: _wait = 0.1; _draw_status(st, me)
	elif int(st[S.STATE]) != S.ENDED: _draw_death(st, me)
	if int(st[S.STATE]) != S.ENDED:
		if controls.device == Controls.TOUCH: _draw_stick(controls.drive, tr("Drive"), false); _draw_stick(controls.aim, tr("Aim and fire"), true)
		_draw_abilities(st, me)
	var maps: Variant = front if front else run
	if maps and maps.big:
		maps.draw_big()
		_draw_pause()
		return
	if controls.device == Controls.KEYS and alive: _draw_cross(st, me)
	_draw_line()
	_draw_news()
	if show_scores:
		if front: front.draw_scores()
		else: _draw_scores()
	if Settings.show_fps: write("%d fps   %.1f ms" % [Engine.get_frames_per_second(), Performance.get_monitor(Performance.TIME_PROCESS) * 1000], Vector2(room.position.x + 4, room.end.y - 2), 15)

func _draw_tags(st: PackedFloat32Array) -> void:
	for i in view.names.size():
		var o := S.HEAD + i * S.PER_TANK
		if i == view.player or st[o + S.ALIVE] <= 0 or st[o + S.SEEN] <= 0 or st[o + S.ALPHA] < 0.6: continue
		var at := view.to_screen(Vector2(st[o], st[o + 1])) - Vector2(0, (view._tanks[i].r + 17) * view.zoom)
		if at.x < -60 or at.x > size.x + 60 or at.y < -10 or at.y > size.y + 60: continue
		var part := st[o + S.HP] / st[o + S.MAX_HP]
		var c := name_colour(i)
		draw_rect(Rect2(at.x - 23, at.y - 1, 46, 7), Color(0, 0, 0, 0.6))
		draw_rect(Rect2(at.x - 22, at.y, 44 * part, 5), c if part > 0.35 else Color("ff5a4e"))
		if st[o + S.SHIELD] > 0: draw_rect(Rect2(at.x - 22, at.y - 3, 44 * minf(1, st[o + S.SHIELD] / 60), 2), Color("7fd0ff"))
		if not is_person(i): continue
		write(view.names[i], at - Vector2(0, 6), 15, FrontHud.SQUAD if front and front.is_mate(i) else c, 1, 4)
		if _chats.has(i):
			var text: String = _chats[i].text
			var w := Ui.bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x
			var a := clampf(_chats[i].t * 3, 0, 1)
			var box := Rect2(at.x - w / 2 - 9, at.y - 48, w + 18, 24)
			panel(box, Color(0.95, 0.9, 0.78, snappedf(0.92 * a, 0.1)), 8)
			draw_colored_polygon([Vector2(at.x - 5, box.end.y - 0.5), Vector2(at.x + 5, box.end.y - 0.5), Vector2(at.x, box.end.y + 6)], Color(0.95, 0.9, 0.78, 0.92 * a))
			write(text, Vector2(at.x, box.end.y - 6), 16, Color(Ui.INK, a), 1, 0)

# little arrows for tanks just outside the picture
func _draw_edges(st: PackedFloat32Array) -> void:
	var inner := room.grow(-16)
	var mid := inner.get_center()
	for i in view.names.size():
		var o := S.HEAD + i * S.PER_TANK
		if i == view.player or st[o + S.ALIVE] <= 0 or st[o + S.SEEN] <= 0: continue
		var at := view.to_screen(Vector2(st[o], st[o + 1]))
		if get_rect().grow(12).has_point(at): continue
		var d := at - mid
		if d.length() > 1300: continue
		var p := mid + d * minf(inner.size.x / 2 / maxf(absf(d.x), 1), inner.size.y / 2 / maxf(absf(d.y), 1))
		var n := d.normalized()
		var a := clampf(1.25 - d.length() / 1300, 0.3, 0.95)
		draw_colored_polygon([p + n * 11, p + n.orthogonal() * 8 - n * 5, p - n.orthogonal() * 8 - n * 5], Color(0, 0, 0, a * 0.6))
		draw_colored_polygon([p + n * 8, p + n.orthogonal() * 5.5 - n * 3.5, p - n.orthogonal() * 5.5 - n * 3.5], Color(name_colour(i), a))

func _draw_map(st: PackedFloat32Array) -> void:
	var w := minf(172.0, room.size.x * 0.17)
	var k := w / view.map.size().x
	var r := Rect2(room.position, view.map.size() * k)
	map_height = r.size.y
	panel(r.grow(4), Color(0.08, 0.075, 0.06, 0.55), 6)
	if front:
		front.draw_map(r, false)
		if not front.big: controls.taps.append([r.grow(4), func(): front.big = true])
		return
	if run:
		run.draw_map(r, false)
		if not run.big: controls.taps.append([r.grow(4), func(): run.big = true])
		return
	draw_texture_rect(_map_pic, r, false)
	var o := S.HEAD + int(st[S.TANKS]) * S.PER_TANK + int(st[S.BULLETS]) * S.PER_BULLET + int(st[S.MINES]) * S.PER_MINE
	for i in int(st[S.ITEMS]): dot(r.position + Vector2(st[o + i * S.PER_ITEM], st[o + i * S.PER_ITEM + 1]) * k, 2.4, Color("fff1c0"))
	for i in view.names.size():
		var t := S.HEAD + i * S.PER_TANK
		if st[t + S.ALIVE] <= 0 or (i != view.player and st[t + S.SEEN] <= 0): continue
		var p := r.position + Vector2(st[t], st[t + 1]) * k
		if i == view.player:
			var n := Vector2.from_angle(st[t + S.ANGLE])
			draw_colored_polygon([p + n * 7, p + n.orthogonal() * 4.5 - n * 4, p - n.orthogonal() * 4.5 - n * 4], Color.WHITE)
		else:
			dot(p, 3.6, Color(0, 0, 0, 0.7))
			dot(p, 2.8, name_colour(i))

static func clock(s: float) -> String:
	var n := maxi(0, int(ceil(s)))
	return "%d:%02d" % [n / 60, n % 60]

func _team(i: int) -> int:
	return view.roster[i * S.PER_ROSTER + S.R_TEAM]

func _frags(i: int) -> int:
	return int(view.state[S.HEAD + i * S.PER_TANK + S.FRAGS])

func _draw_score(st: PackedFloat32Array) -> void:
	var c := Vector2(room.get_center().x, room.position.y)
	var r := Rect2(c.x - 150, c.y, 300, 46)
	controls.score_box = r
	panel(r)
	var hurry := st[S.TIME_LEFT] <= 10.5 and int(st[S.STATE]) == S.PLAYING
	write(clock(st[S.TIME_LEFT]), c + Vector2(0, 27), 25, Color("ff6a5a") if hurry else Ui.CREAM, 1, 0)
	var goal := int(view.settings.score_limit)
	write(tr("first to %d") % goal, c + Vector2(0, 41), 13, Color(Ui.CREAM, 0.65), 1, 0, Ui.medium)
	if view.roster[1] >= 0:
		for side in 2:
			var x := c.x + (-1 if side == 0 else 1) * 100
			panel(Rect2(x - 44, c.y + 5, 88, 36), Color(Ui.TEAM[side], 0.85), 5)
			write(str(int(st[S.SCORE_BLUE + side])), Vector2(x, c.y + 33), 28, Color.WHITE, 1, 0)
	elif _order.size() > 1:
		var place := _order.find(view.player)
		var rival := _order[1] if place == 0 else _order[0]
		write(ordinal(place + 1), Vector2(r.position.x + 14, c.y + 32), 24, Ui.GOLD if place == 0 else Ui.CREAM, 0, 0)
		write(str(_frags(view.player)), Vector2(r.position.x + 98, c.y + 32), 26, Color.WHITE, 2, 0)
		write(str(_frags(rival)), Vector2(r.end.x - 98, c.y + 32), 26, name_colour(rival), 0, 0)
		var n := view.names[rival]
		write(n if n.length() < 11 else n.left(9) + "…", Vector2(r.end.x - 12, c.y + 30), 16, name_colour(rival), 2, 0)

func ordinal(n: int) -> String:
	return tr("%dth" if n > 3 else ["", "%dst", "%dnd", "%drd"][n]) % n

func _draw_feed() -> void:
	var y := room.position.y + 76
	for f in _feed:
		var a := clampf(f.t, 0, 1)
		var victim := view.names[f.victim]
		var killer: String = view.names[f.killer] if f.killer >= 0 else ""
		var vw := Ui.bold.get_string_size(victim, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x
		var kw := Ui.bold.get_string_size(killer, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x if killer else 0.0
		var full := vw + kw + 44 + (4 if killer else -4)
		var mine: bool = f.victim == view.player or f.killer == view.player
		panel(Rect2(room.end.x - full, y - 17, full, 23), Color(0.31, 0.24, 0.08, snappedf(0.75 * a, 0.15)) if mine else Color(0.08, 0.075, 0.06, snappedf(0.55 * a, 0.11)), 5)
		write(victim, Vector2(room.end.x - 7, y), 16, Color(name_colour(f.victim), a), 2, 0)
		_feed_icon(f.kind, Vector2(room.end.x - vw - 21, y - 5.5), a)
		if killer: write(killer, Vector2(room.end.x - vw - 35, y), 16, Color(name_colour(f.killer), a), 2, 0)
		y += 26

func _feed_icon(kind: int, p: Vector2, a: float) -> void:
	match kind:
		S.KIND_RAIL:
			draw_line(p - Vector2(9, 0), p + Vector2(9, 0), Color("7df9ff", a), 2)
			draw_arc(p, 4, 0, TAU, 12, Color("7df9ff", a), 1.5, true)
		S.KIND_MISSILE:
			draw_colored_polygon([p + Vector2(-7, -2.5), p + Vector2(4, -2.5), p + Vector2(9, 0), p + Vector2(4, 2.5), p + Vector2(-7, 2.5)], Color("d59cff", a))
			draw_rect(Rect2(p + Vector2(-9, -5), Vector2(4, 10)), Color("d59cff", a))
		S.KIND_MINE:
			dot(p, 6, Color(Ui.CREAM, a))
			dot(p, 2.5, Color("ff3b2e", a))
		S.KIND_LAVA: draw_colored_polygon([p + Vector2(0, -8), p + Vector2(5, 1), p + Vector2(3, 6), p + Vector2(-3, 6), p + Vector2(-5, 1)], Color("ff7a1a", a))
		S.KIND_BARREL, S.KIND_STRIKE, S.KIND_EVENT:
			var star := PackedVector2Array()
			for i in 12: star.append(p + Vector2.from_angle(i * TAU / 12) * (3.0 if i % 2 else 8.0))
			draw_colored_polygon(star, Color("ffb35a", a))
		_: draw_colored_polygon([p + Vector2(-8, -2.5), p + Vector2(3, -2.5), p + Vector2(8, 0), p + Vector2(3, 2.5), p + Vector2(-8, 2.5)], Color(Ui.CREAM, a))

func _draw_pause() -> void:
	var r := controls.pause_box
	panel(r)
	for x in [-7, 3]: draw_rect(Rect2(r.get_center() + Vector2(x, -9), Vector2(5, 18)), Ui.CREAM)

func _draw_status(st: PackedFloat32Array, me: int) -> void:
	var c := Vector2(room.get_center().x, room.end.y)
	var part := clampf(st[me + S.HP] / st[me + S.MAX_HP], 0, 1)
	_hp = lerpf(_hp, part, 0.12) if part < _hp else part
	var r := Rect2(c.x - 130, c.y - 26, 260, 24)
	panel(r.grow(3), Color(0.08, 0.075, 0.06, 0.7), 7)
	draw_rect(Rect2(r.position, Vector2(r.size.x * _hp, r.size.y)), Color("ffd9a0", 0.8))
	var good := Color("56b04a") if part > 0.6 else Color("d9a52e") if part > 0.3 else Color("e2412b")
	draw_rect(Rect2(r.position, Vector2(r.size.x * part, r.size.y)), good)
	draw_rect(Rect2(r.position, Vector2(r.size.x * part, 7)), Color(1, 1, 1, 0.16))
	if st[me + S.SHIELD] > 0: draw_rect(Rect2(r.position + Vector2(0, -2), Vector2(r.size.x * minf(1, st[me + S.SHIELD] / 60), 5)), Color("7fd0ff"))
	write("%d" % ceil(st[me + S.HP]), c + Vector2(0, -7), 20, Color.WHITE, 1, 5)
	# what is active right now: a picture with a ring that runs out
	var on := []
	var w := int(st[me + S.WEAPON])
	if w > 0 and st[me + S.WEAPON_T] > 0: on.append([["", "triple", "homing", "ricochet", "railgun"][w], st[me + S.WEAPON_T]])
	for p in [["speed", S.P_SPEED], ["rapid", S.P_RAPID], ["damage", S.P_DAMAGE], ["cloak", S.P_CLOAK]]:
		if st[me + p[1]] > 0: on.append([p[0], st[me + p[1]]])
	if st[me + S.SHIELD] > 0 and st[me + S.SHIELD_T] > 0: on.append(["shield", st[me + S.SHIELD_T]])
	var x := c.x - (on.size() - 1) * 23.0 if not run else c.x + 158 # in Survival the gear is above the bar
	for p in on:
		var at := Vector2(x, c.y - 54 if not run else c.y - 16)
		var info: Dictionary = _items[p[0]]
		dot(at, 19, Color(0.08, 0.075, 0.06, 0.65))
		if p[1] > 3 or fmod(_t, 0.4) < 0.26: draw_texture_rect(Art.icon("item_" + p[0]), Rect2(at - Vector2(14, 14), Vector2(28, 28)), false)
		ring(at, 19, p[1] / maxf(info.dur, 0.1), Color(info.color), 3.5)
		x += 46
	if st[me + S.PROTECT] > 0: write(tr("Protected"), c + (Vector2(-142, -8) if run else Vector2(0, -80 if on else -36)), 15, Color("bfe6ff"), 2 if run else 1)

func _draw_death(st: PackedFloat32Array, me: int) -> void:
	var c := Vector2(size.x / 2, size.y * 0.62)
	var by := int(st[me + S.KILLED_BY])
	panel(Rect2(c.x - 150, c.y - 34, 300, 74), Color(0.08, 0.075, 0.06, 0.72), 10)
	if by >= 0 and by != view.player:
		write(tr("Destroyed by"), c + Vector2(-36, -10), 17, Color(Ui.CREAM, 0.8), 1, 0)
		write(view.names[by], c + Vector2(-36, 17), 26, name_colour(by), 1, 0)
	else: write(tr("Destroyed"), c + Vector2(-36, 10), 26, Color("ff8a78"), 1, 0)
	var left := st[me + S.RESPAWN]
	_wait = maxf(_wait, left)
	var at := c + Vector2(104, 3)
	draw_arc(at, 23, 0, TAU, 32, Color(1, 1, 1, 0.15), 5, true)
	ring(at, 23, 1 - left / _wait, Ui.GOLD, 5)
	write(str(maxi(1, int(ceil(left)))), at + Vector2(0, 9), 26, Color.WHITE, 1, 0)

func _draw_stick(k: Dictionary, text: String, fires: bool) -> void:
	var on: bool = k.finger >= 0
	var base: Vector2 = k.base if on else k.home
	var r := controls.radius
	var hot: bool = fires and on and k.v.length() > Controls.FIRE_AT
	var a := 0.9 if on else 0.4
	draw_circle(base, r, Color(0.08, 0.075, 0.06, 0.32 * a))
	draw_arc(base, r, 0, TAU, 48, Color(1, 0.43, 0.31, 0.9) if hot else Color(Ui.CREAM, 0.55 * a), 2.5, true)
	if fires: draw_arc(base, r * Controls.FIRE_AT, 0, TAU, 32, Color(Ui.CREAM, 0.2 * a), 1.5, true)
	draw_circle(base + k.v * r, r * 0.42, Color(0.89, 0.25, 0.17, 0.9) if hot else Color(Ui.CREAM, 0.72 * a))
	if not on: write(text, base + Vector2(0, r + 18), 16, Color(Ui.CREAM, 0.75), 1, 4)

# one button for each ability, with its own time
func _draw_abilities(st: PackedFloat32Array, me: int) -> void:
	if not run: _draw_ability(0, Art.json("tanks").tanks[view._tanks[view.player].id].ability, st[me + S.ABILITY_T], st[me + S.ABILITY_MAX], st[me + S.ALIVE] > 0); return
	for i in controls.abilities:
		var o := S.V_KIT + i * S.PER_KIT
		_draw_ability(i, S.ABILITIES[int(run.v(o))], run.v(o + 1), run.v(o + 2), st[me + S.ALIVE] > 0, int(run.v(o + 3)))

func _draw_ability(i: int, kind: String, left: float, all: float, alive: bool, level := 1) -> void:
	var at := controls.ability_at[i]
	var r := controls.ability_r
	var ready := left <= 0 and alive
	var colour := Color("a3301f") if not run else Color(run.TIERS[int(run._runs.abilities[kind].tier)].c).darkened(0.35)
	draw_circle(at, r, Color(colour, 0.88) if ready else Color(0.08, 0.075, 0.06, 0.62))
	draw_arc(at, r, 0, TAU, 40, Color(Ui.CREAM, 0.95 if ready else 0.3), 3, true)
	if controls.ability_down == i: draw_circle(at, r, Color(1, 1, 1, 0.2))
	draw_texture_rect(Art.icon("ability_" + kind), Rect2(at - Vector2.ONE * r * 0.68, Vector2.ONE * r * 1.36), false, Color(1, 1, 1, 1.0 if ready else 0.35))
	for k in level - 1: dot(at + Vector2.from_angle(PI / 2 + (k - (level - 2) / 2.0) * 0.4) * r, 5, Ui.GOLD)
	if left > 0:
		ring(at, r, 1 - left / maxf(all, 0.1), Ui.GOLD, 4)
		write(str(int(ceil(left))), at + Vector2(0, 10), 28, Color.WHITE, 1)
	if controls.device == Controls.KEYS and controls.abilities > 1: write(["Q", "E", "R"][i], at + Vector2(r * 0.72, -r * 0.6), 15, Color(Ui.CREAM, 0.85), 1, 4)
	elif controls.device == Controls.PAD and controls.abilities > 1: write(["RB", "LB", "A"][i], at + Vector2(r * 0.76, -r * 0.6), 14, Color(Ui.CREAM, 0.85), 1, 4)

func _draw_cross(st: PackedFloat32Array, me: int) -> void:
	var p := controls.mouse
	var c := Color("ff5a4e") if _hit > 0 else Color(1, 1, 1, 0.9)
	for d in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]: draw_line(p + d * 5, p + d * 14, c, 2.5)
	if st[me + S.FIRE_T] > 0: ring(p, 20, 1 - st[me + S.FIRE_T] / maxf(st[me + S.RELOAD], 0.05), Color(1, 1, 1, 0.45), 2)

func _draw_news() -> void:
	var c := Vector2(size.x / 2, size.y * 0.3)
	if int(view.state[S.STATE]) == S.WAITING:
		if _count > 0: write(str(_count), c + Vector2(0, 40), int(90 * (1 + _count_t * 0.35)), Color(Ui.GOLD, clampf(_count_t * 2, 0, 1)), 1, 14, Ui.title)
		else: write(tr("Get ready"), c, 40, Ui.CREAM, 1, 10, Ui.title)
		return
	if not _news: return
	var n := _news[0]
	var grow := clampf((n.all - n.t) * 5, 0, 1)
	var a := clampf(n.t * 3, 0, 1)
	draw_set_transform(c, 0, Vector2.ONE * (0.6 + 0.4 * BattleView._overshoot(grow)))
	write((n.text as String).to_upper(), Vector2.ZERO, n.big, Color(n.colour, a), 1, 12, Ui.title)
	if n.sub: write(n.sub, Vector2(0, 28), 22, Color(1, 1, 1, a), 1, 6)
	draw_set_transform(Vector2.ZERO)

func _draw_scores() -> void:
	var rows := _order
	if view.roster[1] >= 0:
		var l := Array(rows)
		l.sort_custom(func(a, b): return _team(a) < _team(b) if _team(a) != _team(b) else _frags(a) > _frags(b))
		rows = PackedInt32Array(l)
	var h := 27.0
	var r := Rect2(size.x / 2 - 250, 0, 500, h * (rows.size() + 1) + 18)
	r.position.y = maxf(room.position.y + 54, size.y / 2 - r.size.y / 2)
	panel(r, Color(0.08, 0.075, 0.06, 0.9), 10)
	var cols := [r.position.x + 18, r.position.x + 290, r.position.x + 345, r.position.x + 400, r.end.x - 18]
	var heads := [tr("Tank"), tr("Kills"), tr("Lost"), tr("Assists"), tr("Score")]
	for i in 5: write(heads[i], Vector2(cols[i], r.position.y + 24), 15, Color(Ui.CREAM, 0.6), 0 if i == 0 else 2 if i == 4 else 1, 0)
	for n in rows.size():
		var i := rows[n]
		var o := S.HEAD + i * S.PER_TANK
		var y := r.position.y + 24 + h * (n + 1)
		if i == view.player: draw_rect(Rect2(r.position.x + 6, y - 20, r.size.x - 12, h - 1), Color(Ui.GOLD, 0.16))
		write(view.names[i], Vector2(cols[0], y), 19, name_colour(i), 0, 0)
		for k in 3: write(str(int(view.state[o + S.KILLS + k])), Vector2(cols[k + 1], y), 19, Ui.CREAM, 1, 0)
		write(str(maxi(0, int(view.state[o + S.SCORE]))), Vector2(cols[4], y), 19, Ui.CREAM, 2, 0)
