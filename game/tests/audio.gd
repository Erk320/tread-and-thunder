extends SceneTree
# Listens to the game: are all sounds there, how loud is everything together, does the music follow the fight?
#   godot --audio-driver Dummy --windowed --resolution 1344x605 --path game -s res://tests/audio.gd -- <folder> <names | ffa | front | surv | boss> [seconds]
# Saves what was heard as <folder>/heard_<what>.wav and one line of numbers a second.
var bad := 0

func _initialize() -> void:
	run()

func wait(t: float) -> void:
	while t > 0: await process_frame; t -= root.get_process_delta_time()

func names() -> void:
	var used := {}
	var find := RegEx.create_from_string("Sound\\.(play|play_here|loop)\\(([^\\n]*)")
	var word := RegEx.create_from_string("\"([a-z_0-9]+)\"")
	for f in DirAccess.get_files_at("res://"):
		if not f.ends_with(".gd"): continue
		for m in find.search_all(FileAccess.get_file_as_string("res://" + f)):
			for w in word.search_all(m.get_string(2)): used[w.get_string(1)] = f
	for list in [Art.json("tanks").tanks, Art.json("survival").machines, Art.json("runs").machines]: for t in list.values(): used[t.sound] = "data"
	for n in Sound.LOUD: used[n] = "volume list"
	for n in used:
		if n in ["click", "me"] or ResourceLoader.exists("res://sound/%s.wav" % n): continue
		if Art.json("runs").abilities.has(n): continue
		bad += 1
		print("  WRONG no sound '%s' (%s)" % [n, used[n]])
	for s in Sound.SONGS: for l in Sound.SONGS[s]: if not ResourceLoader.exists("res://sound/music/%s.ogg" % l[0]): bad += 1; print("  WRONG no music ", l[0])
	print("  ok    %d names of sounds looked up" % used.size())

func run() -> void:
	var args := OS.get_cmdline_user_args()
	await process_frame
	if args[1] == "names": names(); quit(bad); return
	var set_ := load("res://settings.gd")
	set_.set("file", "user://test_audio.cfg")
	var main: Node = load("res://main.tscn").instantiate()
	root.add_child(main)
	await wait(1.0)
	var heard := AudioEffectCapture.new()
	heard.buffer_length = 2.0
	AudioServer.add_bus_effect(0, heard)
	var before := AudioEffectCapture.new() # what goes into the limiter
	before.buffer_length = 2.0
	AudioServer.add_bus_effect(0, before, 0)
	set_.set("mode", "surv" if args[1] == "boss" else args[1])
	set_.set("bots", 11)
	set_.set("run_event", -2)
	if args[1] == "boss": main.menu.practice.emit(0)
	else: main.play()
	await wait(0.6)
	main.view.core.lab(9, 4, 0)
	if main.view.run: main.view.core.act(S.NEXT_WAVE, 0)
	var data := PackedByteArray()
	var seconds := float(args[2]) if args.size() > 2 else 20.0
	var t := 0.0
	var next := 1.0
	var sum := 0.0
	var top := 0.0
	var hot := 0
	var n := 0
	heard.clear_buffer(); before.clear_buffer()
	while t < seconds:
		await process_frame
		if paused: main.resume()
		t += root.get_process_delta_time()
		if main.view.run: main.view.core.lab(4, 0, 0)
		var got := heard.get_buffer(heard.get_frames_available())
		for q in before.get_buffer(before.get_frames_available()):
			var m := maxf(absf(q.x), absf(q.y))
			top = maxf(top, m)
			if m > 1.0: hot += 1
		var from := data.size()
		data.resize(from + got.size() * 4)
		for i in got.size():
			sum += got[i].x * got[i].x
			data.encode_s16(from + i * 4, int(clampf(got[i].x, -1, 1) * 32767))
			data.encode_s16(from + i * 4 + 2, int(clampf(got[i].y, -1, 1) * 32767))
		n += got.size()
		if t > next:
			next += 1.0
			print("%4.0f s  loudness %5.1f dB  before the limiter: top %.2f, over %4.1f%%  heat %.2f  %s" % [t, linear_to_db(sqrt(sum / maxf(1, n))), top, 100.0 * hot / maxf(1, n), main.scape.heat, Sound.me._song])
			sum = 0; top = 0; hot = 0; n = 0
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.stereo = true
	w.mix_rate = int(AudioServer.get_mix_rate())
	w.data = data
	w.save_to_wav("%s/heard_%s.wav" % [args[0], args[1]])
	quit(bad)
