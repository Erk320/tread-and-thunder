class_name Buzz
# Short vibrations
static func short(ms: int) -> void:
	if Settings.vibrate: Input.vibrate_handheld(ms)

static func pattern(ms: Array) -> void: # on, off, on ...
	if not Settings.vibrate: return
	var at := 0
	for i in ms.size():
		if i % 2 == 0:
			if at == 0: Input.vibrate_handheld(ms[i])
			else: (Engine.get_main_loop() as SceneTree).create_timer(at / 1000.0).timeout.connect(Input.vibrate_handheld.bind(ms[i]))
		at += ms[i]
