extends SceneTree
# Sets off everything that can be used on a map, one after the other, checks that it starts and rests again and saves pictures to look at.
#   godot --path game -s res://tests/things.gd -- <folder> <map> [which numbers…]
func _initialize() -> void:
	run()

func run() -> void:
	var args := OS.get_cmdline_user_args()
	var id := args[1]
	await process_frame
	var view: Node2D = load("res://battle.gd").new()
	root.add_child(view)
	var problem: String = view.start({ map = id, mode = "ffa", bots = 5, difficulty = "easy", attract = true, tank = "striker", skin = "standard", color = 0, score_limit = 99, time_limit = 900, seed = 5 })
	print("%s: %s" % [id, problem if problem else "ok"])
	for i in 200: view.advance(1 / 60.0, Vector2.ZERO, 0.0, 0) # the countdown
	var list: Array = view.map.data.features
	var which: Array = Array(args.slice(2)).map(func(a): return int(a)) if args.size() > 2 else range(list.size())
	for n in which:
		var f: Dictionary = list[n]
		var o: int = int(view.state[S.THINGS]) + S.A_HEAD + n * S.PER_FEATURE
		view.watch = Vector2(view.state[o + S.X_X], view.state[o + S.X_Y])
		if f.has("zones") and f.type != "beam": view.watch = Vector2(view.map.size().x / 2, 8 * 64) if f.type == "train" else view.map.size() / 2 if f.type in ["lava", "sluice"] else (Vector2(f.zones[0][0] + f.zones[0][2] / 2.0, f.zones[0][1] + f.zones[0][3] / 2.0) * 64)
		view.core.set_off(n)
		var seen := {}
		var shots: Array = [0.1, 3.0, 4.3, 4.9, 5.5, 6.2] if f.type == "train" else [0.1, 0.7, 1.6, 2.3, 3.4, 7.0]
		var t := 0.0
		while shots:
			await process_frame
			view.advance(1 / 30.0, Vector2.ZERO, 0.0, 0)
			t += 1 / 30.0
			seen[int(view.state[int(view.state[S.THINGS]) + S.A_HEAD + n * S.PER_FEATURE + S.X_STATE])] = true
			if t >= shots[0]:
				await RenderingServer.frame_post_draw
				root.get_texture().get_image().save_png("%s/%s_%02d_%02d.png" % [args[0], id, n, int(shots.pop_front() * 10)])
		print("  %d %s states %s" % [n, f.type, seen.keys()])
	quit()
