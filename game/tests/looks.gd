extends SceneTree
# Flag, tread marks, own explosions, wrecks and live skins in a real battle.   godot --path game -s res://tests/looks.gd -- <folder> <map> <skin> <number of each look> [tdm]
func _initialize() -> void:
	run()

func run() -> void:
	var args := OS.get_cmdline_user_args()
	await process_frame
	var file := "user://test_looks_%s_%s.cfg" % [args[1], args[2]]
	var set_ := load("res://settings.gd")
	set_.set("file", file)
	set_.set("welcomed", true)
	set_.set("xp", 30000)
	set_.set("medals", [1, 7, 7, 7, 7, 7, 7, 7, 7])
	set_.set("lived", 63)
	set_.set("skin", args[2])
	set_.set("map", args[1])
	set_.set("mode", args[4] if args.size() > 4 else "ffa")
	set_.set("bots", 9)
	set_.set("difficulty", "easy")
	var main: Node = load("res://main.tscn").instantiate()
	root.add_child(main)
	for k in Progress.LOOKS: set_.set(k, mini(int(args[3]), Progress.options(k).size() - 1))
	await create_timer(0.5).timeout
	await main.play()
	main.controls.device = Controls.TOUCH
	var t := 0.0
	var shots := 0
	var last := 0
	while t < 40 and shots < 3:
		await process_frame
		t += root.get_process_delta_time()
		var me: Vector2 = main.view.tank_at(main.view.player)
		var best := Vector2.INF
		for i in main.view._tanks.size():
			var o: int = S.HEAD + i * S.PER_TANK
			if i != main.view.player and main.view.state[o + S.ALIVE] > 0 and main.view.state[o + S.SEEN] > 0 and main.view.roster[i * S.PER_ROSTER + S.R_TEAM] != 0 and me.distance_to(main.view.tank_at(i)) < me.distance_to(best): best = main.view.tank_at(i)
		main.controls.drive.v = Vector2.from_angle(t * 0.8)
		main.controls.aim.finger = 5 if best != Vector2.INF else -1
		main.controls.aim.base = main.controls.aim.home
		main.controls.aim.now = main.controls.aim.home
		main.controls.aim.v = (best - me).normalized() if best != Vector2.INF else Vector2.ZERO
		var kills := int(main.view.core.results()[main.view.player * S.PER_RESULT + S.T_KILLS])
		if kills > last or (t > 38 and not shots):
			last = kills
			shots += 1
			main.view.honk()
			main.controls.aim.finger = -1
			main.controls.aim.v = Vector2.ZERO
			main.controls.drive.v = Vector2.ZERO
			await create_timer(1.9).timeout
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/look_%s_%s_%d.png" % [args[0], args[1], args[2], shots])
	print("kills %d in %d s" % [last, t])
	DirAccess.remove_absolute(file)
	quit()
