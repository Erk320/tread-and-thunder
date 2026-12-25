extends SceneTree
# How much work is a frame? Plays with a player tank and the whole display, and prints milliseconds per frame.
#   godot --disable-vsync --resolution 2244x1008 --path game -s res://tests/speed.gd -- <ffa|front> [seconds]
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
	for k in { mode = args[0], map = "dunes", bots = 7 if args[0] == "ffa" else 11, front_size = 12, events = 63, difficulty = "hard" }: set_.set(k, { mode = args[0], map = "dunes", bots = 7, front_size = 12, events = 63, difficulty = "hard" }[k])
	await main.play()
	Engine.max_fps = 0
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(), true)
	var t := 0.0
	var script: Array[float] = []
	var cpu: Array[float] = []
	var gpu: Array[float] = []
	var calls := 0.0
	while t < (float(args[1]) if args.size() > 1 else 30.0):
		await process_frame
		t += minf(root.get_process_delta_time(), 0.1)
		if t < 6: continue
		if main.view.extra and t > 12 and t < 12.1: main.view.watch = Vector2(42, 26) * 64 # the busiest place
		script.append(Performance.get_monitor(Performance.TIME_PROCESS) * 1000)
		cpu.append(RenderingServer.viewport_get_measured_render_time_cpu(root.get_viewport_rid()) + RenderingServer.get_frame_setup_time_cpu())
		gpu.append(RenderingServer.viewport_get_measured_render_time_gpu(root.get_viewport_rid()))
		calls += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	for l in [["rules and script", script], ["drawing, processor", cpu], ["drawing, graphics chip", gpu]]:
		var a: Array[float] = l[1]
		var sum := 0.0
		for x in a: sum += x
		a.sort()
		print("  %-24s average %.2f ms, slowest 1 in 100: %.2f ms" % [l[0], sum / a.size(), a[int(a.size() * 0.99)]])
	print("  %d frames, %d draw calls" % [script.size(), calls / script.size()])
	quit()
