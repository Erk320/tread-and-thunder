extends SceneTree
# Opens the real game, goes through every screen, plays with pretend fingers, saves pictures and checks the basics.
#   godot --path game -s res://tests/smoke.gd -- <folder for the pictures> [map] [mode]
var main: Node
var out := "user://"
var bad := 0

func _initialize() -> void:
	run()

func check(ok: bool, what: String) -> void:
	if not ok: bad += 1
	print(("  ok    " if ok else "  WRONG ") + what)

func wait(seconds: float) -> void:
	while seconds > 0.0: # seconds, not frames: a 165 Hz screen draws far more frames than a 60 Hz one
		await process_frame
		seconds -= minf(root.get_process_delta_time(), 0.02) # saving a picture makes one very long frame

func picture(name: String) -> void:
	await wait(0.25)
	if DisplayServer.get_name() == "headless": return
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])

func finger(index: int, pressed: bool, at: Vector2) -> void:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.pressed = pressed
	e.position = at
	root.push_input(e, true)

func drag(index: int, at: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = index
	e.position = at
	root.push_input(e, true)

func me(k: int) -> float:
	return main.view.state[S.HEAD + main.view.player * S.PER_TANK + k]

func run() -> void:
	var args := OS.get_cmdline_user_args()
	if args: out = args[0]
	await process_frame
	load("res://settings.gd").set("file", "user://test_settings.cfg")
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await wait(1.0)
	check(Array(main.view.core.layout()) == S.LAYOUT, "script and C++ agree on the state list")
	if args.size() < 2:
		await picture("menu")
		for p in ["setup", "help", "settings"]:
			main.menu.show_page(p)
			await picture(p)
	var set_ := load("res://settings.gd")
	set_.set("welcomed", true)
	set_.set("map", args[1] if args.size() > 1 else "monsoon")
	set_.set("mode", args[2] if args.size() > 2 else "ffa")
	set_.set("bots", 7)
	await main.play()
	main.controls.device = 0
	check(main.view.player >= 0, "the player has a tank")
	check(me(S.MAX_HP) == 100 or set_.get("tank") != "striker", "it is the chosen tank (%d armor)" % me(S.MAX_HP))
	check((main.view.roster[1] >= 0) == (set_.get("mode") != "ffa"), "it is the chosen mode")
	await picture("count_" + set_.get("map"))
	while main.view.state[S.STATE] < 1.0: await process_frame
	var from := Vector2(me(S.X), me(S.Y))
	var furthest := 0.0
	var heard := [false, false]
	var left := Vector2(200, 330)
	var right := Vector2(900, 330)
	finger(0, true, left)
	finger(1, true, right)
	for d in [Vector2(80, 40), Vector2(70, -50), Vector2(-20, 90), Vector2(90, 0), Vector2(-90, 10)]:
		drag(0, left + d)
		drag(1, right + d.rotated(0.8))
		var t := 0.7
		while t > 0:
			await process_frame
			t -= root.get_process_delta_time()
			heard[0] = heard[0] or main.sound._there.any(func(p): return p.playing)
			heard[1] = heard[1] or main.sound._loops.keys().any(func(k): return String(k).begins_with("me") and main.sound._loops[k].playing)
			if me(S.ALIVE) > 0: furthest = maxf(furthest, from.distance_to(Vector2(me(S.X), me(S.Y))))
	check(furthest > 60, "the left thumb drives (%d units)" % furthest)
	check(main.view.core.results()[main.view.player * S.PER_RESULT + S.T_SHOTS] > 0, "the right thumb fires")
	check(heard[0] and heard[1] and main.sound._music[0].playing, "shots, engine and music are playing")
	var friends := 0
	var named := 0
	for i in main.view.names.size():
		var o: int = S.HEAD + i * S.PER_TANK
		if i == main.view.player or main.view.roster[i * S.PER_ROSTER + S.R_TEAM] != 0 or main.view.state[o + S.ALIVE] <= 0: continue
		friends += 1
		named += int(main.view.state[o + S.SEEN])
	check(friends == named, "every teammate can be seen (%d of %d)" % [named, friends])
	await picture("play_" + set_.get("map"))
	finger(2, true, main.controls.ability_at[0])
	await wait(0.1)
	check(me(S.ABILITY_T) > 0 or me(S.ALIVE) == 0, "the special button works while both thumbs are down")
	finger(2, false, main.controls.ability_at[0])
	finger(0, false, left)
	finger(1, false, right)
	finger(3, true, main.controls.score_box.get_center())
	finger(3, false, main.controls.score_box.get_center())
	check(main.hud.show_scores, "tapping the clock opens the score list")
	await picture("scores_" + set_.get("map"))
	main.hud.show_scores = false
	finger(3, true, main.controls.pause_box.get_center())
	await wait(0.3)
	check(paused and main.menu.page == "pause", "the pause button works")
	var stop: float = main.view.state[S.TIME]
	await picture("pause_" + set_.get("map"))
	check(main.view.state[S.TIME] == stop, "nothing moves while paused")
	main.resume()
	await wait(4.0)
	await picture("later_" + set_.get("map"))
	main.menu.show_result(main.view)
	await picture("result_" + set_.get("map"))
	main.attract()
	await wait(0.3)
	check(main.menu.page == "main" and main.view.player < 0, "back to the start screen")
	if args.size() < 2: # a whole short battle with mouse and keyboard, up to the result
		set_.set("mode", "tdm")
		set_.set("map", "dunes")
		set_.set("time_limit", 6)
		main.controls.device = 1
		await main.play()
		var left_ := 20.0
		while main.menu.page != "result" and left_ > 0:
			await process_frame
			left_ -= minf(root.get_process_delta_time(), 0.05)
		check(main.menu.page == "result", "the battle ends by the clock and shows the result")
		await picture("result")
		await main.play()
		check(main.playing and main.view.state[S.STATE] == S.WAITING, "play again starts a new battle")
		main.pause()
		check(main.menu.back() and not paused, "the back gesture leaves the pause screen")
		main.attract()
	DirAccess.remove_absolute("user://test_settings.cfg")
	print("smoke test: ", "ok" if bad == 0 else "%d checks failed" % bad)
	quit(bad)
