class_name BattleView
extends Node2D
# One battle on screen. The C++ core decides everything; this file turns its list of numbers into pictures, light, sound and shaking.
signal happened(events: PackedFloat32Array)
signal loud(at: Vector2, how: float) # something that makes the fight hotter
signal map_changed # a wall, wreck or bridge appeared or went away
const ROOM := [384, 512, 1536, 384] # how many quads fit: ground, air, sky, lights
const PER_LAMP := 5 # x, y, light, light of a building, is it off
const ROOM_SURVIVAL := [768, 768, 1536, 512]
var core: Object
var map: MapView
var cam := Camera2D.new()
var state := PackedFloat32Array()
var roster := PackedInt32Array()
var names: PackedStringArray = []
var colours: Array[Color] = []
var settings := {}
var player := -1
var zoom := 1.0
var hud_time := 0.0 # keeps running while the battle is in slow motion
var extra: FrontView # only in Frontline
var run: SurvView # only in Survival and in the campaign
var mission := {} # what missions.json says about the mission that is played
var things: ArenaView # what can be used on this map
# where Frontline's lists start in the state
var at_zones := 0
var at_strikes := 0
var at_drops := 0
var at_planes := 0
var at_sites := 0
var at_smokes := 0
var at_intel := 0
# and Survival's
var at_run := 0
var at_slots := 0
var at_caches := 0
var at_cells := 0
var at_warnings := 0
var at_flyers := 0
var at_plates := 0
var _room := ROOM
var _lamp_pics: Array[Sprite2D] = []
var _dark_lamps := -1
var _tanks: Array[Dictionary] = []
var _wrecks: Array[Dictionary] = []
var _turrets: Array[Dictionary] = []
var _items := {}
var _scraps := {}
var _mines: Array[Sprite2D] = []
var _low: MultiMeshInstance2D
var _mid: MultiMeshInstance2D
var _high: MultiMeshInstance2D
var _aim := Line2D.new()
var _flash_lights: Array[PointLight2D] = []
var _headlight: PointLight2D
var _live := false # the player wears a skin that changes during the battle
var _heat := 0.0 # of the gun
var _out := 0.0 # seconds since the tank was new
var _sun := DirectionalLight2D.new()
var _tint := CanvasModulate.new()
var _screen := ColorRect.new()
var wind := 0.0 # now, 0 to about 1.5
var gusty := 1.6
var _wind_t := randf() * 50
var _wind_tell := 0.0
var _drift := randf() * 3000
var _screen_layer := CanvasLayer.new()
var _dark: SubViewport
var _dark_quads: MultiMeshInstance2D
var _weather: Weather
var _weathers: Array[Weather] = [] # the usual one, and the rain front of Frontline
var _trauma := 0.0
var _shake_t := 0.0
var _at := Vector2.ZERO
var watch := Vector2.INF # a place to look at instead of a tank (tests)
var _look := 0.0

func _init() -> void:
	core = ClassDB.instantiate("BattleCore") if ClassDB.class_exists("BattleCore") else null
	if core:
		var problem: String = core.load_data(Art.text("tanks"), Art.text("items"), Art.text("bots"), Art.text("art"), Art.text("themes"), Art.text("frontline"), Art.text("events"), Art.text("survival"), Art.text("runs"), Art.text("arena"), Art.text("missions"))
		if problem: push_error("Battle data: " + problem)

func _ready() -> void:
	_sun.rotation = 0.74 # light from the upper left, same as the baked ground shadows
	_sun.height = 0.55
	_sun.energy = 0.62
	add_child(_sun)
	add_child(_tint)
	cam.ignore_rotation = true
	add_child(cam)
	for i in 5: _flash_lights.append(_lamp(256))
	_headlight = _lamp(256)
	_headlight.texture = _cone()
	_headlight.offset = Vector2(128, 0)
	_headlight.texture_scale = 2.0
	_headlight.color = Color(1, 0.93, 0.8)
	_headlight.energy = 0.55
	_screen_layer.layer = 1
	add_child(_screen_layer)
	_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_screen.material = Art.shader("screen")
	(_screen.material as ShaderMaterial).set_shader_parameter("banks", Art.fx("clouds"))
	_screen_layer.add_child(_screen)

func _lamp(px: int) -> PointLight2D:
	var l := PointLight2D.new()
	l.texture = Pictures.round_light(px)
	l.height = 45
	l.enabled = false
	add_child(l)
	return l

static func _cone() -> Texture2D:
	return Pictures.cone()

# settings: map, mode, bots, difficulty, tank, skin, color, score_limit, time_limit, attract, seed; for Frontline also size, kills_rule, tickets, events; for Survival armory, deck, event, event_wave
func start(s: Dictionary) -> String:
	settings = s.duplicate()
	if extra: extra.free()
	if run: run.free()
	if things: things.free()
	if map: map.free()
	for list in [_tanks, _wrecks, _turrets, _mines]: list.clear()
	_items.clear()
	_scraps.clear()
	map = MapView.new()
	add_child(map)
	move_child(map, 0)
	map.build(s.map)
	mission = Campaign.mission(s.get("mission", ""))
	settings.night = map.theme.night if not mission else mission.night > 0
	if not settings.has("seed"): settings.seed = randi()
	var td: Dictionary = Art.json("tanks")
	var c := settings.duplicate() # the core wants numbers
	c.mode = ["ffa", "tdm", "front", "surv"].find(s.mode)
	c.difficulty = Menu.LEVELS.find(s.difficulty)
	c.tank = td.order.find(s.tank)
	for i in td.skins.size(): if td.skins[i].id == s.skin: c.skin = i
	var problem: String = core.start(c, Art.text("maps/" + s.map))
	if problem:
		push_error("Battle: " + problem)
		return problem
	core.set_quality([0.45, 0.75, 1.0][Settings.effects])
	core.set_boom(0 if s.get("attract", false) else Settings.boom)
	map.own_tracks = Settings.tracks
	_heat = 0.0
	_out = 0.0
	_live = false
	var dark: bool = settings.night
	_tint.color = { "snow": Color(0.47, 0.49, 0.56), "yard": Color(0.68, 0.6, 0.6) }.get(map.data.theme, Color(0.62, 0.62, 0.68))
	var fx := Art.shader("fx")
	fx.set_shader_parameter("sheet", Art.fx("sheet"))
	_room = ROOM_SURVIVAL if s.mode == "surv" else ROOM
	_low = Art.quads(_room[0], fx)
	map.floor_layer.add_child(_low)
	_mid = Art.quads(_room[1], fx)
	map.air.add_child(_mid)
	_high = Art.quads(_room[2], fx)
	map.sky.add_child(_high)
	for at in map.data.item_spots:
		var pad := Sprite2D.new()
		pad.texture = Pictures.pad()
		pad.position = Vector2(at.x, at.y)
		pad.scale = Vector2.ONE * 0.5
		map.floor_layer.add_child(pad)
	map.floor_layer.move_child(_low, -1)
	var lamps: PackedFloat32Array = core.lamps()
	_lamp_pics.clear()
	_dark_lamps = -1
	for i in range(0, lamps.size(), PER_LAMP):
		var l := Sprite2D.new()
		l.texture = Pictures.lamp()
		l.scale = Vector2.ONE * 0.5
		l.position = Vector2(lamps[i], lamps[i + 1])
		l.visible = lamps[i + 3] == 0
		l.modulate = Color(0.42, 0.44, 0.5) if lamps[i + 4] > 0 else Color.WHITE
		_lamp_pics.append(l)
		map.sky.add_child(l)
		map.sky.move_child(l, 0)
	_aim = Line2D.new()
	_aim.width = 1.8
	_aim.texture = Pictures.dashes()
	_aim.texture_mode = Line2D.LINE_TEXTURE_TILE
	_aim.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	_aim.points = [Vector2.ZERO, Vector2.ZERO]
	map.sky.add_child(_aim)
	_setup_night(dark)
	for q in _weathers: q.free()
	_weathers.clear()
	_weather = Weather.new(map.theme, [0.4, 0.7, 1.0][Settings.effects])
	add_weather(_weather)
	set_haze(Color(0, 0, 0, 0))
	roster = core.roster()
	player = -1
	names.clear()
	colours.clear()
	var bot_names: Array = Art.json("bots").names
	for i in roster.size() / S.PER_ROSTER:
		var r := roster.slice(i * S.PER_ROSTER, (i + 1) * S.PER_ROSTER)
		var team := r[S.R_TEAM]
		if r[S.R_PLAYER]: player = i
		names.append(tr("You") if r[S.R_PLAYER] else tr("Gun turret") if r[S.R_NAME] == -3 else "" if s.mode == "surv" else tr("Artillery") if r[S.R_NAME] == -2 else str(bot_names[r[S.R_NAME]]))
		colours.append(Color(td.team_colors[team] if team >= 0 else td.ffa_colors[r[S.R_COLOUR]]))
		_tanks.append({ id = "" }) # the pictures come with the first frame
	if s.mode == "front": # tanks change their type during the match, so have all pictures ready
		for id in td.order: for skin in ["standard", s.skin]: Art.tank(id, skin, Color.WHITE).free()
		Art.tank("turret", "", Color.WHITE).free()
	_trauma = 0
	state = core.frame(0.0, Vector2.ZERO, 0.0, 0, Rect2(), 0.0)
	_find_lists()
	for i in _tanks.size(): if state[S.HEAD + i * S.PER_TANK + S.ALIVE] > 0: _dress(i)
	if s.mode == "front":
		extra = FrontView.new(self)
		add_child(extra)
	if s.mode == "surv":
		for id in S.MACHINES: Art.tank(id, "", Color.WHITE).free()
		run = MissionView.new(self) if mission else SurvView.new(self)
		add_child(run)
	if state[S.THINGS] > 0:
		things = ArenaView.new(self)
		add_child(things)
	var who := maxi(player, 0)
	_at = Vector2(state[S.HEAD + who * S.PER_TANK], state[S.HEAD + who * S.PER_TANK + 1])
	_move_camera(0)
	return ""

func _setup_night(dark: bool) -> void:
	if _dark: _dark.free(); _dark = null
	var m := _screen.material as ShaderMaterial
	var tone := { "desert": Color(1, 0.77, 0.43, 0.09), "snow": Color(0.59, 0.77, 1, 0.07), "yard": Color(1, 0.55, 0.3, 0.13), "garden": Color(1, 0.96, 0.8, 0.05) }
	m.set_shader_parameter("sun", tone.get(map.data.theme, Color(0, 0, 0, 0)))
	m.set_shader_parameter("night", Color(0.024, 0.04, 0.1, map.theme.get("darkness", 0.68) if dark else 0.0))
	_headlight.enabled = dark
	_headlight.color = Progress.LAMPS[Settings.lamp]
	if not dark: return
	_dark = SubViewport.new()
	_dark.disable_3d = true
	_dark.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_dark.render_target_clear_mode = SubViewport.CLEAR_MODE_ALWAYS
	add_child(_dark)
	var white := ColorRect.new()
	white.color = Color.WHITE
	white.size = Vector2(4096, 4096)
	var back := CanvasLayer.new()
	back.layer = -1
	back.add_child(white)
	_dark.add_child(back)
	_dark_quads = Art.quads(_room[3], Art.shader("light_map"))
	_dark.add_child(_dark_quads)
	m.set_shader_parameter("dark_map", _dark.get_texture())

func front(k: int) -> float:
	return state[int(state[S.FRONT]) + k]

func surv(k: int) -> float:
	return state[at_run + k]

func _find_lists() -> void:
	at_run = int(state[S.SURV])
	if at_run > 0:
		at_slots = at_run + S.V_LISTS
		at_caches = at_slots + int(surv(S.V_SLOTS)) * S.PER_SLOT
		at_cells = at_caches + int(surv(S.V_CACHES)) * S.PER_CACHE
		at_warnings = at_cells + int(surv(S.V_CELL_LIST)) * S.PER_CELL
		at_flyers = at_warnings + int(surv(S.V_WARNINGS)) * S.PER_WARNING
		at_plates = at_flyers + int(surv(S.V_PLANES)) * S.PER_PLANE
	var at := int(state[S.FRONT])
	if at == 0: return
	at_zones = at + S.F_HEAD
	at_strikes = at_zones + int(state[at + S.F_ZONES]) * S.PER_ZONE
	at_drops = at_strikes + int(state[at + S.F_STRIKES]) * S.PER_STRIKE
	at_planes = at_drops + int(state[at + S.F_DROPS]) * S.PER_DROP
	at_sites = at_planes + int(state[at + S.F_PLANES]) * S.PER_PLANE
	at_smokes = at_sites + int(state[at + S.F_SITES]) * S.PER_SITE
	at_intel = at_smokes + int(state[at + S.F_SMOKES]) * S.PER_SMOKE

func add_weather(w: Weather) -> void:
	_weathers.append(w)
	_screen_layer.add_child(w)
	_screen_layer.move_child(w, 0)

# The wind comes in gusts. Trees, leaves, dust, snow, mist and the sound all follow this one number.
func _blow(dt: float) -> void:
	_wind_t += dt
	var base: float = map.theme.get("wind", 0.0)
	var storm := 0.0
	if run: storm = maxf(surv(S.V_WIND), surv(S.V_RAIN) * 0.6)
	for w in _weathers: if w != _weather and w._kind == "rain": storm = maxf(storm, w.modulate.a * 0.6)
	var gust := 0.5 + 0.5 * sin(_wind_t * 0.31) * sin(_wind_t * 0.117 + 1.3)
	wind = base * (0.45 + 0.9 * gust * gust * gusty) + storm
	_drift += dt * (14 + 130 * wind)
	for w in _weathers: w.wind = wind
	_wind_tell -= dt
	if _wind_tell <= 0:
		_wind_tell = 0.1
		map.set_wind(wind)
		core.set_wind(wind)
	var m := _screen.material as ShaderMaterial
	var mist: Array = map.theme.get("mist", ["#ffffff", 0.0])
	var c := Color(mist[0])
	c.a = mist[1] * [0.0, 0.8, 1.0][Settings.effects] * (0.75 + 0.5 * gust)
	if run and surv(S.V_FOG) > 0: c = c.lerp(Color(0.62, 0.68, 0.74, 0.5), surv(S.V_FOG))
	m.set_shader_parameter("mist", c)
	var span := get_viewport_rect().size / zoom
	m.set_shader_parameter("span", span)
	m.set_shader_parameter("corner_at", cam.get_screen_center_position() - span / 2)
	m.set_shader_parameter("drift", _drift)

func set_haze(c: Color) -> void:
	(_screen.material as ShaderMaterial).set_shader_parameter("haze", c)

func kind_of(i: int) -> String: # scout, striker ... turret, or a machine
	var k := int(state[S.HEAD + i * S.PER_TANK + S.CLASS])
	if k >= S.MACHINE_CLASS: return S.MACHINES[k - S.MACHINE_CLASS]
	var order: Array = Art.json("tanks").order
	return order[k] if k < order.size() else "turret"

# the numbers of a tank or machine
static func about(id: String) -> Dictionary:
	for list in [Art.json("tanks").tanks, Art.json("survival").machines, Art.json("runs").machines]: if list.has(id): return list[id]
	return {}

func radius(i: int) -> float:
	return about(kind_of(i)).radius

# gives tank i the pictures of the type it is now
func _dress(i: int) -> void:
	var id := kind_of(i)
	if _tanks[i].id == id: return
	if _tanks[i].id: for part in ["node", "shade", "ghost"]: _tanks[i][part].queue_free()
	_tanks[i] = _make_tank(id, Art.json("tanks").skins[maxi(0, roster[i * S.PER_ROSTER + S.R_SKIN])].id, colours[i])
	if i == player:
		_live = Art.skin(settings.skin).has("live") and Art.info().tanks.has(id)
		var f := Garage.flag(Settings.flag, colours[i], Art.about(id).geom) if Art.info().tanks.has(id) else null
		if f: _tanks[i].turret.add_child(f)
	if run and i != player: names[i] = tr(about(id).name)
	if id == "wagon" and i % 3: (_tanks[i].hull as Sprite2D).texture = Art.lit("machines/wagon/hull_%d" % (i % 3))

func _make_tank(id: String, skin: String, colour: Color) -> Dictionary:
	var g := Art.about(id)
	var real: bool = Art.info().tanks.has(id) # a gun turret has only one look and no treads
	var hull_pic := Art.folder(id) + ("hull_" + Art.base_of(skin) if real else "hull")
	var shade := Art.shadow(hull_pic, g.hull)
	var high := id in ["kite", "drone"]
	map.tanks.add_child(shade)
	map.tanks.move_child(shade, 0)
	var n := Art.tank(id, skin, colour)
	if high: map.sky.add_child(n); map.sky.move_child(n, _lamp_pics.size()) # these fly over the walls
	else: map.tanks.add_child(n)
	var top_shade := Node2D.new()
	if g.has("turret"): top_shade = Art.shadow(Art.folder(id) + ("turret_" + Art.base_of(skin) if real else "turret"), g.turret)
	n.add_child(top_shade)
	n.move_child(top_shade, n.get_node("Turret").get_index())
	var shield := Sprite2D.new()
	shield.texture = Art.fx("shield")
	shield.visible = false
	n.add_child(shield)
	# A see-through copy above the walls: a tank behind a wall stays visible. Where nothing hides it, the copy changes nothing.
	var ghost := Art.tank(id, skin, colour)
	ghost.modulate.a = 0.45
	for part in ["TreadL", "TreadR"]: if ghost.has_node(part): ghost.get_node(part).free()
	map.sky.add_child(ghost)
	map.sky.move_child(ghost, 0)
	var r: float = about(id).radius
	shield.scale = Vector2.ONE * r * 3.7 / 160.0
	var turret: Node2D = n.get_node("Turret")
	var plate: Sprite2D = null
	if g.has("plate"): # the Stowaway holds it in front of itself
		plate = Art.sprite(Art.lit(Art.folder(id) + "plate"), g.plate)
		plate.position.x = r + 5
		turret.add_child(plate)
	return { node = n, shade = shade, top_shade = top_shade, shield = shield, ghost = ghost, turret = turret, top = turret.get_node_or_null("Top"), barrel = turret.get_node_or_null("Barrel"), plate = plate, high = high,
		tl = n.get_node_or_null("TreadL"), tr = n.get_node_or_null("TreadR"), hull = n.get_node("Hull"), id = id, bx = g.get("barrel_x", 0.0), r = r, drop = Vector2(2.4 + g.geom.tr * 0.09, 2.8 + g.geom.tr * 0.1), f = [-1, -1], flash = 0.0 }

func view_size() -> Vector2:
	return get_viewport_rect().size / zoom

func tank_at(i: int) -> Vector2:
	var o := S.HEAD + i * S.PER_TANK
	return Vector2(state[o], state[o + 1])

func to_screen(p: Vector2) -> Vector2:
	return (p - cam.get_screen_center_position()) * zoom + get_viewport_rect().size / 2

func to_world(p: Vector2) -> Vector2:
	return (p - get_viewport_rect().size / 2) / zoom + cam.get_screen_center_position()

# ---------- every frame ----------
func advance(dt: float, move: Vector2, aim: float, flags: int, reach := 0.0) -> void:
	if not map: return
	hud_time += dt
	var sz := view_size()
	state = core.frame(dt, move, aim, flags, Rect2(cam.get_screen_center_position() - sz / 2, sz), reach)
	_find_lists()
	var events: PackedFloat32Array = core.take_events()
	for i in range(0, events.size(), S.PER_EVENT): _event(events, i)
	if events.size(): happened.emit(events)
	map.add_marks(core.take_marks())
	_draw_tanks(dt)
	_draw_wrecks(dt)
	_draw_things()
	if extra: extra.update(dt * state[S.TIME_SCALE])
	if run: run.update(dt * state[S.TIME_SCALE])
	if things: things.update(dt * state[S.TIME_SCALE])
	_upload(_low.multimesh, 0, _room[0], int(state[S.FX_LOW]))
	_upload(_mid.multimesh, 1, _room[1], int(state[S.FX_MID]))
	_upload(_high.multimesh, 2, _room[2], int(state[S.FX_HIGH]))
	_move_camera(dt)
	_draw_light(dt)
	var seen := PackedVector2Array()
	for i in _tanks.size():
		var o := S.HEAD + i * S.PER_TANK
		if state[o + S.ALIVE] > 0 and (i == player or state[o + S.SEEN] > 0): seen.append(Vector2(state[o], state[o + 1]))
	map.update(hud_time, tank_at(player) if player >= 0 else Vector2.ZERO, player >= 0 and state[S.HEAD + player * S.PER_TANK + S.ALIVE] > 0, seen)

func _upload(m: MultiMesh, layer: int, room: int, count: int) -> void:
	if count == 0 and m.visible_instance_count == 0: return
	m.buffer = core.quads(layer, room)
	m.visible_instance_count = mini(count, room)

func _draw_tanks(dt: float) -> void:
	for i in _tanks.size():
		var o := S.HEAD + i * S.PER_TANK
		var alpha := state[o + S.ALPHA]
		if state[o + S.ALIVE] > 0: _dress(i)
		elif not _tanks[i].id or not _tanks[i].node.visible: continue
		var t := _tanks[i]
		var n: Node2D = t.node
		var bits := int(state[o + S.BITS])
		if bits & S.GHOST and t.id == "burrower": alpha = 0.0 # it is under the ground
		n.visible = alpha > 0.0
		t.shade.visible = n.visible
		var at := Vector2(state[o], state[o + 1])
		t.ghost.visible = alpha > 0.9 and not t.high and (map.solid(at + Vector2(-t.r, t.r + 8)) or map.solid(at + Vector2(t.r, t.r + 8)))
		if not n.visible: continue
		var hull := state[o + S.ANGLE]
		var gun := state[o + S.TURRET]
		n.position = at
		n.rotation = hull
		n.modulate.a = alpha
		if run: # cold when slowed, pale blue when stunned, bigger when special
			var c := Color(0.72, 0.95, 1.25) if state[o + S.SLOWED] > 0 or bits & (S.STUNNED | S.BRAKED) else Color(1.2, 0.68, 0.6) if bits & S.REVENGE else Color.WHITE
			n.modulate = Color(c, alpha)
			n.scale = Vector2.ONE * (1.12 if state[o + S.ELITE] > 0 else 1.0)
			if t.plate: t.plate.visible = not bits & S.PLATE_GONE
		t.shade.position = at + (Vector2(22, 26) if t.high else Vector2(7.4, 8.0))
		t.shade.rotation = hull
		t.shade.modulate.a = 1.0 if alpha > 0.5 else 0.6
		t.turret.rotation = gun - hull
		t.top_shade.position = t.drop.rotated(-hull)
		t.top_shade.rotation = gun - hull
		var kick := state[o + S.RECOIL]
		if t.top: t.top.position.x = -kick * 0.22
		if t.barrel: t.barrel.position.x = t.bx - kick
		if t.tl: for side in 2:
			var f := posmod(int(floor(state[o + S.TREAD_L + side] / 1.05)), 4)
			if t.f[side] != f:
				t.f[side] = f
				((t.tl if side == 0 else t.tr) as Sprite2D).texture = Art.lit(Art.folder(t.id) + "tread_%d" % f)
		if t.ghost.visible:
			t.ghost.position = at
			t.ghost.rotation = hull
			(t.ghost.get_node("Turret") as Node2D).rotation = gun - hull
		var flash := clampf(state[o + S.FLASH] / 0.1, 0, 1)
		if flash != t.flash:
			t.flash = flash
			for part in [t.hull, t.top]:
				if not part: continue
				if part.material: (part.material as ShaderMaterial).set_shader_parameter("flash", flash)
				else: part.self_modulate = Color.WHITE * (1 + flash * 1.4)
		t.shield.visible = state[o + S.SHIELD] > 0
		if t.shield.visible:
			t.shield.rotation = hud_time * 0.6 - hull
			t.shield.modulate.a = (0.65 + 0.2 * sin(hud_time * 5)) * (0.4 if state[o + S.SHIELD_T] < 3 and sin(hud_time * 20) < 0 else 1.0)
	if _live: # the skin of the player changes with the battle
		_heat *= exp(-dt * 0.55)
		_out += dt
		var o := S.HEAD + player * S.PER_TANK
		if state[o + S.ALIVE] <= 0: _out = 0.0; _heat = 0.0
		elif _tanks[player].id: Garage.set_live(_tanks[player].node, minf(1, _out / 90.0), minf(1, _out / 60.0) if map.data.theme == "snow" else 0.0, minf(1, _heat))
	_aim.visible = state[S.AIMING] > 0
	if _aim.visible:
		var o := S.HEAD + player * S.PER_TANK
		var rail := int(state[o + S.WEAPON]) == S.RAILGUN
		var from: Vector2 = Vector2(state[o], state[o + 1]) + Vector2.from_angle(state[o + S.TURRET]) * (Art.about(_tanks[player].id).geom.bl + 2)
		var to := Vector2(state[S.AIM_X], state[S.AIM_Y])
		if state[S.AIMING] > 1: # a shell in a high arc
			var line := PackedVector2Array()
			var top := (from + to) / 2 - Vector2(0, from.distance_to(to) * 0.3)
			for k in 13: line.append(from.lerp(top, k / 12.0).lerp(top.lerp(to, k / 12.0), k / 12.0))
			_aim.points = line
		else: _aim.points = [from, to]
		_aim.default_color = Color(0.49, 0.98, 1, 0.6) if rail else Color(1, 1, 1, 0.45)

func _draw_wrecks(dt: float) -> void:
	for i in range(_wrecks.size() - 1, -1, -1):
		var k := _wrecks[i]
		k.life -= dt
		var a := clampf(k.life / 2.0, 0, 1)
		k.node.modulate.a = a
		k.shade.modulate.a = a
		if k.life <= 0:
			k.node.queue_free()
			k.shade.queue_free()
			_wrecks.remove_at(i)
	for i in range(_turrets.size() - 1, -1, -1): # blown-off turrets fly, spin and bounce
		var k := _turrets[i]
		k.life -= dt
		var slow := exp(-0.9 * dt)
		k.v *= slow
		k.spin *= slow
		k.at += k.v * dt
		k.turn += k.spin * dt
		k.vz -= 900 * dt
		k.z += k.vz * dt
		if k.z < 0:
			k.z = 0.0
			if k.vz < -120: core.turret_landed(k.at)
			k.vz = -k.vz * 0.35
			k.v *= 0.6
			k.spin *= 0.5
		k.node.position = k.at - Vector2(0, k.z * 0.6)
		k.node.rotation = k.turn
		k.node.scale = k.size * (1.0 + k.z / 220.0)
		k.node.modulate.a = clampf(k.life / 0.5, 0, 1)
		k.shade.position = k.at + Vector2(4, 6) + Vector2(k.z, k.z) * 0.2
		k.shade.rotation = k.turn
		k.shade.modulate.a = k.node.modulate.a * 0.8
		if k.life <= 0:
			k.node.queue_free()
			k.shade.queue_free()
			_turrets.remove_at(i)

# mines, repair scraps and power-ups
func _draw_things() -> void:
	var o := S.HEAD + int(state[S.TANKS]) * S.PER_TANK + int(state[S.BULLETS]) * S.PER_BULLET
	var n := int(state[S.MINES])
	while _mines.size() < n:
		var s := Sprite2D.new()
		s.scale = Vector2.ONE * 26.0 / 84.0
		map.floor_layer.add_child(s)
		map.floor_layer.move_child(_low, -1)
		_mines.append(s)
	for i in _mines.size():
		var s := _mines[i]
		s.visible = i < n and state[o + i * S.PER_MINE + 5] > 0
		if not s.visible: continue
		var at := o + i * S.PER_MINE
		s.position = Vector2(state[at], state[at + 1])
		var owner := int(state[at + 4])
		var ally := player < 0 or owner == player or (roster[S.R_TEAM] >= 0 and roster[owner * S.PER_ROSTER + S.R_TEAM] == roster[player * S.PER_ROSTER + S.R_TEAM])
		s.texture = Art.lit("fx/mine_blue" if ally else "fx/mine_red")
		s.modulate.a = 1.0 if ally else 0.8
	o += n * S.PER_MINE
	n = int(state[S.ITEMS])
	var gone := _items.duplicate()
	for i in n:
		var at := o + i * S.PER_ITEM
		var id := int(state[at + 5])
		gone.erase(id)
		if not _items.has(id): _items[id] = _thing(Art.icon("item_" + S.thing(int(state[at + 2]))))
		var s: Sprite2D = _items[id]
		var grow := minf(1.0, state[at + 3] * 3.0)
		var bob := sin(hud_time * 3 + state[at] * 0.01) * 3.5
		s.position = Vector2(state[at], state[at + 1] - 8 + bob)
		s.scale = Vector2.ONE * 36.0 / 192.0 * (0.6 + 0.4 * _overshoot(grow))
		s.modulate.a = grow if state[at + 4] >= 4 or sin(state[at + 4] * 16) > 0 else 0.0
	for id in gone: _items[id].queue_free(); _items.erase(id)
	o += n * S.PER_ITEM
	n = int(state[S.SCRAPS])
	gone = _scraps.duplicate()
	for i in n:
		var at := o + i * S.PER_SCRAP
		var id := int(state[at + 4])
		gone.erase(id)
		if not _scraps.has(id): _scraps[id] = _thing(Art.icon("item_repair"))
		var s: Sprite2D = _scraps[id]
		s.position = Vector2(state[at], state[at + 1] + sin(hud_time * 4 + state[at]) * 2)
		s.scale = Vector2.ONE * 20.0 / 192.0
		s.modulate.a = 1.0 if state[at + 3] >= 3 or sin(state[at + 3] * 18) > 0 else 0.0
	for id in gone: _scraps[id].queue_free(); _scraps.erase(id)

static func _overshoot(k: float) -> float:
	return 1.0 + 2.7 * pow(k - 1.0, 3) + 1.7 * pow(k - 1.0, 2)

func _thing(tex: Texture2D) -> Sprite2D:
	var s := Sprite2D.new()
	s.texture = tex
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	s.light_mask = 0
	s.self_modulate = Color(1.5, 1.5, 1.4) # the scene is tinted darker and lit by the sun; icons are not lit
	map.air.add_child(s)
	return s

func _draw_light(dt: float) -> void:
	var f: PackedFloat32Array = core.flashes()
	for i in _flash_lights.size():
		var l := _flash_lights[i]
		l.enabled = i * 7 < f.size() and Settings.effects > 0
		if not l.enabled: continue
		var o := i * 7
		l.position = Vector2(f[o], f[o + 1])
		l.color = Color(f[o + 2], f[o + 3], f[o + 4])
		l.energy = minf(1.6, f[o + 5] * 1.2)
		l.texture_scale = f[o + 6] / 128.0
	_blow(get_process_delta_time())
	var m := _screen.material as ShaderMaterial
	var low := 0.0
	if player >= 0:
		var o := S.HEAD + player * S.PER_TANK
		if state[o + S.ALIVE] > 0 and state[o + S.HP] < state[o + S.MAX_HP] * 0.3: low = 0.26 + 0.07 * sin(hud_time * 6)
		if _headlight.enabled:
			_headlight.position = Vector2(state[o], state[o + 1])
			_headlight.rotation = state[o + S.TURRET]
			_headlight.visible = state[o + S.ALIVE] > 0
	m.set_shader_parameter("hurt", low)
	var bolt := 0.0
	for q in _weathers: bolt = maxf(bolt, q.flash * q.modulate.a)
	m.set_shader_parameter("bolt", bolt)
	if run:
		m.set_shader_parameter("night", Color(0.024, 0.04, 0.1, surv(S.V_DARK)))
		if int(surv(S.V_DARK_LAMPS)) != _dark_lamps: # somebody turned lamps on
			_dark_lamps = int(surv(S.V_DARK_LAMPS))
			var lamps: PackedFloat32Array = core.lamps()
			for i in _lamp_pics.size(): _lamp_pics[i].modulate = Color(0.42, 0.44, 0.5) if lamps[i * PER_LAMP + 4] > 0 else Color.WHITE
	if _dark:
		var sz := get_viewport_rect().size
		_dark.size = Vector2i(sz / 4)
		_dark.canvas_transform = Transform2D(0, Vector2.ONE * zoom / 4.0, 0, sz / 8 - cam.get_screen_center_position() * zoom / 4.0)
		_upload(_dark_quads.multimesh, 3, _room[3], int(state[S.FX_LIGHT]))

# ---------- camera ----------
func shake(v: float) -> void:
	_trauma = minf(1.0, _trauma + v)

func _move_camera(dt: float) -> void:
	var sz := get_viewport_rect().size
	zoom = clampf(sqrt(sz.x * sz.y) / 760.0, 0.5, 1.7)
	if extra or settings.mode == "front": # a bigger battle: see more of it, and even more with a long gun
		zoom *= 0.86
		if player >= 0 and Art.json("tanks").tanks[kind_of(player)].get("reach", 0) > 0: zoom *= 0.86
	elif run or settings.mode == "surv": zoom *= 0.9
	cam.zoom = Vector2.ONE * zoom
	var who := player if player >= 0 else int(state[S.STAR])
	var to := _at if watch == Vector2.INF else watch
	if who >= 0 and watch == Vector2.INF:
		var o := S.HEAD + who * S.PER_TANK
		if state[o + S.ALIVE] > 0: to = Vector2(state[o], state[o + 1])
		elif player >= 0: # destroyed: glance at the one who did it
			var by := int(state[o + S.KILLED_BY])
			if by >= 0 and state[S.HEAD + by * S.PER_TANK + S.ALIVE] > 0: to = tank_at(who).lerp(tank_at(by), 0.6)
	if dt <= 0 or watch != Vector2.INF: _at = to
	else: _at = _at.lerp(to, 1.0 - exp(-(5.5 if player >= 0 else 1.6) * dt))
	var half := sz / zoom / 2
	var full := map.size()
	# in a corner the picture shows a little of what lies outside, so the tank is never hidden under a thumb
	var over := Vector2(half.x * 0.42, half.y * 0.34) if player >= 0 else Vector2.ZERO
	var p := Vector2.ZERO
	for k in 2: p[k] = full[k] / 2 if full[k] + over[k] * 2 < half[k] * 2 else clampf(_at[k], half[k] - over[k], full[k] - half[k] + over[k])
	_shake_t += dt
	_trauma = maxf(0.0, _trauma - dt * 1.4)
	var s := _trauma * _trauma * 16.0 * Settings.shake
	cam.position = p + Vector2(sin(_shake_t * 53.1) * 0.6 + sin(_shake_t * 31.7) * 0.4, cos(_shake_t * 47.3) * 0.6 + sin(_shake_t * 27.9) * 0.4) * s
	cam.force_update_scroll()
	for q in _weathers: if q.visible: q.follow(cam.position * zoom, dt)

# ---------- things that happened ----------
func _event(e: PackedFloat32Array, i: int) -> void:
	var at := Vector2(e[i + 1], e[i + 2])
	var a := e[i + 3]
	var id := int(e[i + 6])
	var mine := id == player and player >= 0
	match int(e[i]):
		S.EV_SHOT:
			var w := int(e[i + 4])
			var tank := about(kind_of(id))
			Sound.play("rail" if w == S.RAILGUN else "missile" if w == S.HOMING else tank.sound, at)
			loud.emit(at, 0.05)
			if mine:
				shake(tank.get("shake", 0.0))
				_heat = minf(1.2, _heat + 0.12 * clampf(tank.get("fireCd", 0.5), 0.3, 2.0) / 0.5)
		S.EV_BARRAGE:
			Sound.play("barrage", at)
			if mine: shake(0.2)
		S.EV_DASH: Sound.play("dash", at)
		S.EV_MINE_DROP: Sound.play("minedrop", at)
		S.EV_MINE_ARMED: Sound.play("minebeep", at, 0.5)
		S.EV_HIT: Sound.play("hit", at)
		S.EV_FADE: if map.water_at(at): Sound.play("splash", at, 0.5)
		S.EV_SHIELD_HIT: Sound.play("shield", at, 0.7)
		S.EV_WALL_HIT: Sound.play("wall", at, 0.65)
		S.EV_PROP_HIT: Sound.play("wall", at, 0.4)
		S.EV_BOUNCE, S.EV_CLASH: Sound.play("ricochet", at, 0.7)
		S.EV_HURT:
			if mine or int(e[i + 7]) == player: loud.emit(at, 0.16)
			var by := int(e[i + 7])
			if player >= 0 and not mine and (by == player or (by >= 0 and roster[by * S.PER_ROSTER + S.R_TURRET_OF] == player)):
				if not (run and int(state[S.HEAD + id * S.PER_TANK + S.BITS]) & S.SHUT): Sound.play_here("hitmark")
				Buzz.short(12)
			elif mine:
				shake(0.25)
				Sound.play_here("hit_me", clampf(a / 14.0, 0.35, 1.0))
				Buzz.short(35)
		S.EV_EXPLOSION:
			Sound.play("explosion", at)
			loud.emit(at, 0.2)
			if map.water_at(at): Sound.play("splash", at)
			else: _later(0.35, "rubble", at)
			var alive := player >= 0 and state[S.HEAD + player * S.PER_TANK + S.ALIVE] > 0
			var d := at.distance_to(tank_at(player) if alive else _at)
			if d < 750:
				shake((0.55 if alive else 0.3) * (1 - d / 750))
				if d < 300 and alive: Buzz.short(30)
		S.EV_KILL: _tank_gone(id, at, player >= 0 and int(e[i + 7]) == player and id != player)
		S.EV_BRICK:
			map.brick_gone(Vector2i(int(a), int(e[i + 4])))
			Sound.play("crate", at)
		S.EV_BRICK_HURT: map.brick_hurt(Vector2i(int(a), int(e[i + 4])), e[i + 5])
		S.EV_PROP_HURT: map.prop_hurt(id, a)
		S.EV_PROP_GONE:
			map.prop_alive(id, false)
			if int(a) == 1: Sound.play("crate", at)
		S.EV_PROP_BACK: map.prop_alive(id, true)
		S.EV_PICKUP:
			Sound.play("heal" if int(a) == 0 else "pickup", at)
			if mine: Buzz.short(20)
		S.EV_SCRAP: Sound.play("heal", at, 0.7)
		S.EV_SPAWN: Sound.play("respawn", at, 0.8)
		S.EV_TELEPORT: Sound.play("teleport", at)
		S.EV_BOOST: Sound.play("boost", at, 0.8)
		S.EV_SIZZLE: Sound.play("sizzle", at, 0.6)
		S.EV_DENIED: Sound.play_here("denied")
		S.EV_LOB:
			Sound.play("lob", at, 0.6 if e[i + 4] > 0 else 1.0)
			if mine: shake(0.16)
		S.EV_SMOKE: Sound.play("smoke", at)
		S.EV_SHIELD_WAVE: Sound.play("shieldwave", at)
		S.EV_LANCE: Sound.play("charge", at)
		S.EV_TURRET_UP: Sound.play("build", at)
		S.EV_TURRET_GONE: Sound.play("crate", at)
		S.EV_ARMOR: Sound.play("shut" if run and int(state[S.HEAD + id * S.PER_TANK + S.BITS]) & S.SHUT else "ricochet", at, 0.6)
		S.EV_WHISTLE: Sound.play("whistle", at)
		S.EV_PLANE: Sound.play("plane", at)
		S.EV_CRATE: Sound.play("crate", at)
		S.EV_SITE_HIT: Sound.play("wall", at, 0.6)
		S.EV_SITE_ALARM: if int(a) != S.WEATHER: Sound.play("hiss" if int(a) == S.TRUCK else "build" if int(a) == S.BRIDGE else "creak", at)
		S.EV_SITE_GO:
			var kind := int(a)
			if kind == S.WEATHER: Sound.play_here("thunder")
			else:
				Sound.play({ S.TRUCK: "explosion_big", S.TOWER: "collapse", S.LOGS: "roll", S.SILO: "collapse", S.BRIDGE: "build" }[kind], at, 1.0)
				var near := 1 - at.distance_to(tank_at(player) if player >= 0 else _at) / 1100
				if near > 0 and kind != S.BRIDGE: shake(0.8 * near)
		S.EV_FEATURE_HIT, S.EV_FEATURE_ALARM, S.EV_FEATURE_GO, S.EV_FEATURE_END, S.EV_FEATURE_READY, S.EV_GLASS: if things: things.event(e, i)
		_: if run: run.event(e, i)

# 1 won, 0 draw, -1 lost
func won() -> int:
	if mission: return 1 if core.mission_result().won else -1
	if run:
		var r: Dictionary = core.run_result()
		return 1 if r.evac or (settings.get("practice", -1) >= 0 and r.killer < 0 and r.bosses) else -1
	if roster[1] >= 0: return signi(int(state[S.SCORE_BLUE]) - int(state[S.SCORE_RED]))
	return 1 if core.standings()[0] == player else -1

func honk() -> void: # only for fun: bots do not react to it
	if Settings.horn and player >= 0 and state[S.HEAD + player * S.PER_TANK + S.ALIVE] > 0: Sound.play("honk_%d" % Settings.horn, tank_at(player))

func _later(t: float, sound: String, at: Vector2) -> void:
	get_tree().create_timer(t, false).timeout.connect(func(): Sound.play(sound, at))

func _tank_gone(id: int, at: Vector2, by_me := false) -> void:
	var small: bool = run != null and id != player and about(kind_of(id)).get("cost", 9) < 3 # a buggy is not a tank
	loud.emit(at, 0.25)
	Sound.play("explosion" if small else "explosion_big", at, 0.8 if small else 1.1)
	if player >= 0 and id != player and state[S.HEAD + player * S.PER_TANK + S.ALIVE] > 0:
		var d := at.distance_to(tank_at(player))
		if d < 800: shake(0.5 * (1 - d / 800))
	if id == player:
		shake(0.7)
		Sound.play_here("death")
		Buzz.pattern([60, 40, 140])
	var t := _tanks[id]
	if not t.id: return
	var pics := Art.about(t.id)
	var hull := Art.sprite(Art.lit(Art.folder(t.id) + "wreck_hull"), pics.wreck_hull)
	var hull_shade := Art.shadow(Art.folder(t.id) + "wreck_hull", pics.wreck_hull)
	hull.position = at
	hull.rotation = t.node.rotation
	hull_shade.position = at + Vector2(5, 6)
	hull_shade.rotation = hull.rotation
	map.floor_layer.add_child(hull_shade)
	map.floor_layer.add_child(hull)
	if by_me and Settings.wreck == 1: # planted in the middle, upright whatever way the wreck lies
		var f := Garage.flag(maxi(1, Settings.flag), colours[player], pics.geom)
		f.position = Vector2.ZERO
		f.global_rotation = 0
		f.rotation = -hull.rotation
		f.scale = Vector2(26, 19) / f.texture.get_size() / hull.scale
		hull.add_child(f)
	elif by_me and Settings.wreck == 2: hull.self_modulate = Color(2.6, 1.9, 0.7)
	map.floor_layer.move_child(_low, -1)
	_wrecks.append({ node = hull, shade = hull_shade, life = 7.0 if run else 11.0 })
	if _wrecks.size() > 14: _wrecks[0].life = minf(_wrecks[0].life, 0.1)
	var top := Art.sprite(Art.lit(Art.folder(t.id) + "wreck_turret"), pics.wreck_turret)
	var top_shade := Art.shadow(Art.folder(t.id) + "wreck_turret", pics.wreck_turret)
	map.sky.add_child(top_shade)
	map.sky.add_child(top)
	map.sky.move_child(top_shade, 0)
	map.sky.move_child(top, 1)
	_turrets.append({ node = top, shade = top_shade, at = at, z = 0.0, vz = randf_range(380, 520), v = Vector2(randf_range(-140, 140), randf_range(-140, 140)), spin = randf_range(-9, 9),
		turn = t.node.rotation + t.turret.rotation, life = 2.6, size = top.scale })
