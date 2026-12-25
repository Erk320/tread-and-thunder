"""Builds the seven maps for free for all and team deathmatch: game/data/maps/<id>.json
Run from the project folder:  python tools/build_maps.py
Afterwards the ground pictures have to be painted again:  python tools/export_events.py maps

Letters:  . floor  # wall  = brick  ~ water  L lava  I ice  g bush  G glass  T tree  C crate  X barrel  P power-up
          r / b start of red / blue (also free for all)  s start for free for all  @ teleporter  > < boost pad
sym:      quad = left upper quarter is given, mirror = left half, rot = upper half (the lower one is turned by 180 degrees), none = everything
Things that can be used are listed under features; boxes are x, y, width, height in tiles. Their numbers are in game/data/arena.json."""
import json
import math
import re

TILE = 64
TILES = {"#": 1, "=": 2, "~": 3, "L": 4, "I": 5, "g": 6, ">": 7, "<": 7, "@": 8, "G": 10}
NAMES = ["floor", "wall", "brick", "water", "lava", "ice", "bush", "boost", "teleporter", "object", "glass"]
H = {">": "<", "<": ">", "r": "b", "b": "r"}

MAPS = [
    dict(id="dunes", name="Dune Outpost", theme="desert", sym="quad",
         blurb="Sandstone ruins around an oasis. Shoot an oil pump: the oil is slippery, and it burns.",
         tags=["Oil pumps", "Oasis", "Explosive barrels"],
         roads=[{"w": 96, "pts": [[1, 13], [9, 13], [13, 9], [20, 7.5], [27, 9], [31, 13], [39, 13]]}, {"w": 96, "pts": [[9, 13], [13, 17], [20, 18.5], [27, 17], [31, 13]]}],
         features=[{"type": "pump", "box": [11, 12, 2, 2]}, {"type": "pump", "box": [27, 12, 2, 2]}],
         items=[[19.5, 9], [19.5, 16]], rows="""
####################
#...................
#.r....C.....#=#....
#.....###.......#...
#.....#....X....#.s.
#.r...#..gg.........
#.........gP...C=...
#..##...........=...
#...#....##X........
#.r.#....#......C...
#...#....#.......ggg
#.........C...g.gg~~
#......#.......gg~~~"""),
    dict(id="frost", name="Frostbite Pass", theme="snow", sym="rot",
         blurb="A frozen lake splits the pass. Shoot the snow off a ledge to close a road, or crack the thin ice.",
         tags=["Snow ledges", "Thin ice", "Snowfall"],
         roads=[{"w": 90, "pts": [[3, 4], [10, 5], [16, 7], [24, 5], [36, 8]]}, {"w": 90, "pts": [[37, 22], [30, 21], [24, 19], [16, 21], [4, 18]]}],
         features=[{"type": "ledge", "box": [19, 3, 4, 1], "zones": [[19, 4, 4, 4]]}, {"type": "ledge", "box": [17, 22, 4, 1], "zones": [[17, 18, 4, 4]]},
                   {"type": "ice", "zones": [[13, 10, 3, 3]]}, {"type": "ice", "zones": [[24, 13, 3, 3]]}, {"type": "ice", "zones": [[23, 8, 3, 3]]}, {"type": "ice", "zones": [[14, 15, 3, 3]]}],
         rows="""
########################################
#...........T....gg####..T..........T..#
#.r..r...T.T.....gg####.....####.s.....#
#........T......C..####.....#..........#
#......==.....#.............#.P...TT...#
#.r..r..=.....#.........s..X.......T...#
####....P.....###...........C...gg.....#
#.........TT............==......ggg....#
#...T........IIII#IIIIIIIII.......X....#
#.r......ggI#IIIIIIIIIIIPIIII...T......#
#........gIIIIIIIIIIIIIIIIIIII..TT.....#
#...r.....IIIIIIII~~~~II#IIIII......C..#
#......#..IIIIIIII~~~~IIIIIIII.==......#"""),
    dict(id="foundry", name="Ember Foundry", theme="foundry", sym="mirror",
         blurb="Night shift in a burning foundry. Drive over a floor switch: one lava channel fills, the other cools, and the crane moves.",
         tags=["Lava switch", "Crane", "Night", "Teleporters"], roads=[],
         features=[{"type": "lava", "link": 1, "zones": [[18, 4, 4, 7], [18, 15, 4, 7]]}, {"type": "crane", "link": 1, "zones": [[17, 12, 2, 2], [21, 12, 2, 2]]},
                   {"type": "plate", "link": 1, "box": [16, 7, 1, 1]}, {"type": "plate", "link": 1, "box": [23, 7, 1, 1]}, {"type": "plate", "link": 1, "box": [16, 18, 1, 1]}, {"type": "plate", "link": 1, "box": [23, 18, 1, 1]}],
         rows="""
####################
#...........C....###
#.r.....P.....@..###
#...........#....###
#.r....###..#...X.LL
#......#..........LL
####...#..g...=...LL
#.........g...=...LL
#.r....g......#...LL
#.....C....P..#...LL
#...####..........LL
#......#......#.>...
#.r....=..X.s...>...
#.r....=..X.s...>...
#......#......#.>...
#...####............
#.....C....P..#.....
#.r....g......#.....
#.........g...=.....
####...#..g...=.....
#......#............
#.r....###..#...X...
#...........#....###
#.......P.....@..###
#...........C....###
####################""", items=[[19.5, 12]]),
    dict(id="monsoon", name="Monsoon Ruins", theme="jungle", sym="rot",
         blurb="A drowned temple in the rain. The sluice opens one ford and floods the other. Ring the gong and everybody is seen.",
         tags=["Sluice", "Gong", "Bridges", "Rainstorm"],
         roads=[{"w": 88, "pts": [[5, 5], [15, 5], [19, 5], [20, 8]]}, {"w": 88, "pts": [[35, 21], [25, 21], [21, 21], [20, 18]]}, {"w": 80, "pts": [[4, 12], [14, 13]]}, {"w": 80, "pts": [[36, 14], [26, 13]]}],
         bridges=[[13, 4, 4, 2, False], [23, 20, 4, 2, False], [19, 6, 2, 3, True], [19, 17, 2, 3, True], [13, 11, 3, 4, False], [24, 11, 3, 4, False]],
         structs=[["temple", 18, 11, 4, 4, 0]],
         features=[{"type": "sluice", "link": 1, "zones": [[14, 8, 1, 3], [25, 15, 1, 3]]}, {"type": "lever", "link": 1, "box": [17, 9, 1, 1]}, {"type": "lever", "link": 1, "box": [22, 16, 1, 1]},
                   {"type": "gong", "box": [19, 10, 2, 1]}, {"type": "gong", "box": [19, 15, 2, 1]}],
         rows="""
########################################
#......T......~~.....ggg...T........T..#
#.r..r...==...~~..P..ggg......C....s...#
#........=....~~.....g....##......##...#
#..T....C...........=.....#..T....#....#
#.r...##.....................gg........#
#.....#....T..~~.......T.......gg...C..#
#..r..#..gg...~~~~~..~~~~~..........P..#
###......gg...~..........~....##...T...#
#....X........~..........~.....#....####
#.r.....##....~..........~...=.........#
#...P...#.........####........X...gg...#
#.............s...####.......=....gg...#"""),
    dict(id="switchyard", name="Switchyard", theme="yard", sym="mirror",
         blurb="A rail yard at sunset. The signal lamps tell you when the freight train comes. Shoot a switch and the next one takes the other track.",
         tags=["Freight train", "Track switch", "Rail yard"], roads=[],
         structs=[["traincar", 9, 3, 3, 1, 0], ["traincar", 30, 3, 3, 1, 1], ["traincar", 9, 22, 3, 1, 1], ["traincar", 30, 22, 3, 1, 0], ["container", 14, 10, 2, 1, 0], ["container", 26, 10, 2, 1, 1],
                  ["container", 14, 15, 2, 1, 1], ["container", 26, 15, 2, 1, 0], ["fueltank", 20, 12, 2, 2, 0], ["traincar", 16, 4, 3, 1, 2], ["traincar", 23, 4, 3, 1, 2], ["traincar", 16, 21, 3, 1, 2], ["traincar", 23, 21, 3, 1, 2]],
         features=[{"type": "train", "link": 1, "zones": [[1, 7, 40, 2], [1, 17, 40, 2]]}, {"type": "lever", "link": 1, "box": [18, 12, 1, 1]}, {"type": "lever", "link": 1, "box": [23, 13, 1, 1]}],
         rows="""
#####################
#.............C......
#.r...#..............
#.....#..###....==...
#.r........C....###..
#...C.......#......P.
#...........#........
#....................
#....................
#.........#.......#..
#.r..##.......##.....
#....#..X.P......=...
#.r............g..#.#
#.r............g....#
#....#..X.P......=...
#....##.......##.....
#.........#.......#..
#....................
#....................
#...........#........
#...C.......#......P.
#.r........C....###..
#.....#..###....==...
#.r...#..............
#.............C......
#####################"""),
    dict(id="breakwater", name="Breakwater", theme="harbour", sym="quad",
         blurb="A harbour at night. The beam of the lighthouse uncovers everybody. Shoot a winch and the crane drops its container somewhere else.",
         tags=["Lighthouse", "Harbour cranes", "Night"], roads=[{"w": 100, "pts": [[1, 13], [39, 13]]}, {"w": 84, "pts": [[4, 4.5], [20, 4.5], [36, 4.5]]}, {"w": 84, "pts": [[4, 21.5], [20, 21.5], [36, 21.5]]}],
         structs=[["shack", 5, 4, 2, 1, 0], ["shack", 33, 4, 2, 1, 1], ["shack", 5, 21, 2, 1, 1], ["shack", 33, 21, 2, 1, 0], ["container", 5, 10, 2, 1, 0], ["container", 33, 10, 2, 1, 1], ["container", 5, 15, 2, 1, 1], ["container", 33, 15, 2, 1, 2]],
         features=[{"type": "beam", "box": [19, 12, 2, 2]},
                   {"type": "crane", "link": 1, "zones": [[12, 5, 2, 2], [12, 12, 2, 2]]}, {"type": "lever", "link": 1, "box": [16, 9, 1, 1]},
                   {"type": "crane", "link": 2, "zones": [[26, 19, 2, 2], [26, 12, 2, 2]]}, {"type": "lever", "link": 2, "box": [23, 16, 1, 1]}],
         rows="""
####################
#.......~~~~~~~~~~~~
#.r.....~~~~~~~~~~~~
#...........C.......
#.r..##.............
#....#..P.......#...
#.......#.......##.g
#.r.......X.......gg
#....==...~~~~~~..#.
#.........~~~~~~....
#.r..##...~~~~~~..C.
#....#....~~~~~~.#..
#.r.....P..........."""),
    dict(id="glasshouse", name="Glasshouse", theme="garden", sym="quad",
         blurb="Botanical halls full of glass. You see your enemy through a pane, but only a shell or a dash gets through. Shoot a pipe and hide in the steam.",
         tags=["Glass walls", "Steam pipes", "Gardens"], roads=[{"w": 92, "pts": [[1, 13], [39, 13]]}, {"w": 84, "pts": [[20, 1], [20, 25]]}],
         structs=[["fountain", 19, 12, 2, 2, 0]],
         features=[{"type": "steam", "box": [13, 8, 1, 1]}, {"type": "steam", "box": [26, 17, 1, 1]}, {"type": "steam", "box": [17, 5, 1, 1]}, {"type": "steam", "box": [22, 20, 1, 1]}],
         rows="""
####################
#.........gg.....T..
#.r......gg.........
#.....T.......##..T.
#.r........P..#...C.
#...##........#.....
#...#...............
#.......#GG#...#GGG.
#.r.....G..G..G.....
#.......G..G..G..gg.
#...==..#..#..#..g..
#...=.......P.......
#.r.......g........#"""),
]


def expand(m):
    rows = m["rows"].strip("\n").split("\n")
    n = max(map(len, rows))
    assert all(len(r) == n for r in rows), (m["id"], [len(r) for r in rows])
    flip = lambda r: "".join(H.get(c, c) for c in reversed(r))
    if m["sym"] in ("quad", "mirror"):
        rows = [r + flip(r) for r in rows]
    if m["sym"] == "quad":
        rows += rows[::-1]
    if m["sym"] == "rot":
        rows += [flip(r) for r in reversed(rows)]
    return rows


def build(m):
    rows = expand(m)
    w, h = len(rows[0]), len(rows)
    tiles, props, items, teles, boosts, glass = [], [], [], [], [], []
    spawns = {"red": [], "blue": [], "ffa": []}
    mid = lambda x, y: {"x": int(x * TILE + 32), "y": int(y * TILE + 32)}
    for y, r in enumerate(rows):
        out = ""
        for x, c in enumerate(r):
            t = 1 if x in (0, w - 1) or y in (0, h - 1) else TILES.get(c, 0)
            if c in "TCX":
                props.append({"type": {"T": "tree", "C": "crate", "X": "barrel"}[c], "tx": x, "ty": y})
            if c == "P":
                items.append(mid(x, y))
            if c in "rb":
                spawns["red" if c == "r" else "blue"].append(mid(x, y))
            if c in "rbs":
                spawns["ffa"].append(mid(x, y))
            if c == "@":
                teles.append(y * w + x)
            if c in "<>":
                boosts.append([y * w + x, 0 if c == ">" else math.pi])
            if c == "G":
                glass.append([x, y, 1, 1])
            out += chr(48 + t)
        tiles.append(out)
    items += [mid(x, y) for x, y in m.get("items", [])]
    structs = [{"v": v, "idx": i, "type": k, "tx": x, "ty": y, "w": a, "h": b} for i, (k, x, y, a, b, v) in enumerate(m.get("structs", []))]
    for s in structs:
        for y in range(s["ty"], s["ty"] + s["h"]):
            assert re.fullmatch("1+", tiles[y][s["tx"]:s["tx"] + s["w"]]), (m["id"], "no wall under", s)
    features = [dict(f) for f in m["features"]]
    for f in features:  # a switch takes the place of a wall
        if f["type"] == "lever":
            x, y = f["box"][:2]
            tiles[y] = tiles[y][:x] + "0" + tiles[y][x + 1:]
    if glass:
        features.append({"type": "glass", "zones": glass})
    pairs = []
    for a in teles:  # the partner is on the same side, mirrored left to right
        b = next(q for q in teles if q // w == a // w and q != a)
        pairs.append([a, b])
    return {"id": m["id"], "name": m["name"], "theme": m["theme"], "blurb": m["blurb"], "tags": m["tags"], "w": w, "h": h, "tile_size": TILE, "brick_hp": 80, "tile_names": NAMES,
            "tiles": tiles, "props": props, "item_spots": items, "spawns": spawns, "teleporters": pairs, "boosts": boosts, "structs": structs, "bridges": m.get("bridges", []), "roads": m["roads"], "features": features}


if __name__ == "__main__":
    for m in MAPS:
        d = build(m)
        with open(f"game/data/maps/{d['id']}.json", "w", encoding="utf8", newline="\n") as f:
            json.dump(d, f, ensure_ascii=False)
        print(d["id"], d["w"], "x", d["h"], {k: len(v) for k, v in d["spawns"].items()}, len(d["item_spots"]), "power-ups")
