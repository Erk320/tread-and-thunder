class_name Art
# Turns the exported pictures into Godot sprites. All sizes come from data/art.json, in world units (64 = 1 tile).
static var _info := {}
static var _lit := {}
static var _shader := preload("res://recolour.gdshader")

static func json(path: String) -> Variant:
	return JSON.parse_string(FileAccess.get_file_as_string("res://data/%s.json" % path))

static func info() -> Dictionary:
	if _info.is_empty(): _info = json("art")
	return _info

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
	m.shader = _shader
	m.set_shader_parameter("mask", load("res://art/%s.png" % mask))
	# the web version greys team colours slightly so tanks sit in the scene
	m.set_shader_parameter("team", colour.lerp(Color("6f6a5a"), 0.13))
	return m

# Hull, treads, barrel and turret. The turret is the child called "Turret"; treads are "TreadL" and "TreadR".
static func tank(id: String, skin: String, colour: Color) -> Node2D:
	var m: Dictionary = info().tanks[id]
	var g: Dictionary = m.geom
	var dir := "tanks/%s/" % id
	var root := Node2D.new()
	for side in [-1, 1]:
		var t := sprite(lit(dir + "tread_0"), m.tread)
		t.name = "TreadL" if side < 0 else "TreadR"
		t.position.y = side * (g.W - g.tw) / 2.0
		root.add_child(t)
	var hull := sprite(lit(dir + "hull_" + skin, dir + "hull"), m.hull)
	hull.material = team_material(dir + "hull_%s_mask" % skin, colour)
	root.add_child(hull)
	var turret := Node2D.new()
	turret.name = "Turret"
	root.add_child(turret)
	var barrel := sprite(lit(dir + "barrel"), m.barrel)
	barrel.position.x = m.barrel_x
	barrel.material = team_material(dir + "barrel_mask", colour)
	turret.add_child(barrel)
	var top := sprite(lit(dir + "turret_" + skin, dir + "turret"), m.turret)
	top.material = team_material(dir + "turret_%s_mask" % skin, colour)
	turret.add_child(top)
	return root

static func roll_treads(tank_node: Node2D, id: String, left: float, right: float) -> void:
	for p in [["TreadL", left], ["TreadR", right]]:
		(tank_node.get_node(p[0]) as Sprite2D).texture = lit("tanks/%s/tread_%d" % [id, posmod(int(floor(p[1] / 1.05)), 4)])
