extends SceneTree
# Takes a picture of a whole map from above, without tanks, for the big map and the deploy screen.
#   godot --windowed --resolution 1120x504 --path game -s res://tests/map_picture.gd -- frontline   (or blackout)
const PX := 12 # per tile
func _initialize() -> void:
	run()

func run() -> void:
	var id: String = OS.get_cmdline_user_args()[0]
	await process_frame
	var view: Node2D = load("res://battle.gd").new()
	root.add_child(view)
	view.start({ map = id, mode = "surv" if id == "blackout" else "front", event = -2, size = 8, tickets = 500, events = 0, difficulty = "hard", attract = true, tank = "striker", skin = "standard", color = 0, score_limit = 99, time_limit = 600, seed = 5 })
	view.advance(0.016, Vector2.ZERO, 0.0, 0)
	view._screen_layer.visible = false
	view.map.sky.visible = false
	view.map.air.visible = false
	for t in view._tanks: if t.id: for part in ["node", "shade", "ghost"]: t[part].visible = false
	for m in [view._low, view._mid, view._high]: m.visible = false
	var whole: Vector2 = view.map.size()
	var scale_: float = PX / 64.0
	var out := Image.create(int(whole.x * scale_), int(whole.y * scale_), false, Image.FORMAT_RGBA8)
	var step := Vector2(1000, 400)
	for y in ceili(whole.y / step.y) + 1: for x in ceili(whole.x / step.x) + 1:
		view.watch = Vector2(x, y) * step
		view._move_camera(0.0)
		for i in 2: await process_frame
		await RenderingServer.frame_post_draw
		var im := root.get_texture().get_image()
		im.convert(Image.FORMAT_RGBA8)
		var k: float = view.zoom * im.get_width() / view.get_viewport_rect().size.x
		var corner: Vector2 = view.cam.get_screen_center_position() - Vector2(im.get_size()) / 2 / k
		im.resize(roundi(im.get_width() * scale_ / k), roundi(im.get_height() * scale_ / k), Image.INTERPOLATE_LANCZOS)
		out.blit_rect(im.get_region(Rect2i(Vector2i.ZERO, im.get_size())), Rect2i(Vector2i.ZERO, im.get_size()), Vector2i((corner * scale_).round()))
	out.convert(Image.FORMAT_RGB8)
	out.save_webp("res://art/previews/%s_map.webp" % id, true, 0.85)
	print("saved ", out.get_size())
	quit()
