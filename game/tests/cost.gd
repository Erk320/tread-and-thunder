extends SceneTree
# What does each part of a frame cost? Calls it many times during a battle and prints microseconds.
#   godot --audio-driver Dummy --windowed --disable-vsync --path game -s res://tests/cost.gd -- <ffa|front|surv>
func _initialize() -> void:
	run()

func run() -> void:
	var args := OS.get_cmdline_user_args()
	await process_frame
	var set_ := load("res://settings.gd")
	set_.set("file", "user://test_speed.cfg")
	var main: Node = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	set_.set("mode", args[0])
	set_.set("bots", 11)
	await main.play()
	if args[0] == "surv":
		main.view.core.lab(0, 13, 0)
		main.view.core.act(S.NEXT_WAVE, 0)
	Engine.max_fps = 0
	var t := 0.0
	var spent := {}
	var frames := 0
	var process := 0.0
	var parts := { soundscape = func(): main.scape.step(0.0001, false), music = func(): main.sound._process(0.0001), wind = func(): main.view._blow(0.0001), hud = func(): main.hud._process(0.0001) if main.hud.has_method("_process") else null, view_no_time = func(): main.view.advance(0.0, Vector2.ZERO, 0.0, 0) }
	while t < 12:
		await process_frame
		if paused: main.resume()
		if main.view.run: main.view.core.lab(4, 0, 0)
		t += minf(root.get_process_delta_time(), 0.1)
		if t < 4: continue
		process += Performance.get_monitor(Performance.TIME_PROCESS) * 1000
		frames += 1
		if frames % 10: continue
		for k in parts:
			var a := Time.get_ticks_usec()
			for i in 5: parts[k].call()
			spent[k] = spent.get(k, 0.0) + (Time.get_ticks_usec() - a) / 5.0
	for k in spent: print("PART %-14s %7.0f us" % [k, spent[k] / (frames / 10)])
	print("PART frames %d, a second %d" % [frames, frames / 8])
	quit()
