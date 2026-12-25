class_name Settings
# What the player chose, kept in a small file on the phone. Nothing leaves the phone.
const FILE := "user://settings.cfg"
static var sound := 0.8
static var music := 0.45
static var mute := false
static var vibrate := true
static var aim_help := true
static var left_handed := false
static var stick_size := 1.0
static var stick_up := 0.0 # sticks and button higher on the screen, 0 to 1
static var stick_in := 0.0 # and further from the edge
static var effects := 2 # 0 low, 1 medium, 2 high
static var shake := 1.0
static var smooth := false # 120 pictures a second
static var show_fps := false
# the last battle that was set up
static var mode := "ffa"
static var map := "dunes"
static var tank := "striker"
static var skin := "standard"
static var color := 0
static var difficulty := "normal"
static var bots := 5
static var score_ffa := 15
static var score_tdm := 30
static var time_limit := 300
# and for Frontline
static var front_tank := "striker"
static var front_rule := "zones" # or "kills"
static var front_size := 12 # tanks on each side
static var tickets := 500
static var front_kills := 150
static var events := -1 # which battlefield events Frontline gets, one bit each; -1 = drawn by chance (tests ask for all of them)
static var file := FILE # tests use another file, so they never touch the real one

const SAVED := ["sound", "music", "mute", "vibrate", "aim_help", "left_handed", "stick_size", "stick_up", "stick_in", "effects", "shake", "smooth", "show_fps",
	"mode", "map", "tank", "skin", "color", "difficulty", "bots", "score_ffa", "score_tdm", "time_limit", "front_tank", "front_rule", "front_size", "tickets", "front_kills"]

static func read(key: String) -> Variant:
	return (load("res://settings.gd") as GDScript).get(key)

static func write(key: String, value: Variant) -> void:
	(load("res://settings.gd") as GDScript).set(key, value)

static func open() -> void:
	var c := ConfigFile.new()
	if c.load(file) != OK: return
	for key in SAVED:
		var v: Variant = c.get_value("game", key, read(key))
		if typeof(v) == typeof(read(key)): write(key, v)

static func save() -> void:
	var c := ConfigFile.new()
	for key in SAVED: c.set_value("game", key, read(key))
	c.save(file)
