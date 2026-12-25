class_name Sound
extends Node
# Plays the sounds of tools/make_sounds.py and the music of tools/make_music.py. Sounds in the battle come from their place: far away is quiet and dull, left is left.
# soundscape.gd decides what is heard all the time: engines, weather, places and how hot the music gets.
const FAR := 1600.0
const DULL := 720.0 # from here on a sound loses its edge
const GAP := 0.045 # the same sound twice within this time is one sound
const LOUD := { shoot_scout = 0.42, shoot_striker = 0.5, shoot_titan = 0.62, shoot_guardian = 0.48, shoot_sapper = 0.48, shoot_longbow = 0.6, shoot_turret = 0.34, shoot_machine = 0.36, shoot_cannon = 0.52, explosion = 0.72, explosion_big = 0.9, barrage = 0.6,
	engine_light = 0.3, engine_light_run = 0.34, engine_medium = 0.34, engine_medium_run = 0.36, engine_heavy = 0.42, engine_heavy_run = 0.42, engine_machine = 0.24, engine_machine_run = 0.3,
	wall = 0.5, hit = 0.6, hit_me = 0.75, hitmark = 0.42, kill = 0.6, ricochet = 0.45, shut = 0.6, crate = 0.7, thunder = 0.8, lob = 0.7, plane = 0.8, siren = 0.5, hiss = 0.8, collapse = 0.95, roll = 0.8, capture = 0.7, lost = 0.6,
	coin = 0.3, wave = 0.7, clear = 0.7, boss = 0.9, rev = 0.7, emp = 0.8, arc = 0.5, crit = 0.6, bolt = 1.0, quake = 0.9, burst = 0.8, clang = 0.6, throw = 0.5, alarm = 0.5, horn = 0.8, honk_1 = 0.7, honk_2 = 0.8, honk_3 = 0.6, wind = 0.6, train = 0.7,
	ready = 0.5, splash = 0.6, rubble = 0.5, well = 0.8, slow = 0.7, open = 0.9, mirage = 0.7, gaze = 0.8, beam = 0.5, hum = 0.35, fire = 0.5, rain = 0.7, glass = 0.6, gong = 0.9 }
# the layers of each song, from calm to hot, and between which heat each one fades in
const SONGS := {
	menu = [["menu", -1, 0]], victory = [["victory", -1, 0]], defeat = [["defeat", -1, 0]],
	battle = [["battle_calm", -1, 0], ["battle_drive", 0.12, 0.3], ["battle_heat", 0.45, 0.75]],
	valley = [["valley_calm", -1, 0], ["valley_drive", 0.12, 0.3], ["valley_heat", 0.45, 0.75]],
	boss = [["boss_base", -1, 0], ["boss_rage", 0.35, 0.6]],
}
static var me: Sound
var _here: Array[AudioStreamPlayer] = []
var _there: Array[AudioStreamPlayer2D] = []
var _last := {}
var _streams := {}
var _music: Array[AudioStreamPlayer] = [AudioStreamPlayer.new(), AudioStreamPlayer.new()] # one plays, the other fades out
var _song := ""
var _heat := 0.0
var _duck := 1.0 # the music steps back while the game is paused
var _loops := {} # sounds that go on and on: wind, a train, engines

func _ready() -> void:
	me = self
	process_mode = Node.PROCESS_MODE_ALWAYS
	for bus in ["Effects", "Music", "Distant"]:
		if AudioServer.get_bus_index(bus) >= 0: continue
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, bus)
		if bus == "Distant":
			AudioServer.set_bus_send(AudioServer.bus_count - 1, "Effects")
			var f := AudioEffectLowPassFilter.new()
			f.cutoff_hz = 1300
			AudioServer.add_bus_effect(AudioServer.bus_count - 1, f)
	if AudioServer.get_bus_effect_count(0) == 0: AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())
	for i in 6:
		var p := AudioStreamPlayer.new()
		p.bus = "Effects"
		add_child(p)
		_here.append(p)
	for i in 24:
		var p := AudioStreamPlayer2D.new()
		p.bus = "Effects"
		p.max_distance = FAR
		p.attenuation = 2.0
		p.panning_strength = 0.8
		add_child(p)
		_there.append(p)
	for p in _music:
		p.bus = "Music"
		p.volume_linear = 0
		add_child(p)
	volumes()

func volumes() -> void:
	AudioServer.set_bus_mute(0, Settings.mute)
	for b in [["Effects", Settings.sound * 1.35], ["Music", Settings.music * 1.5]]: AudioServer.set_bus_volume_linear(AudioServer.get_bus_index(b[0]), b[1])

func _stream(name: String, loop := false) -> AudioStreamWAV:
	if not _streams.has(name):
		var s: AudioStreamWAV = load("res://sound/%s.wav" % name)
		if loop:
			s.loop_mode = AudioStreamWAV.LOOP_FORWARD
			s.loop_begin = 0
			s.loop_end = int(s.get_length() * s.mix_rate)
		_streams[name] = s
	return _streams[name]

func _ok(name: String) -> bool:
	var now := Time.get_ticks_msec() / 1000.0
	if now - _last.get(name, -1.0) < GAP: return false
	_last[name] = now
	return true

# a sound somewhere in the battle
static func play(name: String, at: Vector2, volume := 1.0) -> void:
	if not me or not me._ok(name): return
	var best := me._there[0]
	for p in me._there:
		if not p.playing: best = p; break
		if me._left(p) < me._left(best): best = p # all busy: take the one that is nearly over
	best.stream = me._stream(name)
	best.position = at
	best.bus = "Distant" if me._ear().distance_to(at) > DULL else "Effects"
	best.volume_linear = volume * LOUD.get(name, 1.0)
	best.pitch_scale = randf_range(0.94, 1.07)
	best.play()

func _left(p: AudioStreamPlayer2D) -> float:
	return p.stream.get_length() - p.get_playback_position()

func _ear() -> Vector2: # the middle of the picture
	var cam := get_viewport().get_camera_2d()
	return cam.get_screen_center_position() if cam else Vector2.ZERO

# a sound for the player only
static func play_here(name: String, volume := 1.0) -> void:
	if not me or not me._ok(name): return
	for p in me._here:
		if p.playing: continue
		p.stream = me._stream(name)
		p.volume_linear = volume * LOUD.get(name, 1.0)
		p.play()
		return

# a sound that keeps going; volume 0 = stop
static func loop(name: String, volume: float, pitch := 1.0) -> void:
	if me: me._loop(name, name, volume, pitch, Vector2.INF)

# the same from a place; "voice" tells apart several of them, like the engines of three tanks
static func loop_at(voice: String, name: String, at: Vector2, volume: float, pitch := 1.0) -> void:
	if me: me._loop(voice, name, volume, pitch, at)

func _loop(voice: String, name: String, volume: float, pitch: float, at: Vector2) -> void:
	if not _loops.has(voice):
		if volume <= 0.01: return
		var n: Node = AudioStreamPlayer.new() if at == Vector2.INF else AudioStreamPlayer2D.new()
		n.bus = "Effects"
		if at != Vector2.INF:
			n.max_distance = 1000.0
			n.attenuation = 1.6
			n.panning_strength = 0.8
		add_child(n)
		_loops[voice] = n
	var p: Node = _loops[voice]
	if volume <= 0.01:
		if p.playing:
			p.volume_linear = lerpf(p.volume_linear, 0.0, 0.2)
			if p.volume_linear < 0.01: p.stop()
		return
	if p.stream != _stream(name, true): p.stream = _stream(name, true)
	if at != Vector2.INF: p.position = at
	p.volume_linear = lerpf(p.volume_linear, volume * LOUD.get(name, 1.0), 0.12) if p.playing else 0.02
	p.pitch_scale = lerpf(p.pitch_scale, pitch, 0.14) if p.playing else pitch
	if not p.playing: p.play(randf() * p.stream.get_length())

static func quiet() -> void: # while the game waits
	if me: for p in me._loops.values(): p.stop()

# ---------- music ----------
func _song_of(name: String) -> AudioStreamSynchronized:
	if not _streams.has("song " + name):
		var all := AudioStreamSynchronized.new()
		var list: Array = SONGS[name]
		all.stream_count = list.size()
		for i in list.size():
			var s: AudioStreamOggVorbis = load("res://sound/music/%s.ogg" % list[i][0])
			s.loop = not name in ["victory", "defeat"]
			all.set_sync_stream(i, s)
			all.set_sync_stream_volume(i, 0.0 if i == 0 else -60.0)
		_streams["song " + name] = all
	return _streams["song " + name]

static func music(name: String) -> void:
	if not me or me._song == name: return
	me._song = name
	me._music.reverse()
	var p := me._music[0]
	p.stop()
	if name == "": return
	p.stream = me._song_of(name)
	p.volume_linear = 0.0 if me._music[1].playing else 1.0
	p.play()

# 0 = nothing happens, 1 = everything at once
static func heat(v: float) -> void:
	if me: me._heat = v

static func duck(on: bool) -> void:
	if me: me._duck = 0.4 if on else 1.0

func _process(dt: float) -> void:
	for i in 2: # the new song comes, the old one goes
		var p := _music[i]
		if not p.playing: continue
		p.volume_linear = move_toward(p.volume_linear, _duck if i == 0 and _song else 0.0, dt / (0.9 if i == 0 else 1.6))
		if i == 1 and p.volume_linear <= 0: p.stop()
	if _song and _music[0].playing:
		var all := _music[0].stream as AudioStreamSynchronized
		var list: Array = SONGS[_song]
		for i in list.size():
			var want := 1.0 if list[i][1] < 0 else smoothstep(list[i][1], list[i][2], _heat)
			var now := db_to_linear(all.get_sync_stream_volume(i))
			all.set_sync_stream_volume(i, linear_to_db(maxf(0.001, move_toward(now, want, dt / 1.4))))
