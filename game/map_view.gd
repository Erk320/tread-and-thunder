class_name MapView
extends Node2D
# Draws one exported map: ground, bushes, walls, buildings, props. Tanks go into the "Tanks" node, between ground and walls.
const T := 64.0
var data: Dictionary
var tanks: Node2D

func build(id: String) -> void:
	data = Art.json("maps/" + id)
	var art := Art.info()
	var theme: String = data.theme
	var g: Dictionary = art.ground[id]
	for y in int(g.ny): for x in int(g.nx):
		var s := Sprite2D.new()
		s.texture = load("res://art/ground/%s_%d_%d.webp" % [id, x, y])
		s.centered = false
		s.scale = Vector2.ONE / g.px_per_unit
		s.position = Vector2(x, y) * g.piece / g.px_per_unit
		add_child(s)
	tanks = Node2D.new()
	tanks.name = "Tanks"
	add_child(tanks)
	# buildings are stored as solid tiles; the wall drawing skips the ones a building covers
	var covered := {}
	for st in data.structs:
		for j in int(st.h): for i in int(st.w): covered[Vector2i(int(st.tx) + i, int(st.ty) + j)] = true
	var upper: Array[Node2D] = [] # drawn row by row, so nearer things overlap farther ones
	var walls := { 1: load("res://art/themes/%s/walls.webp" % theme), 2: load("res://art/themes/%s/bricks.webp" % theme) }
	for y in int(data.h): for x in int(data.w):
		var t := tile(x, y)
		if t == 6:
			var b := plant("%s/bush_%d" % [theme, (x * 7 + y * 13) % 4], Vector2(x + 0.5, y + 0.5) * T)
			add_child(b)
		if (t != 1 and t != 2) or covered.has(Vector2i(x, y)): continue
		var mask := 0
		for d in [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]:
			var c := Vector2i(x + d[0], y + d[1])
			if tile(c.x, c.y) in [1, 2] and not covered.has(c): mask |= d[2]
		var w := Sprite2D.new()
		w.texture = walls[t]
		w.region_enabled = true
		w.region_rect = Rect2(mask * 128, ((y & 3) * 4 + (x & 3)) * 176, 128, 176)
		w.centered = false
		w.scale = Vector2(0.5, 0.5)
		w.position = Vector2(x, y) * T - Vector2(0, 24)
		w.set_meta("row", y)
		upper.append(w)
	for st in data.structs:
		var key := "%s_%dx%d_%d" % [st.type, st.w, st.h, st.v]
		var a: Dictionary = art.structs[key]
		if a.has("same_as"): key = a.same_as; a = art.structs[key]
		var s := Art.sprite(Art.lit("structs/" + key), a)
		s.centered = false
		s.position = Vector2(st.tx, st.ty) * T + Vector2(a.ox, a.oy)
		s.set_meta("row", st.ty + st.h - 1)
		upper.append(s)
	for p in data.props:
		if p.type == "tree": continue
		var s := plant("%s/%s" % [theme, p.type], Vector2(p.tx + 0.5, p.ty + 0.5) * T - Vector2(0, 5))
		s.set_meta("row", p.ty)
		upper.append(s)
	upper.sort_custom(func(a, b): return a.get_meta("row") < b.get_meta("row"))
	for n in upper: add_child(n)
	for p in data.props:
		if p.type == "tree": add_child(plant("%s/tree_%d" % [theme, int(p.tx * 3 + p.ty * 5) % 4], Vector2(p.tx + 0.5, p.ty + 0.5) * T - Vector2(0, 14)))

func tile(x: int, y: int) -> int:
	if x < 0 or y < 0 or x >= int(data.w) or y >= int(data.h): return 1
	return int((data.tiles[y] as String)[x])

func plant(key: String, at: Vector2) -> Sprite2D:
	var s := Art.sprite(Art.lit("themes/" + key), Art.info().plants[key])
	s.position = at
	return s

# hands the same map to the C++ core
func load_into(core: Object) -> void:
	var tiles := PackedByteArray()
	for y in int(data.h): for x in int(data.w): tiles.append(tile(x, y))
	core.load_map(int(data.w), int(data.h), tiles)
	for p in data.props: core.add_prop(int(p.tx), int(p.ty), ["tree", "crate", "barrel"].find(p.type))
	for l in data.teleporters: core.set_teleporter(int(l[0]), int(l[1]))
	for b in data.boosts: core.set_boost(int(b[0]), b[1])
