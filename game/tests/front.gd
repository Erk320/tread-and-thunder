extends SceneTree
# Plays Frontline like a person with two thumbs: drives to a sector, sends the squad, opens the map, is destroyed and comes back in another tank.
#   godot --path game -s res://tests/front.gd -- <folder> [zones|kills] [8|12] [tank]
var main: Node
var out := "user://"
var bad := 0
var way := AStarGrid2D.new()
var pictures := {}

func _initialize() -> void:
	run()

func check(ok: bool, what: String) -> void:
	if not ok: bad += 1
	print(("  ok    " if ok else "  WRONG ") + what)

func picture(name: String) -> void:
	if DisplayServer.get_name() == "headless" or pictures.has(name): return
	pictures[name] = true
	Engine.time_scale = 1
	for i in 3: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])

func finger(index: int, pressed: bool, at: Vector2) -> void:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.pressed = pressed
	e.position = at
	root.push_input(e, true)

func tap(at: Vector2) -> void:
	finger(9, true, at)
	finger(9, false, at)

func drag(index: int, at: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = index
	e.position = at
	root.push_input(e, true)

func me(k: int) -> float:
	return main.view.state[S.HEAD + main.view.player * S.PER_TANK + k]

func steer(goal: Vector2) -> void: # both thumbs, once per frame
	var v: BattleView = main.view
	var here := v.tank_at(v.player)
	var a := Vector2i(here / 64)
	var b := Vector2i(goal / 64)
	var path := way.get_id_path(a, b, true)
	var next := goal if path.size() < 3 else (Vector2(path[1]) + Vector2(0.5, 0.5)) * 64
	var left := Vector2(200, 330)
	var right := Vector2(900, 330)
	finger(0, true, left)
	drag(0, left + (next - here).limit_length(1) * (80 if here.distance_to(goal) > 60 else 0))
	var best := -1
	for i in v.names.size():
		var o := S.HEAD + i * S.PER_TANK
		if v.state[o + S.ALIVE] <= 0 or v.state[o + S.SEEN] <= 0 or v.roster[i * S.PER_ROSTER + S.R_TEAM] == 0: continue
		if best < 0 or here.distance_to(v.tank_at(i)) < here.distance_to(v.tank_at(best)): best = i
	finger(1, true, right)
	drag(1, right + ((v.tank_at(best) - here).normalized() * 60 if best >= 0 and here.distance_to(v.tank_at(best)) < 700 else Vector2(3, 0)))

func grid() -> void:
	var m: MapView = main.view.map
	way.region = Rect2i(0, 0, m.w, m.h)
	way.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	way.update()
	for y in m.h: for x in m.w: way.set_point_solid(Vector2i(x, y), m.tile(x, y) in [1, 2, 3, 9])
	for p in m.data.get("props", []): way.set_point_solid(Vector2i(int(p.tx), int(p.ty)))

func run() -> void:
	var args := OS.get_cmdline_user_args()
	if args: out = args[0]
	await process_frame
	var set_ := load("res://settings.gd")
	set_.set("file", "user://test_front%d.cfg" % OS.get_process_id())
	main = load("res://main.tscn").instantiate()
	root.add_child(main)
	await process_frame
	check(Array(main.view.core.layout()) == S.LAYOUT, "script and C++ agree on the state list")
	set_.set("mode", "front")
	set_.set("front_rule", args[1] if args.size() > 1 else "zones")
	set_.set("front_size", int(args[2]) if args.size() > 2 else 12)
	set_.set("front_tank", args[3] if args.size() > 3 else "striker")
	set_.set("tickets", 120)
	set_.set("front_kills", 30)
	set_.set("events", 63)
	var zones: bool = set_.get("front_rule") == "zones"
	main.menu.show_page("setup")
	await picture("setup")
	await main.play()
	main.controls.device = 0
	var v: BattleView = main.view
	check(v.extra != null and main.hud.front != null, "Frontline has started")
	check(v.names.size() == int(set_.get("front_size")) * 4 + 1 or v.names.size() >= int(set_.get("front_size")) * 2, "%d places for tanks and turrets" % v.names.size())
	check(v.kind_of(v.player) == set_.get("front_tank"), "it is the chosen tank")
	while v.state[S.STATE] < 1.0: await process_frame
	grid()
	var goal: Vector2 = main.hud.front.zone_at(0 if zones else 2)
	var spent := 0.0
	var ordered := false
	var died := 0
	var deployed := 0
	var stood := false
	var seen := {}
	var slowest := 0
	while main.menu.page != "result" and spent < 420:
		await process_frame
		Engine.time_scale = 8
		var dt := minf(root.get_process_delta_time(), 0.1)
		spent += dt
		for i in int(v.front(S.F_SITES)): seen[int(v.state[v.at_sites + i * S.PER_SITE])] = true
		if int(v.state[S.STATE]) != S.PLAYING: continue
		if main.hud.front.deploying:
			if deployed < died:
				deployed = died
				for f in [0, 1]: finger(f, false, Vector2(200, 330))
				await process_frame
				await picture("deploy")
				var cards: Array = main.controls.taps.duplicate()
				var before := int(v.front(S.F_DEPLOY_TANK))
				var want: int = (before + 2) % 7
				tap(cards[cards.size() - 8 + want][0].get_center()) # the last eight: seven tanks and the button
				await process_frame
				await process_frame
				check(int(v.front(S.F_DEPLOY_TANK)) == want, "a tap picks another tank")
				while main.hud.front.deploying and me(S.RESPAWN) > 0: await process_frame
				tap(main.controls.taps[-1][0].get_center())
				var wait_ := 1.0
				while me(S.ALIVE) <= 0 and wait_ > 0: await process_frame; wait_ -= root.get_process_delta_time() / Engine.time_scale
				if int(v.state[S.STATE]) == S.ENDED: print("  the match ended during the wait"); continue
				check(me(S.ALIVE) > 0 and int(me(S.CLASS)) == want, "and the button brings the player back in it")
				if me(S.ALIVE) <= 0 or int(me(S.CLASS)) != want: print("  state ", v.state[S.STATE], ", alive ", me(S.ALIVE), ", type ", me(S.CLASS), " wanted ", want, ", wait ", me(S.RESPAWN), ", screen ", main.hud.front.deploying)
				await picture("back")
			continue
		if me(S.ALIVE) <= 0:
			if died == deployed: died += 1; await picture("destroyed")
			continue
		steer(goal)
		if zones and not ordered and spent > 6:
			ordered = true
			for f in [0, 1]: finger(f, false, Vector2(200, 330))
			await process_frame
			tap(main.hud.room.position + Vector2(60, 40))
			await process_frame
			await process_frame
			check(main.hud.front.big, "a tap on the small map opens the big one")
			await picture("bigmap")
			if DisplayServer.get_name() != "headless": # the map must really be there, not an empty box
				var im := root.get_texture().get_image()
				var colours := {}
				for i in 400: colours[im.get_pixel(int(im.get_width() * (0.25 + 0.5 * (i % 20) / 20.0)), int(im.get_height() * (0.2 + 0.7 * (i / 20) / 20.0))).to_html()] = true
				check(colours.size() > 100, "the big map shows a picture (%d colours)" % colours.size())
			var target := int(v.front(S.F_SQUAD_ZONE))
			var other := 1 if target != 1 else 0
			tap(main.controls.taps[other][0].get_center())
			await process_frame
			await process_frame
			check(int(v.front(S.F_SQUAD_ZONE)) == other and int(v.front(S.F_ORDER)) == other, "a tap on a sector sends the squad there")
			check(not main.hud.front.big, "and closes the map")
			await picture("ordered")
		if zones and v.tank_at(v.player).distance_to(goal) < 150 and not stood:
			stood = true
			check(true, "the player drove to the sector (%d seconds)" % spent)
			await picture("sector")
			main.pause()
			await process_frame
			var hidden: Array = main.menu._root.find_children("*", "Button", true, false).filter(func(b): return b.flat and not b.is_queued_for_deletion())
			for i in 5: hidden[0].pressed.emit()
			await process_frame
			check(main.menu.page == "events", "five taps on the heading open the test page")
			await picture("events")
			var was := []
			for i in int(v.front(S.F_SITES)): was.append(int(v.state[v.at_sites + i * S.PER_SITE + S.P_STATE]))
			main.menu.event_test.emit(S.TOWER)
			for i in 3: await process_frame
			var now := []
			for i in int(v.front(S.F_SITES)): now.append(int(v.state[v.at_sites + i * S.PER_SITE + S.P_STATE]))
			check(not paused and now != was, "it starts the church tower")
		if ordered and stood and died < 2: goal = main.hud.front.zone_at(4 if zones else 2) # into the enemy's arms
		if died >= 2 and spent > 60 and not pictures.has("later"): await picture("later")
	Engine.time_scale = 1
	if zones: check(stood, "the player reached the sector")
	check(died > 0, "the player was destroyed %d times" % died)
	check(main.menu.page == "result", "the match ends by itself and shows the result (%d seconds)" % spent)
	print("  events that happened: ", seen.keys().size(), " sites, tickets ", v.front(S.F_TICKETS), " to ", v.front(S.F_TICKETS_RED), ", kills ", v.front(S.F_KILLS), " to ", v.front(S.F_KILLS_RED))
	await picture("result")
	main.attract()
	await process_frame
	DirAccess.remove_absolute(set_.get("file"))
	print("front test: ", "ok" if bad == 0 else "%d checks failed" % bad)
	quit(bad)
