extends SceneTree
# Loads every script, so a mistake shows within a second:  godot --headless --path game -s res://tests/check.gd
func _initialize() -> void:
	var bad := 0
	for dir in ["res://", "res://tests/"]:
		for f in DirAccess.get_files_at(dir):
			if f.ends_with(".gd") and not (load(dir + f) as GDScript).can_instantiate(): bad += 1; print("cannot be used: ", dir, f)
	print("all scripts compiled" if not bad else "%d scripts not compiled" % bad)
	quit(bad)
