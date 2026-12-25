# Design of the new content

Numbers here are starting points to test, not final values. The owner asked for the idea behind each part and left the details to the developer.

## What the research says

| Finding | What we do with it |
|---|---|
| In Everspace, "fresh" did not have to mean new, only different. Enemy behaviour was deliberately **not** random, so players could learn it ([Game Developer](https://www.gamedeveloper.com/design/game-design-deep-dive-managing-randomization-frustration-in-i-everspace-i-)) | Events are random. The rules of each event and each enemy never change |
| The same article: few restrictions give broken situations, many give dull ones. The team wished for rare custom scenarios with their own rules | A small set of hand-made events with strict placement rules, instead of free randomness |
| Left 4 Dead paces play as build up, peak, relax ([Valve wiki](https://developer.valvesoftware.com/wiki/Left_4_Dead_2/Scripting/Director_Scripts)) | An event starts in a quiet moment, never on top of a boss or a peak |
| Battlefield 4 first tried map changes on a timer. Players preferred causing them ([search summary of launch coverage](https://www.gamesradar.com/battlefield-4-levolution-guide)) | In Frontline, players can trigger every event by shooting it. A timer is only the fallback |
| Battlefield 6 scaled such events back and kept destruction that serves a purpose ([PC Gamer](https://www.pcgamer.com/games/fps/battlefield-6-has-done-away-with-levolution-events-in-favour-of-tactical-destruction-because-all-out-annihilation-wouldnt-be-fun)) | Each event must open or close a route, or move a sector fight. No event is only a show |
| Mech Arena keeps maps readable: safe areas, danger and extra paths must be recognisable ([Plarium](https://company.plarium.com/en/articles/interactive-moving-objects-for-pvp-shooter-mech-arena-maps)) | Same colours everywhere: amber = you can use it, red = it hurts, and at least 1 second of warning |

The Everspace article was read directly. The others come from search summaries, because those sites were blocked in the earlier session.

**Looked up again on 2026-12-25, before building the Frontline events.** Newer articles: [EA on destruction in Battlefield 6](https://www.ea.com/en/news/how-battlefield-6-redefined-destruction), [Plarium on moving objects in arena maps](https://company.plarium.com/en/articles/interactive-moving-objects-for-pvp-shooter-mech-arena-maps), [Game Developer on multiplayer maps](https://www.gamedeveloper.com/design/multiplayer-level-design-in-depth-part-1-the-specific-constraints-of-multiplayer-level-design). Of the PC Gamer and GamesRadar pages only the headline could be read; Valve's wiki refused. What was used: players cause the events, damage shows before something falls, what falls stays and changes cover, and every event has a clear use.

## Rules every map change follows
1. **Warn first.** Sound, a marker on the ground and a line of text. Survival 10 to 20 seconds, Frontline 5 or more, FFA/TDM at least 1.
2. **Never trap anyone.** Tanks in the way are pushed aside. After every change, each spawn, sector, landmark and gate is still reachable. Bridges always stay drivable, or a second crossing is open.
3. **Damage is avoidable** and never kills a tank from full health.
4. **Bots react** the same frame: new paths, and they flee the warning area.
5. **It leaves something behind:** a new route, new cover, or loot.
6. **It can be switched on by hand** in a hidden test menu and in simulations.

---

## Survival: run events

**How they are picked.** At the start of a run the director draws from a deck: 20% no event, 50% one, 30% two. Drawn events leave the deck until all have been seen, across runs, so the owner meets every event before repeats. The first event comes at wave 4 or later. Never on boss waves (every 5th), at least 3 waves apart, never two at once. Before wave 4, small hints show what is coming: distant thunder, a plane high above, a shaking lamp.

**What each event gives:** a change to the map, one enemy that exists nowhere else, and one reward that exists nowhere else.

| Event | When | What happens | Lasting change | Exclusive enemy | Reward |
|---|---|---|---|---|---|
| **Plane crash** | Waves 6 to 9 | A burning transport crosses the valley, its shadow first, and ploughs through trees and walls. Crash line shown 12 seconds ahead | A new road through the woods, wreck parts as cover, fires for 2 waves | **Stowaway:** wakes in the cargo hold. Carries a hull plate as a shield and throws it at you, then is open until it picks it up | Cargo crate: choose 1 of 3 epic modules |
| **Thunderstorm** | Waves 4 to 12, lasts 3 waves | Rain and dark. Lightning strikes tall things: mast, windmill, lone trees. Wet ground makes braking longer. Tracks fill with water | Low meadows flood into shallow water that slows everyone. Burnt trees are gone | **Stormcaller:** links nearby machines with arcs and makes them faster. Destroy it and the arc stuns all of them | Lightning rod: one strike per wave where you aim |
| **Tornado** | Waves 7 to 14, lasts 1 wave | A funnel follows a path drawn on the map. It pulls tanks and shells, lifts crates and tears out trees, bricks and roofs | Cover is rearranged. An opened barn or bunker shows a hidden cache | **Kite:** light flyers that ride the wind in circles and drop bombs. Helpless when the wind stops | Turbine: dash leaves a gust that throws machines back |
| **Black fog** | Waves 5 to 13, lasts 2 waves | Fog rolls in from one gate. Sight shrinks to the headlight. Lit lamps and landmarks hold it back | Lamps you powered stay lit | **Lurker:** nearly invisible, only its eyes show. Freezes while your headlight is on it | Thermal sight: see machines through walls nearby |
| **Sinkhole** | Waves 8 to 14 | The ground shakes three times, then a crack opens along a marked line | One gate is closed for good, a tunnel between two far corners opens | **Burrower:** moves underground as a ripple, bursts out under still targets, stuck for 2 seconds after | Drill shells: break brick walls in one hit |
| **Supply train** | Waves 6 to 13 | A machine train crosses on the old rails. Shoot its engine or block the track before it leaves | If stopped, its wagons stay as walls and shops. If not, the next wave is bigger | **Railguard:** an armoured wagon gunner that can only move along the track | Wagon shop: everything at half price once |

**Balance.** The extra enemies replace part of the wave's budget, they are not added on top. The reward should be worth about one extra module. Test runs with and without events should end within 1.5 waves of each other.

**Build order:** thunderstorm (weather system), plane crash, tornado, then fog, train, sinkhole.

**As built (step 3):** all six, numbers in `game/data/runs.json`. What is different from the table above, and why:
- **Turbine:** the gust comes with the special ability of any tank, not only with a dash. Otherwise two of the three tanks could do nothing with it.
- **Drill shells** also ignore armoured fronts. Walls alone were too little for a reward: there are few of them near a fight.
- **Railguards** withdraw after 20 seconds if nobody comes near, so a wave never waits for them.
- **The railway** is always on the map, with a lever that switches the points. Only the train is the event. So you can learn the way to the lever before you need it.
- **Bosses** find their way on a path map of their own, for wide machines. They are almost two tiles wide, and the shared map leads through gaps of one tile.
- **Leaving a run** from the pause screen keeps the cores. The web version gave nothing, which punished stopping for real life.
- The events can be started by hand on a hidden page: pause a Survival run, tap five times on the right half of the heading "Paused".

### Abilities you collect in a run (added after step 3, asked for by the owner)

You start with the ability of your tank. After waves 3, 8, 13, 18, 23 and so on (always two waves before a boss) you choose one of three. You can carry three, each with its own button and cooldown. With three on board you choose which one the new one replaces, or keep what you have and take scrap. Only valid for that run.

| Offered | Abilities |
|---|---|
| Waves 3 and 8 | The seven of the tanks, tuned for Survival: Dash, Barrage, Mines, Shield wave, Gun turret, Rail lance, Smoke |
| From wave 13 | Stronger, only in Survival: Shockwave, Rocket salvo, Field repair, Overdrive, Gravity well |
| From wave 18 one card, from 23 mostly | Strongest: Sunbeam (a burning beam you steer), Time brake (machines and their shells crawl), Ironclad (nothing hurts you and you ram) |

Every ability also counts for the Overclock module and the Turbine. Numbers and texts: `abilities` in `game/data/runs.json`.

### Five bosses, and their return

| Wave | Boss | Return | What is new in the return |
|---|---|---|---|
| 5 | Juggernaut | 30 | Rebounds from walls: three charges in a row, and leaves burning ground |
| 10 | Overseer | 35 | Splits into three at two thirds and one third of its health. Two are mirages that burst at a hit |
| 15 | **Warden**, puzzle: hunt | 40 | Four generators instead of three, and it jumps to the one you attack |
| 20 | Goliath | 45 | At half health it throws off its armor: open from the front, but nearly twice as fast |
| 25 | **Basilisk**, puzzle: lure | 50 | Its gaze sweeps after you, and the armor closes sooner |

From wave 55 the returned bosses come again with a normal Juggernaut or Overseer next to them.

- **Warden**: nothing gets through its armor while its shield generators stand. They are at random places around you, shown on the map and with arrows at the edge, and defend themselves with slow rings of shells. The Warden hunts you meanwhile and shells the way to the next generator. With the last generator it stalls and is open. At half health it raises the armor once more with two new generators.
- **Basilisk**: only its own gaze can break its armor. Mirrors stand around the field. Get a mirror between you and it while the laser is locked: the beam goes back, the Basilisk is stunned and open for a few seconds, the mirror is used up and another one rises elsewhere.
- One puzzle is about finding and destroying, the other about position, so they do not feel the same.
- **Boss practice** in the Survival menu starts right before any boss, first or second encounter, with a fitting set of modules and abilities. No cores for that. Without it hardly anybody would see waves 30 to 50.

### More events in long runs
The first 15 waves stay as they are (none, one or two events). After that every stretch between two bosses has its own chance of 60%, and thunderstorm, fog and tornado can come back. Never two at the same time: two warnings at once are unfair on a phone screen. No new events for now, because the runs already differ more through abilities and bosses.

---

## Frontline: battlefield events

Each match draws **2 or 3** of these. The map is a mirror image for both sides, so events come as mirrored pairs or sit exactly in the middle. Shooting them sets them off. If nobody does, they go off by themselves when a side drops to half its tickets, after a clear countdown.

| Event | Where | Before | After |
|---|---|---|---|
| **Old fuel truck** | One of 6 mirrored spots: farm lane, sawmill gap, town alley and others | Blocks a short cut. Smokes more as it is damaged. Good cover, but risky | Explodes (radius 170, 3 seconds of hissing first) and opens the lane for the rest of the match |
| **Church tower** | Old town, middle | A sniper's landmark | Falls across a street: that street closes, the rubble gives a ramp of cover to the sector |
| **Log pile** | Sawmill and its mirror | A wall of logs | Shot loose, it rolls downhill, hurts what it hits and opens the slope |
| **Grain silo** | Farm and its mirror | Tall cover beside the sector | Bursts into a dust cloud that blocks sight for 8 seconds, then leaves an open field |
| **Broken bridge** | A third crossing, closed at the start | A gap in the river | Either side can finish it by holding a small marked area for 12 seconds |
| **Weather front** | Whole map, second half of the match | Clear | Rain or dust. Sight 25% shorter for both sides, which helps Scouts and hurts Longbows |

**Fairness test:** 200 mirror matches per event. Each side wins 45 to 55%, and the side that is behind when it triggers does not lose more often than without it.

**As built (step 2):** all six, numbers in `game/data/events.json`. The rain front comes in the second half and cannot be set off by shooting. Bots set off towers, logs, silos and bridges themselves, but hardly ever the truck (0.1 per match), so the truck is mostly a tool for the player. Results of the fairness test: `docs/PLAN.md`, step 2.

---

## FFA and TDM: interactive maps

No random events. Everything is caused by a player, has a visible recharge and works the same for all. Amber stripes mark what can be used.

**Existing maps**

| Map | New feature |
|---|---|
| Dune Outpost | **Oil pumps.** Shoot one and oil spreads for 10 seconds: slippery, and any explosion lights it |
| Frostbite Pass | **Snow ledge.** Shoot the ledge and snow buries the lane below for 15 seconds. The snow can be shot away. **Thin ice** cracks under heavy hits and freezes over again |
| Ember Foundry | **Floor switch.** Drive over it: one lava channel fills while the other cools, for 8 seconds. **Crane** carries a container across the middle as moving cover |
| Monsoon Ruins | **Sluice lever.** Lowers the water at one ford and raises it at the other, so the fast route changes. **Gong** shows every tank for 3 seconds, the ringer too |

**New maps** (small, 36 to 44 tiles wide, made for 6 to 10 tanks)

| Map | Idea |
|---|---|
| **Switchyard** | Rail yard. A freight train crosses on a timetable shown by signal lamps. Hitting the switch sends the next one down the other track |
| **Breakwater** | Harbour at night. Cranes drop containers where you shoot the hook, building and removing cover. A lighthouse beam sweeps over hidden tanks |
| **Glasshouse** | Botanical domes. Glass walls let you see but not drive through until they break. Steam vents hide you when you shoot a pipe |

Each map needs three routes between any two areas, no spot that sees more than a third of the map, power-ups on the risky routes, and no dead ends.

---

## Campaign: "The Long Road"

Eight missions of 4 to 7 minutes in three acts. A scout crew crosses a country overrun by abandoned machines. Told in short radio lines, no cutscenes to sit through. Each mission teaches one thing and uses a system that already exists.

| # | Mission | Tank | Task | Teaches |
|---|---|---|---|---|
| 1 | Cold Start | Scout | Leave the base, reach the bridge | Driving, aiming, dash |
| 2 | Dry Wells | Striker | Take two oil pumps | Barrage, cover, interactive objects |
| 3 | The Ford | Guardian | Bring three trucks over the river | Repairing, staying with a group |
| 4 | Whiteout | Longbow | Clear a snowed-in pass | Range, lance shot |
| 5 | Night Shift | Sapper | Hold a depot for 5 minutes | Turrets, waves |
| 6 | Falling Star | Titan | Reach a crashed plane first | Front armour, the plane crash event |
| 7 | Broken Arrow | Howitzer | Break a fortress behind walls | Spotting, indirect fire |
| 8 | The Machine | Your choice | Final boss, built from what came before | Everything |

Three medals per mission: finish, no tank lost, bonus task. Medals give XP and skins.

---

## Levels, unlocks and skins

- **Nothing you unlock makes you stronger in FFA, TDM or Frontline.** Only looks and new ways to play. Survival keeps its own armory.
- All seven tanks are playable from the start in Frontline. Scout, Striker and Titan in FFA and TDM as today.
- XP stays as in the web version: level 2 needs 120 XP and each level needs 40 more, so level 30 is about 19,700 XP. At 200 to 300 XP a match that is roughly 65 to 100 matches.
- Something new at every level up to 10, then every second level.

| Level | Unlock |
|---|---|
| 1 | Factory skin |
| 2, 4, 6, 8, 12 | Camo, Tiger, Digital, Carbon, Gold, as today |
| 3, 5, 7, 9 | Turret flags, tread mark styles, headlight colours, horn |
| 10 | Weathered skin: gets scratches and mud during the match |
| 14 | Circuit skin: thin lines that glow at night |
| 16 | Winter skin: snow gathers on the hull on cold maps |
| 18, 20 | Explosion and wreck styles |
| 22 | Hazard skin |
| 25 | Ember skin: glows brighter as the barrel heats |
| 30 | Blueprint skin and a gold rank badge |

Special skins come from campaign medals and from beating each Survival event once. That gives players a reason to see all events.

The live skins (Weathered, Circuit, Winter, Ember) are one shader with settings, using the existing colour mask.

---

## Sound and music sources

All free. Check the licence on each file's own page, then list it in `CREDITS.md`.

| Source | Licence | Good for |
|---|---|---|
| [Kenney](https://kenney.nl/assets) | CC0 | Impact Sounds, Sci-fi Sounds, Interface Sounds, UI Audio, Music Jingles |
| [OpenGameArt](https://opengameart.org) (filter: CC0) | CC0 | "Racing car engine sound loops", "Cannon fire", "Cannon hit", "25 CC0 bang / firework SFX", "Chunky Explosion", "Muffled Distant Explosion", "Rain (loopable)", "Rain + Long Thunder", music "Battle Theme A", "Boss Battle Music" |
| [Incompetech](https://incompetech.com/music/royalty-free/music.html) | CC BY, credit needed | Menu and campaign music |

Avoid Sonniss until its licence has been read; it could not be opened before.

## Not decided, ask the owner
- Playing with friends over the internet or the same Wi-Fi. Today every opponent is a bot. The core is kept separate and repeatable, so it can be added later, but it is a large job of its own.
- Spanish text. All text should go through one translation file from the start, so this stays easy.

---

## Sound, music and weather (as built in step 4)
- **Everything is calculated**, no recordings: `tools/make_sounds.py` (sounds) and `tools/make_music.py` (music). So there is nothing to licence, and a sound can be changed by changing a number.
- **Music in layers.** Battle and valley have three layers of equal length (calm, drive, heat), the boss song has two. All play together and are faded, so the music never jumps. How hot it is comes from shots, hits and blasts near you, enemies near you, low health, the last minute and boss phases. It rises fast and cools down slowly.
- **Engines:** yours and those of the three nearest tanks, each a quiet and a running loop that blend with speed. More than three would only be noise.
- **Far away sounds** are duller as well as quieter, so you hear how far a fight is.
- **Phone speakers** play almost nothing below 300 Hz. Deep sounds get overtones until about a third of them is above that.
- **Wind** is one number per map that comes in gusts. Trees, leaves, dust, snow, mist, rain and the sound of the place all follow it.
- **Mist** drifts over all maps, thin enough to never hide a tank. With effects set to "Few" it is off.
- **Fires** after big explosions burn 3 to 6 seconds and light what stands around them. They do no damage: they are only a picture.

---

## Maps, campaign and levels (as built in step 5)
**Maps** (`tools/build_maps.py` makes the seven, `core/src/features.hpp` has the rules)
- Lava changes sides only when somebody drives over a plate, and stays. On a timer it was only an annoyance.
- Oil also burns when the leaking pump is shot again or a tank blows up in it. Thin ice breaks only from explosions, never from driving. A dash breaks glass.

**Campaign** (`game/data/missions.json`, rules in `core/src/mission.hpp`, built on top of Survival)
- Your tank has 40% more armor than elsewhere, and three or four spare ones: one tank against twenty has no other side to share the hits.
- The depot has to hold three minutes instead of five. Trucks and depot are repaired when any tank stays near, the Guardian does it more than twice as fast.
- The last mission leaves the choice of the tank open and gives two extra abilities.
- A mission is a list of steps (go, kill, stay, guard, convoy, race, do). A new mission needs only an entry in the file, no code.

**Levels** (`game/data/progress.json`, `game/progress.gd`)
- Something new at every level up to 30, not only up to 10: flags, treads, headlights, horns, explosions and wrecks have two to four choices each, spread over the levels.
- New skins are drawn by one shader (`game/shaders/skin.gdshader`) on the plain pictures. They take no space in the app, and only the player's tank uses it. Each keeps a good part of the team colour.
- Five special skins: one for each act, one for all 24 medals, one for flying out of Survival after each of the six events.
- Who played before there were levels gets points for it once, at most 2400 (about level 8).
- The horn does nothing in the rules. Bots do not hear it.
