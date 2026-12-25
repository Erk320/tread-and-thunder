extends SceneTree
# The campaign, the garage and the levels in the real game. A bot drives.
#   godot --path game -s res://tests/campaign.gd -- <folder> pages            all pages, new player and full progress
#   godot --path game -s res://tests/campaign.gd -- <folder> <mission> [sec=]  plays a mission, pictures on the way, to the result page
var main: Node
var out := ""
var bad := 0

func _initialize() -> void:
	run()

func check(ok: bool, what: String) -> void:
	if not ok: bad += 1
	print(("  ok    " if ok else "  WRONG ") + what)

func wait(seconds: float) -> void:
	while seconds > 0.0:
		await process_frame
		seconds -= minf(root.get_process_delta_time() / Engine.time_scale, 0.02)

func picture(name: String) -> void:
	await wait(0.3)
	if DisplayServer.get_name() == "headless": return
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])

func run() -> void:
	var args := OS.get_cmdline_user_args()
	out = args[0]
	await process_frame
	var file := "user://test_%s.cfg" % args[1]
	DirAccess.remove_absolute(file)
	var set_ := load("res://settings.gd")
	set_.set("file", file)
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await wait(0.8)
	check(Array(main.view.core.layout()) == S.LAYOUT, "script and C++ agree on the state list")
	if args[1] == "pages": await pages(set_)
	else: await mission(args[1], set_)
	DirAccess.remove_absolute(file)
	print("campaign test: ", "ok" if bad == 0 else "%d checks failed" % bad)
	quit(bad)

func pages(set_: Object) -> void:
	check(main.menu.page == "welcome", "a new player is offered the training")
	await picture("c_welcome")
	main.menu.back()
	await picture("c_main_new")
	for p in ["campaign", "garage", "setup"]:
		main.menu.show_page(p)
		await picture("c_%s_new" % p)
	check(not Campaign.open(2) and Campaign.open(1), "only the first mission is open")
	main.menu._tab = "more"
	main.menu.show_page("garage")
	await picture("c_more_new")
	check(Progress.level() == 1, "starts at level 1")
	set_.set("xp", 119)
	check(Progress.level() == 1, "119 points are level 1")
	set_.set("xp", 120)
	check(Progress.level() == 2, "120 points are level 2")
	set_.set("xp", 29 * 120 + 40 * 29 * 28 / 2)
	check(Progress.level() == 30, "%d points are level 30" % set_.get("xp"))
	set_.set("medals", [1, 7, 7, 7, 7, 7, 7, 7, 7])
	set_.set("lived", 63)
	check(Art.json("tanks").skins.all(func(s): return Progress.has_skin(s)), "every skin is open at the end")
	set_.set("skin", "aurora")
	for k in Progress.LOOKS: set_.set(k, 1)
	for p in ["main", "campaign", "garage"]:
		main.menu.show_page(p)
		await picture("c_%s_full" % p)
	main.menu._tab = "skin"
	main.menu.show_page("garage")
	await picture("c_skins_full")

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

# the first lessons are done with pretend thumbs, like a new player would
func lesson(step: int) -> void:
	var c: Node = main.controls
	var what: String = main.view.mission.steps[step].get("do", "") if step < main.view.mission.steps.size() else ""
	main.view.core.lab(9, -1 if what in ["drive", "shoot", "ability"] else 4, 0)
	if what == "ability":
		finger(2, true, c.ability_at[0])
		finger(2, false, c.ability_at[0])
	elif what in ["drive", "shoot"]:
		var st: Dictionary = c.drive if what == "drive" else c.aim
		var home: Vector2 = st.home
		finger(1, true, home)
		drag(1, home + Vector2(60, -14))
	else: finger(1, false, Vector2.ZERO)

func shoot_pump() -> void:
	var at: Vector2 = main.view.tank_at(main.view.player)
	var best := Vector2.INF
	for f in main.view.map.data.features:
		var c := Vector2(f.box[0] + f.box[2] / 2.0, f.box[1] + f.box[3] / 2.0) * 64
		if at.distance_to(c) < at.distance_to(best): best = c
	if at.distance_to(best) > 330: return
	main.view.core.lab(9, -1, 0)
	finger(1, false, Vector2.ZERO)
	finger(1, true, main.controls.aim.home)
	drag(1, main.controls.aim.home + (best - at).normalized() * 60)

func mission(id: String, set_: Object) -> void:
	set_.set("welcomed", true)
	var most := 400.0
	for a in OS.get_cmdline_user_args(): if a.begins_with("sec="): most = float(a.substr(4))
	main.menu.start_mission.emit(id)
	await wait(0.3)
	while not main.playing: await process_frame
	check(main.view.mission.id == id and main.view.player >= 0, "the mission runs")
	main.view.core.lab(9, 4, 0) # from now on the bot drives
	var step := -1
	var t := 0.0
	var next := 3.0
	var shots := 0
	Engine.time_scale = 6.0 # a whole mission in under a minute
	while main.playing and t < most:
		var at := int(main.view.surv(S.V_MISSION)) + S.M_STEP
		if int(main.view.state[at]) != step:
			step = int(main.view.state[at])
			if id == "training":
				Engine.time_scale = 1.0
				main.controls.device = Controls.TOUCH
				finger(1, false, Vector2.ZERO)
				await picture("lesson_%d" % step)
				lesson(step)
				Engine.time_scale = 6.0
			next = t + 2.0
		if id == "training" and Engine.get_process_frames() % 30 == 0 and main.view.mission.steps[mini(step, 6)].get("do", "") == "ability": lesson(step)
		if id == "training" and Engine.get_process_frames() % 20 == 0 and main.view.mission.steps[mini(step, 6)].get("do", "") == "thing": shoot_pump()
		if t > next:
			next = t + 25.0
			shots += 1
			await picture("m_%s_%02d" % [id, shots])
		await process_frame
		t += minf(root.get_process_delta_time(), 0.1)
	Engine.time_scale = 1.0
	check(not main.playing, "it came to an end after %d s, step %d" % [t, step + 1])
	if main.playing: return
	await wait(1.0)
	await picture("m_%s_result" % id)
	print("  won %s, medals %d, xp %d" % [main.view.core.mission_result(), Campaign.medals(Campaign.number(id)), set_.get("xp")])
	check(main.menu.page == "result", "the result page is there")
	check(set_.get("xp") > 0 or not main.view.core.mission_result().won, "it brought points")
	main.attract()
	await wait(0.2)
	check(main.menu.page == "main", "back to the start page")
