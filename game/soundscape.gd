class_name Soundscape
extends Node
# What is heard all the time during a battle: the player's engine, the three nearest others, the place, weather and fire. It also decides how hot the music gets.
const ENGINES := { scout = "light", striker = "medium", titan = "heavy", guardian = "medium", sapper = "medium", longbow = "medium", howitzer = "heavy",
	jugg = "heavy", goliath = "heavy", warden = "heavy", carrier = "heavy", brute = "heavy", railguard = "heavy", engine = "", wagon = "", turret = "", sentry = "", generator = "", mirror = "", drone = "", kite = "", burrower = "medium" }
const PLACES := { desert = "amb_desert", snow = "amb_snow", foundry = "amb_foundry", jungle = "amb_jungle", steppe = "amb_steppe", valley = "amb_valley", yard = "amb_steppe", harbour = "amb_harbour", garden = "amb_garden" }
const REACH := 760.0
var view: BattleView
var action := 0.0 # rises with every shot and blast nearby, falls by itself
var heat := 0.0
var _near := [-1, -1, -1] # whose engines are heard
var _look := 0.0
var _enemies := 0
var _ready := [true, true, true]
var _place := ""

func start(v: BattleView) -> void:
	view = v
	stop()
	action = 0
	heat = 0
	_ready = [true, true, true]
	_place = PLACES.get(view.map.data.theme, "")

func stop() -> void:
	_near = [-1, -1, -1]
	Sound.quiet()

# called for every event; the view passes on what is loud
func loud(at: Vector2, how: float) -> void:
	action = minf(1.2, action + how * clampf(1.25 - at.distance_to(view.tank_at(view.player)) / 900.0, 0, 1))

func step(dt: float, over: bool) -> void:
	if get_tree().paused: return
	var st := view.state
	var me := S.HEAD + view.player * S.PER_TANK
	var alive := st[me + S.ALIVE] > 0 and not over
	var here := view.tank_at(view.player)
	_engine("me", view.kind_of(view.player), absf(st[me + S.SPEED]), Vector2.INF, 1.0 if alive else 0.0)
	_look -= dt
	if _look <= 0:
		_look = 0.25
		_choose(st, here)
	for i in 3:
		var who: int = _near[i]
		if who < 0: Sound.loop_at("tank%d" % i, "engine_machine", here, 0); Sound.loop_at("tank%d run" % i, "engine_machine_run", here, 0); continue
		var o := S.HEAD + who * S.PER_TANK
		_engine("tank%d" % i, view.kind_of(who), absf(st[o + S.SPEED]), view.tank_at(who), 0.8 if st[o + S.ALIVE] > 0 else 0.0)
	_surroundings(here)
	if view.run and alive: _abilities()
	_music(dt, alive)

func _engine(voice: String, id: String, speed: float, at: Vector2, volume: float) -> void:
	var kind: String = ENGINES.get(id, "machine")
	if kind == "": volume = 0; kind = "machine"
	var k := clampf(speed / 210.0, 0, 1)
	var pitch := 0.86 + 0.5 * k
	for part in ["", "_run"]:
		var v := volume * (1 - 0.75 * k if part == "" else k ** 0.7)
		if at == Vector2.INF: Sound.me._loop(voice + part, "engine_" + kind + part, v, pitch, at)
		else: Sound.loop_at(voice + (" run" if part else ""), "engine_" + kind + part, at, v, pitch)

func _choose(st: PackedFloat32Array, here: Vector2) -> void:
	var list := []
	_enemies = 0
	var team: int = view.roster[view.player * S.PER_ROSTER + S.R_TEAM]
	for i in int(st[S.TANKS]):
		if i == view.player: continue
		var o := S.HEAD + i * S.PER_TANK
		if st[o + S.ALIVE] <= 0 or st[o + S.ALPHA] < 0.5 or int(st[o + S.BITS]) & (S.SCENERY | S.GHOST): continue
		var d := here.distance_to(Vector2(st[o], st[o + 1]))
		if d < 900 and (team < 0 or view.roster[i * S.PER_ROSTER + S.R_TEAM] != team): _enemies += 1
		if d < REACH: list.append([d, i])
	list.sort_custom(func(a, b): return a[0] < b[0])
	var want := list.slice(0, 3).map(func(q): return q[1])
	for i in 3: # who is still near keeps its voice, so nothing jumps
		if _near[i] in want: want.erase(_near[i])
		else: _near[i] = -1
	for i in 3: if _near[i] < 0 and want: _near[i] = want.pop_front()

func _surroundings(here: Vector2) -> void:
	var rain := 0.0
	for w in view._weathers: if w.visible and w._kind == "rain": rain = maxf(rain, w.modulate.a)
	if _place: Sound.loop(_place, (0.65 + 0.7 * minf(view.wind, 1.0)) * (1.0 - 0.7 * rain))
	Sound.loop("rain", rain)
	var best := 460.0
	var at := here
	for k in view._wrecks: # the nearest wreck that still burns
		if k.life < 1.5: continue
		var d := here.distance_to(k.node.position)
		if d < best: best = d; at = k.node.position
	Sound.loop_at("fire", "fire", at, 0.8 if best < 460 else 0.0)

func _abilities() -> void:
	Sound.loop("beam", 1.0 if view.surv(S.V_BEAM) > 0 else 0.0)
	for i in int(view.surv(S.V_KITS)): # a small sign that a button works again
		var now := view.surv(S.V_KIT + i * S.PER_KIT + 1) <= 0
		if now and not _ready[i]: Sound.play_here("ready")
		_ready[i] = now
	var best := 620.0
	var at := Vector2.ZERO
	if view.surv(S.V_PARTS) > 0:
		for i in range(11, view._tanks.size()):
			if view._tanks[i].id != "generator" or view.state[S.HEAD + i * S.PER_TANK + S.ALIVE] <= 0: continue
			var d := view.tank_at(i).distance_to(view.tank_at(view.player))
			if d < best: best = d; at = view.tank_at(i)
	Sound.loop_at("hum", "hum", at, 1.0 if best < 620 else 0.0)

func _music(dt: float, alive: bool) -> void:
	var st := view.state
	var me := S.HEAD + view.player * S.PER_TANK
	action = maxf(0, action - dt * (0.1 + action * 0.22))
	var want := action * 0.8 + minf(0.35, _enemies * 0.09)
	if alive and st[me + S.HP] < st[me + S.MAX_HP] * 0.35: want += 0.12
	if view.run:
		var boss := int(view.surv(S.V_BOSS))
		var fight := view.surv(S.V_PHASE) == S.WAVE
		if boss >= 0:
			var o := S.HEAD + boss * S.PER_TANK
			want = 1.0 if st[o + S.HP] < st[o + S.MAX_HP] * 0.5 or view.surv(S.V_OPEN) > 0 else maxf(want, 0.42)
		else: want = maxf(want, 0.3) if fight else minf(want, 0.1)
		Sound.music("boss" if boss >= 0 else "valley")
	else:
		if view.settings.get("time_limit", 9999) < 2000 and st[S.TIME_LEFT] < 60 and int(st[S.STATE]) == S.PLAYING: want = maxf(want, 0.85)
		Sound.music("battle")
	want = clampf(want, 0, 1)
	heat = move_toward(heat, want, dt * (0.8 if want > heat else 0.09))
	Sound.heat(heat)
