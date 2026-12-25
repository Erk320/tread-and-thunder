class_name Art
# Turns the exported pictures into Godot sprites. All sizes come from data/art.json, in world units (64 = 1 tile).
static var _json := {}
static var _lit := {}
static var _pics := {} # drawing commands do not keep a picture alive, so we do
static var _square: ArrayMesh
static var _shadow: ShaderMaterial
static var _recolour := preload("res://shaders/recolour.gdshader")

static func json(path: String) -> Variant:
	if not _json.has(path): _json[path] = JSON.parse_string(text(path))
	return _json[path]

static func text(path: String) -> String:
	return FileAccess.get_file_as_string("res://data/%s.json" % path)

static func info() -> Dictionary:
	return json("art")

static func fx(name: String) -> Texture2D:
	return pic("fx/" + name)

static func icon(name: String) -> Texture2D:
	return pic("icons/" + name)

static func pic(path: String) -> Texture2D:
	if not _pics.has(path): _pics[path] = load("res://art/%s.png" % path) if ResourceLoader.exists("res://art/%s.png" % path) else load("res://art/%s.svg" % path)
	return _pics[path]

# picture + normal map in one texture, so every light in the scene shapes it
static func lit(path: String, normal := "") -> CanvasTexture:
	var key := path + normal
	if not _lit.has(key):
		var t := CanvasTexture.new()
		t.diffuse_texture = load("res://art/%s.png" % path)
		t.normal_texture = load("res://art/%s_n.png" % (normal if normal else path))
		t.specular_color = Color(0.45, 0.45, 0.45)
		t.specular_shininess = 0.35
		_lit[key] = t
	return _lit[key]

static func sprite(tex: Texture2D, size: Dictionary) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = tex
	s.scale = Vector2.ONE * (float(size.w) / float(size.px))
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	return s

static func team_material(mask: String, colour: Color) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = _recolour
	m.set_shader_parameter("mask", pic(mask))
	# the web version greys team colours slightly so tanks sit in the scene
	m.set_shader_parameter("team", colour.lerp(Color("6f6a5a"), 0.13))
	return m

static func shader(name: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/%s.gdshader" % name)
	return m

# the outline of a picture as a soft shadow. path is without res://art/ and .png
static func shadow(path: String, size: Dictionary) -> Sprite2D:
	if not _shadow: _shadow = shader("shadow")
	var s := sprite(load("res://art/%s.png" % path), size)
	s.material = _shadow
	return s

# Many quads in one draw call; core/src/effects.hpp fills them. The quad goes from -1 to 1.
static func quads(count: int, mat: Material) -> MultiMeshInstance2D:
	if not _square:
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = PackedVector2Array([Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)])
		a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)])
		a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
		_square = ArrayMesh.new()
		_square.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_FLAG_USE_2D_VERTICES)
	var m := MultiMesh.new()
	m.transform_format = MultiMesh.TRANSFORM_2D
	m.use_colors = true
	m.use_custom_data = true
	m.mesh = _square
	m.instance_count = count
	m.visible_instance_count = 0
	m.custom_aabb = AABB(Vector3(-1e5, -1e5, -1), Vector3(2e5, 2e5, 2)) # no need to measure hundreds of quads every frame
	var n := MultiMeshInstance2D.new()
	n.multimesh = m
	n.material = mat
	return n

# a tank, or a gun turret: sizes, and where its pictures are
static func about(id: String) -> Dictionary:
	return info().tanks[id] if info().tanks.has(id) else info().machines[id]

static func folder(id: String) -> String:
	return ("tanks/%s/" if info().tanks.has(id) else "machines/%s/") % id

# A machine has only one look, and not every machine has treads, a barrel or a turret.
static func _machine(m: Dictionary, dir: String, colour: Color) -> Node2D:
	var root := Node2D.new()
	var turret := Node2D.new()
	if m.has("tread"): for side in [-1, 1]:
		var t := sprite(lit(dir + "tread_0"), m.tread)
		t.name = "TreadL" if side < 0 else "TreadR"
		t.position.y = side * (m.geom.W - m.geom.tw) / 2.0
		root.add_child(t)
	for part in ["hull", "barrel", "turret"]:
		if not m.has(part): continue
		var s := sprite(lit(dir + part), m[part])
		if m.get("recolour", false): s.material = team_material(dir + part + "_mask", colour)
		s.name = { hull = "Hull", barrel = "Barrel", turret = "Top" }[part]
		if part == "hull": root.add_child(s)
		else: turret.add_child(s)
		if part == "barrel": s.position.x = m.barrel_x
	turret.name = "Turret"
	root.add_child(turret)
	return root

# Hull, treads, barrel and turret. The turret is the child called "Turret"; treads are "TreadL" and "TreadR".
static func tank(id: String, skin: String, colour: Color) -> Node2D:
	var m := about(id)
	var g: Dictionary = m.geom
	var dir := folder(id)
	if not info().tanks.has(id): return _machine(m, dir, colour)
	var root := Node2D.new()
	for side in [-1, 1]:
		var t := sprite(lit(dir + "tread_0"), m.tread)
		t.name = "TreadL" if side < 0 else "TreadR"
		t.position.y = side * (g.W - g.tw) / 2.0
		root.add_child(t)
	var hull := sprite(lit(dir + "hull_" + skin, dir + "hull"), m.hull)
	hull.name = "Hull"
	hull.material = team_material(dir + "hull_%s_mask" % skin, colour)
	root.add_child(hull)
	var turret := Node2D.new()
	turret.name = "Turret"
	root.add_child(turret)
	var barrel := sprite(lit(dir + "barrel"), m.barrel)
	barrel.name = "Barrel"
	barrel.position.x = m.barrel_x
	barrel.material = team_material(dir + "barrel_mask", colour)
	turret.add_child(barrel)
	var top := sprite(lit(dir + "turret_" + skin, dir + "turret"), m.turret)
	top.name = "Top"
	top.material = team_material(dir + "turret_%s_mask" % skin, colour)
	turret.add_child(top)
	return root
