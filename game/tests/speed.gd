extends SceneTree
# How much work is a frame? Plays with a player tank and the whole display, and prints milliseconds per frame.
#   godot --disable-vsync --resolution 2244x1008 --path game -s res://tests/speed.gd -- <ffa|front|surv> [seconds]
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
	set_.set("run_event", 0)
	await main.play()
	if args[0] == "surv": # a late wave with a bot in the tank, thunderstorm included
		main.view.core.lab(0, 13, 0)
		for i in 14: main.view.core.lab(2, [0, 1, 4, 11, 12, 13, 14, 19][i % 8], 0)
		main.view.core.lab(9, 4, 0)
		main.view.core.set_off(0)
		main.view.core.act(S.NEXT_WAVE, 0)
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
		if paused: main.resume()
		if main.view.run:
			main.view.core.lab(4, 0, 0)
			if main.view.surv(S.V_DIALOG) == S.DRAFT: main.view.core.act(S.CHOOSE, 0)
			elif main.view.surv(S.V_DIALOG) > 0: main.view.core.act(S.CLOSE, 0)
			if main.view.surv(S.V_CAN_START) > 0: main.view.core.act(S.NEXT_WAVE, 0)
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
