class_name ArenaView
extends Node
# The things on a map that a player can use, and what they do to the map: oil pumps, snow ledges, lava, sluices, cranes, the train, gongs, the lighthouse, glass, steam.
# The rules are in core/src/features.hpp; fire, smoke, warnings and light in core/src/arena_effects.hpp. Amber stripes mark everything that can be used.
const T := 64.0
const CAR := 184.0 # from one wagon to the next
const AMBER := Color("ffc83a")
var view: BattleView
var map: MapView
var list: Array[Dictionary] = []
var _panes := {} # tile -> [sprite, whole picture, broken picture]
var _over := Node2D.new() # timers and lamps, above everything
var _clock := 0.0

func _init(v: BattleView) -> void:
	view = v
	map = v.map
	map.sky.add_child(_over)
	_over.draw.connect(_draw_over)
	var ground: Dictionary = Art.info().ground[map.data.id].get("zones", {})
	for n in map.data.features.size():
		var f: Dictionary = map.data.features[n]
		var s := { kind = f.type, n = n, zones = [], floods = [], state = 0, box = Rect2(), pos = 0 }
		if f.has("box"): s.box = _rect(f.box)
		for z in f.get("zones", []): s.zones.append(_rect(z))
		for k in s.zones.size(): if ground.has("%d_%d" % [n, k]): s.floods.append(_flood(n, k, ground["%d_%d" % [n, k]], f.type))
		call("_new_" + f.type, s)
		list.append(s)

static func _rect(b: Array) -> Rect2:
	return Rect2(b[0], b[1], b[2], b[3])

static func size_of(name: String) -> Dictionary:
	return Art.info().arena[name]

func _flat(name: String, at: Vector2) -> Sprite2D:
	var s := Art.sprite(Art.pic("arena/" + name), size_of(name))
	s.position = at
	return s

# something that stands on these tiles, sorted between the walls
func _stand(name: String, box: Rect2, height: float, is_round := false) -> Sprite2D:
	var a := size_of(name)
	var s := Art.sprite(Art.lit("arena/" + name), a)
	s.centered = false
	s.position = box.position * T + Vector2(a.ox, a.oy)
	map.add_upper(s, int(box.end.y) - 1)
	if height > 0: map.shade("thing %s" % box, Rect2(box.position * T, box.size * T).grow(-8), height, is_round)
	map.set_tiles(Rect2i(box), 9)
	return s

# the other state of a piece of ground: full of water or lava
func _flood(n: int, k: int, r: Array, type: String) -> Dictionary:
	var name := "ground/%s_z%d_%d" % [map.data.id, n, k]
	var s := Sprite2D.new()
	s.texture = load("res://art/%s.webp" % name)
	s.centered = false
	s.position = Vector2(r[0], r[1])
	s.scale = Vector2(r[2], r[3]) / s.texture.get_size()
	map.add_ground(s)
	var m := Sprite2D.new()
	m.texture = load("res://art/%s_m.png" % name)
	m.centered = false
	m.position = s.position
	m.scale = Vector2(r[2], r[3]) / m.texture.get_size()
	var mat := Art.shader("fluid")
	var hot := type == "lava"
	for q in [["size", Vector2(r[2], r[3])], ["at", s.position], ["ripples", Art.fx("caustics")], ["colour", Color("ff8a2a") if hot else Color(map.theme.waterHi)], ["zoom", 205.0 if hot else 159.0], ["speed", 9.0 if hot else 13.0]]: mat.set_shader_parameter(q[0], q[1])
	m.material = mat
	map.add_ground(m)
	s.modulate.a = 0
	return { pic = s, shine = m, k = -1.0 }

func _new_pump(s: Dictionary) -> void:
	s.oil = _flat("oil", s.box.get_center() * T)
	map.add_ground(s.oil)
	s.node = _stand("pump", s.box, 34)
	s.beam = Art.sprite(Art.lit("arena/pump_beam"), size_of("pump_beam"))
	s.beam.position = s.box.position * T + Vector2(64, 16)
	map.add_upper(s.beam, int(s.box.end.y) - 1)
	s.turn = 0.0

func _new_ledge(s: Dictionary) -> void:
	var a := size_of("ledge")
	s.node = Art.sprite(Art.lit("arena/ledge"), a)
	s.node.centered = false
	s.node.position = s.box.position * T + Vector2(a.ox, a.oy)
	map.add_upper(s.node, int(s.box.end.y) - 1)
	s.snow = []

func _new_ice(s: Dictionary) -> void:
	var c: Vector2 = s.zones[0].get_center() * T
	s.thin = _flat("ice_thin", c)
	s.crack = _flat("ice_crack", c)
	for n in [s.thin, s.crack]: map.add_ground(n)
	s.crack.visible = false
	for k in [Vector2(-1, -1), Vector2(1, -1), Vector2(-1, 1), Vector2(1, 1)]:
		var st := Art.sprite(Art.lit("arena/stake"), size_of("stake"))
		st.position = c + k * 92 + Vector2(0, -12)
		map.add_upper(st, int(st.position.y / T))

func _new_plate(s: Dictionary) -> void:
	s.node = Art.sprite(Art.lit("arena/plate_0"), size_of("plate_0"))
	s.node.position = s.box.get_center() * T
	map.add_ground(s.node)

func _new_lever(s: Dictionary) -> void:
	s.node = Art.sprite(Art.lit("run/lever_0"), Art.info().run.lever_0)
	s.node.position = s.box.get_center() * T - Vector2(0, 8)
	map.add_upper(s.node, int(s.box.position.y))
	map.shade("thing %s" % s.box, Rect2(s.box.position * T, s.box.size * T).grow(-12), 16)
	map.set_tiles(Rect2i(s.box), 9)

func _new_lava(_s: Dictionary) -> void: pass
func _new_sluice(_s: Dictionary) -> void: pass

func _new_crane(s: Dictionary) -> void:
	var a: Vector2 = s.zones[0].get_center() * T
	var b: Vector2 = s.zones[1].get_center() * T
	s.girder = Sprite2D.new()
	s.girder.texture = Art.pic("arena/girder")
	s.girder.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	s.girder.region_enabled = true
	s.girder.region_rect = Rect2(0, 0, (a.distance_to(b) + 200) * 2, 44)
	s.girder.scale = Vector2(0.5, 0.5)
	s.girder.rotation = (b - a).angle()
	s.girder.position = (a + b) / 2 - Vector2(0, 104)
	s.girder.modulate.a = 0.9
	s.ropes = Node2D.new()
	s.shade = Sprite2D.new()
	s.shade.texture = MapView.blob_picture()
	s.shade.scale = Vector2(150, 130) / s.shade.texture.get_size()
	map.floor_layer.add_child(s.shade)
	s.node = Art.sprite(Art.lit("arena/load"), size_of("load"))
	s.node.centered = false
	s.trolley = Art.sprite(Art.lit("arena/trolley"), size_of("trolley"))
	s.ropes.draw.connect(func():
		for k in [Vector2(-52, -46), Vector2(52, -46), Vector2(-52, 24), Vector2(52, 24)]: s.ropes.draw_line(s.trolley.position + Vector2(k.x * 0.4, 0), s.at + k - Vector2(0, s.high), Color("2a2d30"), 2.4))
	for n in [s.girder, s.ropes, s.trolley]: map.sky.add_child(n)
	map.sky.move_child(s.girder, 0)
	map.sky.move_child(s.ropes, 0)
	s.at = a
	s.high = 0.0
	s.up = true # is the load in the sky layer
	_load(s, false, 0)

func _load(s: Dictionary, in_air: bool, place: int) -> void:
	if s.up == in_air: return
	s.up = in_air
	if s.node.get_parent(): s.node.get_parent().remove_child(s.node)
	var box: Rect2 = s.zones[place]
	if in_air:
		map.sky.add_child(s.node)
		map.sky.move_child(s.node, 0)
		map.shade("load %d" % s.n)
	else:
		map.add_upper(s.node, int(box.end.y) - 1)
		map.shade("load %d" % s.n, Rect2(box.position * T, box.size * T).grow(-4), 48)
	for k in s.zones.size(): map.set_tiles(Rect2i(s.zones[k]), 9 if k == place and not in_air else 0)

func _new_train(s: Dictionary) -> void:
	s.window = [] # the train is only seen between the two tunnels
	s.lamps = []
	var wide := map.size().x
	for z in s.zones:
		var y: float = z.get_center().y * T
		var w := Control.new()
		w.clip_contents = true
		w.mouse_filter = Control.MOUSE_FILTER_IGNORE
		w.position = Vector2(34, y - 70)
		w.size = Vector2(wide - 68, 150)
		map.tanks.add_child(w)
		var cars := []
		for name in ["loco", "wagon_0", "wagon_1", "wagon_2", "wagon_0"]:
			var shade := Art.shadow("arena/" + name, size_of(name))
			var c := Art.sprite(Art.lit("arena/" + name), size_of(name))
			w.add_child(shade)
			cars.append([c, shade])
		for c in cars: w.add_child(c[0])
		s.window.append([w, cars])
		for side in 2:
			var name := "gate_" + "we"[side]
			var g := Art.sprite(Art.lit("arena/" + name), size_of(name))
			g.position = Vector2(26 if side == 0 else wide - 26, y)
			map.sky.add_child(g)
			map.sky.move_child(g, 0)
		for x in [2.6, map.w * 0.5, map.w - 2.6]:
			var l := Art.sprite(Art.lit("arena/signal"), size_of("signal"))
			l.position = Vector2(x * T, y - 84)
			map.add_upper(l, int(l.position.y / T))
			s.lamps.append([l.position + Vector2(0, -13), s.zones.find(z)])

func _new_gong(s: Dictionary) -> void:
	s.node = _stand("gong", s.box, 30)

func _new_beam(s: Dictionary) -> void:
	s.node = _stand("lighthouse", s.box, 110, true)

func _new_steam(s: Dictionary) -> void:
	s.node = _stand("pipe", s.box, 20)

func _new_glass(s: Dictionary) -> void:
	var there := {}
	for z in s.zones: there[Vector2i(z.position)] = true
	for at: Vector2i in there:
		var across := there.has(at + Vector2i.LEFT) or there.has(at + Vector2i.RIGHT) or (not there.has(at + Vector2i.UP) and not there.has(at + Vector2i.DOWN) and map.solid((Vector2(at) + Vector2(-0.5, 0.5)) * T))
		var name := "glass_h" if across else "glass_v"
		var n := _flat(name, Vector2.ZERO)
		n.centered = false
		n.position = Vector2(at) * T - Vector2(4, 28)
		map.add_upper(n, at.y)
		_panes[at.y * map.w + at.x] = [n, name]

# ---------- every frame ----------
func update(dt: float) -> void:
	_clock += dt
	var st := view.state
	var o := int(st[S.THINGS]) + S.A_HEAD
	for i in mini(list.size(), int(st[o - S.A_HEAD])):
		var s := list[i]
		s.o = o
		var state := int(st[o + S.X_STATE])
		if s.floods: _floods(s, state, int(st[o + S.X_POS]), dt)
		match s.kind:
			"pump": _pump(s, state, st, o, dt)
			"ledge":
				s.node.offset.x = randf_range(-3, 3) if state == S.FS_ALARM else 0.0
				s.node.visible = state < S.FS_ON
			"ice":
				s.thin.visible = state != S.FS_ON
				s.crack.visible = state == S.FS_ALARM
			"plate": if state != s.state: s.node.texture = Art.lit("arena/plate_%d" % int(state == S.FS_REST))
			"lever":
				var pos := int(st[o + S.X_POS])
				if pos != s.pos: s.node.texture = Art.lit("run/lever_%d" % pos)
				s.pos = pos
				s.node.self_modulate = Color(0.62, 0.62, 0.66) if state == S.FS_REST else Color.WHITE
			"crane": _crane(s, state, st, o)
			"train": _train(s, state, st, o)
			"gong": s.node.offset.x = sin(_clock * 34) * 5 * clampf(st[S.THINGS + 0] and (st[int(st[S.THINGS]) + 1]) / 3.0, 0, 1)
			"steam": s.node.self_modulate = Color(0.7, 0.7, 0.74) if state == S.FS_REST else Color.WHITE
		s.state = state
		o += S.PER_FEATURE
	_over.queue_redraw()

func _floods(s: Dictionary, state: int, pos: int, dt: float) -> void:
	for k in s.floods.size():
		var f: Dictionary = s.floods[k]
		var want := float(state == S.FS_ON) if s.kind == "ice" else float(k == pos)
		if f.k == want: continue
		f.k = want if f.k < 0 else move_toward(f.k, want, dt * (2.4 if want > f.k else 1.1))
		f.pic.modulate.a = f.k
		f.pic.visible = f.k > 0
		f.shine.visible = f.k > 0
		(f.shine.material as ShaderMaterial).set_shader_parameter("level", f.k)

func _pump(s: Dictionary, state: int, st: PackedFloat32Array, o: int, dt: float) -> void:
	var r := st[o + S.X_FRONT]
	s.oil.visible = r > 1
	s.oil.scale = Vector2.ONE * r / 108.0
	s.oil.modulate = Color(1, 0.7, 0.5) if st[o + S.X_BURNING] > 0 else Color.WHITE
	var want := sin(_clock * 1.7) * 0.17 if state == S.FS_READY else -0.3
	s.turn = lerpf(s.turn, want, 1 - exp(-6 * dt))
	s.beam.rotation = s.turn + (randf_range(-0.04, 0.04) if state == S.FS_ALARM else 0.0)
	s.node.self_modulate = Color(0.66, 0.62, 0.62) if state == S.FS_REST else Color.WHITE

func _crane(s: Dictionary, state: int, st: PackedFloat32Array, o: int) -> void:
	var from: Vector2 = s.zones[int(st[o + S.X_POS])].get_center() * T
	var to: Vector2 = s.zones[int(st[o + S.X_NEXT])].get_center() * T
	var k := 1 - st[o + S.X_T] / maxf(0.01, st[o + S.X_MAX])
	s.high = 0.0
	s.at = from
	if state == S.FS_ALARM: s.high = 8 * smoothstep(0.3, 1, k) + randf_range(0, 1.5)
	elif state == S.FS_ON:
		s.at = from.lerp(to, smoothstep(0.12, 0.8, k))
		s.high = 8 + 40 * smoothstep(0, 0.25, k) * (1 - smoothstep(0.78, 1, k))
	_load(s, state == S.FS_ON, int(st[o + S.X_POS]))
	var a := size_of("load")
	s.node.position = s.at - Vector2(64, 64) + Vector2(a.ox, a.oy) - Vector2(0, s.high)
	s.trolley.position = Vector2(s.at.x, s.at.y - 104)
	s.trolley.rotation = s.girder.rotation
	s.shade.visible = state == S.FS_ON
	s.shade.position = s.at + Vector2(10, 14)
	s.ropes.queue_redraw()

func _train(s: Dictionary, state: int, st: PackedFloat32Array, o: int) -> void:
	var pos := int(st[o + S.X_POS])
	for k in s.window.size():
		var w: Control = s.window[k][0]
		w.visible = state == S.FS_ON and k == pos
		if not w.visible: continue
		var way := -1.0 if pos % 2 else 1.0
		var nose := (0.0 if way > 0 else map.size().x) + way * st[o + S.X_FRONT] - w.position.x
		for c in s.window[k][1].size():
			var at := Vector2(nose - way * (94 + c * CAR), 70 + sin(_clock * 30 + c * 2) * 0.6)
			for n in 2:
				var q: Sprite2D = s.window[k][1][c][n]
				q.position = at + Vector2(9, 10) * n
				q.rotation = 0.0 if way > 0 else PI

# small rings that show how long something rests, and the lamps of the railway
func _draw_over() -> void:
	var st := view.state
	for s in list:
		if not s.has("o"): continue
		var o: int = s.o
		if s.state == S.FS_REST and s.kind in ["pump", "plate", "lever", "gong", "steam", "ledge"]:
			var at := Vector2(st[o + S.X_X], st[o + S.X_Y] - (0 if s.kind == "plate" else 30))
			var k := 1 - st[o + S.X_T] / maxf(0.01, st[o + S.X_MAX])
			_over.draw_circle(at, 13, Color(0.05, 0.05, 0.07, 0.6))
			_over.draw_arc(at, 9.5, -PI / 2, -PI / 2 + TAU * k, 20, AMBER, 4, true)
		if s.kind == "train":
			var next := int(st[o + S.X_NEXT if s.state == S.FS_READY else o + S.X_POS])
			var soon: bool = s.state != S.FS_READY
			for l in s.lamps:
				if l[1] != next: continue
				var left := fmod(_clock * 2.2, 1.0) < 0.5
				for q in [-8.4, 8.4]:
					if soon and (q < 0) != left: continue
					if not soon and st[o + S.X_T] > 9: continue
					var c := Color("ff3b26") if soon else Color("ffb52a")
					_over.draw_circle(l[0] + Vector2(q, 0), 18, Color(c, 0.22))
					_over.draw_circle(l[0] + Vector2(q, 0), 6, c)
					_over.draw_circle(l[0] + Vector2(q, 0), 3, Color(1, 0.95, 0.85))

# ---------- things that happened ----------
func event(e: PackedFloat32Array, i: int) -> void:
	var at := Vector2(e[i + 1], e[i + 2])
	var kind := int(e[i + 3])
	var near := 1 - at.distance_to(view.tank_at(view.player) if view.player >= 0 else view._at) / 900
	match int(e[i]):
		S.EV_GLASS:
			var p: Array = _panes.get(int(e[i + 4]), [])
			if not p: return
			p[0].texture = Art.pic("arena/" + p[1] + ("_broken" if kind else ""))
			map.set_tiles(Rect2i(int(e[i + 4]) % map.w, int(e[i + 4]) / map.w, 1, 1), 0)
			if kind: Sound.play("glass", at)
		S.EV_FEATURE_HIT: Sound.play("clang", at, 0.7)
		S.EV_FEATURE_ALARM:
			match kind:
				S.PUMP: Sound.play("hiss" if e[i + 5] == 0 else "smoke", at)
				S.LEDGE, S.ICE: Sound.play("creak", at)
				S.LAVA_SWITCH, S.SLUICE: Sound.play("alarm", at)
				S.CRANE: Sound.play("brakes", at, 0.7)
				S.RAIL_TRAIN: Sound.play("horn", at.lerp(view._at, 0.7))
				S.STEAM: Sound.play("hiss", at, 0.7)
		S.EV_FEATURE_GO:
			match kind:
				S.PUMP: Sound.play("explosion_big" if e[i + 4] > 0 else "splash", at)
				S.LEDGE:
					Sound.play("collapse", at)
					_snow(list[int(e[i + 6])])
				S.ICE, S.SLUICE: Sound.play("plunge", at)
				S.LAVA_SWITCH: Sound.play("sizzle", at)
				S.CRANE: Sound.play("throw", at)
				S.GONG: Sound.play("gong", at)
				S.LEVER, S.PLATE: Sound.play("lever", at)
				S.STEAM: Sound.play("smoke", at)
			if kind in [S.LAVA_SWITCH, S.SLUICE, S.ICE]: _ground_changed(list[int(e[i + 6])])
			if near > 0 and kind in [S.PUMP, S.LEDGE, S.ICE]: view.shake(0.5 * near)
		S.EV_FEATURE_END:
			if kind == S.CRANE:
				Sound.play("clang", at)
				if near > 0: view.shake(0.4 * near)
			elif kind == S.ICE: _ground_changed(list[int(e[i + 6])])
			elif kind == S.LEDGE: _no_snow(list[int(e[i + 6])])
		S.EV_FEATURE_READY: Sound.play("ready", at, 0.6)

# water, lava or dry: what splashes and what the small map shows
func _ground_changed(s: Dictionary) -> void:
	var tiles: PackedByteArray = view.core.tiles()
	for z in s.zones: for y in range(z.position.y, z.end.y): for x in range(z.position.x, z.end.x): map.set_tiles(Rect2i(x, y, 1, 1), tiles[y * map.w + x])
	view.map_changed.emit()

func _snow(s: Dictionary) -> void:
	var tiles: PackedByteArray = view.core.tiles()
	var box := Rect2i(s.zones[0])
	for y in range(box.position.y, box.end.y): for x in range(box.position.x, box.end.x):
		if tiles[y * map.w + x] != 2 or map._walls.has(Vector2i(x, y)): continue
		var name := "snow_%d" % ((x * 5 + y * 3) % 3)
		var a := size_of(name)
		var n := Art.sprite(Art.lit("arena/" + name), a)
		n.centered = false
		n.position = Vector2(x, y) * T + Vector2(a.ox, a.oy)
		map.add_upper(n, y)
		map._walls[Vector2i(x, y)] = n # a shell takes it away like a brick wall
		map.set_tiles(Rect2i(x, y, 1, 1), 9)
		s.snow.append(Vector2i(x, y))

func _no_snow(s: Dictionary) -> void:
	for at in s.snow: if map._walls.has(at): map.brick_gone(at)
	s.snow.clear()

# said once, when the player comes near for the first time
const HINTS := { pump = "Shoot the oil pump and oil runs out: tanks slide on it. Shoot again and it burns.", ledge = "Shoot the snow above the wall: it comes down and closes the road for a while.", ice = "Thin ice between the red posts: an explosion breaks it.",
	plate = "Drive over this floor plate: the lava changes sides and the crane moves its load.", lever = "Shoot the switch to move what belongs to it.", gong = "Shoot the gong: for a moment you see everybody on the small map.",
	train = "A freight train uses these tracks. Red lamps mean it is coming.", beam = "Whoever stands in the beam of the lighthouse is seen by everybody.", glass = "You can see through glass. Shells and a dash break it.", steam = "Shoot the pipe and hide in the steam." }

func near_hint(at: Vector2) -> String:
	for s in list:
		if not HINTS.has(s.kind) or s.kind in Settings.told: continue
		var c: Vector2 = (s.box if s.box.size.x > 0 else s.zones[0]).get_center() * T
		if s.kind == "train": c.x = at.x
		if at.distance_to(c) < 300: return s.kind
	return ""
