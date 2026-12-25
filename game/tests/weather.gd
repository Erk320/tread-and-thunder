extends SceneTree
# Wind, mist, blasts on land and in water, fire at night: pictures of one map.
#   godot --windowed --resolution 1344x605 --path game -s res://tests/weather.gd -- <folder> <map>
func _initialize() -> void:
	run()

func run() -> void:
	var args := OS.get_cmdline_user_args()
	await process_frame
	var view: Node2D = load("res://battle.gd").new()
	root.add_child(view)
	view.start({ map = args[1], mode = "ffa" if args[1] != "frontline" else "front", size = 8, tickets = 500, events = -1, bots = 7, difficulty = "hard", attract = true, tank = "striker", skin = "standard", color = 0, score_limit = 99, time_limit = 600, seed = 11 })
	# a place with a tree, and one with water if there is any
	var map: Node2D = view.map
	var spots: Array[Vector2] = []
	var middle: Vector2 = map.size() / 2
	var trees: Array = map._trees.map(func(s): return s.position)
	trees.sort_custom(func(a, b): return a.distance_to(middle) < b.distance_to(middle))
	if trees: spots.append(trees[0])
	else: spots.append(middle)
	var best := Vector2.INF
	for y in map.h: for x in map.w:
		var at := Vector2(x + 0.5, y + 0.5) * 64
		if map.tile(x, y) == 3 and map.tile(x + 1, y) == 3 and map.tile(x - 1, y) == 3 and at.distance_to(middle) < best.distance_to(middle): best = at
	if best != Vector2.INF: spots.append(best)
	for k in spots.size():
		view.watch = spots[k]
		var t := 0.0
		var done := 0
		while t < 5.0:
			await process_frame
			var dt := minf(root.get_process_delta_time(), 0.05)
			t += dt
			view.advance(dt, Vector2.ZERO, 0.0, 0)
			if done == 0 and t > 2.0:
				for q in [Vector2(-95, 80), Vector2(110, 96)]: view.core.lab(16, spots[k].x + (q.x if k == 0 else q.x * 0.4), spots[k].y + (q.y if k == 0 else 0.0))
				done = 1
			for n in 3: if done == n + 1 and t > [2.25, 2.7, 4.2][n]:
				done += 1
				await RenderingServer.frame_post_draw
				root.get_texture().get_image().save_png("%s/x_%s_%d%d.png" % [args[0], args[1], k, n])
	quit()
