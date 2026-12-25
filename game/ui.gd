class_name Ui
# Colours, fonts and building blocks shared by the menus and the battle display.
const CREAM := Color("efe3c2")
const INK := Color("2a271f")
const INK2 := Color("5b5442")
const KRAFT := Color("dccca3")
const GUN := Color("34332b")
const RED := Color("e2412b")
const GOLD := Color("ffd23a")
const BLUE_TEXT := Color("8fc0ff")
const RED_TEXT := Color("ff9a90")
const TEAM := [Color("3b7ff0"), Color("e5463a")]
static var bold: Font = preload("res://fonts/Barlow_Condensed_700.woff2")
static var medium: Font = preload("res://fonts/Barlow_Condensed_500.woff2")
static var title: Font = preload("res://fonts/Black_Ops_One_400.woff2")
static var _theme: Theme

static func box(colour: Color, corner := 6, border := Color.TRANSPARENT, width := 0, pad := Vector2(16, 8), foot := 0) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = colour
	b.set_corner_radius_all(corner)
	b.border_color = border
	b.set_border_width_all(width)
	if foot: b.border_width_bottom = foot
	b.content_margin_left = pad.x
	b.content_margin_right = pad.x
	b.content_margin_top = pad.y
	b.content_margin_bottom = pad.y
	return b

static func theme() -> Theme:
	if _theme: return _theme
	for f in [bold, medium, title]: f.set_cache_capacity(400, 64) # remembers the shape of texts that are drawn again and again
	var t := Theme.new()
	t.default_font = bold
	t.default_font_size = 20
	var kinds := { "Button": [GUN, CREAM], "Primary": [RED, Color.WHITE], "Card": [Color("cfbe90"), INK], "Quiet": [Color(0, 0, 0, 0), INK] }
	for k in kinds:
		var c: Color = kinds[k][0]
		var ink: Color = kinds[k][1]
		if k != "Button": t.set_type_variation(k, "Button")
		var flat: bool = k == "Quiet"
		var pad := Vector2(6, 6) if k == "Card" else Vector2(16, 8)
		t.set_stylebox("normal", k, box(c, 6, c.darkened(0.35), 0 if flat else 1, pad, 0 if flat else 4))
		t.set_stylebox("hover", k, box(c.lightened(0.06) if not flat else Color(0, 0, 0, 0.08), 6, c.darkened(0.35), 0 if flat else 1, pad, 0 if flat else 4))
		var down := box(c.darkened(0.12), 6, c.darkened(0.45), 0 if flat else 1, pad, 0 if flat else 1)
		if k == "Card": down = box(Color("f1e6c8"), 6, RED, 3, pad)
		t.set_stylebox("pressed", k, down)
		t.set_stylebox("hover_pressed", k, down)
		t.set_stylebox("disabled", k, box(Color(c, 0.4), 6, Color.TRANSPARENT, 0, pad))
		t.set_stylebox("focus", k, box(Color.TRANSPARENT, 8, GOLD, 3, pad))
		for s in ["font_color", "font_hover_color", "font_focus_color", "font_pressed_color", "font_hover_pressed_color"]: t.set_color(s, k, ink)
	t.set_color("font_color", "Label", INK)
	t.set_color("font_disabled_color", "Card", Color(INK2, 0.75))
	t.set_stylebox("panel", "PanelContainer", box(KRAFT, 10, Color("8a7a52"), 2, Vector2(18, 14)))
	t.set_stylebox("slider", "HSlider", box(Color("8a7a52"), 4, Color.TRANSPARENT, 0, Vector2(0, 5)))
	t.set_stylebox("grabber_area", "HSlider", box(RED, 4, Color.TRANSPARENT, 0, Vector2(0, 5)))
	t.set_stylebox("grabber_area_highlight", "HSlider", box(RED, 4, Color.TRANSPARENT, 0, Vector2(0, 5)))
	var knob := Image.create(30, 30, false, Image.FORMAT_RGBA8)
	for y in 30: for x in 30: knob.set_pixel(x, y, Color(GUN if Vector2(x - 14.5, y - 14.5).length() < 11 else CREAM, clampf(14.5 - Vector2(x - 14.5, y - 14.5).length(), 0, 1)))
	for s in ["grabber", "grabber_highlight", "grabber_disabled"]: t.set_icon(s, "HSlider", ImageTexture.create_from_image(knob))
	t.set_stylebox("scroll", "VScrollBar", box(Color(0, 0, 0, 0.08), 3, Color.TRANSPARENT, 0, Vector2(3, 3)))
	t.set_stylebox("grabber", "VScrollBar", box(Color("8a7a52"), 3, Color.TRANSPARENT, 0, Vector2(3, 3)))
	_theme = t
	return t

static func tr_(text: String) -> String: # for scripts that are not part of the scene
	return TranslationServer.translate(text)

static func label(text: String, size := 20, colour := INK, font: Font = null) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	if font: l.add_theme_font_override("font", font)
	return l

static func button(text: String, done: Callable, kind := "", size := Vector2(0, 52)) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = size
	if kind: b.theme_type_variation = kind
	b.pressed.connect(func(): Sound.play_here("click", 0.8); done.call())
	return b

static func row(parts: Array, gap := 8, vertical := false) -> BoxContainer:
	var r := BoxContainer.new()
	r.vertical = vertical
	r.add_theme_constant_override("separation", gap)
	for p in parts: r.add_child(p)
	return r

static func wide(c: Control, share := 1.0) -> Control:
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.size_flags_stretch_ratio = share
	return c

# the part of the screen that is not behind the camera hole or rounded corners
static func room(v: Viewport) -> Rect2:
	var full := v.get_visible_rect()
	if OS.get_name() != "Android": return full
	var safe := Rect2(DisplayServer.get_display_safe_area())
	var win := Vector2(DisplayServer.window_get_size())
	if win.x <= 0 or safe.size.x <= 0: return full
	var k := full.size / win
	var side := maxf(safe.position.x, win.x - safe.end.x) * k.x # the same on both sides, so both thumbs reach equally far
	return Rect2(side, safe.position.y * k.y, full.size.x - side * 2, minf(safe.size.y * k.y, full.size.y - safe.position.y * k.y))
