class_name MissionView
extends SurvView
# A mission of the campaign on the battlefield: the circle of the task, supply crates, the wreck of the plane. The rules are in core/src/mission.hpp.
const AMBER := Color("ffc83a")
var _ring := Node2D.new()
var _boxes := []
var _valley_map := false

func _init(v: BattleView) -> void:
	_valley_map = v.map.data.id == "blackout"
	super(v)
	_ring.draw.connect(_draw_ring)
	map.floor_layer.add_child(_ring)
	map.floor_layer.move_child(view._low, -1)
	if view.mission.has("wreck"):
		var w: Array = view.mission.wreck
		var to := Vector2(w[0], w[1]) * T
		line = PackedVector2Array([to - Vector2.from_angle(deg_to_rad(w[2])) * 700, to])
		_crashed()

func m(k: int) -> float:
	return view.state[int(view.surv(S.V_MISSION)) + k]

func _railway() -> void: pass # nobody laid tracks here

func _landmarks() -> void:
	if _valley_map: super()

func update(dt: float) -> void:
	_clock += dt
	if _valley_map: _landmarks_turn(dt)
	_shields(view.state)
	_ring.queue_redraw()
	_supplies()

func _supplies() -> void:
	var n := int(m(S.M_CRATES))
	var from := int(view.surv(S.V_MISSION)) + S.M_HEAD + int(m(S.M_CONVOY))
	while _boxes.size() < n:
		var s := { shade = Art.shadow("events/crate", Art.info().events.crate), box = Art.sprite(Art.lit("events/crate"), Art.info().events.crate) }
		map.floor_layer.add_child(s.shade)
		map.floor_layer.add_child(s.box)
		map.floor_layer.move_child(view._low, -1)
		_boxes.append(s)
	for i in _boxes.size():
		_boxes[i].box.visible = i < n
		_boxes[i].shade.visible = i < n
		if i >= n: continue
		_boxes[i].box.position = Vector2(view.state[from + i * 2], view.state[from + i * 2 + 1])
		_boxes[i].shade.position = _boxes[i].box.position + Vector2(5, 6)

# where to go or what to hold, and how far it is
func _draw_ring() -> void:
	if int(view.state[S.STATE]) == S.ENDED: return
	var kind := int(m(S.M_TYPE))
	var at := Vector2(m(S.M_X), m(S.M_Y))
	var r := m(S.M_R)
	if kind == S.DO and at.x > 0: r = 80
	elif kind == S.CONVOY:
		for i in 3: # a line of arrows from the first truck
			var o := S.HEAD + int(view.state[int(view.surv(S.V_MISSION)) + S.M_HEAD]) * S.PER_TANK
			if view.state[o + S.ALIVE] <= 0 or m(S.M_HALTED) > 0: break
			var n := Vector2.from_angle(view.state[o + S.ANGLE])
			var p := Vector2(view.state[o], view.state[o + 1]) + n * (62 + 22 * i + fmod(_clock * 40, 22))
			_ring.draw_polyline([p - n * 8 + n.orthogonal() * 9, p, p - n * 8 - n.orthogonal() * 9], Color(AMBER, 0.55 - 0.13 * i), 4, true)
	elif not kind in [S.GO, S.STAY, S.RACE]: return
	if at.x <= 0: return
	var pulse := 0.5 + 0.5 * sin(_clock * 3)
	_ring.draw_circle(at, r, Color(AMBER, 0.05 + 0.03 * pulse))
	var pieces := maxi(16, int(r / 9))
	for i in pieces:
		var a := i * TAU / pieces + _clock * 0.1
		_ring.draw_arc(at, r, a, a + TAU / pieces * 0.55, 4, Color(AMBER, 0.55 + 0.25 * pulse), 4)
	if kind == S.STAY: _ring.draw_arc(at, r - 9, -PI / 2, -PI / 2 + TAU * m(S.M_PROGRESS), 48, Color("7ee08a", 0.9), 6, true)

func event(e: PackedFloat32Array, i: int) -> void:
	if int(e[i]) != S.EV_MISSION:
		super(e, i)
		return
	var at := Vector2(e[i + 1], e[i + 2])
	match int(e[i + 3]):
		0: Sound.play_here("clear")
		1: Sound.play_here("spare")
		2: Sound.play_here("siren", 0.7)
		3: Sound.play_here("coin")
		5: Sound.play("alarm", at, 0.4)
