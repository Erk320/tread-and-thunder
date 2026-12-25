class_name Weather
extends Node2D
# Dust, snow, rain or embers in front of the camera, one draw call. Lightning in the rain.
var flash := 0.0
var wind := 0.4
var _again := 0.0 # lightning flickers twice
var _kind := ""
var _mm: MultiMesh
var _p := PackedVector2Array()
var _z := PackedFloat32Array()
var _t := 0.0
var _bolt := 8.0
var _last := Vector2.INF

func _init(theme: Dictionary, amount: float) -> void:
	_kind = theme.ambient
	var n := int({ "rain": 150, "snow": 100, "dust": 80, "embers": 80, "pollen": 46, "fireflies": 44, "mist": 26 }.get(_kind, 60) * amount)
	var q := Art.quads(n, CanvasItemMaterial.new())
	(q.material as CanvasItemMaterial).light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED
	if _kind in ["embers", "fireflies"]: (q.material as CanvasItemMaterial).blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	if _kind in ["snow", "embers", "fireflies", "pollen", "mist"]: q.texture = Pictures.glow()
	add_child(q)
	_mm = q.multimesh
	_mm.visible_instance_count = n
	for i in n:
		_p.append(Vector2(randf() * 1200, randf() * 600))
		_z.append(randf_range(0.4, 1.4))
		var c := Color.WHITE
		match _kind:
			"rain": c = Color(0.78, 0.89, 0.91, 0.3)
			"snow": c = Color(1, 1, 1, 0.4 + 0.4 * _z[i] / 1.4)
			"dust": c = Color(Color(theme.dustColor), 0.24 * _z[i])
			"pollen": c = Color(1, 0.96, 0.75, 0.3 * _z[i])
			"fireflies": c = Color(0.8, 1, 0.45)
			"mist": c = Color(0.75, 0.84, 0.92, 0.035 + 0.03 * _z[i])
			_: c = Color("ffb03a") if _z[i] > 1 else Color("ff6a1a")
		_mm.set_instance_color(i, c)

func follow(cam: Vector2, dt: float) -> void:
	if _last == Vector2.INF: _last = cam
	var gone := cam - _last
	_last = cam
	_t += dt
	if _again > 0:
		_again -= dt
		if _again <= 0: flash = maxf(flash, 0.34)
	flash = maxf(0.0, flash - dt * (2.4 if flash > 0.2 else 0.8))
	var room := get_viewport_rect().size + Vector2(80, 80)
	if _kind == "rain":
		_bolt -= dt
		if _bolt <= 0 and dt > 0:
			_bolt = randf_range(9, 22)
			flash = 0.42
			_again = 0.16
			var wait := randf_range(0.3, 1.5) # the further away, the later and the softer
			get_tree().create_timer(wait, false).timeout.connect(func(): Sound.play_here("thunder", 1.0 - wait * 0.4))
	for i in _p.size():
		var z := _z[i]
		var v := Vector2.ZERO
		match _kind:
			"rain": v = Vector2(-90 - 150 * wind, 900 * (0.7 + z * 0.5))
			"snow": v = Vector2(sin(_t * 0.8 + i) * 20 + 12 + 190 * wind * wind, 58 + 30 * wind) * z
			"dust": v = Vector2((40 + 330 * wind * wind) * z, sin(_t + i) * 12)
			"embers": v = Vector2(sin(_t * 1.7 + i) * 16, -40 * z)
			"mist": v = Vector2(16 + 40 * wind, sin(_t * 0.3 + i) * 5) * z
			"pollen": v = Vector2(12 + 70 * wind * wind + sin(_t * 0.7 + i) * 10, 8 * sin(_t * 0.9 + i * 2)) * z
			"fireflies": v = Vector2(sin(_t * 0.6 + i * 1.7), cos(_t * 0.5 + i * 2.3)) * 18 * z
		var p := _p[i] + v * dt - gone * z
		p = Vector2(fposmod(p.x, room.x), fposmod(p.y, room.y))
		_p[i] = p
		var at := p - Vector2(40, 40)
		match _kind:
			"rain": _mm.set_instance_transform_2d(i, Transform2D(Vector2(0.1 + 0.17 * wind, -1) * (7.5 * z + 4), Vector2(0.6, 0.1), at))
			"dust": _mm.set_instance_transform_2d(i, Transform2D(Vector2(2 + z * 3.5, 0), Vector2(0, 0.4 + z * 0.3), at))
			"fireflies": _mm.set_instance_transform_2d(i, Transform2D(Vector2(6.5 * z * maxf(0.0, sin(_t * 1.6 + i * 1.3)), 0), Vector2(0, 6.5 * z * maxf(0.0, sin(_t * 1.6 + i * 1.3))), at))
			"mist": _mm.set_instance_transform_2d(i, Transform2D(Vector2(150 + 90 * z, 0), Vector2(0, 46 + 26 * z), at))
			"embers": _mm.set_instance_transform_2d(i, Transform2D(Vector2(3.4 * z * (0.7 + 0.3 * sin(_t * 5 + i)), 0), Vector2(0, 3.4 * z), at))
			_: _mm.set_instance_transform_2d(i, Transform2D(Vector2(1.6 + z * 2.2, 0), Vector2(0, 1.6 + z * 2.2), at))
