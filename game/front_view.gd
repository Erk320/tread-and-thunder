class_name FrontView
extends Node
# What only Frontline has on the battlefield: flags, parachutes, supply planes, and the things that battlefield events move or destroy.
# The rules are in core/src/frontline.hpp and field_events.hpp; the lights, smoke and warnings on the ground in core/src/effects.hpp.
const T := 64.0
const FALL := 0.75 # seconds the church tower takes to come down
var view: BattleView
var map: MapView
var _flags: Array[Dictionary] = []
var _drops: Array[Node2D] = []
var _planes: Array[Dictionary] = []
var _sites: Array[Dictionary] = []
var _wet: Weather
var bridges := [] # finished during the match

func _init(v: BattleView) -> void:
	view = v
	map = v.map
	var letters: Array = map.data.zones
	if not view.settings.get("kills_rule", false):
		for z in letters: _flags.append(_flag(Vector2(z.x, z.y) * T, z.id))

func _flag(at: Vector2, letter: String) -> Dictionary:
	var pole := Node2D.new()
	pole.position = at
	pole.draw.connect(func():
		pole.draw_colored_polygon([Vector2(-3, 0), Vector2(78, 44), Vector2(81, 41), Vector2(3, -2)], Color(0.04, 0.03, 0.08, 0.35))
		for k in [[Vector2(0, 2), Vector2(18, 11), "4c4638"], [Vector2(0, -2), Vector2(16, 10), "8a8168"]]:
			pole.draw_set_transform(k[0], 0, k[1] / 16.0)
			pole.draw_circle(Vector2.ZERO, 16, Color(k[2]))
		pole.draw_set_transform(Vector2.ZERO)
		pole.draw_rect(Rect2(-2.6, -112, 5.2, 110), Color("8f897a"))
		pole.draw_rect(Rect2(-2.6, -112, 2.2, 110), Color("f1ead6"))
		pole.draw_circle(Vector2(0, -114), 4.4, Color("e8c35a")))
	var cloth := Sprite2D.new()
	cloth.texture = Pictures.white(58, 53) # the cloth is 36 high, the rest is room for the waves
	cloth.centered = false
	cloth.material = Art.shader("flag")
	(cloth.material as ShaderMaterial).set_shader_parameter("phase", at.x)
	pole.add_child(cloth)
	var l := Ui.label(letter, 26, Color.WHITE, Ui.title)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.size = Vector2(58, 36)
	cloth.add_child(l)
	map.sky.add_child(pole)
	map.sky.move_child(pole, 0)
	return { node = pole, cloth = cloth, letter = l, at = at }

func update(dt: float) -> void:
	var st := view.state
	for i in _flags.size():
		var o := view.at_zones + i * S.PER_ZONE
		var f := _flags[i]
		var prog := st[o + S.Z_PROG]
		var owner := int(st[o + S.Z_OWNER])
		var taken := absf(prog)
		var c := Ui.TEAM[owner] if owner >= 0 else Color("e9dcb8") if taken < 0.04 else Ui.TEAM[0 if prog > 0 else 1] as Color
		f.cloth.position = Vector2(2, -14 - 96 * (0.4 + 0.6 * taken if owner >= 0 else 0.25 + 0.5 * taken) - 8.5)
		(f.cloth.material as ShaderMaterial).set_shader_parameter("colour", c)
		f.letter.position = Vector2(0, 7 + sin(view.hud_time * 5 + f.at.x - 2.5) * 2.5)
		f.letter.modulate = Color("4a4433") if owner < 0 and taken < 0.04 else Color.WHITE
	_supplies(st)
	var before := _sites.size()
	for i in int(view.front(S.F_SITES)): _site(i, view.at_sites + i * S.PER_SITE, dt)
	if _sites.size() > before: view.map_changed.emit()
	_weather(dt)

# ---------- supply drops ----------
func _supplies(st: PackedFloat32Array) -> void:
	var n := int(view.front(S.F_DROPS))
	while _drops.size() < n: _drops.append(chute()); map.sky.add_child(_drops[-1])
	for i in _drops.size():
		var c := _drops[i]
		c.visible = i < n
		if not c.visible: continue
		var o := view.at_drops + i * S.PER_DROP
		var fall := st[o + 2]
		c.position = Vector2(st[o], st[o + 1])
		(c.get_node("Up") as Node2D).position.y = -fall * 130
		(c.get_node("Up") as Node2D).scale = Vector2.ONE * (1 + fall * 0.2)
		(c.get_node("Shade") as Node2D).position = Vector2(fall * 20, 3 + fall * 16)
	n = int(view.front(S.F_PLANES))
	fly_planes(map, _planes, st, view.at_planes, n)

# transport planes: x, y, angle
static func fly_planes(on: MapView, planes: Array[Dictionary], st: PackedFloat32Array, from: int, n: int) -> void:
	while planes.size() < n:
		var size: Dictionary = Art.info().events.plane
		var p := { shade = Art.shadow("events/plane", size), node = Art.sprite(Art.lit("events/plane"), size) }
		p.shade.scale *= 1.5
		p.node.scale *= 1.5
		p.shade.modulate.a = 0.7
		on.sky.add_child(p.shade)
		on.sky.add_child(p.node)
		planes.append(p)
	for i in planes.size():
		var p := planes[i]
		p.node.visible = i < n
		p.shade.visible = i < n
		if i >= n: continue
		var o := from + i * S.PER_PLANE
		p.node.position = Vector2(st[o], st[o + 1])
		p.node.rotation = st[o + 2]
		p.shade.position = p.node.position + Vector2(120, 130)
		p.shade.rotation = st[o + 2]

static func chute() -> Node2D:
	var c := Node2D.new()
	var shade := Sprite2D.new()
	shade.texture = MapView.blob_picture()
	shade.scale = Vector2(70, 52) / shade.texture.get_size()
	shade.name = "Shade"
	c.add_child(shade)
	var up := Node2D.new()
	up.name = "Up"
	c.add_child(up)
	up.add_child(Art.sprite(Art.lit("events/crate"), Art.info().events.crate))
	var cloth := Node2D.new()
	cloth.draw.connect(func():
		for k in [-34, -12, 12, 34]: cloth.draw_line(Vector2(k * 0.4, -14), Vector2(k, -58), Color(0.94, 0.91, 0.82, 0.7), 1)
		for i in 6:
			var p := PackedVector2Array([Vector2(0, -92)])
			for q in 7: p.append(Vector2(0, -62) + Vector2.from_angle(PI + (i + q / 6.0) * PI / 6) * Vector2(46, 32))
			if i == 0 or i == 5: p = p.slice(1) # the outermost strips begin at the rim
			if i == 0: p.append(Vector2(0, -92))
			if i == 5: p.append(Vector2(0, -92))
			cloth.draw_colored_polygon(p, Color("efe6cf") if i % 2 else Color("c4472e")))
	cloth.name = "Cloth"
	up.add_child(cloth)
	return c

# ---------- battlefield events ----------
func _picture(name: String, box: Rect2i) -> Sprite2D:
	var a: Dictionary = Art.info().events[name]
	var s := Art.sprite(Art.lit("events/" + name), a)
	s.centered = false
	s.position = Vector2(box.position) * T + Vector2(a.ox, a.oy)
	return s

func _site(i: int, o: int, dt: float) -> void:
	var st := view.state
	var kind := int(st[o + S.P_KIND])
	var now := int(st[o + S.P_STATE])
	if i >= _sites.size(): _sites.append(_new_site(o, kind))
	var s := _sites[i]
	var left := st[o + S.P_T]
	match kind:
		S.TRUCK:
			if now == S.SITE_ALARM: s.node.offset = Vector2(randf_range(-2, 2), randf_range(-1.5, 1.5)) # the tank shakes under pressure
			elif now == S.SITE_DONE and s.node.visible: _clear(s)
		S.SILO:
			if now == S.SITE_ALARM: for n in s.nodes: n.offset.x = randf_range(-3, 3)
			elif now == S.SITE_DONE and s.nodes[0].visible:
				for n in s.nodes: n.visible = false
				for at in s.tiles:
					map.shade("%d %d" % [at.x, at.y])
					map.set_tiles(Rect2i(at, Vector2i.ONE), 0)
					map.add_ground(_grain((Vector2(at) + Vector2(0.5, 0.55)) * T))
				view.map_changed.emit()
		S.TOWER: _tower(s, st, o, now, left)
		S.LOGS: _logs(s, st, o, now, dt)
		S.BRIDGE:
			if now == S.SITE_DONE and not s.done:
				s.done = true
				s.node.texture = load("res://art/events/bridge.png")
				map.set_tiles(s.box, 0)
				bridges.append([s.box.position.x, s.box.position.y, s.box.size.x, s.box.size.y])
				view.map_changed.emit()

func _new_site(o: int, kind: int) -> Dictionary:
	var st := view.state
	var box := Rect2i(int(st[o + S.P_BOX]), int(st[o + S.P_BOX + 1]), int(st[o + S.P_BOX + 2]), int(st[o + S.P_BOX + 3]))
	var on_ground := Rect2(Vector2(box.position) * T, Vector2(box.size) * T)
	var s := { box = box, done = false }
	match kind:
		S.TRUCK:
			s.node = _picture("truck_h" if box.size.x > box.size.y else "truck_v", box)
			map.add_upper(s.node, box.end.y - 1)
			map.shade("truck %s" % box, on_ground.grow_individual(-4, -6, -4, -4), 30)
			map.set_tiles(box, 9)
		S.LOGS:
			s.node = _picture("logs", box)
			map.add_upper(s.node, box.end.y - 1)
			map.shade("truck %s" % box, on_ground, 34)
			map.set_tiles(box, 9)
			s.rolling = []
		S.TOWER: s.church = map.house(box.position)
		S.SILO:
			s.tiles = []
			s.nodes = []
			for at in map.data.structs: # the pair that stands around this place
				if at.type != "silo" or (Vector2(at.tx + 0.5, at.ty + 0.5) * T).distance_to(Vector2(st[o + S.P_X], st[o + S.P_Y])) > 100: continue
				s.tiles.append(Vector2i(int(at.tx), int(at.ty)))
				s.nodes.append(map.house(s.tiles[-1]))
		S.BRIDGE:
			s.node = Art.sprite(load("res://art/events/bridge_broken.png"), Art.info().events.bridge)
			s.node.position = on_ground.get_center()
			map.add_ground(s.node)
	return s

func _clear(s: Dictionary) -> void:
	s.node.visible = false
	map.shade("truck %s" % s.box)
	map.set_tiles(s.box, 0)
	view.map_changed.emit()

# The tower tips over: seen from above its top moves from "up" to the side it falls to.
func _tower(s: Dictionary, st: PackedFloat32Array, o: int, now: int, left: float) -> void:
	if now == S.SITE_READY or s.done or not s.church: return
	var south := sin(st[o + S.P_DIR]) > 0
	if now == S.SITE_ALARM:
		if left > FALL:
			s.church.offset.x = randf_range(-1.5, 1.5) * (2 if left < 2 else 1)
			return
		if not s.has("tower"):
			var size: Dictionary = Art.info().events.tower
			s.church.offset.x = 0
			s.church.texture = Art.lit("events/church_broken")
			s.tower = Art.sprite(Art.lit("events/tower"), size)
			s.tower.offset = Vector2(0, -size.px * size.h / size.w / 2)
			map.sky.add_child(s.tower)
		var k := pow(1 - left / FALL, 2) * PI / 2
		var box: Rect2i = s.box
		var foot := box.end.y * T if south else lerpf(box.end.y * T, box.position.y * T, sin(k))
		s.tower.position = Vector2((box.position.x + 1) * T, foot)
		s.tower.scale.y = s.tower.scale.x * (cos(k) + (-1.0 if south else 1.0) * sin(k) * 1.75)
		return
	s.done = true
	s.church.texture = Art.lit("events/church_broken")
	s.church.offset.x = 0
	if s.has("tower"): s.tower.queue_free()
	var box: Rect2i = s.box
	box.position.y += box.size.y if south else -box.size.y
	map.add_upper(_picture("rubble", box), box.end.y - 1)
	map.shade("rubble %s" % box, Rect2(Vector2(box.position) * T, Vector2(box.size) * T).grow(-8), 16)
	map.set_tiles(box, 9)
	view.map_changed.emit()

func _logs(s: Dictionary, st: PackedFloat32Array, o: int, now: int, dt: float) -> void:
	if now == S.SITE_ALARM: s.node.offset.x = randf_range(-2.5, 2.5)
	if now < S.SITE_MOVING or s.done: return
	var side := cos(st[o + S.P_DIR])
	if s.node.visible:
		_clear(s)
		for row in s.box.size.y:
			var n := Art.sprite(Art.lit("events/log_0"), Art.info().events.log_0)
			var shade := Art.shadow("events/log_0", Art.info().events.log_0)
			map.floor_layer.add_child(shade)
			map.floor_layer.add_child(n)
			s.rolling.append({ node = n, shade = shade })
	var going := false
	for row in s.rolling.size():
		var r: Dictionary = s.rolling[row]
		var gone := minf(st[o + S.P_FRONT] if now == S.SITE_MOVING else 1e4, st[o + S.P_REACH + row])
		if now == S.SITE_MOVING:
			going = true
			r.node.texture = Art.lit("events/log_%d" % posmod(int(gone / 12.0 * side), 4))
		else: r.node.modulate.a -= dt / 7 # they lie there for a moment and sink into the grass
		r.node.position = Vector2(st[o + S.P_X] + side * gone, (s.box.position.y + row + 0.5) * T)
		r.shade.position = r.node.position + Vector2(9, 8)
		r.shade.modulate.a = r.node.modulate.a
	if not going and s.rolling and s.rolling[0].node.modulate.a <= 0:
		s.done = true
		for r in s.rolling: r.node.queue_free(); r.shade.queue_free()

func _grain(at: Vector2) -> Node2D: # what a silo leaves behind
	var n := Node2D.new()
	n.position = at
	n.draw.connect(func():
		var dice := RandomNumberGenerator.new()
		dice.seed = int(at.x)
		for k in [[62.0, "8f7539", 0.5], [48.0, "a98a45", 0.75], [32.0, "bd9c50", 0.75], [17.0, "cbac5f", 0.7]]:
			var p := PackedVector2Array()
			for i in 26: p.append(Vector2.from_angle(i * TAU / 26) * k[0] * dice.randf_range(0.86, 1.1) * Vector2(1, 0.8) - Vector2(2, 2) * (62 - k[0]) / 16)
			n.draw_colored_polygon(p, Color(k[1], k[2]))
		for i in 110: # loose grains
			n.draw_circle(Vector2.from_angle(dice.randf() * TAU) * 66 * sqrt(dice.randf()) * Vector2(1, 0.8), dice.randf_range(0.8, 1.7), Color("e6cb82") if i % 3 else Color("6e5828"))
		for i in 9: # bent sheets of the tank
			n.draw_set_transform(Vector2.from_angle(dice.randf() * TAU) * dice.randf_range(26, 54), dice.randf() * TAU)
			n.draw_rect(Rect2(-9, -5, 18, 10), Color(0.05, 0.04, 0.1, 0.35))
			n.draw_rect(Rect2(-11, -7, 18, 10), Color("9a978c"))
			n.draw_rect(Rect2(-11, -7, 18, 2), Color("d8d5c8"))
		n.draw_set_transform(Vector2.ZERO))
	return n

# ---------- the weather front ----------
func _weather(dt: float) -> void:
	var k := view.front(S.F_WEATHER)
	if k <= 0: return
	if not _wet:
		var theme: Dictionary = map.theme.duplicate()
		theme.ambient = "rain"
		_wet = Weather.new(theme, [0.5, 0.8, 1.2][Settings.effects])
		view.add_weather(_wet)
	_wet.modulate.a = k
	view.set_haze(Color(0.13, 0.17, 0.25, 0.3 * k))
