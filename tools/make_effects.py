"""Makes the small pictures for effects: game/art/fx/sheet.png, caustics.png and clouds.png.
Run from the project folder:  python tools/make_effects.py      (needs numpy and Pillow)"""
import numpy as np
from PIL import Image

FX = "game/art/fx/"
rng = np.random.default_rng(7)


def noise(size, cells, seed):
    """smooth noise that repeats at the edges, 0 to 1"""
    g = np.random.default_rng(seed).random((cells, cells))
    t = np.arange(size) * cells / size
    i = t.astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    a, b = i % cells, (i + 1) % cells
    top = g[np.ix_(a, a)] * (1 - f)[None, :] + g[np.ix_(a, b)] * f[None, :]
    low = g[np.ix_(b, a)] * (1 - f)[None, :] + g[np.ix_(b, b)] * f[None, :]
    return top * (1 - f)[:, None] + low * f[:, None]


def fbm(size, cells, octaves, seed, gain=0.5):
    total, amp, out = 0, 1, 0
    for o in range(octaves):
        out = out + noise(size, cells << o, seed + o) * amp
        total += amp
        amp *= gain
    return out / total


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- the sheet: 2 rows of 16 fireball frames, then 3 smoke puffs, 3 scorch marks, 2 piles of rubble. Cells of 112 ----------
C = 112
sheet = Image.new("RGBA", (C * 16, C * 3))
for v in (0, 1):
    sheet.paste(Image.open(f"{FX}fireball_{v}.png").convert("RGBA"), (0, C * v))
for v in range(3):
    a = np.asarray(Image.open(f"{FX}smoke_{v}.png").convert("RGBA")).astype(float)
    a[..., :3] = np.clip(a[..., :3] * 1.18, 0, 255)  # exported in light grey; the shader multiplies it with the smoke's colour
    sheet.paste(Image.fromarray(a.astype("uint8")).resize((C, C), Image.LANCZOS), (C * v, C * 2))
y, x = np.mgrid[0:C, 0:C]
dx, dy = (x - C / 2) / (C / 2), (y - C / 2) / (C / 2)
d, ang = np.hypot(dx, dy), np.arctan2(dy, dx)
for v in range(3):
    rays = np.interp(ang + np.pi, np.linspace(0, 2 * np.pi, 49), np.append(r := np.random.default_rng(20 + v).random(48), r[0]))
    n = fbm(C, 8, 4, 40 + v * 9)
    k = np.clip((0.95 - d) * 1.7 - (rays - 0.4) * 0.8 * d - (n - 0.5) * 1.2, 0, 1)
    out = np.zeros((C, C, 4), "uint8")
    out[..., :3] = 255
    out[..., 3] = (k * k * 215).astype("uint8")
    sheet.paste(Image.fromarray(out), (C * (3 + v), C * 2))
for v in range(2):  # stones in white and grey; the shader gives them the wall's colour
    out = np.zeros((C, C, 4), float)
    out[..., 3] = np.clip(0.95 - d, 0, 1) * 70
    for _ in range(46):
        px, py = rng.normal(C / 2, C / 5.4, 2)
        w, h, tone = rng.uniform(3, 11), rng.uniform(3, 9), rng.uniform(0.55, 1)
        for ox, oy, col, al in ((2.4, 2.4, 0, 110), (0, 0, tone * 255, 255), (0, -h * 0.35, min(255, tone * 320), 255)):
            m = (np.abs(x - px - ox) < w / 2) & (np.abs(y - py - oy) < (h / 2 if oy >= 0 else h / 8))
            out[m] = (col, col, col, al)
    out[d > 0.98] = 0
    sheet.paste(Image.fromarray(out.astype("uint8")), (C * (6 + v), C * 2))
sheet.save(FX + "sheet.png", optimize=True)

# ---------- light on water: the lines between the cells of a random pattern ----------
S, N = 256, 7
pts = (np.stack(np.meshgrid(np.arange(N), np.arange(N)), -1).reshape(-1, 2) + rng.random((N * N, 2))) / N
gy, gx = np.mgrid[0:S, 0:S] / S
best = np.full((2, S, S), 9.0)
for px, py in pts:
    ex, ey = np.abs(gx - px), np.abs(gy - py)
    dist = np.hypot(np.minimum(ex, 1 - ex), np.minimum(ey, 1 - ey)) * N
    best[1] = np.where(dist < best[0], best[0], np.minimum(best[1], dist))
    best[0] = np.minimum(best[0], dist)
v = np.clip(1 - (best[1] - best[0]) * 1.5, 0, 1) ** 2.6 * (0.5 + fbm(S, 4, 4, 302))
Image.fromarray((np.clip(v, 0, 1) * 255).astype("uint8")).save(FX + "caustics.png", optimize=True)

# ---------- cloud shadows ----------
v = smoothstep(0.5, 0.68, fbm(S, 3, 4, 311))
Image.fromarray((v * 255).astype("uint8")).save(FX + "clouds.png", optimize=True)
print("made sheet.png, caustics.png, clouds.png")
