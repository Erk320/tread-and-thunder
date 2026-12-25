class_name Pictures
# Small pictures that are quicker to calculate than to store: lights, item pads, wall lamps, the dashes of the aim line, a round glow.
static var _made := {}

static func _paint(key: String, w: int, h: int, colour: Callable) -> Texture2D:
	if not _made.has(key):
		var im := Image.create(w, h, false, Image.FORMAT_RGBA8)
		for y in h: for x in w: im.set_pixel(x, y, colour.call(Vector2(x + 0.5, y + 0.5)))
		_made[key] = ImageTexture.create_from_image(im)
	return _made[key]

static func round_light(px: int) -> Texture2D:
	return _paint("light%d" % px, px, px, func(p: Vector2): return Color(1, 1, 1, pow(maxf(0.0, 1.0 - p.distance_to(Vector2(px, px) / 2) * 2 / px), 1.7)))

static func cone() -> Texture2D:
	return _paint("cone", 256, 160, func(p: Vector2):
		var y := p.y - 80
		var v := clampf(1 - Vector2(p.x, y).length() / 256, 0, 1) * smoothstep(0.42, 0.12, absf(atan2(y, p.x + 6))) * (0.4 + 0.6 * minf(1, p.x / 24))
		return Color(1, 1, 1, v))

static func pad() -> Texture2D: # where power-ups appear: a steel plate with four yellow marks
	return _paint("pad", 128, 128, func(p: Vector2):
		var q := (p - Vector2(64, 64)) / 2
		var r := q.length()
		if r > 26: return Color(0, 0, 0, 0)
		var light := 0.5 - 0.5 * q.normalized().dot(Vector2(0.7, 0.7))
		var c := Color("5d625c") if r > 20 else Color("3f4440") if r > 13 else Color("555a54")
		if r > 23.5 or (r > 18.6 and r < 20) or (r > 12 and r < 13): c = c.lightened(light * 0.35).darkened((1 - light) * 0.45)
		var turn := fposmod(q.angle() - 0.3, PI / 2)
		if r > 16 and r < 18 and turn < 0.97: c = Color("e0b23a")
		var bolt := fposmod(q.angle() + PI / 8, PI / 4) - PI / 8
		if Vector2(r - 22.4, bolt * 22).length() < 1.3: c = Color("8d938a")
		c.a = clampf((26 - r) * 2, 0, 1)
		return c)

static func lamp() -> Texture2D:
	return _paint("lamp", 40, 40, func(p: Vector2):
		var r := p.distance_to(Vector2(18, 18)) / 2
		if r < 4.4: return Color("fff1c9") * 1.6
		if r < 7.4: return Color("7d8794") if r > 6.4 else Color("3a3f47")
		return Color(0, 0, 0, 0.4 if p.distance_to(Vector2(22, 24)) / 2 < 7 else 0.0))

static func dashes() -> Texture2D:
	return _paint("dashes", 32, 4, func(p: Vector2): return Color(1, 1, 1, 1.0 if p.x < 16 else 0.0))

static func dot() -> Texture2D: # one small picture for all dots, much cheaper than drawing circles
	return _paint("dot", 64, 64, func(p: Vector2): return Color(1, 1, 1, clampf(31.5 - p.distance_to(Vector2(32, 32)), 0, 1)))

static func hoop() -> Texture2D:
	return _paint("hoop", 64, 64, func(p: Vector2): var r := p.distance_to(Vector2(32, 32)); return Color(1, 1, 1, clampf(minf(31.5 - r, r - 25.5), 0, 1)))

static func white(w: int, h: int) -> Texture2D:
	return _paint("white%d %d" % [w, h], w, h, func(_p): return Color.WHITE)

static func glow() -> Texture2D:
	return _paint("glow", 64, 64, func(p: Vector2): return Color(1, 1, 1, pow(maxf(0.0, 1.0 - p.distance_to(Vector2(32, 32)) / 32), 2.0)))
