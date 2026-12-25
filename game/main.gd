extends Node2D
# Puts the pieces together: a bot battle behind the menu, the player's battle, pause and result.
const LANGUAGE := "en"
var view := BattleView.new()
var controls := Controls.new()
var hud := Hud.new()
var menu := Menu.new()
var sound := Sound.new()
var playing := false
var _ended := 0.0
var _last_map := ""

func _ready() -> void:
	Settings.open()
	TranslationServer.set_locale(LANGUAGE)
	add_child(sound)
	if not view.core:
		var l := Ui.label("The C++ core is not built yet. See docs/SETUP.md, step 3.", 24, Color.WHITE)
		add_child(l)
		push_error(l.text)
		return
	add_child(view)
	hud.view = view
	hud.controls = controls
	var top := CanvasLayer.new()
	top.layer = 2
	add_child(top)
	top.add_child(hud)
	add_child(controls)
	add_child(menu)
	controls.pause_pressed.connect(pause)
	controls.score_pressed.connect(_scores)
	controls.map_pressed.connect(_map)
	controls.order_pressed.connect(_number)
	controls.pad_pressed.connect(_cross)
	controls.next_pressed.connect(func(): if hud.run: hud.run.next())
	controls.shop_pressed.connect(func(): if hud.run: hud.run.shop())
	menu.event_test.connect(func(kind): view.core.set_off(kind); resume())
	menu.play.connect(play)
	menu.restart.connect(play)
	menu.resume.connect(resume)
	menu.leave.connect(attract)
	menu.give_up.connect(func(): _end_run(); menu.show_result(view))
	menu.changed.connect(apply)
	apply()
	attract()

func apply() -> void:
	sound.volumes()
	Engine.max_fps = 120 if Settings.smooth else 60
	if view.map: view.core.set_quality([0.45, 0.75, 1.0][Settings.effects])

# bots fight behind the start screen
func attract() -> void:
	get_tree().paused = false
	playing = false
	hud.visible = false
	controls.active = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	var maps := Menu.MAPS.filter(func(m): return m != _last_map)
	_last_map = maps.pick_random()
	view.start({ map = _last_map, mode = ["ffa", "tdm"].pick_random(), bots = 7, difficulty = "hard", attract = true, tank = "striker", skin = "standard", color = 0, score_limit = 999, time_limit = 3600 })
	Sound.engine(-1)
	Sound.music("menu")
	menu.show_page("main")

func _scores() -> void:
	if hud.run: _map()
	else: hud.show_scores = not hud.show_scores

func _number(i: int) -> void: # a number key: send the squad, or use gear
	if hud.front and i < 5: hud.front.order(i)
	elif hud.run: hud.run.key(i)

func _cross(way: Vector2i) -> void:
	if hud.front: hud.front.pad(way)
	elif hud.run: hud.run.pad(way)

func _map() -> void:
	if hud.front and not hud.front.deploying: hud.front.big = not hud.front.big
	elif hud.run and not hud.run.dialog(): hud.run.big = not hud.run.big

func play() -> void:
	_end_run()
	get_tree().paused = false
	menu.show_page("wait") # loading a map takes a moment on the phone
	for i in 2: await get_tree().process_frame
	menu.hide_all()
	var front := Settings.mode == "front"
	var surv := Settings.mode == "surv"
	var problem := view.start({ map = "frontline" if front else "blackout" if surv else Settings.map, mode = Settings.mode, bots = 0 if surv else Settings.bots, difficulty = Settings.difficulty, attract = false,
		tank = Settings.front_tank if front else Settings.surv_tank if surv else Settings.tank, skin = Settings.skin, color = Settings.color,
		score_limit = Settings.front_kills if front else Settings.score_ffa if Settings.mode == "ffa" else Settings.score_tdm, time_limit = 1800 if front else 360000 if surv else Settings.time_limit,
		size = Settings.front_size, kills_rule = Settings.front_rule == "kills", tickets = Settings.tickets, events = Settings.events,
		armory = PackedInt32Array(Settings.armory), deck = Settings.deck, event = Settings.run_event })
	if problem: attract(); return
	Settings.save()
	playing = true
	_ended = 0
	controls.release()
	controls.active = true
	hud.start()
	hud.visible = true
	Sound.music("battle")
	if controls.device == Controls.KEYS: Input.mouse_mode = Input.MOUSE_MODE_HIDDEN

func pause() -> void:
	if not playing or _ended > 0 or get_tree().paused: return
	if hud.front and hud.front.big: hud.front.big = false; return
	if hud.run and hud.run.back(): return
	get_tree().paused = true
	controls.release()
	controls.active = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	Sound.engine(-1)
	Sound.quiet()
	menu.show_page("pause")

func resume() -> void:
	menu.hide_all()
	get_tree().paused = false
	controls.active = true
	if controls.device == Controls.KEYS: Input.mouse_mode = Input.MOUSE_MODE_HIDDEN

func _process(dt: float) -> void:
	if not view.map: return
	dt = minf(dt, 0.1)
	if not playing:
		view.advance(dt, Vector2.ZERO, 0.0, 0)
		return
	var me := S.HEAD + view.player * S.PER_TANK
	var at := view.to_screen(view.tank_at(view.player))
	controls.read(at)
	view.advance(dt, controls.move, controls.angle, controls.flags, at.distance_to(controls.mouse) / view.zoom)
	var alive := view.state[me + S.ALIVE] > 0
	Sound.engine(clampf(absf(view.state[me + S.SPEED]) / 230.0, 0, 1) if alive and _ended == 0 else -1.0)
	if int(view.state[S.STATE]) == S.ENDED:
		if _ended == 0:
			var won := _won()
			hud.show_scores = false
			if view.run:
				_bank()
				var r: Dictionary = view.core.run_result()
				hud._news.clear()
				hud.say(tr("Evacuated") if r.evac else tr("Overrun"), tr("Out with %d cores") % r.cores if r.evac else tr("You reached wave %d") % r.wave, Ui.GOLD if r.evac else Color("ff5a4e"), 3.0)
			else: hud.say(tr("Victory") if won > 0 else tr("Draw") if won == 0 else tr("Defeat"), "", Ui.GOLD if won > 0 else Color("ff5a4e") if won < 0 else Color.WHITE, 3.0)
			Sound.music("")
			Sound.play_here("victory" if won > 0 else "defeat")
		_ended += dt
		if _ended > 3.2:
			playing = false
			hud.visible = false
			controls.release()
			controls.active = false
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			menu.show_result(view)

# a run that is left early counts like one that was lost: the cores are kept
func _end_run() -> void:
	if not playing or not view.run or _ended > 0: return
	view.core.act(S.LEAVE, 0)
	_bank()
	playing = false
	hud.visible = false
	Sound.quiet()

func _bank() -> void:
	var r: Dictionary = view.core.run_result()
	menu.record = r.wave > Settings.best_wave and Settings.runs > 0
	Settings.best_wave = maxi(Settings.best_wave, r.wave)
	Settings.runs += 1
	Settings.evacuations += int(r.evac)
	Settings.cores += r.cores
	Settings.machines += r.kills
	Settings.bosses += r.bosses
	Settings.seen |= r.machines
	# events that came up are put aside until every other one has been seen
	Settings.deck &= ~int(r.events)
	var left := 0
	for i in S.RUN_EVENTS.size(): left += Settings.deck >> i & 1
	if left < 2: Settings.deck = 63 & ~int(r.events)
	Settings.save()

# 1 won, 0 draw, -1 lost
func _won() -> int:
	if view.run: return 1 if view.core.run_result().evac else -1
	if view.roster[1] >= 0: return signi(int(view.state[S.SCORE_BLUE]) - int(view.state[S.SCORE_RED]))
	return 1 if view.core.standings()[0] == view.player else -1

func _notification(what: int) -> void:
	match what:
		NOTIFICATION_WM_GO_BACK_REQUEST: # the back gesture of the phone
			if playing and not get_tree().paused: pause()
			elif not menu.back(): get_tree().quit()
		NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_FOCUS_OUT: # a call, another app, the screen turned off
			if is_inside_tree(): pause()
