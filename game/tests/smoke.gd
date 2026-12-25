extends SceneTree
# Opens every map with a different tank and skin, drives with a simulated thumb, saves one picture each.
#   godot --path game -s res://tests/smoke.gd -- <folder for the pictures>
func _initialize() -> void:
	run()

func finger(index: int, pressed: bool, at: Vector2) -> void:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.pressed = pressed
	e.position = at
	root.push_input(e)

func drag(index: int, at: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = index
	e.position = at
	root.push_input(e)

func run() -> void:
	var out := OS.get_cmdline_user_args()[0] if OS.get_cmdline_user_args() else "user://"
	var main: Node = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	var bad := 0
	for i in main.MAPS.size():
		main.map_i = i
		main.tank_i = i % 7
		main.skin_i = i % 6
		main.start()
		await process_frame
		var from: Vector2 = main.tank.position
		var furthest := 0.0
		finger(0, true, Vector2(200, 380))
		finger(1, true, Vector2(900, 380))
		for d in [Vector2(80, 40), Vector2(70, -50), Vector2(-20, 90), Vector2(90, 0)]:
			drag(0, Vector2(200, 380) + d)
			drag(1, Vector2(900, 380) + d.rotated(0.8))
			var left := 0.67 # seconds, not frames: a 165 Hz screen draws far more frames than a 60 Hz one
			while left > 0.0:
				await process_frame
				left -= root.get_process_delta_time()
				furthest = maxf(furthest, from.distance_to(main.tank.position))
		finger(0, false, Vector2.ZERO)
		finger(1, false, Vector2.ZERO)
		if DisplayServer.get_name() != "headless": root.get_texture().get_image().save_png("%s/%s.png" % [out, main.MAPS[i]])
		if furthest < 60: bad += 1
		print("%s: drove %d units%s" % [main.MAPS[i], furthest, "" if furthest >= 60 else "  <- STUCK"])
	print("smoke test: ", "ok" if bad == 0 else "%d maps failed" % bad)
	quit(bad)
