extends SceneTree
# All skins side by side, large.   godot --path game -s res://tests/skins.gd -- <picture.png> [colour number] [tank]
func _initialize() -> void:
	run()

func run() -> void:
	await process_frame
	var args := OS.get_cmdline_user_args()
	var back := ColorRect.new()
	back.color = Color("8a8468")
	back.size = root.get_visible_rect().size
	root.add_child(back)
	var data: Dictionary = Art.json("tanks")
	var colour := Color(data.ffa_colors[int(args[1]) if args.size() > 1 else 0])
	for i in data.skins.size():
		var n := Art.tank(args[2] if args.size() > 2 else "striker", data.skins[i].id, colour)
		n.position = Vector2(100 + (i % 6) * 184, 86 + (i / 6) * 166)
		n.scale = Vector2.ONE * 2.6
		Garage.set_live(n, 0.8, 0.9, 0.7)
		root.add_child(n)
	for i in 40: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(args[0])
	quit()
