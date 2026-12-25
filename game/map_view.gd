class_name MapView
extends Node2D
# Draws one exported map and everything on it that can change. From bottom to top:
# ground, moving water, marks, shadows, floor (mines, pads), tanks, bushes, air (shells, items), walls and buildings, trees, sky (explosions), clouds
const T := 64.0
const TRACKS := 3072
const SPOTS := 256
const DARK := Color(0.06, 0.05, 0.1)
var data: Dictionary
var theme: Dictionary
var own_tracks := 0 # the pattern of the player's treads
var floor_layer := Node2D.new()
var tanks := Node2D.new()
var air := Node2D.new()
var sky := Node2D.new()
var roofs := Node2D.new() # walls and buildings, row by row
var shadows := {} # name -> [Rect2 on the ground, height, is it round]; for things an event can remove
var tiles := PackedByteArray()
var _swaying: Array[ShaderMaterial] = [] # bushes and trees
var w := 0
var h := 0
var _covered := {}
var _walls := {} # tile -> sprite
var _props: Array = [] # same order as the list in the map file
var _prop_at: PackedVector2Array = [] # where they stand now: a tornado can move them
var _trees: Array[Sprite2D] = []
var _bushes := {}
var _structs: Array = []
var _houses := {} # top left tile -> sprite
var _shade: Node2D
var _tracks: MultiMeshInstance2D
var _spots: MultiMeshInstance2D
var _track_n := 0
var _spot_n := 0
var _pressed: Array = []
var _clock := 0.0

func build(id: String, picture_only := false) -> void:
	data = Art.json("maps/" + id)
	theme = Art.json("themes")[data.theme]
	w = int(data.w)
	h = int(data.h)
	tiles.resize(w * h)
	for y in h: for x in w: tiles[y * w + x] = (data.tiles[y] as String).unicode_at(x) - 48 # 10 = glass is written as ":"
	var art := Art.info()
	var g: Dictionary = art.ground[id]
	for y in int(g.ny): for x in int(g.nx):
		var s := Sprite2D.new()
		s.texture = load("res://art/ground/%s_%d_%d.webp" % [id, x, y])
		s.centered = false
		s.scale = Vector2.ONE / g.px_per_unit
		s.position = Vector2(x, y) * g.piece / g.px_per_unit
		add_child(s)
	if g.has("waterMask"): _fluid(id + "_water", Color(theme.waterHi), 159.0, 13.0)
	if g.has("lavaMask"): _fluid(id + "_lava", Color("ff8a2a"), 205.0, 9.0)
	var beyond := Node2D.new()
	beyond.draw.connect(_draw_beyond.bind(beyond))
	add_child(beyond)
	_spots = _marks(SPOTS)
	_tracks = _marks(TRACKS)
	_shade = Node2D.new()
	_shade.draw.connect(_draw_shade)
	add_child(_shade)
	add_child(floor_layer)
	add_child(tanks)
	# buildings are stored as solid tiles; the wall drawing skips the ones a building covers
	for st in data.structs:
		for j in int(st.h): for i in int(st.w): _covered[Vector2i(int(st.tx) + i, int(st.ty) + j)] = true
	var wind := Art.shader("sway")
	_swaying = [wind]
	wind.set_shader_parameter("amount", 0.035)
	wind.set_shader_parameter("pace", 1.5)
	var upper: Array[Node2D] = [] # drawn row by row, so nearer things overlap farther ones
	var bare: Array = art.events.bare.get(id, []) # buildings whose shadow is not in the ground
	for y in h: for x in w:
		var at := Vector2i(x, y)
		var t := tiles[y * w + x]
		if t == 6:
			var b := _plant("bush_%d" % ((x * 7 + y * 13) % 4), Vector2(x * T + 32 + (x * 31 + y * 17) % 13 - 6, y * T + 23 + (x * 13 + y * 29) % 11))
			b.scale *= (100 + ((x * 5 + y * 11) % 5) * 3) / 92.0
			b.material = wind
			add_child(b)
			_bushes[at] = b
		if (t != 1 and t != 2) or _covered.has(at): continue
		var s := Sprite2D.new()
		s.texture = load("res://art/themes/%s/%s.webp" % [data.theme, "walls" if t == 1 else "bricks"])
		s.region_enabled = true
		s.centered = false
		s.scale = Vector2(0.5, 0.5)
		s.position = Vector2(x, y) * T - Vector2(0, 24)
		s.set_meta("row", y)
		_walls[at] = s
		_join(at)
		upper.append(s)
	add_child(air)
	for st in data.structs:
		var key := "%s_%dx%d_%d" % [st.type, st.w, st.h, st.v]
		var a: Dictionary = art.structs[key]
		if a.has("same_as"): key = a.same_as; a = art.structs[key]
		var s := Art.sprite(Art.lit("structs/" + key), a)
		s.centered = false
		s.position = Vector2(st.tx, st.ty) * T + Vector2(a.ox, a.oy)
		s.set_meta("row", int(st.ty + st.h) - 1)
		upper.append(s)
		_houses[Vector2i(int(st.tx), int(st.ty))] = s
		if st.type in bare: shadows["%d %d" % [st.tx, st.ty]] = [Rect2(Vector2(st.tx, st.ty) * T, Vector2(st.w, st.h) * T), float(a.shadow), a.get("round", false)]
		if st.h * T - a.oy > 40: _structs.append([s, Rect2(st.tx * T - 6, st.ty * T + a.oy + 4, st.w * T + 12, 2 - a.oy)])
	var leaves := Art.shader("sway")
	_swaying.append(leaves)
	for p in data.props:
		var at := Vector2(p.tx + 0.5, p.ty + 0.5) * T
		_prop_at.append(at)
		if p.type == "tree":
			var v := int(p.tx * 3 + p.ty * 5)
			var s := _plant("tree_%d" % (v % 4), at - Vector2(0, 14))
			s.scale *= 1.0 + (v % 5) * 0.043
			s.material = leaves
			_props.append(s)
			_trees.append(s)
		else:
			var s := _plant(p.type, at - Vector2(0, 5))
			s.set_meta("row", int(p.ty))
			_props.append(s)
			upper.append(s)
	upper.sort_custom(func(a, b): return a.get_meta("row") < b.get_meta("row"))
	add_child(roofs)
	for n in upper: roofs.add_child(n)
	for s in _trees: add_child(s)
	add_child(sky)
	if theme.clouds > 0 and not picture_only:
		var c := _sheet("clouds")
		(c.material as ShaderMaterial).set_shader_parameter("clouds", Art.fx("clouds"))
		(c.material as ShaderMaterial).set_shader_parameter("strength", theme.clouds)

func size() -> Vector2:
	return Vector2(w, h) * T

func tile(x: int, y: int) -> int:
	return tiles[y * w + x] if x >= 0 and y >= 0 and x < w and y < h else 1

func solid(p: Vector2) -> bool:
	return tile(int(p.x / T), int(p.y / T)) in [1, 2, 9, 10]

func _plant(key: String, at: Vector2) -> Sprite2D:
	key = "%s/%s" % [data.theme, key]
	var s := Art.sprite(Art.lit("themes/" + key), Art.info().plants[key])
	s.position = at
	return s

# one quad over the whole map
func _sheet(shader: String, tex: Texture2D = null) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = tex if tex else Art.fx("clouds")
	s.centered = false
	s.scale = size() / s.texture.get_size()
	s.material = Art.shader(shader)
	(s.material as ShaderMaterial).set_shader_parameter("size", size())
	add_child(s)
	return s

func _fluid(mask: String, colour: Color, zoom: float, speed: float) -> void:
	var m := _sheet("fluid", load("res://art/ground/%s.png" % mask)).material as ShaderMaterial
	m.set_shader_parameter("ripples", Art.fx("caustics"))
	m.set_shader_parameter("colour", colour)
	m.set_shader_parameter("zoom", zoom)
	m.set_shader_parameter("speed", speed)

func _marks(count: int) -> MultiMeshInstance2D:
	var m := Art.shader("marks")
	m.set_shader_parameter("sheet", Art.fx("sheet"))
	var n := Art.quads(count, m)
	add_child(n)
	return n

# The land outside the map: more wall, darker with every row. Seen when the player is in a corner.
func _draw_beyond(on: Node2D) -> void:
	var tex: Texture2D = load("res://art/themes/%s/walls.webp" % data.theme)
	on.set_meta("tex", tex)
	for y in range(-6, h + 6): for x in range(-8, w + 8):
		var out := maxi(maxi(-x, x - w + 1), maxi(-y, y - h + 1))
		if out <= 0: continue
		var c := maxf(0.12, 0.8 - out * 0.17)
		on.draw_texture_rect_region(tex, Rect2(x * T, y * T - 24, T, 88), Rect2(15 * 128, ((y & 3) * 4 + (x & 3)) * 176, 128, 176), Color(c, c, c))

# a wall tile looks different depending on its neighbours
func _join(at: Vector2i) -> void:
	if not _walls.has(at): return
	var mask := 0
	for d in [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]:
		var c := at + Vector2i(d[0], d[1])
		if tile(c.x, c.y) in [1, 2] and not _covered.has(c): mask |= d[2]
	(_walls[at] as Sprite2D).region_rect = Rect2(mask * 128, ((at.y & 3) * 4 + (at.x & 3)) * 176, 128, 176)

# ---------- changes during a battle ----------
# puts something between the walls and buildings, at the right depth for that row
func add_upper(s: Node2D, row: int) -> void:
	s.set_meta("row", row)
	roofs.add_child(s)
	for i in roofs.get_child_count(): if roofs.get_child(i).get_meta("row") > row: roofs.move_child(s, i); return

func house(at: Vector2i) -> Sprite2D:
	return _houses.get(at)

func set_wind(gust: float) -> void:
	for m in _swaying: m.set_shader_parameter("gust", gust)

func water_at(at: Vector2) -> bool:
	return tile(int(at.x / T), int(at.y / T)) == 3

func set_tiles(box: Rect2i, kind: int) -> void:
	for y in range(box.position.y, box.end.y): for x in range(box.position.x, box.end.x): tiles[y * w + x] = kind

func shade(key: String, box := Rect2(), height := 0.0, is_round := false) -> void: # height 0 = take it away
	if height > 0: shadows[key] = [box, height, is_round]
	else: shadows.erase(key)
	_shade.queue_redraw()

# under the marks of the treads, above the water
func add_ground(s: Node2D) -> void:
	add_child(s)
	move_child(s, _spots.get_index())

func brick_gone(at: Vector2i) -> void:
	tiles[at.y * w + at.x] = 0
	if _walls.has(at): _walls[at].queue_free(); _walls.erase(at)
	for d in [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]: _join(at + d)
	_shade.queue_redraw()

func brick_hurt(at: Vector2i, left: float) -> void:
	if _walls.has(at) and left < 0.7: _crack(_walls[at], left < 0.35, Vector2(64, 64), 1.0)

func prop_hurt(i: int, left: float) -> void:
	if left > 0: _crack(_props[i], left < 0.5, Vector2(0, -8), 0.86)

func prop_alive(i: int, alive: bool) -> void:
	var s: Sprite2D = _props[i]
	s.visible = alive
	if alive and s.has_node("Crack"): s.get_node("Crack").free()
	_shade.queue_redraw()

# a crate or barrel flew somewhere else
func prop_moved(i: int, to: Vector2) -> void:
	var s: Sprite2D = _props[i]
	_prop_at[i] = to
	s.position = to - Vector2(0, 14 if s in _trees else 5)
	if s.get_parent() == roofs:
		roofs.remove_child(s)
		add_upper(s, int(to.y / T))
	prop_alive(i, true)

# a wall, fence or rock that is no longer there
func wall_gone(at: Vector2i) -> void:
	brick_gone(at)

func _crack(on: Sprite2D, deep: bool, at: Vector2, k: float) -> void:
	var c: Sprite2D = on.get_node_or_null("Crack")
	if not c:
		c = Sprite2D.new()
		c.name = "Crack"
		c.position = at
		c.scale = Vector2.ONE * k
		on.add_child(c)
	c.texture = Art.fx("crack_2" if deep else "crack_1")

func add_marks(list: PackedFloat32Array) -> void:
	for i in range(0, list.size(), 8):
		var kind := int(list[i])
		var angle := list[i + 3]
		var axis := Vector2(cos(angle), sin(angle))
		var place := Transform2D(axis * list[i + 4] * 0.5, axis.orthogonal() * -list[i + 5] * 0.5, Vector2(list[i + 1], list[i + 2]))
		var m: MultiMesh
		var n: int
		var colour: Color
		var extra := Color(kind, float(randi() % (2 if kind == 3 else 3)), _clock, 240)
		if kind == 0:
			m = _tracks.multimesh
			n = _track_n % TRACKS
			_track_n += 1
			colour = Color(1, 1, 1, 0.13) if list[i + 7] == 5 else Color(theme.track[0] / 255.0, theme.track[1] / 255.0, theme.track[2] / 255.0, theme.trackAlpha * 1.25)
			extra = Color(own_tracks * 0.1 if list[i + 6] > 0.5 else 0.0, list[i + 4], _clock, 55)
			m.visible_instance_count = mini(_track_n, TRACKS)
		else:
			m = _spots.multimesh
			n = _spot_n % SPOTS
			_spot_n += 1
			m.visible_instance_count = mini(_spot_n, SPOTS)
			match kind:
				1: colour = Color(theme.scorch[0] / 255.0, theme.scorch[1] / 255.0, theme.scorch[2] / 255.0, 0.8 if data.theme != "snow" else 0.6)
				2: colour = Color(0, 0, 0, 0.26); extra.a = 60
				3: colour = Color(theme.brickTop)
				_: colour = Color("c79b3e"); extra.a = 40
		m.set_instance_transform_2d(n, place)
		m.set_instance_color(n, colour)
		m.set_instance_custom_data(n, extra)

# time for the fading marks; trees and bushes get see-through near the player, tall buildings when a tank is behind them
func update(clock: float, player: Vector2, alive: bool, seen: PackedVector2Array) -> void:
	_clock = clock
	for n in [_tracks, _spots]: (n.material as ShaderMaterial).set_shader_parameter("now", clock)
	for s in _trees:
		var d := s.position.distance_to(player) if alive else 999.0
		var a := clampf(remap(d, 84, 120, 0.42, 1.0), 0.42, 1.0)
		if s.self_modulate.a != a: s.self_modulate.a = a
	for b in _pressed: b.self_modulate.a = 1.0
	_pressed.clear()
	if alive:
		var c := Vector2i(player / T)
		for y in range(c.y - 1, c.y + 2): for x in range(c.x - 1, c.x + 2):
			var b: Sprite2D = _bushes.get(Vector2i(x, y))
			if not b: continue
			b.self_modulate.a = 1.0 - clampf(1.0 - player.distance_to(b.position) / 90.0, 0, 1) * 0.62
			_pressed.append(b)
	for s in _structs:
		var behind := false
		for p in seen: behind = behind or (s[1] as Rect2).has_point(p)
		s[0].self_modulate.a = lerpf(s[0].self_modulate.a, 0.5 if behind else 1.0, 0.15)

# Shadows of what can disappear: bricks, trees, crates, barrels. All other shadows are painted into the ground.
func _draw_shade() -> void:
	var c := Color(theme.shadowCol[0] / 255.0, theme.shadowCol[1] / 255.0, theme.shadowCol[2] / 255.0, 0.4)
	var d := Vector2(24 * 0.72, 24 * 0.66)
	for y in h: for x in w:
		if tiles[y * w + x] != 2: continue
		var o := Vector2(x, y) * T
		var corner := o + Vector2(T, T)
		if tile(x, y + 1) != 2: _shade.draw_colored_polygon([o + Vector2(0, T), corner, corner + d, o + Vector2(0, T) + d], c)
		if tile(x + 1, y) != 2: _shade.draw_colored_polygon([o + Vector2(T, 0), corner, corner + d, o + Vector2(T, 0) + d], c)
	for k in shadows.values():
		var r: Rect2 = k[0]
		var away := Vector2(k[1] * 0.72, k[1] * 0.66)
		if not k[2]: _shade.draw_colored_polygon([r.position + Vector2(0, r.size.y), r.position + Vector2(0, r.size.y) + away, r.end + away, r.position + Vector2(r.size.x, 0) + away, r.position + Vector2(r.size.x, 0), r.end], c); continue
		var line := PackedVector2Array()
		for i in 13: line.append(r.get_center() + away + Vector2.from_angle(-PI / 4 + i * PI / 12) * r.size.x / 2)
		for i in 13: line.append(r.get_center() + Vector2.from_angle(PI * 0.75 + i * PI / 12) * r.size.x / 2)
		_shade.draw_colored_polygon(line, c)
	var blob := blob_picture()
	for i in _props.size():
		if not (_props[i] as Sprite2D).visible: continue
		var p: Dictionary = data.props[i]
		var at := _prop_at[i]
		if p.type == "tree": _shade.draw_texture_rect(blob, Rect2(at + Vector2(-41, -42), Vector2(124, 124)), false)
		elif p.type == "crate": _shade.draw_colored_polygon([at + Vector2(-22, 22), at + Vector2(-11, 32), at + Vector2(33, 32), at + Vector2(33, -12), at + Vector2(22, -22), at + Vector2(22, 22)], c)
		else: _shade.draw_texture_rect(blob, Rect2(at + Vector2(-19, -16), Vector2(56, 48)), false)

static var _blob: GradientTexture2D
static func blob_picture() -> Texture2D:
	if not _blob:
		_blob = GradientTexture2D.new()
		_blob.fill = GradientTexture2D.FILL_RADIAL
		_blob.fill_from = Vector2(0.5, 0.5)
		_blob.fill_to = Vector2(1, 0.5)
		_blob.gradient = Gradient.new()
		_blob.gradient.offsets = PackedFloat32Array([0.2, 0.62, 1.0])
		_blob.gradient.colors = PackedColorArray([Color(0.03, 0.02, 0.09, 0.5), Color(0.03, 0.02, 0.09, 0.34), Color(0.03, 0.02, 0.09, 0)])
	return _blob
