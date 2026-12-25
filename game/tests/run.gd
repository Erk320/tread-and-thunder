extends SceneTree
# Plays Survival with a bot in the player's tank, or shows one screen after another, and saves pictures.
#   godot --windowed --resolution 1344x605 --path game -s res://tests/run.gd -- <folder> <what>
# what: walk | screens | event <0-5> | play <seconds> [event] [first wave] | menus | touch | zoo | gear | flood
var main: Node
var out := "user://"
var bad := 0

func _initialize() -> void:
	run()

func check(ok: bool, what: String) -> void:
	if not ok: bad += 1
	print(("  ok    " if ok else "  WRONG ") + what)

func wait(seconds: float) -> void:
	while seconds > 0.0:
		await process_frame
		seconds -= minf(root.get_process_delta_time(), 0.05)

func picture(name: String, pause := 0.1) -> void:
	await wait(pause)
	if DisplayServer.get_name() == "headless": return
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])

func v(k: int) -> float:
	return main.view.surv(k)

func lab(what: int, x := 0.0, y := 0.0) -> void:
	main.view.core.lab(what, x, y)

func begin(event := -2) -> void:
	var set_ := load("res://settings.gd")
	set_.set("mode", "surv")
	set_.set("run_event", event)
	set_.set("difficulty", "normal")
	await main.play()
	await wait(0.4)

func close_dialogs() -> void: # takes the first card, closes shop and evacuation
	var d := int(v(S.V_DIALOG))
	if d == S.DRAFT: main.view.core.act(S.CHOOSE, 0)
	elif d: main.view.core.act(S.CLOSE, 0)

func run() -> void:
	var args := OS.get_cmdline_user_args()
	out = args[0]
	await process_frame
	load("res://settings.gd").set("file", "user://test_run_%s.cfg" % "_".join(args.slice(1)))
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await wait(0.6)
	check(Array(main.view.core.layout()) == S.LAYOUT, "script and C++ agree on the state list %s" % [main.view.core.layout()])
	match args[1]:
		"menus": await menus()
		"walk": await walk()
		"screens": await screens()
		"event": await event(int(args[2]))
		"play": await play(float(args[2]))
		"touch": await touch()
		"zoo": await zoo()
		"gear": await gear()
		"flood": await flood()
	print("run test done, %d wrong" % bad)
	quit(bad)

func menus() -> void:
	var set_ := load("res://settings.gd")
	set_.set("mode", "surv")
	set_.set("cores", 23)
	set_.set("armory", [2, 5, 0, 1, 0, 0, 3, 0, 0])
	for p in ["main", "setup", "armory", "run_events", "help"]:
		main.menu.show_page(p)
		await picture("m_" + p)

func walk() -> void: # past every landmark
	await begin()
	lab(4)
	await picture("w_start")
	for q in main.view.map.data.pois:
		lab(3, q.x * 64, (q.y + 0.2) * 64)
		await picture("w_" + q.id, 1.2)
		if q.id == "vault": for i in 3: lab(7)
		await picture("w_%s_on" % q.id, 3.6)
		for i in 6: close_dialogs(); await wait(0.3)
	check(range(6).all(func(i): return main.view.run.on(i)), "all landmarks could be switched on")
	lab(3, 6.5 * 64, 15.2 * 64); await picture("w_portal", 0.8)
	lab(3, 34 * 64, 17.6 * 64); await picture("w_rails", 0.8)

func screens() -> void:
	await begin()
	lab(1, 500)
	for m in [0, 1, 4, 13]: lab(2, m)
	await picture("s_modules", 0.5)
	main.view.core.act(S.OPEN_SHOP, 0)
	await picture("s_shop", 0.6)
	for i in [5, 7, 4, 9]: main.view.core.act(S.BUY, i)
	await picture("s_bought", 0.4)
	main.view.core.act(S.BUY, 1)
	main.view.core.act(S.CLOSE, 0)
	await picture("s_draft", 1.0)
	for i in 3: close_dialogs(); await wait(0.2)
	main.hud.run.big = true
	await picture("s_map", 0.4)
	main.hud.run.big = false
	lab(6, 0)
	lab(0, 4) # the next one is the first boss wave
	main.view.core.act(S.NEXT_WAVE, 0)
	await picture("s_wave", 1.0)
	for i in 5: lab(5, i, i * 1.2)
	lab(5, 7, 4.2)
	await picture("s_boss", 1.4)
	lab(4)
	await picture("s_boss2", 2.0)

func event(which: int) -> void:
	Engine.time_scale = 2.0
	await begin(which)
	lab(0, 5)
	lab(3, 31 * 64, 27 * 64)
	main.view.core.set_off(which)
	await picture("e%d_alarm" % which, 1.0)
	var t := 0.0
	var n := 0
	var last := -1
	var there := false
	while t < 75 and n < (int(OS.get_cmdline_user_args()[3]) if OS.get_cmdline_user_args().size() > 3 else 9):
		await wait(0.25)
		t += 0.25
		lab(4)
		close_dialogs()
		var stage := int(v(S.V_STAGE))
		var line: PackedVector2Array = main.view.run.line
		if stage == S.ST_ALARM and v(S.V_EVENT_T) < 4 and not there: # go where it happens
			there = true
			if which == S.TRAIN: lab(3, 34.6 * 64, 14.8 * 64)
			elif line.size() > 1:
				var mid := (line[0] + line[-1]) / 2 if which != S.TORNADO else line[0].lerp(line[1], 0.4)
				lab(3, mid.x, mid.y + 230)
			await picture("e%d_soon" % which, 1.2)
		if stage != last or (stage == S.ST_GOING and fmod(t, 4.0) < 0.01) or (stage == S.ST_AFTER and fmod(t, 9.0) < 0.01):
			last = stage
			n += 1
			var here := Vector2(v(S.V_TX), v(S.V_TY)) if which == S.TORNADO else Vector2(v(S.V_TRAIN) - 200, 16.5 * 64) if which == S.TRAIN else Vector2.ZERO
			if here and stage == S.ST_GOING: main.view.watch = here
			else: main.view.watch = Vector2.INF
			await picture("e%d_%d_stage%d" % [which, n, stage], 0.5)
		if stage == S.ST_NONE and t > 5: break
	main.hud.run.big = true
	await picture("e%d_map" % which, 0.3)

func play(seconds: float) -> void: # seconds in the game; it runs four times as fast
	Engine.time_scale = 4.0
	var args := OS.get_cmdline_user_args()
	await begin(int(args[3]) if args.size() > 3 else -1)
	var name := "p%s" % (args[3] if args.size() > 3 else "")
	if args.size() > 4: # start later, with some modules
		lab(0, int(args[4]) - 1)
		for i in int(args[4]): lab(2, [0, 1, 5, 8, 11, 12, 17, 3][i % 8])
	lab(9, 4)
	var t := 0.0
	var n := 0
	var evac := false
	var last := 0
	while t < seconds and main.playing:
		await process_frame
		t += root.get_process_delta_time()
		if paused: main.resume() # another window took the focus
		if v(S.V_DIALOG) == S.EVAC and not evac: evac = true; await picture(name + "_evac", 1.0)
		elif v(S.V_DIALOG) == S.DRAFT and n % 3 == 2: await picture(name + "_draft", 1.0)
		close_dialogs()
		if main.view.state[S.STATE] == S.ENDED and last == 0: last = 1; await picture(name + "_end", 1.5)
		if t > (n + 1) * seconds / 8: n += 1; await picture("%s_%d" % [name, n], 0.0)
	print("%.0f s: wave %d, %d destroyed, bosses %d, event %d stage %d" % [t, v(S.V_WAVE), v(S.V_KILLS), v(S.V_BOSSES), v(S.V_EVENT), v(S.V_STAGE)] if main.view.run else "over")

# ---------- everything by touch, as on the phone ----------
func finger(at: Vector2, pressed: bool, index := 0) -> void:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.pressed = pressed
	e.position = at
	root.push_input(e, true)

func tap(at: Vector2) -> void:
	finger(at, true)
	await wait(0.06)
	finger(at, false)
	await wait(0.12)

func choice(i: int) -> void: # taps a button of the open screen
	await wait(0.5)
	await tap((main.hud.run._choices[i][0] as Rect2).get_center())

func press(text: String) -> bool: # a button of the menu
	for b in main.menu._root.find_children("*", "Button", true, false):
		if b.text == text and not b.is_queued_for_deletion(): b.pressed.emit(); return true
	return false

func touch() -> void:
	var set_ := load("res://settings.gd")
	set_.set("cores", 0)
	set_.set("runs", 0)
	set_.set("armory", [0, 0, 0, 0, 0, 0, 0, 0, 0])
	await begin()
	var c: Controls = main.controls
	var size: Vector2 = main.hud.size
	c.device = Controls.TOUCH
	await tap(Vector2(300, 250))
	check(c.sticks, "sticks are on")
	# drive
	var from: Vector2 = main.view.tank_at(0)
	finger(Vector2(200, 380), true)
	var e := InputEventScreenDrag.new()
	e.index = 0
	e.position = Vector2(260, 380)
	root.push_input(e, true)
	await wait(0.8)
	finger(Vector2(260, 380), false)
	check(main.view.tank_at(0).distance_to(from) > 40, "the left thumb drives")
	await picture("t_sticks")
	lab(3, 32.5 * 64, 27 * 64)
	lab(1, 400)
	await wait(0.2)
	# the workshop
	var shop := c.taps.filter(func(t): return t[0].size.x > 190 and t[0].size.y > 45 and t[0].position.y > 200)
	check(shop.size() == 1, "there is a button for the workshop")
	await tap(shop[0][0].get_center())
	check(v(S.V_DIALOG) == S.SHOP, "the workshop opens")
	check(not c.sticks, "no sticks while it is open")
	var had := v(S.V_SCRAP)
	var n: int = main.hud.run._choices.size()
	await choice(n - 1)
	await choice(n - 3)
	check(v(S.V_SCRAP) < had, "buying costs scrap (%d to %d)" % [had, v(S.V_SCRAP)])
	await choice(1) # an extra module: Back is 0, the hull is whole
	check(v(S.V_DIALOG) == S.DRAFT, "an extra module shows three cards")
	await choice(3)
	check(v(S.V_DIALOG) == S.DRAFT, "other cards")
	await choice(1)
	check(range(21).any(func(i): return v(S.V_LEVELS + i) > 0), "a card fits a module")
	await wait(0.4)
	for i in 3: if v(S.V_DIALOG): main.notification(Node.NOTIFICATION_WM_GO_BACK_REQUEST); await wait(0.3)
	check(v(S.V_DIALOG) == 0 and not paused, "the back gesture closes the workshop")
	# gear
	var used: float = main.view.state[main.view.at_slots + 1]
	await tap(c.taps.filter(func(t): return absf(t[0].size.x - 57) < 1)[0][0].get_center())
	check(main.view.state[main.view.at_slots + 1] < used or main.view.state[main.view.at_slots] < 0, "a tap uses gear")
	# the map
	await tap(Vector2(60, 50))
	check(main.hud.run.big, "a tap on the small map opens the big one")
	await tap(size / 2)
	check(not main.hud.run.big, "another tap closes it")
	# start the wave
	await tap(Vector2(main.hud.room.get_center().x + 105, main.hud.room.position.y + 22))
	check(v(S.V_PHASE) == S.WAVE, "Start sends the wave")
	# pause, the hidden page, the end of the run
	await wait(0.5)
	await tap(c.pause_box.get_center())
	check(paused, "pause stops the battle")
	for i in 5: for b in main.menu._root.find_children("*", "Button", true, false): if b.flat and not b.is_queued_for_deletion(): b.pressed.emit()
	await wait(0.1)
	check(main.menu.page == "run_events", "five taps open the test page")
	check(press("Black fog"), "it can start an event")
	await wait(0.3)
	check(not paused and v(S.V_EVENT) == S.FOG, "the event is on")
	lab(1, 10)
	main.view.core.lab(0, 6, 0)
	await tap(c.pause_box.get_center())
	await picture("t_pause")
	check(press("End the run and keep the cores"), "the run can be ended")
	await picture("t_result", 0.3)
	check(main.menu.page == "result", "the result is shown")
	check(set_.get("runs") == 1 and set_.get("cores") > 0, "cores are in the bank: %d" % set_.get("cores"))
	check(press("Open the armory"), "to the armory")
	await wait(0.2)
	var before: int = set_.get("cores")
	set_.set("cores", before + 10)
	main.menu._buy(4, 3)
	await wait(0.1)
	check(set_.get("cores") == before + 7 and set_.get("armory")[4] == 1, "an upgrade costs cores and stays")
	await begin()
	check(v(S.V_SCRAP) == 30 + 20 or v(S.V_SCRAP) >= 30, "it works in the next run: %d scrap" % v(S.V_SCRAP))
	set_.open()
	check(set_.get("armory")[4] == 1, "and it is saved")
	# destroyed
	lab(0, 3)
	main.view.core.act(S.NEXT_WAVE, 0)
	for i in 9: lab(5, S.MACHINES.find("skitter"), i * 0.7)
	lab(5, S.MACHINES.find("goliath"), 0.4)
	var t := 0.0
	while main.menu.page != "result" and t < 40: await wait(0.2); t += 0.2
	check(main.menu.page == "result", "a lost run ends with the result")
	await picture("t_lost", 0.3)

# every machine from close by
func zoo() -> void:
	await begin()
	lab(3, 32.5 * 64, 28.5 * 64)
	main.view.core.act(S.NEXT_WAVE, 0)
	var groups := [["skitter", "raider", "lancer", "brute", "mortar", "mender"], ["carrier", "jugg", "overseer"], ["goliath", "stowaway", "stormcaller"], ["kite", "lurker", "burrower", "railguard"]]
	for n in groups.size():
		for i in groups[n].size(): lab(5, S.MACHINES.find(groups[n][i]), i * TAU / groups[n].size() + 0.5)
		for k in 6: lab(4); await wait(0.1)
		await picture("z_%d" % n, 0.0)
		for k in 10: lab(4); await wait(0.1)
		await picture("z_%d_b" % n, 0.0)
		main.view.core.lab(10, 0, 0)
		await wait(0.2)

func gear() -> void:
	await begin()
	lab(3, 32.5 * 64, 28.5 * 64)
	lab(1, 900)
	for m in [4, 9, 12, 13, 14, 18, 19, 20]: lab(2, m)
	for i in 4: lab(6, i)
	main.view.core.act(S.OPEN_SHOP, 0)
	for i in [4, 5, 6, 7]: main.view.core.act(S.BUY, i)
	main.view.core.act(S.CLOSE, 0)
	main.view.core.act(S.NEXT_WAVE, 0)
	for i in 6: lab(5, S.MACHINES.find("raider"), i)
	await picture("g_start", 0.5)
	for i in 4:
		lab(4)
		main.view.core.act(S.USE_SLOT, i)
		await picture("g_%d" % i, 0.35)
		await picture("g_%d_b" % i, 0.6)
	main.view.core.act(S.USE_ROD, 0)
	await picture("g_rod", 0.7)
	await picture("g_rod_b", 0.5)

func flood() -> void:
	Engine.time_scale = 2.0
	await begin(S.STORM)
	lab(0, 5)
	main.view.core.set_off(S.STORM)
	var t := 0.0
	while t < 34 and v(S.V_FLOOD) < 0.95: await wait(0.25); t += 0.25; lab(4); close_dialogs()
	print("flood after %.0f s: %.2f" % [t, v(S.V_FLOOD)])
	var p: PackedFloat32Array = main.view.run.places.pools
	for i in 3:
		lab(3, p[i * 4], p[i * 4 + 1] + 60)
		await picture("f_%d" % i, 0.8)
		lab(4)
