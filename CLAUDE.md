# Tread & Thunder, native Android version

A top-down 2D tank game with bots for Android, made for the owner and their friends. Installed as an APK, not through the Play Store. The finished web version in `web-version/` is the reference. This project rebuilds it in Godot and then adds new content.

Read `docs/PLAN.md` for the current step and `docs/DESIGN.md` before building content. `docs/SETUP.md` has the build commands. Tick off the boxes in `docs/PLAN.md` as you finish them, so the next chat knows where to continue.

## Decisions already made with the owner
- Engine: **Godot 4.8, standard build**, Compatibility renderer. Rules, bots and simulation in **C++** (GDExtension). Menus, HUD, drawing and sound in GDScript.
- Top-down 2D with live lighting and normal maps ("keep the better graphics path").
- Target phone: Pixel 8 Pro (Android 17, 2244 x 1008, landscape). 60 fps at all times, optional 120 fps mode.
- Offline play, bots only. Real online play with friends has not been asked for. Do not add it without asking.
- Survival and Frontline get random events. FFA and TDM get none: they are fast, so they get interactive maps instead.
- The owner called their feature list "just suggestions" and asked for developer judgement backed by research. Improve ideas where you can, and say what you changed and why.

## Architecture rules
- `core/src/world.hpp` and other rule files are plain C++ with no Godot includes, so they can be tested and simulated without the engine. `battle_core.cpp` is the only file that talks to Godot.
- Rules run at a fixed 60 steps a second. Drawing interpolates between steps.
- One call per frame each way: inputs in, one packed array of state out, plus a list of events (shot, hit, explosion, pickup). No per-tank calls from script.
- Use one seeded random generator inside the core, so a match can be replayed from its seed and tests are repeatable.
- Numbers live in `game/data/*.json`, not in code. `game/data/art.json` has the size and offset of every picture.
- When any tile or prop changes, rebuild path costs and tell every bot (`terrainChanged` in the web version). Every event and interactive object depends on this.

## Art rules
- Units: 64 = 1 tile. Pictures are 2 to 3 pixels per unit.
- Team colour = base picture + mask x colour (`game/recolour.gdshader`). Never export one picture per colour.
- Light comes from the upper left. Ground pictures already contain the shadows of walls and buildings, but not of breakable bricks, trees, crates or barrels. **Anything an event can remove must not have its shadow baked into the ground.** Draw it as a prop with its own shadow, or export a second ground.
- Walls and ground have no normal maps. Buildings, plants, tanks and machines do.
- To export again: `cd web-version && npm install && npx playwright install chromium && node tools/export-godot.js ../game [part,part]`.
- Original content only: no names, maps or art from other games.
- Free assets: check the licence on each file's own page, then add it to `CREDITS.md` before using it.

## Working rules
- Test before saying something works. Say plainly what was not tested. Check on the real phone over USB when it is connected.
- Balance changes need simulated matches (at least 25 per match-up, sides swapped every match), not opinion. See `web-version/tests/`.
- Bridges must always be drivable. The owner found this bug once already; keep a crossing test for every bridge on every map, in both directions.
- The owner is not a programmer by trade: explain in plain words, keep messages short, give the APK with each step.
- Keep the signing key and any password out of git. Never put the owner's email or other personal details in the app or in requests to other services.
- Do not open a pull request unless asked.
