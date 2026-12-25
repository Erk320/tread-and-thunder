extends SceneTree
# Bots play on every map; saves pictures to look at and prints how long a frame takes.
#   godot --path game -s res://tests/look.gd -- <folder> [map] [seconds]
func _initialize() -> void:
	run()

func run() -> void:
	var args := OS.get_cmdline_user_args()
	var maps: Array = [args[1]] if args.size() > 1 else ["dunes", "frost", "foundry", "monsoon", "blackout", "frontline"]
	var seconds := float(args[2]) if args.size() > 2 else 8.0
	await process_frame
	var view: Node2D = load("res://battle.gd").new()
	root.add_child(view)
	for m in maps:
		var a := Time.get_ticks_usec()
		var problem: String = view.start({ map = m, mode = "ffa" if m != "frontline" else "front", size = 12, tickets = 500, events = int(args[3]) if args.size() > 3 else -1, bots = 9, difficulty = "hard", attract = true, tank = "striker", skin = "standard", color = 0, score_limit = 99, time_limit = 600, seed = 11 })
		print("%s: %s, start took %d ms" % [m, problem if problem else "ok", (Time.get_ticks_usec() - a) / 1000])
		var t := 0.0
		var spent := 0
		var frames := 0
		var shots := 0
		while t < seconds:
			await process_frame
			var dt := minf(root.get_process_delta_time(), 0.05)
			t += dt
			a = Time.get_ticks_usec()
			view.advance(dt, Vector2.ZERO, 0.0, 0)
			spent += Time.get_ticks_usec() - a
			frames += 1
			if t > (shots + 1) * seconds / 2 and shots < 2:
				shots += 1
				await RenderingServer.frame_post_draw
				root.get_texture().get_image().save_png("%s/%s_%d.png" % [args[0], m, shots])
		print("  %d frames, %.2f ms of script and rules per frame, %d draw calls, quads low %d mid %d high %d light %d" % [frames, spent / 1000.0 / frames, Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), view.state[S.FX_LOW], view.state[S.FX_MID], view.state[S.FX_HIGH], view.state[S.FX_LIGHT]])
	quit()
