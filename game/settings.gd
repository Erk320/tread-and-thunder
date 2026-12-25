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
# and for Survival
static var surv_tank := "striker"
static var armory := [0, 0, 0, 0, 0, 0, 0, 0, 0] # how often each upgrade was bought, in the order of survival.json
static var cores := 0
static var best_wave := 0
static var runs := 0
static var evacuations := 0
static var machines := 0 # destroyed in all runs
static var bosses := 0
static var seen := 0 # one bit for each machine that was met
static var deck := 63 # run events that have not come up yet, one bit each
static var run_event := -1 # which event comes; -1 = drawn from the deck, -2 = none (for tests)
static var medals := [0, 0, 0, 0, 0, 0, 0, 0, 0] # of each mission of the campaign, one bit each (campaign.gd)
static var mission := "" # the mission that was chosen
static var mission_tank := "striker" # for the missions that leave the choice open
static var welcomed := false # the training was offered
# levels, and what the player chose to wear (data/progress.json)
static var xp := 0
static var battles := 0
static var lived := 0 # events of Survival that were lived through, one bit each
static var flag := 0
static var tracks := 0
static var lamp := 0
static var horn := 0
static var boom := 0
static var wreck := 0
static var told := [] # what can be used on a map and was explained once
static var file := FILE # tests use another file, so they never touch the real one

const SAVED := ["sound", "music", "mute", "vibrate", "aim_help", "left_handed", "stick_size", "stick_up", "stick_in", "effects", "shake", "smooth", "show_fps",
	"mode", "map", "tank", "skin", "color", "difficulty", "bots", "score_ffa", "score_tdm", "time_limit", "front_tank", "front_rule", "front_size", "tickets", "front_kills",
	"surv_tank", "armory", "cores", "best_wave", "runs", "evacuations", "machines", "bosses", "seen", "deck", "told", "medals", "mission", "mission_tank", "welcomed", "xp", "battles", "lived", "flag", "tracks", "lamp", "horn", "boom", "wreck"]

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
	if not c.has_section_key("game", "xp"): xp = mini(2400, machines + bosses * 25 + runs * 60) # played before there were levels: that counts too

static func save() -> void:
	var c := ConfigFile.new()
	for key in SAVED: c.set_value("game", key, read(key))
	c.save(file)
