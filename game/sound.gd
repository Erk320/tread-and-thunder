class_name Sound
extends Node
# Plays the sounds made by tools/make_sounds.py. Sounds in the battle come from their place: far away is quiet, left is left.
const FAR := 1500.0
const GAP := 0.045 # the same sound twice within this time is one sound
const LOUD := { shoot_scout = 0.5, shoot_striker = 0.55, shoot_titan = 0.62, explosion = 0.75, explosion_big = 0.9, barrage = 0.6, engine = 0.16, wall = 0.6, hit = 0.65, ricochet = 0.5, crate = 0.7, thunder = 0.8, lob = 0.7, plane = 0.8, siren = 0.5, hiss = 0.8, collapse = 0.95, roll = 0.8, capture = 0.7, lost = 0.6,
	coin = 0.3, wave = 0.7, clear = 0.7, boss = 0.9, rev = 0.7, emp = 0.8, arc = 0.5, crit = 0.6, bolt = 1.0, quake = 0.9, burst = 0.8, clang = 0.6, throw = 0.5, alarm = 0.5, horn = 0.8, wind = 0.6, train = 0.7 }
static var me: Sound
var _here: Array[AudioStreamPlayer] = []
var _there: Array[AudioStreamPlayer2D] = []
var _last := {}
var _streams := {}
var _engine := AudioStreamPlayer.new()
var _music := AudioStreamPlayer.new()
var _song := ""
var _loops := {} # sounds that go on and on: wind, a train

func _ready() -> void:
	me = self
	process_mode = Node.PROCESS_MODE_ALWAYS
	for bus in ["Effects", "Music"]:
		if AudioServer.get_bus_index(bus) >= 0: continue
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, bus)
	if AudioServer.get_bus_effect_count(0) == 0: AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())
	for i in 6:
		var p := AudioStreamPlayer.new()
		p.bus = "Effects"
		add_child(p)
		_here.append(p)
	for i in 20:
		var p := AudioStreamPlayer2D.new()
		p.bus = "Effects"
		p.max_distance = FAR
		p.attenuation = 2.0
		p.panning_strength = 0.8
		add_child(p)
		_there.append(p)
	_engine.bus = "Effects"
	_music.bus = "Music"
	add_child(_engine)
	add_child(_music)
	volumes()

func volumes() -> void:
	AudioServer.set_bus_mute(0, Settings.mute)
	for b in [["Effects", Settings.sound], ["Music", Settings.music]]: AudioServer.set_bus_volume_linear(AudioServer.get_bus_index(b[0]), b[1])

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
		if p.get_playback_position() > best.get_playback_position(): best = p # all busy: take the one that started first
	best.stream = me._stream(name)
	best.position = at
	best.volume_linear = volume * LOUD.get(name, 1.0)
	best.pitch_scale = randf_range(0.94, 1.07)
	best.play()

# a sound for the player only
static func play_here(name: String, volume := 1.0) -> void:
	if not me or not me._ok(name): return
	for p in me._here:
		if p.playing: continue
		p.stream = me._stream(name)
		p.volume_linear = volume * LOUD.get(name, 1.0)
		p.play()
		return

# speed 0 to 1; below 0 = off
static func engine(speed: float) -> void:
	if not me: return
	var e := me._engine
	if speed < 0:
		if e.playing: e.stop()
		return
	if not e.playing:
		e.stream = me._stream("engine", true)
		e.play()
	e.volume_linear = LOUD.engine * (0.45 + 0.55 * speed)
	e.pitch_scale = lerpf(e.pitch_scale, 0.9 + speed * 0.95, 0.12)

# a sound that keeps going; volume 0 = stop
static func loop(name: String, volume: float) -> void:
	if not me: return
	if not me._loops.has(name):
		if volume <= 0: return
		var p := AudioStreamPlayer.new()
		p.bus = "Effects"
		p.stream = me._stream(name, true)
		me.add_child(p)
		me._loops[name] = p
	var p: AudioStreamPlayer = me._loops[name]
	if volume <= 0.01:
		if p.playing: p.stop()
		return
	p.volume_linear = lerpf(p.volume_linear, volume * LOUD.get(name, 1.0), 0.1) if p.playing else 0.02
	if not p.playing: p.play()

static func quiet() -> void: # while the game waits
	if me: for p in me._loops.values(): (p as AudioStreamPlayer).stop()

static func music(name: String) -> void:
	if not me or me._song == name: return
	me._song = name
	if name == "": me._music.stop(); return
	me._music.stream = me._stream("music_" + name, true)
	me._music.play()
