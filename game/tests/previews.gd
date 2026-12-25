extends SceneTree
# Makes the small pictures of the maps for the menu. Run again after a map changes:
#   godot --path game -s res://tests/previews.gd
func _initialize() -> void:
	run()

func run() -> void:
	DirAccess.make_dir_recursive_absolute("res://art/previews")
	await process_frame
	for id in OS.get_cmdline_user_args() if OS.get_cmdline_user_args() else PackedStringArray(["dunes", "frost", "foundry", "monsoon", "blackout", "frontline"]):
		var v := SubViewport.new()
		v.disable_3d = true
		v.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		root.add_child(v)
		var sun := DirectionalLight2D.new()
		sun.rotation = 0.74
		sun.height = 0.55
		sun.energy = 0.62
		v.add_child(sun)
		var tint := CanvasModulate.new()
		tint.color = Color(0.66, 0.66, 0.7)
		v.add_child(tint)
		var m: Node2D = load("res://map_view.gd").new()
		v.add_child(m)
		m.build(id, true)
		v.size = Vector2i(m.size() * 0.5)
		m.scale = Vector2(0.5, 0.5)
		for i in 3: await process_frame
		await RenderingServer.frame_post_draw
		var im := v.get_texture().get_image()
		im.convert(Image.FORMAT_RGB8)
		im.resize(360, int(360.0 * im.get_height() / im.get_width()), Image.INTERPOLATE_LANCZOS)
		im.save_webp("res://art/previews/%s.webp" % id, true, 0.86)
		v.free()
	print("previews done")
	quit()
