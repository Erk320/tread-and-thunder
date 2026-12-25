class_name Garage
extends Control
# The tank on the page where it is painted: it stands on a piece of ground, turns its turret and shows the chosen flag.
var node: Node2D
var _flag: Sprite2D
var _t := 0.0
var _id := ""

func _init() -> void:
	clip_contents = true
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(func(): if node: node.position = size / 2 + Vector2(0, 6))

func show_tank(id: String, skin: String, colour: Color, k := 3.0) -> void:
	if node: node.queue_free()
	_id = id
	node = Node2D.new()
	node.scale = Vector2.ONE * k
	node.position = size / 2 + Vector2(0, 6)
	add_child(node)
	var g := Art.about(id)
	for part in ["hull_", "turret_"]:
		var shade := Art.shadow(Art.folder(id) + part + "standard", g[part.trim_suffix("_")])
		shade.position = Vector2(3, 4)
		node.add_child(shade)
	var n := Art.tank(id, skin, colour)
	node.add_child(n)
	node.rotation = -0.35
	_flag = flag(Settings.flag, colour, g.geom)
	if _flag: n.get_node("Turret").add_child(_flag)
	set_live(n, 0.7, 0.8, 0.0)

# a flag at the back of the turret; null = none
static func flag(style: int, colour: Color, g: Dictionary) -> Sprite2D:
	if style <= 0: return null
	var s := Sprite2D.new()
	s.name = "Flag"
	s.texture = Pictures.white(34, 26)
	s.centered = false
	s.offset = Vector2(0, -0.5) * s.texture.get_size()
	s.scale = Vector2(14, 10) / s.texture.get_size()
	s.position = Vector2(-g.tr * 0.72, g.tr * 0.5)
	s.rotation = PI
	var m := Art.shader("flag")
	m.set_shader_parameter("colour", colour)
	m.set_shader_parameter("style", style)
	s.material = m
	return s

# numbers for the skins that change during a battle
static func set_live(n: Node2D, wear: float, cold: float, heat: float) -> void:
	for p in ["Hull", "Turret/Top", "Turret/Barrel"]:
		var s := n.get_node_or_null(p) as Sprite2D
		if not s or not s.material: continue
		var m := s.material as ShaderMaterial
		m.set_shader_parameter("wear", wear)
		m.set_shader_parameter("cold", cold)
		m.set_shader_parameter("heat", heat)

func _process(dt: float) -> void:
	_t += dt
	if not node or not is_instance_valid(node): return
	var tank := node.get_child(node.get_child_count() - 1)
	if tank.has_node("Turret"): tank.get_node("Turret").rotation = sin(_t * 0.6) * 0.5
	if Settings.skin == "ember": set_live(tank, 0.7, 0.8, maxf(0, sin(_t * 1.2)))
