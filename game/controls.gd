class_name Controls
extends Node
# Turns fingers, keyboard and mouse, or a game controller into one drive direction, one aim direction and a few flags.
# Fingers: the first touch on the left half drives, on the right half aims; past a third of the way it also fires. A quick tap fires once at the nearest enemy.
signal pause_pressed
signal score_pressed
signal map_pressed
signal order_pressed(zone: int) # keys 1 to 6
signal next_pressed # key N
signal shop_pressed # key B
signal horn_pressed # key H, or a tap on the own tank
signal pad_pressed(way: Vector2i) # the cross of a game controller; (0, 0) = its A button while the sticks are off
const TAP_TIME := 0.23
const TAP_MOVE := 16.0
const FIRE_AT := 0.35
const DEAD := 0.18 # of a game controller's sticks
enum { TOUCH, KEYS, PAD }
var device := TOUCH if DisplayServer.is_touchscreen_available() else KEYS
var active := false
var radius := 70.0
var drive := { finger = -1, base = Vector2.ZERO, now = Vector2.ZERO, home = Vector2.ZERO, v = Vector2.ZERO }
var aim := { finger = -1, base = Vector2.ZERO, now = Vector2.ZERO, home = Vector2.ZERO, v = Vector2.ZERO }
var ability_at: Array[Vector2] = [Vector2.ZERO, Vector2.ZERO, Vector2.ZERO] # around the stick that aims
var ability_r := 38.0
var ability_down := -1 # the finger is on this one
var abilities := 1 # how many the player has; more than one only in Survival
var pause_box := Rect2()
var score_box := Rect2()
var taps := [] # [Rect2, what to do]: other places that can be tapped, filled again for every picture
var sticks := true # off while a map or the deploy screen covers the battle
var mouse := Vector2.ZERO
var angle := 0.0
var flags := 0
var move := Vector2.ZERO
var _tap := false
var _ability := 0 # one bit for each that was pressed
var _down_at := 0.0
var tank_at_ := Vector2.ZERO # where the player's tank is on the screen
var _busy := false # the mouse button went down on something else than the battlefield

func layout(room: Rect2) -> void: # room = the screen without the camera hole and the rounded corners
	radius = 66.0 * Settings.stick_size
	var side := Vector2(radius + 40 + Settings.stick_in * 120, -radius - 44 - Settings.stick_up * 110)
	var left := room.position + Vector2(0, room.size.y) + side
	var right := room.end + Vector2(-side.x, side.y)
	drive.home = right if Settings.left_handed else left
	aim.home = left if Settings.left_handed else right
	ability_r = 36.0 * Settings.stick_size
	var way := radius + ability_r + 21
	for i in 3:
		var a := deg_to_rad([-16.0, 27.0, 70.0][i])
		ability_at[i] = aim.home + Vector2((1 if Settings.left_handed else -1) * cos(a), -sin(a)) * way

func release() -> void:
	for st in [drive, aim]: st.finger = -1; st.v = Vector2.ZERO
	_tap = false
	_ability = 0
	ability_down = -1

func _unhandled_input(e: InputEvent) -> void:
	if not active: return
	if e is InputEventScreenTouch:
		device = TOUCH
		if e.pressed: _finger_down(e.index, e.position)
		else: _finger_up(e.index)
	elif e is InputEventScreenDrag:
		for st in [drive, aim]:
			if st.finger != e.index: continue
			st.now = e.position
			var d: Vector2 = st.now - st.base
			if d.length() > radius * 1.3: st.base = st.now - d.limit_length(radius * 1.3) # the stick follows a thumb that wanders
			st.v = (d / radius).limit_length()
	elif e is InputEventMouse and e.device != InputEvent.DEVICE_ID_EMULATION:
		mouse = e.position
		if e is InputEventMouseButton and e.pressed:
			device = KEYS
			if pause_box.has_point(mouse): pause_pressed.emit()
			elif _tapped(mouse): _busy = true
			elif score_box.has_point(mouse): score_pressed.emit()
			elif e.button_index == MOUSE_BUTTON_RIGHT and sticks: _ability |= 1
		elif device == TOUCH and e is InputEventMouseMotion and e.relative.length() > 3: device = KEYS
	elif e is InputEventKey:
		device = KEYS
		if e.pressed and not e.echo:
			if e.keycode == KEY_ESCAPE or e.keycode == KEY_P: pause_pressed.emit()
			elif e.keycode == KEY_TAB: score_pressed.emit()
			elif e.physical_keycode == KEY_M: map_pressed.emit()
			elif e.physical_keycode >= KEY_1 and e.physical_keycode <= KEY_6: order_pressed.emit(e.physical_keycode - KEY_1)
			elif e.physical_keycode == KEY_N: next_pressed.emit()
			elif e.physical_keycode == KEY_B: shop_pressed.emit()
			elif e.physical_keycode == KEY_H: horn_pressed.emit()
			elif e.physical_keycode in [KEY_SHIFT, KEY_Q]: _ability |= 1
			elif e.physical_keycode == KEY_E: _ability |= 2 if abilities > 1 else 1
			elif e.physical_keycode in [KEY_R, KEY_F] and abilities > 2: _ability |= 4
	elif e is InputEventJoypadButton and e.pressed:
		device = PAD
		if e.button_index == JOY_BUTTON_START: pause_pressed.emit()
		elif e.button_index == JOY_BUTTON_BACK: score_pressed.emit()
		elif e.button_index >= JOY_BUTTON_DPAD_UP and e.button_index <= JOY_BUTTON_DPAD_RIGHT: pad_pressed.emit([Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT][e.button_index - JOY_BUTTON_DPAD_UP])
		elif e.button_index == JOY_BUTTON_LEFT_STICK: horn_pressed.emit()
		elif not sticks:
			if e.button_index == JOY_BUTTON_A: pad_pressed.emit(Vector2i.ZERO)
		elif e.button_index == JOY_BUTTON_RIGHT_SHOULDER: _ability |= 1
		elif e.button_index == JOY_BUTTON_LEFT_SHOULDER: _ability |= 2 if abilities > 1 else 1
		elif e.button_index == JOY_BUTTON_A: _ability |= 4 if abilities > 2 else 1
	elif e is InputEventJoypadMotion and absf(e.axis_value) > 0.4: device = PAD

func _tapped(at: Vector2) -> bool:
	for t in taps:
		if t[0].has_point(at): t[1].call(); return true
	return false

func _finger_down(index: int, at: Vector2) -> void:
	if pause_box.has_point(at): pause_pressed.emit(); return
	if _tapped(at): return
	if not sticks: return
	if score_box.has_point(at): score_pressed.emit(); return
	for i in abilities: if at.distance_to(ability_at[i]) < ability_r + (10 if abilities == 1 else 6):
		_ability |= 1 << i
		ability_down = i
		return
	var left := at.x < get_viewport().get_visible_rect().size.x / 2
	var st := drive if left != Settings.left_handed else aim
	if st.finger >= 0: return
	st.finger = index
	st.base = at
	st.now = at
	st.v = Vector2.ZERO
	if st == aim or drive.finger < 0 or aim.finger < 0: _down_at = Time.get_ticks_msec() / 1000.0

func _finger_up(index: int) -> void:
	ability_down = -1
	for st in [drive, aim]:
		if st.finger != index: continue
		if Settings.horn and Time.get_ticks_msec() / 1000.0 - _down_at < TAP_TIME and st.now.distance_to(st.base) < TAP_MOVE and st.base.distance_to(tank_at_) < 40: horn_pressed.emit()
		elif st == aim and Time.get_ticks_msec() / 1000.0 - _down_at < TAP_TIME and st.now.distance_to(st.base) < TAP_MOVE: _tap = true
		st.finger = -1
		st.v = Vector2.ZERO

static func _stick(x: JoyAxis, y: JoyAxis) -> Vector2:
	var v := Vector2(Input.get_joy_axis(0, x), Input.get_joy_axis(0, y))
	return v.normalized() * clampf((v.length() - DEAD) / (1 - DEAD), 0, 1) if v.length() > DEAD else Vector2.ZERO

# works out move, angle and flags for this frame; tank_at = where the player's tank is on the screen
func read(tank_at: Vector2) -> void:
	tank_at_ = tank_at
	flags = S.ASSIST if Settings.aim_help else 0
	match device:
		TOUCH:
			move = drive.v if drive.v.length() > 0.12 else Vector2.ZERO
			if aim.finger >= 0 and aim.v.length() > 0.2:
				angle = aim.v.angle()
				flags |= S.AIMING_FLAG
				if aim.v.length() > FIRE_AT: flags |= S.FIRE
		KEYS:
			move = Vector2(int(Input.is_physical_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT)) - int(Input.is_physical_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT)),
				int(Input.is_physical_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN)) - int(Input.is_physical_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP))).limit_length()
			angle = (mouse - tank_at).angle()
			flags = S.AIMING_FLAG | S.MOUSE
			var pressed := Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)
			if not pressed: _busy = false
			if (pressed and not _busy) or Input.is_key_pressed(KEY_SPACE): flags |= S.FIRE
		PAD:
			move = _stick(JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y)
			var v := _stick(JOY_AXIS_RIGHT_X, JOY_AXIS_RIGHT_Y)
			flags |= S.PAD
			if v.length() > 0.2:
				angle = v.angle()
				flags |= S.AIMING_FLAG
				if v.length() > 0.6: flags |= S.FIRE
			if Input.get_joy_axis(0, JOY_AXIS_TRIGGER_RIGHT) > 0.4: flags |= S.FIRE
	if not sticks:
		move = Vector2.ZERO
		flags &= ~(S.FIRE | S.AIMING_FLAG)
	if _tap: flags |= S.TAP
	if _ability & 1: flags |= S.ABILITY
	if _ability & 2: flags |= S.ABILITY_2
	if _ability & 4: flags |= S.ABILITY_3
	_tap = false
	_ability = 0
