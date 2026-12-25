# Setup

Checked on Linux and on Windows 11 with exactly these versions. Not tried on macOS.

## 0. The owner's Windows computer (set up on 2026-12-25)

Everything is in `C:\dev\tt-tools`; nothing was added to PATH. Godot runs in self-contained mode there (the `_sc_` file), so its settings and export templates are in `godot\editor_data`.

| Tool | Place |
|---|---|
| Godot 4.8 | `C:\dev\tt-tools\godot\Godot_v4.8-stable_win64_console.exe` |
| Android SDK, NDK 28.2, build-tools 36.1.0, adb | `C:\dev\tt-tools\sdk` |
| SCons 4.11 | `C:\dev\tt-tools\scons`, used through `PYTHONPATH` |
| C++ compiler | Visual Studio Build Tools 2019 (found by SCons on its own) |
| Signing key | `tread-debug.keystore` in the project folder, not in git. **Keep a backup** |

```powershell
$env:PYTHONPATH='C:\dev\tt-tools\scons'; $env:ANDROID_HOME='C:\dev\tt-tools\sdk'; cd core
python -m SCons platform=windows target=template_debug build_profile=build_profile.json -j12
python -m SCons platform=android arch=arm64 target=template_debug build_profile=build_profile.json ndk_version=28.2.13676358 -j12
```

Found on Windows: Godot refuses to export without `cmdline-tools\latest` in the SDK folder (Unity's copy of version 6.0 is good enough), and Editor Settings needs the SDK, Java and keystore paths. A path with spaces works for both builds.

## 1. Tools

| Tool | Version used | Where |
|---|---|---|
| Godot, standard build (not .NET) | 4.8-stable | [release page](https://github.com/godotengine/godot-builds/releases/tag/4.8-stable) |
| Godot export templates | 4.8-stable | same page, the `.tpz` file, installed through Editor > Manage Export Templates |
| Python + SCons | Python 3.13, SCons 4.11 | `pip install scons` |
| C++ compiler | GCC on Linux | Windows: Visual Studio Build Tools, "Desktop development with C++" (or MinGW with `use_mingw=yes`). macOS: `xcode-select --install` |
| Java | JDK 17 | any OpenJDK 17 |
| Android SDK | platform 36, build-tools **36.1.0**, NDK **28.2.13676358**, platform-tools | [command line tools](https://developer.android.com/studio#command-line-tools-only) |
| Node (only to export art again or run the web tests) | 22 | nodejs.org |

Unity's Android module includes its own SDK, NDK and JDK. They may be reused if the versions match; Godot 4.8 refused to export here until build-tools 36.1.0 was installed.

```
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.1.0" "ndk;28.2.13676358"
```

Set `ANDROID_HOME` to the SDK folder. In Godot: Editor Settings > Export > Android, set the SDK path, the Java path and the debug keystore.

## 2. C++ bindings

```
cd core
git clone --depth 1 -b godot-4.5-stable https://github.com/godotengine/godot-cpp
```

There was no 4.8 tag when this was set up. The 4.5 bindings load in Godot 4.8 (tested).

## 3. Build the core

```
cd core
scons platform=windows target=template_debug build_profile=build_profile.json          # or platform=linux / platform=macos
scons platform=android arch=arm64 target=template_debug build_profile=build_profile.json ndk_version=28.2.13676358
```

Each build takes well under a minute after the first. For a release app, build again with `target=template_release`. If a new Godot class is missing at compile time, add it to `build_profile.json`.

## 4. Check it

```
# rules against the web version, no engine needed
cd core && g++ -std=c++17 -O2 -Isrc tests/world_test.cpp -o world_test && ./world_test tests/drive_key.txt
# Visual Studio: cl /std:c++17 /O2 /EHsc /Isrc tests\world_test.cpp

# battle rules, every bridge both ways, 16 bot matches, same seed = same battle (about 10 s)
core/tests/build.bat                          # Windows; builds all programs into core/tests/out; with a name only that one, e.g. build.bat surv_test
core/tests/out/battle_test.exe game/data
core/tests/out/sim.exe game/data 100          # balance: bot matches per line, sides swapped every match

# the game itself: every screen, pretend fingers, a whole short battle; saves pictures to look at (about 40 s)
godot --headless --path game --import         # after new files; the first time takes a few minutes
godot --windowed --resolution 1344x605 --path game -s res://tests/smoke.gd -- <folder for pictures> [map] [ffa or tdm]
godot --windowed --path game -s res://tests/look.gd -- <folder> <map> <seconds>      # bots only, with timing

# Frontline
core/tests/out/front_test.exe game/data       # sectors, tickets, squads, seven roles
core/tests/out/event_test.exe game/data       # battlefield events, everything reachable in every state
core/tests/out/front_sim.exe game/data 200 table=1        # balance table; or each=1 (every event on its own), events=none or events=truck,logs, rule=kills, size=8
godot --windowed --path game -s res://tests/front.gd -- <folder> [zones or kills] [8 or 12] [tank]   # plays a whole match with pretend fingers, about 40 s
godot --windowed --path game -s res://tests/events.gd -- <folder> [0 to 5]                           # films the events up close
godot --windowed --disable-vsync --resolution 2244x1008 --path game -s res://tests/speed.gd -- <ffa, front or surv>   # milliseconds per frame

# Survival
core/tests/out/surv_test.exe game/data [part]  # modules, gear, machines, gates, bridges, the six events; a part: basics modules gear machines gates bridges drawing events repeatable
core/tests/out/run_sim.exe game/data 100       # whole runs with a bot, without and with events; each=1 (every event on its own), only=0-5 (one event), show=1 (where something is stuck or cut off)
godot --windowed --path game -s res://tests/run.gd -- <folder> touch           # everything with pretend fingers; also: menus, walk, screens, zoo, gear, flood, event <0-5>, play <seconds> [event] [first wave]
```

Made by scripts, run them again after a change:

```
python tools/make_effects.py                  # effect sheet, light on water, clouds
python tools/make_sounds.py                   # every sound
python tools/make_music.py                    # all music, in layers; needs ffmpeg to pack it as Ogg
python tools/collect_text.py                  # new texts into game/text/strings.csv; --check only looks
core/tests/out/arena_test.exe game/data       # the seven maps: things to use, reachability, bridges
core/tests/out/map_sim.exe game/data 60       # both sides of all maps; map=<id>, seed=, heat=<folder> for a picture of where tanks die
core/tests/out/mission_test.exe game/data     # a bot plays the campaign; runs=, only=<mission>, diff=0-3, log=1
godot --windowed --path game -s res://tests/campaign.gd -- <folder> pages        # campaign, levels and garage pages; or <mission>: from the menu to the result
godot --windowed --path game -s res://tests/things.gd -- <folder> <map>          # films everything that can be used on a map
godot --windowed --path game -s res://tests/looks.gd -- <folder> <map> <skin> <1-4>   # flag, treads, wrecks in a battle
godot --windowed --path game -s res://tests/skins.gd -- <picture.png> [colour] [tank]  # all skins side by side
python tools/build_maps.py                    # writes the seven maps; change maps there, not in game/data/maps
godot --path game -s res://tests/previews.gd  # small map pictures for the menu
godot --windowed --resolution 1120x504 --path game -s res://tests/map_picture.gd -- frontline   # the big map; also blackout
python tools/export_events.py                 # pictures of the battlefield events, made by web-version/tools/events-art.js; "run" = those of Survival, made by run-art.js
python tools/fix_bomber_shadow.py <commit>    # after a new export of the ground: gives the crashed bomber the shadow of a plane instead of a box
```

## 5. App on the phone

1. On the phone: Settings > About phone > tap Build number seven times, then Settings > System > Developer options > USB debugging.
2. Make one signing key for the project and keep a backup outside git. If the key changes, Android refuses the update and the old app, with its saves, must be uninstalled first.

```
keytool -genkeypair -v -keystore tread-debug.keystore -alias androiddebugkey -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Tread and Thunder"
mkdir builds
godot --headless --path game --export-debug Android ../builds/tread-and-thunder.apk
adb install -r builds/tread-and-thunder.apk
adb logcat -s godot
```

Known good result: arm64 only, target API 36, 16 KB page alignment (`zipalign -c -P 16 4 app.apk`), the only permission is vibration, about 99 MB.

## 6. GitHub

The repository is https://github.com/Erk320/tread-and-thunder.git. Sign in on this computer (GitHub Desktop, or `gh auth login`), then:

```
git init -b main && git add . && git commit -m "Native version: starter, art, data and plan"
git remote add origin https://github.com/Erk320/tread-and-thunder.git
git fetch origin          # look at what is there before pushing; never overwrite existing work
git push -u origin main
```
