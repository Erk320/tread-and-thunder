# Development plan

Setup, then six steps. Every step ends with an app on the phone. Tick the boxes as they are finished.

## Where things stand

| Part | State |
|---|---|
| Web version | Finished. FFA and TDM on 4 maps, Survival, Frontline 8v8 / 12v12 with 7 tank roles |
| Art and data for Godot | Exported: 7 tanks x 6 skins, 10 enemies and 3 helper guns, 32 buildings, 6 themes, 6 maps, icons, effects, all numbers |
| Godot starter (history) | Runs on Linux: every map draws correctly, any tank drives by touch or keyboard, live light, night map with headlight |
| App export | Works on Windows: 99 MB, signed, passes Android's packaging checks |
| C++ core | Map, collision, line of sight, driving. Matches the web version exactly over 12 one-minute drives and 480 sight lines |
| Phone speed | Measured on the Pixel 8 Pro with 12 lights and smoke: 24 tanks 118 fps (94 at worst), 48 tanks 79 (53), 96 tanks 60 (59) |
| FFA and TDM in Godot (step 1) | Finished, played by the owner on the phone at a solid 60 fps |
| Frontline in Godot (step 2) | Finished, played by the owner on the phone: 12 against 12 at a solid 60 fps |
| Survival in Godot (step 3) | Finished, played by the owner on the phone: two runs, up to wave 20, at a solid 60 fps |
| Additions to Survival | Finished, played by the owner on the phone (version 0.5.0) |
| Sound, music, effects (step 4) | Finished, heard by the owner on the phone (version 0.5.0) |
| New content (step 5) | Built and tested on the computer (version 0.6.0): seven maps, campaign, levels, skins, training. Not yet played on the phone |

---

## Step 0: Running on this computer
- [x] Tools installed (`docs/SETUP.md`), core built for this computer and for Android
- [x] `world_test` reports 0 failures, `smoke.gd` reports ok, pictures looked at
- [x] Starter app installed on the phone and driven by the owner (done with the step 1 app)
- [x] Project pushed to the GitHub repository

**Done when** the owner has driven a tank on their phone.

## Step 1: A battle that feels right
Goal: FFA and TDM on the four existing maps, at least as good to play as the web version.

- [x] Core: shells, splash, ricochet, homing, rail, mines, crates, barrels, bricks, power-ups, tank-to-tank bumps, damage, respawn (`06_entities.js`, `08_game.js`)
- [x] Core: bots. Port `07_ai.js` whole: seeing and hearing, choosing goals, A* paths, dodging, cover, bank shots, 4 difficulties, 4 personalities
- [x] Core: random seed per match, event list for drawing and sound
- [x] Controls: two thumb sticks with aim help, ability button (gear buttons come with Survival, FFA and TDM have no gear), adjustable size and position, left-handed layout, game controller, vibration
- [x] Drawing: bullets, muzzle light, explosions, smoke, tread marks, wrecks, shadows under tanks and props, animated water and lava, trees that fade over tanks, camera shake
- [x] HUD: health, ammo and ability timers, minimap, kill feed, damage direction, scores
- [x] Menu: mode, map, tank, difficulty, settings, results
- [x] Basic sounds for shooting, hits, explosions, engine
- [x] Ground pictures switched to compressed textures (Frontline: 160 MB in memory became 18 MB). Wall pictures stay as they were: compressing them made the app 60 MB bigger and saved only 35 MB of memory
- [x] Played by the owner on the phone (version 0.2.0, 2026-12-25): "60fps rock solid, audio and controller feels right"

**Tests:** drive every bridge both ways; 16 bot-only matches (4 maps x 2 modes x 2 difficulties) finish normally with no tank stuck for more than 5 seconds; win rate per difficulty close to the web version; frame time on the phone.
**Results on the computer (2026-12-25):** bridges 224/224, 126/126 and 196/196; all 16 bot matches end, longest stuck 2.5 s. Web version (240 matches per line) against C++ (400 per line), the simulated player tank with the same skill in both:

| | wins web | wins C++ | K/D web | K/D C++ | kills/min web | C++ |
|---|---|---|---|---|---|---|
| FFA recruit | 85% | 84% | 2.55 | 2.50 | 22.6 | 22.6 |
| FFA veteran | 17% | 13% | 1.12 | 1.08 | 24.3 | 24.5 |
| FFA elite | 3% | 1% | .69 | .69 | 25.7 | 25.8 |
| FFA legend | 0% | 1% | .53 | .55 | 25.2 | 25.2 |
| TDM recruit | 88% | 90% | 2.54 | 2.70 | 20.4 | 20.4 |
| TDM veteran | 57% | 64% | 1.13 | 1.20 | 21.0 | 21.2 |
| TDM elite | 38% | 36% | .73 | .72 | 21.2 | 21.2 |
| TDM legend | 28% | 26% | .58 | .56 | 20.3 | 20.4 |

**Changed from the web version:** in a corner the camera shows a little of the wall outside the map, so the tank is never under a thumb; a tank behind a wall shines through; moving particles are calculated in C++ (`core/src/effects.hpp`) for speed, script and shaders still draw them; all finishes are open until step 5 brings levels.

**Done when** the owner plays FFA and TDM on the phone at 60 fps and says it feels as good as the web version.

## Step 2: Frontline
Goal: 8v8 and 12v12 on Kestrel Crossing with all seven roles, plus battlefield events.

- [x] Core: sectors, tickets, squads, orders, reinforcements, artillery, radar (`08c_frontline.js`)
- [x] Core: all roles and bot role play (`08d_roles.js`, numbers in `data/tanks.json` and `data/frontline.json`)
- [x] Deploy screen, squad orders, big map, scoreboard
- [x] Headless match runner in C++ (`core/tests/front_sim.cpp`): about 900 matches a minute; prints win rates and per-role numbers
- [x] Balance repeated and compared with the table below
- [x] Battlefield events from `docs/DESIGN.md`: fuel truck, church tower, logs, silos, third bridge, rain front
- [x] Played by the owner on the phone (version 0.3.0, 2026-12-25): "tested in a 12 vs 12 60 fps rock solid"

Web version results to match (Veteran bots, 12v12):

| Mixed team against | Matches | Wins |
|---|---|---|
| Old three-tank line-up | 34 | 74% |
| Old three-tank line-up, Elite bots | 28 | 57% |
| All Scouts | 28 | 93% |
| All Strikers | 29 | 86% |
| All Titans | 15 | 93% |
| All Guardians | 14 | 71% |

**Results on the computer (2026-12-25)**, C++ with events drawn by chance, 200 matches per line, sides swapped:

| Mixed team against | Web | C++ |
|---|---|---|
| Old three-tank line-up | 74% | 65% |
| Old three-tank line-up, Elite bots | 57% | 59% |
| All Scouts | 93% | 94% |
| All Strikers | 86% | 86% |
| All Titans | 93% | 94% |
| All Guardians | 71% | 66% |
| All Sappers / Longbows / Howitzers | - | 89% / 100% / 100% |

Fairness of the events, 12v12 with sectors, 400 matches per line: blue wins 51% without events, truck 52, tower 49, logs 52, silos 52, bridge 50, rain 52. Drawn by chance, 1500 matches: 51%. The side that is behind at half time still wins 24% without events and 22 to 26% with them. 8v8 deathmatch, 200 per line: blue 50 to 54%.

Checks: 49 rule checks for Frontline and its roles, 29 for events (every spawn, sector and item spot reachable in every state of the map). `game/tests/front.gd` plays whole matches with pretend fingers; done with all seven tanks.

A frame of 12v12 takes about twice as long as one of FFA (2.2 against 1.1 ms on the computer). On the phone it holds 60 fps (the owner, 2026-12-25).

**Changed from the web version and from the design:** all events warn at least 5 seconds (the truck 3, as planned); a yellow arrow marks what can be set off; the bots walk around new rubble and use new gaps; the big map is a real picture of the battlefield; events can be started by hand on a hidden page (pause a Frontline battle, tap five times on the right half of the heading "Paused").

Matches last about 6 minutes. These samples are small, so differences under roughly 15 points mean little. The faster C++ runner should use 200 or more matches per row.

**Tests:** port the 30 role checks in `web-version/tests/rules.js`; same side wins 45 to 55% of mirror matches with events on; every sector reachable from both bases in every event state.
**Done when** the table holds, events are fair in simulation, and 12v12 keeps 60 fps on the phone.

## Step 3: Survival with random events
Goal: the web Survival on the same map, where each run plays out differently.

- [x] Core: waves, 7 enemy machines, 3 bosses, sentry gun and drone, shared path map, day and night, landmarks, power cells, caches (`08b_survival.js`)
- [x] Modules, combinations, shop, armory, quick slots, evacuation
- [x] Event director and event deck
- [x] Six run events with their exclusive enemies and rewards (`docs/DESIGN.md`)
- [x] New enemy art, made with the same sculpt tools as the rest
- [x] Played by the owner on the phone (version 0.4.0): two runs, up to wave 20, solid 60 fps

**Tests:** 100 simulated runs with a test bot: events never land on a boss wave, never two at once, no unreachable landmark, no enemy stuck; compare average wave reached with and without events (within 1.5 waves).
**Results on the computer (2026-12-25)**, Veteran, a bot in the player's tank, 100 runs per line (sinkhole 300), runs stop at wave 30 or 40 minutes:

| Run | Average wave reached |
|---|---|
| No events | 15.3 |
| Drawn by chance, as in the game | 16.2 |
| Only thunderstorm / plane crash / tornado | 16.1 / 15.3 / 15.7 |
| Only black fog / supply train | 15.5 / 15.2 |
| Only sinkhole | 16.8 (16.0, 17.8 and 16.7 in three rows of 100) |

In all of these runs: events on a boss wave 0, two at once 0, places that cannot be reached 0, machines stuck 0. The average moves by about 1 wave from one row of 100 to the next, so smaller differences mean nothing. The sinkhole helps the bot a little: one gate less to watch.

The runs found three faults, all repaired: a crate could grow back on top of a supply drop, a supply drop could land on a dry spot in the river, and a machine could push against a wall for a gun behind it.

Checks: 173 rule checks (every bridge both ways, every landmark and gate in every state of the map, same seed = same run). `game/tests/run.gd` plays by touch, films each event and looks at every machine. A frame of a late wave in a thunderstorm costs less than one of 12v12 Frontline on the computer (3.9 against 5.0 ms for rules and script).

**Changed from the web version and from the design:** see "As built (step 3)" in `docs/DESIGN.md`.

**Done when** two runs in a row feel clearly different to the owner.

### Additions the owner asked for after step 3 (version 0.5.0)
- [x] Two puzzle bosses: Warden (find and destroy its generators) and Basilisk (send its own gaze back with mirrors)
- [x] All five bosses return from wave 30 with something new
- [x] Up to three abilities per run, stronger ones in later waves, with replacing
- [x] Events can come back in long runs. No new kinds of events
- [x] Boss practice in the Survival menu
- [x] Played by the owner on the phone (version 0.5.0): "looks good, framerate music, and bosses"

**Results on the computer (2026-12-25)**, Veteran, a bot in the player's tank:

| Boss practice, 60 fights each | First time | Return |
|---|---|---|
| Juggernaut | won 93% | 65% |
| Overseer | 100% | 67% |
| Warden | 72% | 40% |
| Goliath | 73% | 65% |
| Basilisk | 62% | 28% |

Average wave in 300 runs each: 19.7 without events, 20.9 with events drawn as in the game (within the 1.5 waves of the plan). Before the additions it was 15.3 and 16.2, so the abilities make a run about 4 waves longer. The bot uses abilities and solves the puzzles, but not as cleverly as a person.

## Step 4: Sound, music and effects
- [x] Engine loops that follow speed, one weapon sound per tank, distance and direction, hit confirmation
- [x] Music: menu, battle, boss, victory, with layers that rise with the fight
- [x] Weather: rain, lightning, dust, snow, fog, wind in trees
- [x] Effects pass: fire that lights its surroundings, water splashes, scorch marks, falling debris
- [x] `CREDITS.md` complete, credits screen in the app

- [x] Heard and played by the owner on the phone (version 0.5.0): "looks good, framerate music, and bosses"

**Checked on the computer:** every sound the game asks for exists (one was missing: the Stowaway fired silently). 20 seconds each of FFA, Frontline, Survival and a boss were recorded and measured: no overload beyond 0.2% of the time, which the limiter catches, and the music follows the fight. Sounds, music and wind cost 0.04 ms of a frame. **Nobody has listened to it yet**, numbers cannot tell whether it is nice.

**Done when** the game sounds complete on phone speakers and headphones, and still runs at 60 fps in the heaviest scene.

## Step 5: New content
- [x] Four existing FFA/TDM maps improved: oil pumps, snow ledges and thin ice, furnace plates with lava, sluice and gong
- [x] Three new maps: Switchyard (goods train), Breakwater (cranes and a lighthouse), Glasshouse (glass and steam)
- [x] Bots know how to use every interactive object
- [x] Campaign of 8 missions and a training, three medals each
- [x] Levels 1 to 30: something new at every level, 11 new skins, flags, tread marks, headlights, horns, explosions, wrecks
- [x] First-time tutorial: seven short lessons with touch, keyboard or controller texts, offered at the first start
- [ ] Played by the owner on the phone (version 0.6.0)

**Results (2026-12-25, on the computer):** 500 bot matches per map (half free-for-all, half team): in team battles the west side wins 47 to 54% on all seven maps, nobody gets stuck, no corner collects deaths. Every mission is finished by the test bot: on Recruit 189 of 192 tries, on Veteran 60 to 100% depending on the mission (hardest: Broken Arrow and The Machine). All missions and the training were also played from the menu to the result page in the real game, the training with pretend thumbs. Reachability and bridge crossing are tested in every state of every map.

**Tests:** 20 bot matches per map per mode; heat map of deaths to find bad corners; both spawns win 45 to 55%; every campaign mission finished by a test bot or by hand.
**Done when** the owner has finished the campaign's first act and unlocked something.

## Step 6: Ready for friends
- [ ] 60 fps check in every mode on the phone, 120 fps mode, 30-minute heat and battery check
- [ ] Saves survive an app update, a kill from the task list and a phone restart
- [ ] Pause on call, screen off and app switch
- [ ] Small screens and tall screens, notch, text size, colour-blind team colours
- [ ] Release build signed with the project's own key, version number, icon, start screen
- [ ] Optional: a GitHub workflow that builds the app on every push
- [ ] Short install guide for friends

**Done when** a friend installs it without help and plays a match.

---

## Order and scope
Step 1 matters most: all other modes reuse it, so do not start step 2 before the battle feels right. If something has to shrink, cut in this order: third new map, last two campaign missions, last two Survival events. Do not cut tests, touch controls or frame rate.

## Risks
| Risk | How it is handled |
|---|---|
| The rewrite feels worse than the web version | Same numbers, compared step by step with the web version, as `world_test.cpp` already does for driving |
| Events break paths or trap tanks | Every map change goes through one function; automated reachability test for each state |
| Phone gets hot or slow | Speed measured on the real phone at the end of every step, not at the end of the project |
| Installing outside the Play Store gets harder (Android's developer checks are due to widen in 2027) | Installing over USB should keep working; check the current rules in step 6 |
