extends Node2D
# Starter: drive any tank on any map, lit live, moved by the C++ core.
# Touch: left half of the screen drives, right half aims. Keyboard: WASD or arrows. Tap the top bar to change map, tank or skin.
const MAPS := ["dunes", "frost", "foundry", "monsoon", "blackout", "frontline"]
const RATE := 1.0 / 60.0
var core: Object
var map: MapView
var tank: Node2D
var cam := Camera2D.new()
var sun := DirectionalLight2D.new()
var tint := CanvasModulate.new()
var lamp := PointLight2D.new()
var info := Label.new()
var tanks_data: Dictionary
var map_i := 5
var tank_i := 1
var skin_i := 0
var acc := 0.0
var aim := 0.0
var touches := {} # finger -> [start, now]
var state := PackedFloat32Array()

func _ready() -> void:
	tanks_data = Art.json("tanks")
	if not ClassDB.class_exists("BattleCore"):
		info.text = "The C++ core is not built yet. See docs/SETUP.md, step 3."
		add_child(info)
		push_error(info.text)
		return
	core = ClassDB.instantiate("BattleCore")
	sun.rotation = 0.74 # light from the upper left, same as the baked ground shadows
	sun.height = 0.55
	add_child(sun)
	add_child(tint)
	add_child(cam)
	var ui := CanvasLayer.new()
	add_child(ui)
	var bar := HBoxContainer.new()
	bar.position = Vector2(48, 12)
	ui.add_child(bar)
	for b in [["Map", func(): map_i = (map_i + 1) % MAPS.size()], ["Tank", func(): tank_i = (tank_i + 1) % 7], ["Skin", func(): skin_i = (skin_i + 1) % 6]]:
		var n := Button.new()
		n.text = b[0]
		n.custom_minimum_size = Vector2(84, 44)
		n.focus_mode = Control.FOCUS_NONE
		n.pressed.connect(func(): b[1].call(); start())
		bar.add_child(n)
	bar.add_child(info)
	info.add_theme_constant_override("outline_size", 6)
	info.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	var glow := GradientTexture2D.new()
	glow.fill = GradientTexture2D.FILL_RADIAL
	glow.fill_from = Vector2(0.5, 0.5)
	glow.fill_to = Vector2(1, 0.5)
	glow.width = 256
	glow.height = 256
	glow.gradient = Gradient.new()
	glow.gradient.set_color(0, Color.WHITE)
	glow.gradient.set_color(1, Color(1, 1, 1, 0))
	lamp.texture = glow
	lamp.color = Color(1, 0.78, 0.5)
	lamp.height = 40
	lamp.texture_scale = 2.6
	start()

func start() -> void:
	if map: map.queue_free()
	map = MapView.new()
	add_child(map)
	map.build(MAPS[map_i])
	map.load_into(core)
	var id: String = tanks_data.order[tank_i]
	var c: Dictionary = tanks_data.tanks[id]
	var spawns: Array = map.data.spawns.ffa if map.data.spawns.ffa else map.data.spawns.red
	core.add_tank(Vector2(spawns[0].x, spawns[0].y), 0.0, c.speed, c.accel, c.turn, c.radius, Art.info().tanks[id].geom.W / 2.0)
	tank = Art.tank(id, tanks_data.skins[skin_i].id, Color(tanks_data.team_colors[0]))
	map.tanks.add_child(tank)
	if lamp.get_parent(): lamp.get_parent().remove_child(lamp)
	tank.get_node("Turret").add_child(lamp)
	lamp.position = Vector2(90, 0)
	var night: bool = map.data.theme == "valley"
	tint.color = { "valley": Color(0.34, 0.38, 0.6), "snow": Color(0.47, 0.49, 0.56) }.get(map.data.theme, Color(0.62, 0.62, 0.68))
	sun.energy = 0.25 if night else 0.62
	lamp.energy = 1.5 if night else 0.0
	cam.limit_right = int(map.data.w) * 64
	cam.limit_bottom = int(map.data.h) * 64
	cam.limit_left = 0
	cam.limit_top = 0
	state = core.get_state()

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed and e.position.y > 64: touches[e.index] = [e.position, e.position]
		else: touches.erase(e.index)
	elif e is InputEventScreenDrag and touches.has(e.index): touches[e.index][1] = e.position

func read_move() -> Vector2:
	var half := get_viewport_rect().size.x / 2
	var move := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
	move += Vector2(int(Input.is_key_pressed(KEY_D)) - int(Input.is_key_pressed(KEY_A)), int(Input.is_key_pressed(KEY_S)) - int(Input.is_key_pressed(KEY_W)))
	var aiming := false
	for t in touches.values():
		var d: Vector2 = t[1] - t[0]
		if t[0].x < half: move = d / 60.0
		elif d.length() > 12: aim = d.angle(); aiming = true
	if not aiming and move.length() > 0.1: aim = move.angle()
	return move.limit_length()

func _process(dt: float) -> void:
	if not core or not map: return
	core.set_input(0, read_move(), aim)
	acc = minf(acc + dt, 0.1)
	var before := state
	while acc >= RATE: # the rules always run at 60 steps a second, whatever the screen does
		acc -= RATE
		before = core.get_state()
		core.step(RATE)
	state = core.get_state()
	var k := acc / RATE # smooth between two steps, for 90 and 120 Hz screens
	tank.position = Vector2(lerpf(before[0], state[0], k), lerpf(before[1], state[1], k)) if k < 1.0 else Vector2(state[0], state[1])
	tank.rotation = state[2]
	(tank.get_node("Turret") as Node2D).rotation = state[3] - state[2]
	Art.roll_treads(tank, tanks_data.order[tank_i], state[4], state[5])
	cam.position = tank.position
	var sz := get_viewport_rect().size
	cam.zoom = Vector2.ONE * sz.y / 620.0
	info.text = "  %s, %s, %s    %d fps" % [map.data.name, tanks_data.tanks[tanks_data.order[tank_i]].name, tanks_data.skins[skin_i].name, Engine.get_frames_per_second()]
