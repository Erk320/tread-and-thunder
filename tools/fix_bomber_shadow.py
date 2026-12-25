"""The web version paints the shadow of the crashed bomber as if it were a building of 5 x 4 tiles: a dark rectangle in the grass.
This takes that rectangle out of the two ground pictures and puts the shadow of the plane itself there.
It always starts from the pictures as they came out of the exporter, so it can be run again. After a new export: commit the ground first, then run
    python tools/fix_bomber_shadow.py <commit with the exported ground>"""
import io
import json
import subprocess
import sys

import numpy as np
from PIL import Image

COMMIT = sys.argv[1] if len(sys.argv) > 1 else "ef9f9c3"
Q, CELLS, WALL, SX, SY = 4, 16, 24, 0.72, 0.66  # as in web-version/src/04d_terrain.js and 03b_lit.js
SHADOW, COLOUR = float(sys.argv[2]) if len(sys.argv) > 2 else 0.46, np.array([4, 6, 18.0])
art = json.load(open("game/data/art.json", encoding="utf8"))
m = json.load(open("game/data/maps/blackout.json", encoding="utf8"))
g = art["ground"]["blackout"]
piece, k = g["piece"], g["px_per_unit"]
s = next(s for s in m["structs"] if s["type"] == "bomber")
info = art["structs"]["bomber_5x4_0"]
high = info["shadow"]
gw, gh = m["w"] * CELLS, m["h"] * CELLS
solid = np.zeros((gh, gw), np.float32)
for y in range(m["h"]):
    for x in range(m["w"]):
        if m["tiles"][y][x] == "1" and not any(t["tx"] <= x < t["tx"] + t["w"] and t["ty"] <= y < t["ty"] + t["h"] for t in m["structs"]):
            solid[y * CELLS:(y + 1) * CELLS, x * CELLS:(x + 1) * CELLS] = WALL + 6
before, after = solid.copy(), solid.copy()
before[s["ty"] * CELLS:(s["ty"] + s["h"]) * CELLS, s["tx"] * CELLS:(s["tx"] + s["w"]) * CELLS] = high
# the outline of the plane, in cells
pic = Image.open("game/art/structs/bomber_5x4_0.png").convert("RGBA").split()[3].resize((round(info["w"] / Q), round(info["h"] / Q)), Image.BOX)
px, py = round((s["tx"] * 64 + info["ox"]) / Q), round((s["ty"] * 64 + info["oy"]) / Q) + 3
plane = np.asarray(pic) > 120
view = after[py:py + plane.shape[0], px:px + plane.shape[1]]
view[plane] = 22


def shade(h):
    v = np.zeros_like(h)
    for i in range(1, int(np.ceil(max(high, WALL + 6) / Q)) + 1):
        dx, dy = round(i * SX), round(i * SY)
        moved = np.zeros_like(h)
        moved[dy:, dx:] = h[:gh - dy or None, :gw - dx or None]
        v = np.maximum(v, np.clip((moved - i * Q) / 7, 0, 1))
    v = np.maximum(v, (h == 22) * 0.6)
    v *= SHADOW
    p = np.pad(v, 1, mode="edge")
    return v * 0.36 + (p[1:-1, :-2] + p[1:-1, 2:] + p[:-2, 1:-1] + p[2:, 1:-1]) * 0.16


a0, a1 = shade(before), shade(after)
box = [int(v * k * 64) for v in (s["tx"] - 1, s["ty"] - 1, s["tx"] + s["w"] + 2, s["ty"] + s["h"] + 2)]  # in picture points
big = lambda a: np.asarray(Image.fromarray(a).resize((g["w"], g["h"]), Image.BILINEAR))
a0, a1 = big(a0)[..., None], big(a1)[..., None]
for y in range(box[1] // piece, box[3] // piece + 1):
    for x in range(box[0] // piece, box[2] // piece + 1):
        name = f"game/art/ground/blackout_{x}_{y}.webp"
        old = Image.open(io.BytesIO(subprocess.run(["git", "show", f"{COMMIT}:./{name}"], capture_output=True, check=True).stdout)).convert("RGB")
        c = np.asarray(old).astype(np.float32)
        x0, y0, x1, y1 = max(box[0] - x * piece, 0), max(box[1] - y * piece, 0), min(box[2] - x * piece, piece), min(box[3] - y * piece, piece)
        part = (slice(y0 + y * piece, y1 + y * piece), slice(x0 + x * piece, x1 + x * piece))
        q = c[y0:y1, x0:x1]
        light = (q - COLOUR * a0[part]) / (1 - a0[part])
        c[y0:y1, x0:x1] = np.clip(light * (1 - a1[part]) + COLOUR * a1[part], 0, 255)
        Image.fromarray(c.round().astype(np.uint8)).save(name, quality=92, method=6)
        print("changed", name)
