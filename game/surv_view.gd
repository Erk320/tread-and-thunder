class_name SurvView
extends Node
# What only Survival has on the battlefield: the moving parts of the landmarks, caches and power cells, the old railway, and what the run events do to the valley.
# The rules are in core/src/survival.hpp and run_events.hpp; lights, warnings, lasers, lightning and the tornado are drawn by core/src/surv_effects.hpp.
const T := 64.0
var view: BattleView
var map: MapView
var pit := PackedInt32Array() # tiles that fell in
var tunnels := PackedInt32Array()
var bridges := [] # the railway bridge
var line := PackedVector2Array() # where the running event goes
var places := {}
var _caches: Array[Dictionary] = []
var _chutes: Array[Node2D] = []
var _cells: Array[Sprite2D] = []
var _planes: Array[Dictionary] = []
var _plates: Array[Dictionary] = []
var _pools: Array[ShaderMaterial] = []
var _rotor: Sprite2D
var _rotor_shade: Sprite2D
var _gun: Sprite2D
var _gun_shade: Sprite2D
var _dish: Node2D
var _doors: Node2D
var _lever: Sprite2D
var _roofs := 0
var _falling := {} # the burning transport
var _wet: Weather
var _dust: Weather
var _clock := 0.0

func _init(v: BattleView) -> void:
	view = v
	map = v.map
	places = view.core.run_places()
	var there: PackedFloat32Array = view.core.props()
	for i in there.size() / 3: if there[i * 3 + 2] == 0: map.prop_alive(i, false) # trees that stood on the railway
	map.tiles = view.core.tiles()
	_railway()
	_landmarks()
	for i in range(0, places.pools.size(), 4): _pool(Vector2(places.pools[i], places.pools[i + 1]), Vector2(places.pools[i + 2], places.pools[i + 3]))

func on(poi: int) -> bool:
	return view.surv(S.V_POIS + poi * S.PER_POI + 1) > 0

func _pic(name: String, at: Vector2) -> Sprite2D:
	var a: Dictionary = Art.info().run[name]
	var s := Art.sprite(Art.lit("run/" + name) if ResourceLoader.exists("res://art/run/%s_n.png" % name) else load("res://art/run/%s.png" % name) as Texture2D, a)
	s.position = at
	return s

# a picture that repeats along its length
func _strip(name: String, length: float) -> Sprite2D:
	var a: Dictionary = Art.info().run[name]
	var s := _pic(name, Vector2.ZERO)
	s.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	s.region_enabled = true
	s.region_rect = Rect2(0, 0, length / a.w * a.px, float(a.h) / a.w * a.px)
	return s

# ---------- things that are always there ----------
func _railway() -> void:
	var track: Vector3 = places.track # from, to, y
	var rails := _strip("rails", track.y - track.x)
	rails.position = Vector2((track.x + track.y) / 2, track.z)
	map.add_ground(rails)
	var b: Vector2i = places.bridge
	if b.x >= 0:
		map.add_ground(_pic("rail_bridge", Vector2((b.x + b.y + 1) * T / 2, floorf(track.z / T) * T)))
		bridges.append([b.x, int(track.z / T) - 1, b.y - b.x + 1, 2])
	var row := int(track.z / T)
	map.add_upper(_pic("portal_w", Vector2(track.x - 26, track.z - 22)), row)
	map.add_upper(_pic("portal_e", Vector2(track.y + 26, track.z - 22)), row)
	var at: Array = Art.json("runs").events.train.lever
	_lever = _pic("lever_0", Vector2(at[0], at[1]) * T - Vector2(0, 8))
	map.add_upper(_lever, int(at[1]))

func _struct(kind: String) -> Vector2:
	for s in map.data.structs: if s.type == kind and s.w > 1: return Vector2(s.tx, s.ty)
	return Vector2.ZERO

func _landmarks() -> void:
	var at := (_struct("windmill") + Vector2.ONE) * T + Vector2(5, -20)
	_rotor_shade = Art.shadow("run/rotor", Art.info().run.rotor)
	_rotor_shade.position = at + Vector2(12, 15)
	_rotor = _pic("rotor", at)
	at = (_struct("battery") + Vector2.ONE) * T - Vector2(0, 16)
	_gun_shade = Art.shadow("run/howitzer", Art.info().run.howitzer)
	_gun = _pic("howitzer", at)
	_dish = Node2D.new()
	_dish.position = (_struct("mast") + Vector2.ONE) * T - Vector2(0, 24)
	_dish.draw.connect(_draw_mast)
	_doors = Node2D.new()
	_doors.position = (_struct("vault") + Vector2(1.5, 1)) * T - Vector2(0, 30)
	_doors.draw.connect(func():
		for i in 3:
			var c := Color("7ff0ff") if i < int(view.surv(S.V_CELLS)) or on(S.VAULT) else Color("5a2418")
			_doors.draw_circle(Vector2((i - 1) * 46, 0), 7.5, Color("16181a"))
			_doors.draw_circle(Vector2((i - 1) * 46, 0), 5, c)
			_doors.draw_circle(Vector2((i - 1) * 46 - 1.5, -1.5), 1.6, Color(1, 1, 1, 0.7)))
	for n in [_rotor_shade, _rotor, _gun_shade, _gun, _dish, _doors]: map.sky.add_child(n); map.sky.move_child(n, 0)
	for n in [_rotor, _gun, _dish]: map.sky.move_child(n, 5) # above their shadows

# a mast of steel bars with a dish, seen from a little to the south
func _draw_mast() -> void:
	var high := 118.0
	var px := func(k: float, s: float) -> float: return s * 24 * (1 - k) + high * k * 0.1
	var py := func(k: float, s: float) -> float: return s * 14.9 * (1 - k) - high * k
	for b in [[-1, -1, "6f756f", 2.4], [1, -1, "4d524e", 2.4], [-1, 1, "c5cbc2", 3.0], [1, 1, "8a908a", 3.0]]:
		_dish.draw_line(Vector2(px.call(0.0, b[0]), py.call(0.0, b[1])), Vector2(px.call(1.0, 0.0), py.call(1.0, 0.0)), Color(b[2]), b[3], true)
	for i in range(1, 6):
		var k := i / 6.5
		var below := (i - 1) / 6.5
		_dish.draw_polyline([Vector2(px.call(k, -1.0), py.call(k, 1.0)), Vector2(px.call(k, 1.0), py.call(k, 1.0)), Vector2(px.call(below, -1.0), py.call(below, 1.0))], Color("9ba19a"), 1.3, true)
	var top := Vector2(px.call(1.0, 0.0), py.call(1.0, 0.0))
	_dish.draw_line(top, top - Vector2(0, 16), Color("d7dbd2"), 2)
	var turn := cos(sin(_clock * (0.7 if on(S.MAST) else 0.12)) * 0.5) * 0.5 + 0.5
	var at := Vector2(px.call(0.74, 0.0), py.call(0.74, 0.0))
	_dish.draw_set_transform(at, -0.3, Vector2(17 * turn, 13))
	_dish.draw_circle(Vector2.ZERO, 1, Color("d5d8cf"))
	_dish.draw_set_transform(at + Vector2(2.5, 2), -0.3, Vector2(13 * turn, 10))
	_dish.draw_circle(Vector2.ZERO, 1, Color("8b908a"))
	_dish.draw_set_transform(Vector2.ZERO)
	_dish.draw_line(at + Vector2(1, 1), at + Vector2(12, -9), Color("eef0e8"), 1.6, true)
	var blink := (0.5 + 0.5 * sin(_clock * 4)) if on(S.MAST) else 0.0
	_dish.draw_texture_rect(Pictures.glow(), Rect2(top - Vector2(17, 33), Vector2(34, 34)), false, Color(1, 0.25, 0.18, 0.25 + blink * 0.75))

func _pool(at: Vector2, size: Vector2) -> void:
	var s := Sprite2D.new()
	s.texture = Pictures.white(16, 16)
	s.position = at
	s.scale = size * 2.3 / 16.0
	var m := Art.shader("pool")
	m.set_shader_parameter("ripples", Art.fx("caustics"))
	m.set_shader_parameter("rough", Art.fx("clouds"))
	m.set_shader_parameter("phase", at.x * 0.013)
	m.set_shader_parameter("stretch", s.scale)
	s.material = m
	s.visible = false
	s.set_meta("pool", true)
	map.add_ground(s)
	_pools.append(m)

# ---------- every frame ----------
func update(dt: float) -> void:
	_clock += dt
	var st := view.state
	_landmarks_turn(dt)
	_treasure(st)
	FrontView.fly_planes(map, _planes, st, view.at_flyers, int(view.surv(S.V_PLANES)))
	_shields(st)
	_valley()
	_weather()

func _landmarks_turn(dt: float) -> void:
	_rotor.rotation += dt * (1.32 if on(S.POWER) else 0.21) * (1 + 4 * view.surv(S.V_WIND))
	_rotor_shade.rotation = _rotor.rotation
	_gun.rotation = view.surv(S.V_GUN_AIM)
	_gun.offset.x = -view.surv(S.V_GUN_RECOIL) * 2
	_gun_shade.rotation = _gun.rotation
	_gun_shade.position = _gun.position + Vector2(9, 12)
	_dish.queue_redraw()

func _valley() -> void: # what the run events do
	_fall()
	var open := int(view.surv(S.V_ROOFS))
	if open != _roofs:
		var list: Array = Art.json("runs").events.tornado.roofs
		for i in list.size(): if open >> i & 1 and not _roofs >> i & 1: map.house(Vector2i(int(list[i][1]), int(list[i][2]))).texture = Art.lit("run/%s_open" % list[i][0])
		_roofs = open
	var flood := view.surv(S.V_FLOOD)
	for m in _pools: m.set_shader_parameter("level", flood)
	for n in map.get_children(): if n.has_meta("pool"): n.visible = flood > 0.01
	var shaking := view.surv(S.V_QUAKE)
	if shaking > 0: view._trauma = maxf(view._trauma, minf(0.75, shaking * 0.62))
	Sound.loop("wind", view.surv(S.V_WIND) * (1.0 if int(view.surv(S.V_EVENT)) != S.TORNADO else clampf(1.25 - Vector2(view.surv(S.V_TX), view.surv(S.V_TY)).distance_to(view.tank_at(view.player)) / 2200, 0.35, 1.0)))
	var train := view.surv(S.V_EVENT) == S.TRAIN and view.surv(S.V_STAGE) == S.ST_GOING and view.surv(S.V_TRAIN_END) == 0
	Sound.loop("train", clampf(1.1 - absf(view.surv(S.V_TRAIN) - 150 - view.tank_at(view.player).x) / 1700, 0.12, 1.0) if train else 0.0)

func _treasure(st: PackedFloat32Array) -> void:
	var n := int(view.surv(S.V_CACHES))
	while _caches.size() < n:
		var shade := Art.shadow("events/crate", Art.info().events.crate)
		var box := Art.sprite(Art.lit("events/crate"), Art.info().events.crate)
		map.floor_layer.add_child(shade)
		map.floor_layer.add_child(box)
		map.floor_layer.move_child(view._low, -1)
		_caches.append({ box = box, shade = shade, kind = 0 })
	var used := 0
	for i in _caches.size():
		var c := _caches[i]
		var o := view.at_caches + i * S.PER_CACHE
		var show := i < n and st[o + 4] > 0
		var fall := st[o + 5] if show else 0.0
		c.box.visible = show and fall <= 0
		c.shade.visible = c.box.visible
		if not show: continue
		var at := Vector2(st[o], st[o + 1])
		var kind := int(st[o + 2])
		if fall > 0: # still in the air
			if used == _chutes.size(): _chutes.append(FrontView.chute()); map.sky.add_child(_chutes[-1])
			var u := _chutes[used]
			used += 1
			u.visible = true
			u.position = at
			(u.get_node("Up") as Node2D).position.y = -fall * 130
			(u.get_node("Up") as Node2D).scale = Vector2.ONE * (1 + fall * 0.2)
			(u.get_node("Shade") as Node2D).position = Vector2(fall * 20, 3 + fall * 16)
			continue
		if c.kind != kind:
			c.kind = kind
			var pic := "run/prototype" if kind == S.CA_PRIZE else "events/crate"
			c.box.texture = Art.lit(pic)
			var a: Dictionary = Art.info().run.prototype if kind == S.CA_PRIZE else Art.info().events.crate
			c.box.scale = Vector2.ONE * a.w / a.px
			c.shade.texture = load("res://art/%s.png" % pic)
			c.shade.scale = c.box.scale
		c.box.position = at
		c.shade.position = at + Vector2(5, 6)
	for i in range(used, _chutes.size()): _chutes[i].visible = false
	n = int(view.surv(S.V_CELL_LIST))
	while _cells.size() < n:
		_cells.append(_pic("cell", Vector2.ZERO))
		map.air.add_child(_cells[-1])
	for i in _cells.size():
		var o := view.at_cells + i * S.PER_CELL
		_cells[i].visible = i < n and st[o + 2] == 0
		if _cells[i].visible: _cells[i].position = Vector2(st[o], st[o + 1] + sin(_clock * 2.4) * 3)

# shield plates the Stowaways have thrown
func _shields(st: PackedFloat32Array) -> void:
	var n := int(view.surv(S.V_PLATES))
	while _plates.size() < n:
		var size: Dictionary = Art.info().machines.stowaway.plate
		var p := { shade = Art.shadow("machines/stowaway/plate", size), node = Art.sprite(Art.lit("machines/stowaway/plate"), size) }
		map.air.add_child(p.shade)
		map.air.add_child(p.node)
		_plates.append(p)
	for i in _plates.size():
		var p := _plates[i]
		p.node.visible = i < n
		p.shade.visible = i < n
		if i >= n: continue
		var o := view.at_plates + i * S.PER_PLATE
		var lies := st[o + 3] > 0
		p.node.position = Vector2(st[o], st[o + 1])
		if not lies: p.node.rotation = st[o + 2] * 16
		p.shade.rotation = p.node.rotation
		p.shade.position = p.node.position + (Vector2(3, 3) if lies else Vector2(12, 14))

# ---------- the crash ----------
func _fall() -> void:
	if view.surv(S.V_FALLING) <= 0:
		if _falling.has("air"): _falling.air.queue_free(); _falling.erase("air")
		return
	var at := Vector2(view.surv(S.V_FALL_X), view.surv(S.V_FALL_Y))
	var high := view.surv(S.V_FALL_Z)
	var turn := view.surv(S.V_FALL_A)
	if not _falling.has("node"):
		_falling.shade = _pic("plane_shadow", at)
		_falling.node = _pic("plane_wreck", at)
		map.sky.add_child(_falling.shade)
		map.sky.add_child(_falling.node)
		map.sky.move_child(view._high, -1)
	var k := 1 + high / 700
	_falling.node.position = at - Vector2(0, high)
	_falling.node.rotation = turn + (sin(_clock * 3) * 0.08 if high > 0 else sin(_clock * 40) * 0.015)
	_falling.node.scale = Vector2.ONE * Art.info().run.plane_wreck.w / Art.info().run.plane_wreck.px * k
	_falling.shade.visible = high > 0
	_falling.shade.position = at + Vector2(high * 0.35, high * 0.3)
	_falling.shade.rotation = turn
	_falling.shade.scale = Vector2.ONE * 1.6
	_falling.shade.modulate.a = clampf(1 - high / 700, 0.25, 0.9)
	if high <= 0 and line.size() > 1: _plough(at)

func _plough(to: Vector2) -> void:
	if not _falling.has("furrow"):
		_falling.furrow = _strip("furrow", 10)
		map.add_ground(_falling.furrow)
	var a: Dictionary = Art.info().run.furrow
	var long := maxf(10, line[0].distance_to(to))
	_falling.furrow.region_rect = Rect2(0, 0, long / a.w * a.px, float(a.h) / a.w * a.px)
	_falling.furrow.position = (line[0] + to) / 2
	_falling.furrow.rotation = (line[1] - line[0]).angle()

func _crashed() -> void:
	var to := line[1]
	_plough(to)
	if _falling.has("node"): _falling.node.queue_free(); _falling.shade.queue_free()
	var turn := (line[1] - line[0]).angle()
	var wreck := _pic("plane_wreck", to - Vector2.from_angle(turn) * 74)
	wreck.rotation = turn
	var shade := Art.shadow("run/plane_wreck", Art.info().run.plane_wreck)
	shade.position = wreck.position + Vector2(10, 12)
	shade.rotation = turn
	map.floor_layer.add_child(shade)
	map.add_upper(wreck, int(to.y / T))
	_falling = {}

# ---------- the sinkhole ----------
func _sink() -> void:
	pit = places.pit
	tunnels = places.tunnel
	var hole := Node2D.new()
	hole.draw.connect(_draw_pit.bind(hole, line.duplicate()))
	map.add_ground(hole)
	var i := 0
	for t in places.rock:
		var at := Vector2(t % map.w + 0.5, t / map.w + 0.5) * T
		map.shade("rock %d" % t, Rect2(at - Vector2(30, 26), Vector2(60, 56)), 26, true)
		var s := _pic("boulder_%d" % (i % 3), at - Vector2(0, 10))
		s.rotation = (i * 2.1)
		map.add_upper(s, t / map.w)
		i += 1
	for t in tunnels: map.add_ground(_pic("tunnel", Vector2(t % map.w + 0.5, t / map.w + 0.5) * T))
	map.tiles = view.core.tiles()

func _draw_pit(on_: Node2D, along: PackedVector2Array) -> void:
	var dice := RandomNumberGenerator.new()
	dice.seed = 7
	# from the broken edge down into the dark
	for ring in [[46.0, "8a7550", 7.0, Vector2.ZERO], [40.0, "5a4a34", 6.0, Vector2(0, 1)], [35.0, "33291c", 6.0, Vector2(2, 5)], [28.0, "17120d", 5.0, Vector2(3, 9)], [20.0, "070606", 4.0, Vector2(4, 13)]]:
		for shape in Geometry2D.offset_polyline(along, ring[0], Geometry2D.JOIN_ROUND, Geometry2D.END_ROUND):
			var p := PackedVector2Array()
			for i in shape.size():
				var a: Vector2 = shape[i]
				var b: Vector2 = shape[(i + 1) % shape.size()]
				var steps := maxi(1, int(a.distance_to(b) / 11))
				for k in steps: p.append(a.lerp(b, k / float(steps)) + Vector2(dice.randf_range(-1, 1), dice.randf_range(-1, 1)) * ring[2] * 0.5 + ring[3])
			if Geometry2D.triangulate_polygon(p).size() > 0: on_.draw_colored_polygon(p, Color(ring[1]))
			else: on_.draw_colored_polygon(shape, Color(ring[1]))
	for i in range(1, along.size()): # splits run out into the ground
		var a := along[i - 1]
		var b := along[i]
		for k in 5:
			var from := a.lerp(b, dice.randf())
			var way := (b - a).normalized().orthogonal().rotated(dice.randf_range(-0.7, 0.7)) * (1 if k % 2 else -1)
			var p := PackedVector2Array([from + way * 38])
			for q in 4: p.append(p[-1] + way.rotated(dice.randf_range(-0.7, 0.7)) * dice.randf_range(7, 15))
			on_.draw_polyline(p, Color("1c150e"), 3)
			on_.draw_polyline(p, Color("0a0807"), 1.4)

# ---------- the train came to rest ----------
func _parked() -> void:
	var k := 0
	for c in places.cars:
		var engine: bool = c >= 1000
		var at := Vector2((c % 1000 + 1) * T, places.track.z)
		var dir := "machines/engine/" if engine else "machines/wagon/"
		var pic: String = "wreck_hull" if engine else "hull" if k % 3 == 0 else "hull_%d" % (k % 3)
		var size: Dictionary = Art.info().machines["engine" if engine else "wagon"]["wreck_hull" if engine else "hull"]
		var shade := Art.shadow(dir + pic, size)
		shade.position = at + Vector2(8, 9)
		map.floor_layer.add_child(shade)
		var s := Art.sprite(Art.lit(dir + pic), size)
		s.position = at
		map.add_upper(s, int(places.track.z / T))
		k += 1
	map.tiles = view.core.tiles()

# ---------- weather ----------
func _new_weather(kind: String, amount: Array) -> Weather:
	var theme: Dictionary = map.theme.duplicate()
	theme.ambient = kind
	var w := Weather.new(theme, amount[Settings.effects])
	view.add_weather(w)
	return w

func _weather() -> void:
	var rain := view.surv(S.V_RAIN)
	var fog := view.surv(S.V_FOG)
	var wind := view.surv(S.V_WIND)
	if rain > 0 and not _wet: _wet = _new_weather("rain", [0.5, 0.8, 1.2])
	if _wet: _wet.modulate.a = rain; _wet.visible = rain > 0
	if wind > 0 and not _dust: _dust = _new_weather("dust", [0.5, 0.8, 1.2])
	if _dust: _dust.modulate.a = wind; _dust.visible = wind > 0
	view._weather.modulate.a = 1 - maxf(rain, maxf(fog, wind)) # no fireflies in bad weather
	view.set_haze(Color(0.1, 0.14, 0.21, 0.22 * rain) if rain > fog else Color(0.17, 0.2, 0.24, 0.34 * fog) if fog > 0 else Color(0.4, 0.33, 0.2, 0.14 * wind))

# ---------- things that happened ----------
func event(e: PackedFloat32Array, i: int) -> void:
	var at := Vector2(e[i + 1], e[i + 2])
	var a := int(e[i + 3])
	var id := int(e[i + 6])
	match int(e[i]):
		S.EV_WAVE: Sound.play_here("wave")
		S.EV_WAVE_CLEAR: Sound.play_here("clear")
		S.EV_BOSS: Sound.play_here("boss"); view.shake(0.4)
		S.EV_BOSS_DOWN: Sound.play_here("explosion_big"); view.shake(0.8); Buzz.pattern([50, 40, 90])
		S.EV_METAL: Sound.play_here("coin", 0.7)
		S.EV_GEAR: Sound.play_here("pickup"); Buzz.short(15)
		S.EV_POI_FOUND: Sound.play_here("announce")
		S.EV_POI_ON: Sound.play_here("upgrade"); _doors.queue_redraw(); Buzz.short(30)
		S.EV_CELL: Sound.play_here("pickup"); _doors.queue_redraw()
		S.EV_CACHE: Sound.play("crate", at)
		S.EV_LANDED: Sound.play("crate", at, 0.8)
		S.EV_GATE: Sound.play("alarm" if e[i + 4] == 0 else "horn", at, 0.6)
		S.EV_LAUNCH: Sound.play("lob" if a == 2 else "missile", at, 0.7)
		S.EV_AIRSTRIKE: Sound.play_here("plane")
		S.EV_CHARGE: Sound.play("charge" if a == 0 else "rev" if a == 1 else "quake", at, 0.7)
		S.EV_STALL: Sound.play("clang", at)
		S.EV_SUMMON: Sound.play("siren", at, 0.6)
		S.EV_HATCH: Sound.play("creak", at, 0.6)
		S.EV_EMP: Sound.play("emp", at); view.shake(0.3)
		S.EV_BLAST: Sound.play("shieldwave" if int(e[i + 4]) in [1, 2] else "explosion", at); view.shake(0.2)
		S.EV_ARC: Sound.play("arc", at, 0.6)
		S.EV_SPARE: Sound.play_here("spare"); view.shake(0.7); Buzz.pattern([60, 40, 60])
		S.EV_FITTED: Sound.play_here("upgrade")
		S.EV_SYNERGY: Sound.play_here("capture")
		S.EV_BOUGHT: Sound.play_here("buy")
		S.EV_REFUSED: Sound.play_here("denied")
		S.EV_CRIT: Sound.play("crit", at, 0.7)
		S.EV_SENTRY: Sound.play("build", at)
		S.EV_LAMP:
			Sound.play("lever" if a == 1 else "lamp", at)
			if a == 1: _lever.texture = Art.lit("run/lever_1")
		S.EV_WALL_GONE: map.wall_gone(Vector2i(a, int(e[i + 4]))); Sound.play("crate", at, 0.8); view.map_changed.emit()
		S.EV_PROP_MOVED: map.prop_moved(id, at); Sound.play("crate", at, 0.7)
		S.EV_RUN_ALARM:
			places = view.core.run_places()
			line = places.line
			Sound.play_here("siren" if a != S.TRAIN else "horn")
			if a == S.TRAIN: _lever.texture = Art.lit("run/lever_0")
		S.EV_RUN_GO:
			places = view.core.run_places()
			match a:
				S.STORM: Sound.play_here("thunder")
				S.CRASH: Sound.play("collapse", at); view.shake(0.9)
				S.SINKHOLE: _sink(); Sound.play_here("collapse"); view.shake(1.0); Buzz.pattern([90, 50, 140]); view.map_changed.emit()
				S.TRAIN: Sound.play_here("horn")
				S.FOG: Sound.play_here("whisper")
		S.EV_RUN_END:
			if a == S.TRAIN:
				places = view.core.run_places()
				if e[i + 4] == 1: _parked(); Sound.play("brakes", at); view.map_changed.emit()
				elif e[i + 4] == 2: Sound.play_here("horn", 0.6)
		S.EV_RUN_PRIZE: Sound.play_here("capture"); Buzz.short(40)
		S.EV_ABILITY:
			var kind: String = S.ABILITIES[a]
			Sound.play({ shock = "shieldwave", salvo = "salvo", repair = "heal", overdrive = "boost", well = "well", beam = "charge", brake = "slow", ironclad = "ironclad", lance = "charge", smoke = "smoke", shieldwave = "shieldwave" }.get(kind, "boost"), at)
			if kind in ["shock", "well"]: view.shake(0.3)
			Buzz.short(25)
		S.EV_LEARNED: Sound.play_here("upgrade")
		S.EV_BOSS_ARMOR:
			if a == 0: Sound.play_here("open"); view.shake(0.6); Buzz.pattern([40, 40, 80])
			else: Sound.play_here("ironclad")
		S.EV_GAZE: Sound.play("gaze", at); view.shake(0.3)
		S.EV_MIRROR: Sound.play("build" if a else "open", at, 0.6)
		S.EV_SPLIT: Sound.play_here("mirage")
		S.EV_LOOSE: Sound.play_here("open"); view.shake(0.7)
		S.EV_BOLT:
			Sound.play("bolt", at)
			var near := 1 - at.distance_to(view.tank_at(view.player)) / 900
			if near > 0: view.shake(0.5 * near)
			if _wet: _wet.flash = maxf(_wet.flash, 0.3 + 0.3 * maxf(near, 0))
		S.EV_QUAKE: Sound.play_here("quake")
		S.EV_BURST: Sound.play("burst", at); view.shake(0.2)
		S.EV_THROW: Sound.play("throw", at)
		S.EV_PLATE: Sound.play("clang", at, 0.7)
		S.EV_ROOF: Sound.play("collapse", at)
	if int(e[i]) == S.EV_LANDED and a == 1: _after_crash()

# the prize of the crash lands the moment the plane has come to rest
func _after_crash() -> void:
	if int(view.surv(S.V_EVENT)) == S.CRASH and _falling.has("furrow") and line.size() > 1:
		_crashed()
		map.tiles = view.core.tiles()
		view.map_changed.emit()

func _exit_tree() -> void:
	for n in ["wind", "train"]: Sound.loop(n, 0)
