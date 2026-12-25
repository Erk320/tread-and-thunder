extends SceneTree
# Films the battlefield events of Frontline up close, one after the other. Bots fight at the same time.
#   godot --path game -s res://tests/events.gd -- <folder> [kind 0-5]
const NAMES := ["truck", "tower", "logs", "silo", "bridge", "weather"]
func _initialize() -> void:
	run()

func run() -> void:
	var args := OS.get_cmdline_user_args()
	await process_frame
	var view: Node2D = load("res://battle.gd").new()
	root.add_child(view)
	for kind in range(6) if args.size() < 2 else [int(args[1])]:
		var problem: String = view.start({ map = "frontline", mode = "front", size = 8, tickets = 500, events = 1 << kind, difficulty = "hard", attract = true, tank = "striker", skin = "standard", color = 0, score_limit = 99, time_limit = 600, seed = 5 })
		if problem: print(problem); quit(1); return
		view.advance(0.016, Vector2.ZERO, 0.0, 0)
		if kind < 5: view.watch = Vector2(view.state[view.at_sites + S.P_X], view.state[view.at_sites + S.P_Y])
		var t := 0.0
		var shots := 0
		var started := false
		var after := { 0: [0.8, 11.5, 13.2], 1: [10.55, 10.8, 11.0], 2: [0.8, 11.6, 12.8], 3: [0.8, 13.5, 24], 4: [0.8, 20, 21], 5: [0.8, 15, 20] }[kind] as Array
		while t < after[2] + 0.3:
			await process_frame
			var dt := minf(root.get_process_delta_time(), 0.05)
			t += dt
			if t > 1 and not started: started = true; view.core.set_off(kind)
			view.advance(dt, Vector2.ZERO, 0.0, 0)
			if shots < 3 and t > after[shots]:
				shots += 1
				await RenderingServer.frame_post_draw
				root.get_texture().get_image().save_png("%s/%s_%d.png" % [args[0], NAMES[kind], shots])
		if kind < 5: print("%s: state at the end %d" % [NAMES[kind], view.state[view.at_sites + S.P_STATE]])
	quit()
