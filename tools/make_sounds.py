"""Makes every sound of the game from scratch, with the recipes of web-version/src/01_audio.js. Nothing is recorded or downloaded.
Run from the project folder:  python tools/make_sounds.py      (needs numpy)"""
import math
import os
import wave
import numpy as np

RATE = 32000
OUT = "game/sound/"
rng = np.random.default_rng(3)
os.makedirs(OUT, exist_ok=True)


class Clip:
    def __init__(self, seconds, loop=False):
        self.a = np.zeros(int(seconds * RATE))
        self.loop = loop

    def add(self, t0, s):
        i = int(t0 * RATE)
        if self.loop:
            np.add.at(self.a, (i + np.arange(len(s))) % len(self.a), s)
        else:
            n = min(len(s), len(self.a) - i)
            self.a[i:i + n] += s[:n]


def envelope(n, dur, vol, attack):
    t = np.arange(n) / RATE
    up = 0.0001 * (max(vol, 0.0002) / 0.0001) ** np.clip(t / attack, 0, 1)
    down = max(vol, 0.0002) * (0.0001 / max(vol, 0.0002)) ** np.clip((t - attack) / max(dur - attack, 1e-3), 0, 1)
    return np.where(t < attack, up, down)


def wave_of(kind, phase):
    p = phase % 1.0
    if kind == "sine":
        return np.sin(2 * np.pi * p)
    if kind == "triangle":
        return 1 - 4 * np.abs(np.round(p - 0.25) - (p - 0.25))
    return np.where(p < 0.5, 1.0, -1.0) if kind == "square" else 2 * p - 1


def sweep(f0, f1, n, dur):
    t = np.clip(np.arange(n) / RATE / dur, 0, 1)
    return f0 * (max(1, f1 or f0) / f0) ** t


def tone(c, kind, f0, f1, t0, dur, vol, attack=0.004):
    n = int(dur * RATE)
    s = wave_of(kind, np.cumsum(sweep(f0, f1, n, dur)) / RATE)
    if kind in ("square", "sawtooth"):  # take the harshest edge off, the way a speaker would
        s = np.convolve(s, [0.25, 0.5, 0.25], "same")
    c.add(t0, s * envelope(n, dur, vol, attack))


def biquad(x, kind, freq, q):
    """one filter whose frequency may move; freq is a number or one value per sample"""
    y = np.empty(len(x))
    freq = np.broadcast_to(freq, len(x))
    x1 = x2 = y1 = y2 = 0.0
    g = b0 = b1 = b2 = a1 = a2 = 0.0
    q = 10 ** (q / 20) if kind in ("lowpass", "highpass") else q  # Web Audio gives these two in decibels
    for i in range(len(x)):
        if i % 16 == 0:
            w = 2 * math.pi * min(freq[i], RATE * 0.47) / RATE
            cs, al = math.cos(w), math.sin(w) / (2 * q)
            g = 1 / (1 + al)
            a1, a2 = -2 * cs * g, (1 - al) * g
            if kind == "lowpass":
                b0 = b2 = (1 - cs) / 2 * g; b1 = (1 - cs) * g
            elif kind == "highpass":
                b0 = b2 = (1 + cs) / 2 * g; b1 = -(1 + cs) * g
            else:
                b0, b1, b2 = al * g, 0.0, -al * g
        v = x[i]
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o
        y[i] = o
    return y


def noise(c, t0, dur, vol, kind, f0, f1, q=1, attack=0.003):
    n = int(dur * RATE)
    c.add(t0, biquad(rng.uniform(-1, 1, n), kind, sweep(f0, f1, n, dur), q) * envelope(n, dur, vol, attack))


def save(name, c, peak=0.9, fade=0.01):
    a = c.a
    if not c.loop and fade:
        k = int(fade * RATE)
        a[-k:] *= np.linspace(1, 0, k)
    a = np.tanh(a * 1.1) / np.tanh(1.1)
    top = np.abs(a).max()
    if top > peak:
        a = a / top * peak
    with wave.open(OUT + name + ".wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes((a * 32767).astype("<i2").tobytes())


def sound(name, seconds):
    def make(f):
        c = Clip(seconds)
        f(c)
        save(name, c)
    return make


@sound("shoot_scout", 0.2)
def _(c): noise(c, 0, 0.13, 0.55, "lowpass", 5000, 700, 0.7); tone(c, "triangle", 340, 95, 0, 0.12, 0.5)
@sound("shoot_striker", 0.3)
def _(c): noise(c, 0, 0.22, 0.65, "lowpass", 2800, 300, 0.7); tone(c, "sine", 175, 45, 0, 0.2, 0.85); tone(c, "square", 95, 40, 0, 0.07, 0.12)
@sound("shoot_titan", 0.5)
def _(c): noise(c, 0, 0.38, 0.85, "lowpass", 1900, 140, 0.8); tone(c, "sine", 115, 28, 0, 0.34, 1.0); tone(c, "sawtooth", 70, 30, 0, 0.16, 0.2)
def boom(size):
    def f(c):
        noise(c, 0, 1.1 * size, 0.95, "lowpass", 1700, 70, 0.8, 0.004)
        tone(c, "sine", 95, 24, 0, 0.85 * size, 1.0)
        noise(c, 0, 0.28, 0.55, "bandpass", 2600, 500, 1)
        for _ in range(4): noise(c, 0.08 + rng.random() * 0.5, 0.05, 0.22, "highpass", 2500, 1200, 1)
    return f
sound("explosion", 1.35)(boom(1.15))
sound("explosion_big", 1.9)(boom(1.6))
@sound("hit", 0.15)
def _(c): tone(c, "square", 1250, 480, 0, 0.07, 0.2); noise(c, 0, 0.1, 0.42, "bandpass", 3200, 1500, 2.2); tone(c, "triangle", 320, 120, 0, 0.1, 0.4)
@sound("wall", 0.16)
def _(c): noise(c, 0, 0.11, 0.45, "lowpass", 900, 180, 1); tone(c, "sine", 140, 55, 0, 0.08, 0.3)
@sound("ricochet", 0.25)
def _(c): tone(c, "sine", 2900, 650, 0, 0.2, 0.22)
@sound("pickup", 0.5)
def _(c):
    for i, f in enumerate((523, 659, 784, 1047)): tone(c, "square", f, f, i * 0.055, 0.11, 0.11)
    tone(c, "sine", 1047, 2093, 0.2, 0.22, 0.14)
@sound("heal", 0.4)
def _(c):
    for i, f in enumerate((392, 523, 659)): tone(c, "triangle", f, f * 1.01, i * 0.07, 0.2, 0.2)
@sound("shield", 0.2)
def _(c): tone(c, "sine", 820, 1500, 0, 0.16, 0.25); noise(c, 0, 0.12, 0.2, "highpass", 5200, 3000, 1)
@sound("rail", 0.55)
def _(c): tone(c, "sawtooth", 3200, 110, 0, 0.48, 0.32); noise(c, 0, 0.32, 0.4, "bandpass", 6500, 800, 3); tone(c, "sine", 85, 38, 0, 0.32, 0.6)
@sound("missile", 0.5)
def _(c): noise(c, 0, 0.45, 0.45, "bandpass", 500, 2600, 2, 0.04); tone(c, "triangle", 210, 80, 0, 0.15, 0.3)
@sound("dash", 0.5)
def _(c): noise(c, 0, 0.42, 0.5, "bandpass", 380, 3200, 1.2, 0.03); tone(c, "sawtooth", 90, 180, 0, 0.3, 0.12)
@sound("barrage", 0.35)
def _(c):
    for i in range(3): noise(c, i * 0.035, 0.15, 0.45, "lowpass", 3000, 400, 0.7)
    tone(c, "sine", 160, 40, 0, 0.25, 0.8)
@sound("minedrop", 0.25)
def _(c): tone(c, "square", 300, 220, 0, 0.06, 0.18); tone(c, "square", 1700, 1700, 0.14, 0.05, 0.12)
@sound("minebeep", 0.08)
def _(c): tone(c, "square", 1900, 1900, 0, 0.05, 0.1)
@sound("beep", 0.18)
def _(c): tone(c, "square", 660, 660, 0, 0.13, 0.18)
@sound("go", 0.5)
def _(c): tone(c, "square", 990, 990, 0, 0.45, 0.2); tone(c, "square", 495, 495, 0, 0.45, 0.14)
@sound("kill", 0.45)
def _(c): tone(c, "sine", 880, 880, 0, 0.16, 0.3); tone(c, "sine", 1320, 1320, 0.07, 0.3, 0.3)
@sound("hitmark", 0.06)
def _(c): tone(c, "square", 2300, 1900, 0, 0.035, 0.1)
@sound("death", 1.0)
def _(c): tone(c, "sawtooth", 320, 55, 0, 0.9, 0.25); noise(c, 0, 0.9, 0.3, "lowpass", 800, 100, 1)
@sound("announce", 0.75)
def _(c):
    for i, s in enumerate((0, 4, 7, 12)): tone(c, "sawtooth", 220 * 2 ** (s / 12), 0, i * 0.035, 0.55, 0.07, 0.01)
@sound("thunder", 2.9)
def _(c): noise(c, 0, 0.3, 0.5, "bandpass", 1400, 300, 0.8, 0.01); noise(c, 0.12, 2.6, 0.75, "lowpass", 420, 60, 0.7, 0.12)
@sound("click", 0.06)
def _(c): tone(c, "square", 950, 620, 0, 0.04, 0.1)
@sound("teleport", 0.45)
def _(c): tone(c, "sine", 300, 1900, 0, 0.35, 0.28); tone(c, "triangle", 600, 2600, 0.05, 0.3, 0.14)
@sound("boost", 0.45)
def _(c): noise(c, 0, 0.38, 0.42, "bandpass", 700, 4200, 1.5, 0.02)
@sound("crate", 0.28)
def _(c): noise(c, 0, 0.2, 0.55, "bandpass", 900, 380, 1.5); tone(c, "triangle", 230, 85, 0, 0.12, 0.3)
@sound("sizzle", 0.35)
def _(c): noise(c, 0, 0.3, 0.2, "highpass", 3000, 6500, 1)
@sound("respawn", 0.5)
def _(c): tone(c, "sine", 200, 900, 0, 0.4, 0.2); tone(c, "triangle", 400, 1800, 0.04, 0.35, 0.1)
@sound("denied", 0.15)
def _(c): tone(c, "square", 210, 150, 0, 0.11, 0.12)
def midi(m): return 440 * 2 ** ((m - 69) / 12)
@sound("victory", 1.2)
def _(c):
    for m, o in ((60, 0), (64, 0.14), (67, 0.28), (72, 0.42), (67, 0.62), (72, 0.76)): tone(c, "square", midi(m), 0, o, 0.32, 0.12); tone(c, "sawtooth", midi(m) / 2, 0, o, 0.3, 0.06)
@sound("defeat", 1.2)
def _(c):
    for m, o in ((64, 0), (62, 0.22), (60, 0.44), (55, 0.7)): tone(c, "triangle", midi(m), 0, o, 0.4, 0.2)

# ---------- engine: a loop of one second; the game changes its pitch with the speed ----------
c = Clip(2.0, loop=True)
n = len(c.a)
t = np.arange(n) / RATE
raw = wave_of("sawtooth", 36 * t) + wave_of("square", 18 * t)
hiss = biquad(rng.uniform(-1, 1, n * 2), "bandpass", 140, 0.8)
fade = np.linspace(0, 1, n)
raw = raw + 0.5 * (hiss[:n] * fade + hiss[n:] * (1 - fade)) * 3
twice = biquad(np.tile(raw, 2), "lowpass", 330, 2.5)
c.a = twice[n:] * 0.45
save("engine", c)

# ---------- music: the two loops of the web version, four chords long ----------
CHORDS = [(45, (69, 72, 76, 81), (57, 60, 64)), (41, (65, 69, 72, 77), (53, 57, 60)), (48, (72, 76, 79, 84), (55, 60, 64)), (43, (67, 71, 74, 79), (55, 59, 62))]


def kick(c, t, v=0.75):
    m = int(0.32 * RATE)
    f = 155 * (42 / 155) ** np.clip(np.arange(m) / RATE / 0.13, 0, 1)
    c.add(t, np.sin(2 * np.pi * np.cumsum(f) / RATE) * envelope(m, 0.32, v, 0.003))


def snare(c, t, v=0.22): noise(c, t, 0.17, v, "bandpass", 1900, 1100, 0.8); tone(c, "triangle", 210, 120, t, 0.08, v * 0.8)
def hat(c, t, v): noise(c, t, 0.045, v, "highpass", 7500, 7000, 0.7)


def voice(c, kind, f, t, dur, v, cut0, cut1, q, attack):
    m = int(dur * RATE)
    c.add(t, biquad(wave_of(kind, f * np.arange(m) / RATE), "lowpass", sweep(cut0, cut1, m, dur), q) * envelope(m, dur, v, attack))


def pad(c, notes, t, dur, v):
    m = int(dur * RATE)
    k = np.arange(m) / m
    env = np.where(k < 0.3, k / 0.3, (1 - k) / 0.7) * v
    s = sum(wave_of("sawtooth", midi(x) * 2 ** (det / 1200) * np.arange(m) / RATE) for x in notes for det in (-6, 6))
    c.add(t, biquad(s, "lowpass", 850, 0.0) * env)


for name, bpm in (("music_menu", 84), ("music_battle", 104)):
    step = 60 / bpm / 4
    c = Clip(step * 64, loop=True)
    for i in range(64):
        t, s, (bass, arp, chord) = i * step, i & 15, CHORDS[i >> 4]
        if name == "music_battle":
            if s in (0, 8, 10): kick(c, t)
            if s in (4, 12): snare(c, t)
            if i >> 4 == 3 and s >= 14: snare(c, t, 0.14)
            if s % 2 == 0: hat(c, t, 0.055 if s & 3 == 2 else 0.03)
            if s in (0, 3, 6, 8, 11, 14): voice(c, "sawtooth", midi(bass - 12 + (12 if s == 8 else 0)), t, step * 2.3, 0.16, 900, 220, 4, 0.01)
            voice(c, "square", midi(arp[s & 3]), t, step * 0.9, 0.026, 2200, 2200, 1, 0.005)
            if s == 0: pad(c, chord, t, step * 16, 0.018)
        else:
            if s == 0: pad(c, chord, t, step * 16, 0.028); voice(c, "sawtooth", midi(bass - 12), t, step * 7, 0.13, 900, 220, 4, 0.01)
            if s == 8: voice(c, "sawtooth", midi(bass - 5), t, step * 7, 0.1, 900, 220, 4, 0.01)
            if s & 3 == 0: voice(c, "square", midi(arp[s >> 2] + 12), t, step * 3.2, 0.016, 2200, 2200, 1, 0.005)
            if s in (0, 8): kick(c, t, 0.35)
            if s == 12: hat(c, t, 0.03)
    save(name, c, 0.85)


# ---------- Frontline ----------
@sound("siren", 2.0)
def _(c):
    for i in range(2): tone(c, "sawtooth", 240, 430, i * 0.9, 0.55, 0.09, 0.1); tone(c, "sawtooth", 430, 250, i * 0.9 + 0.5, 0.42, 0.08, 0.04)
@sound("whistle", 1.0)
def _(c): tone(c, "sine", 1700, 420, 0, 0.9, 0.12, 0.1)
@sound("plane", 2.6)
def _(c): noise(c, 0, 2.4, 0.4, "bandpass", 260, 900, 0.9, 0.9); tone(c, "sawtooth", 92, 70, 0, 2.3, 0.14, 0.7)
@sound("charge", 0.9)
def _(c): tone(c, "sawtooth", 180, 900, 0, 0.6, 0.09, 0.3); tone(c, "sine", 360, 1500, 0, 0.6, 0.07, 0.3)
@sound("capture", 0.7)
def _(c):
    for i, f in enumerate((523, 784, 1047)): tone(c, "sawtooth", f, f, i * 0.1, 0.32, 0.08, 0.02); tone(c, "triangle", f / 2, f / 2, i * 0.1, 0.32, 0.18, 0.02)
@sound("lost", 0.8)
def _(c):
    for i, f in enumerate((440, 349, 262)): tone(c, "sawtooth", f, f * 0.98, i * 0.13, 0.34, 0.08, 0.02); tone(c, "triangle", f / 2, f / 2, i * 0.13, 0.34, 0.18, 0.02)
@sound("lob", 0.6)
def _(c): noise(c, 0, 0.3, 0.7, "lowpass", 1100, 120, 0.9); tone(c, "sine", 150, 40, 0, 0.3, 1.0); noise(c, 0.05, 0.45, 0.16, "bandpass", 900, 2400, 2, 0.1)
@sound("smoke", 1.3)
def _(c): tone(c, "sine", 160, 60, 0, 0.12, 0.4); noise(c, 0, 1.2, 0.4, "bandpass", 2600, 900, 0.7, 0.06)
@sound("shieldwave", 0.9)
def _(c):
    for i, f in enumerate((330, 495, 660)): tone(c, "sine", f, f * 1.5, i * 0.05, 0.6, 0.16, 0.05)
    noise(c, 0, 0.6, 0.16, "bandpass", 500, 3200, 1.4, 0.05)
@sound("build", 0.6)
def _(c):
    for t in (0, 0.13, 0.3): noise(c, t, 0.05, 0.4, "bandpass", 2400, 900, 2); tone(c, "square", 420, 260, t, 0.05, 0.14); tone(c, "sine", 160, 80, t, 0.08, 0.3)
@sound("hiss", 3.0)
def _(c): noise(c, 0, 2.9, 0.42, "bandpass", 3600, 6200, 0.8, 0.12); tone(c, "sine", 1900, 2700, 0.2, 2.6, 0.05, 0.6)
@sound("creak", 2.4)
def _(c):
    for i, t in enumerate((0, 0.5, 0.85, 1.3, 1.6, 1.95)): tone(c, "sawtooth", 95 + i * 14, 70 + i * 9, t, 0.3, 0.1, 0.05); noise(c, t, 0.24, 0.32, "bandpass", 700 + i * 90, 340, 5, 0.03)
    noise(c, 0, 2.3, 0.2, "lowpass", 180, 90, 1, 0.5)
@sound("collapse", 2.3)
def _(c):
    noise(c, 0, 2.0, 0.9, "lowpass", 900, 60, 0.8, 0.02); tone(c, "sine", 80, 26, 0, 1.0, 0.9)
    for i in range(12): noise(c, 0.05 + rng.random() * 1.3, 0.12, 0.35, "bandpass", 1500 - i * 80, 300, 1.4)
@sound("roll", 2.0)
def _(c):
    noise(c, 0, 1.9, 0.55, "lowpass", 380, 160, 1, 0.15)
    for i in range(13): tone(c, "sine", 130 + rng.random() * 50, 60, i * 0.14, 0.11, 0.5); noise(c, i * 0.14, 0.06, 0.24, "bandpass", 900, 500, 2)


# ---------- Survival: gear, landmarks, new machines, events of a run ----------
@sound("coin", 0.16)
def _(c): tone(c, "sine", 2100, 2900, 0, 0.07, 0.16); tone(c, "triangle", 1300, 1500, 0.02, 0.1, 0.12); noise(c, 0, 0.04, 0.12, "bandpass", 5200, 4200, 3)
@sound("buy", 0.4)
def _(c):
    for i, f in enumerate((880, 1320)): tone(c, "sine", f, f, i * 0.08, 0.2, 0.2); tone(c, "triangle", f * 2, f * 2, i * 0.08, 0.12, 0.06)
    noise(c, 0, 0.07, 0.3, "bandpass", 2600, 1200, 2)
@sound("upgrade", 0.95)
def _(c):
    for t in (0, 0.12): noise(c, t, 0.05, 0.4, "bandpass", 2400, 900, 2); tone(c, "square", 420, 260, t, 0.05, 0.12)
    for i, f in enumerate((392, 523, 659, 1047)): tone(c, "sine", f, f, 0.2 + i * 0.07, 0.42, 0.16, 0.01); tone(c, "triangle", f / 2, f / 2, 0.2 + i * 0.07, 0.34, 0.14, 0.01)
@sound("wave", 1.5)
def _(c):
    for i, f in enumerate((110, 110, 147)): tone(c, "sawtooth", f, f * 0.985, i * 0.32, 0.5 if i == 2 else 0.26, 0.2, 0.03); tone(c, "sawtooth", f * 1.503, f * 1.48, i * 0.32, 0.5 if i == 2 else 0.26, 0.12, 0.03); noise(c, i * 0.32, 0.3, 0.2, "bandpass", 420, 260, 2, 0.02)
    tone(c, "sine", 55, 50, 0.64, 0.8, 0.5, 0.03)
@sound("clear", 1.0)
def _(c):
    for i, f in enumerate((392, 494, 587, 784)): tone(c, "triangle", f, f, i * 0.1, 0.5, 0.2, 0.01); tone(c, "sine", f * 2, f * 2, i * 0.1, 0.3, 0.06, 0.01)
@sound("boss", 2.2)
def _(c):
    for f, v in ((55, 0.5), (82.5, 0.26), (58, 0.3)): tone(c, "sawtooth", f, f * 0.94, 0, 2.0, v, 0.25)
    noise(c, 0, 1.8, 0.4, "lowpass", 300, 90, 2, 0.3); tone(c, "sine", 41, 36, 0, 2.0, 0.8, 0.2)
@sound("rev", 1.5)
def _(c): noise(c, 0, 0.06, 0.5, "bandpass", 1800, 700, 2); tone(c, "sawtooth", 40, 118, 0.08, 1.2, 0.22, 0.4); noise(c, 0.08, 1.3, 0.34, "lowpass", 160, 520, 3, 0.4); tone(c, "sine", 660, 990, 0.9, 0.4, 0.12, 0.05)
@sound("emp", 0.9)
def _(c): tone(c, "sawtooth", 1800, 60, 0, 0.6, 0.2); noise(c, 0, 0.7, 0.4, "bandpass", 5200, 260, 2); tone(c, "sine", 90, 34, 0, 0.7, 0.7)
@sound("arc", 0.24)
def _(c):
    for i in range(5): noise(c, i * 0.03 + rng.random() * 0.01, 0.03, 0.4, "highpass", 3200, 5200, 2); tone(c, "sawtooth", 900 + rng.random() * 900, 300, i * 0.03, 0.03, 0.12)
@sound("crit", 0.3)
def _(c): tone(c, "square", 1900, 1250, 0, 0.09, 0.16); noise(c, 0, 0.12, 0.4, "bandpass", 4200, 2100, 2); tone(c, "sine", 300, 90, 0, 0.18, 0.5)
@sound("spare", 1.6)
def _(c):
    tone(c, "sine", 60, 30, 0, 0.5, 0.9); noise(c, 0, 0.7, 0.5, "lowpass", 1400, 90, 1)
    for i in range(2): tone(c, "sine", 58, 42, 0.5 + i * 0.22, 0.16, 0.8)
    tone(c, "sawtooth", 130, 392, 0.6, 0.8, 0.12, 0.4); tone(c, "sine", 392, 784, 0.7, 0.7, 0.14, 0.3)
@sound("bolt", 2.4)
def _(c):
    for i in range(7): noise(c, i * 0.022, 0.05, 0.95 - i * 0.07, "highpass", 2600, 900, 1, 0.001)
    noise(c, 0.02, 2.2, 0.95, "lowpass", 2100, 60, 1.4, 0.004); tone(c, "sine", 74, 24, 0, 1.1, 1.0)
    for i in range(6): noise(c, 0.4 + i * 0.24, 0.32, 0.36, "lowpass", 340 - i * 30, 90, 2, 0.05)
@sound("quake", 2.8)
def _(c):
    noise(c, 0, 2.7, 1.0, "lowpass", 130, 60, 4, 0.5); tone(c, "sine", 38, 30, 0, 2.6, 0.8, 0.4)
    for i in range(16): noise(c, 0.2 + rng.random() * 2.1, 0.1, 0.2, "bandpass", 900 - i * 34, 260, 2)
@sound("burst", 0.9)
def _(c):
    noise(c, 0, 0.75, 0.9, "lowpass", 1500, 90, 1); tone(c, "sine", 120, 34, 0, 0.4, 0.9)
    for i in range(8): noise(c, 0.04 + rng.random() * 0.5, 0.06, 0.3, "bandpass", 1700, 500, 1.6)
@sound("clang", 0.8)
def _(c):
    for f, v, d in ((410, 0.3, 0.6), (667, 0.24, 0.5), (1093, 0.2, 0.36), (1781, 0.14, 0.2)): tone(c, "sine", f, f * 0.995, 0, d, v, 0.001)
    noise(c, 0, 0.09, 0.6, "bandpass", 2300, 900, 1.4)
@sound("throw", 0.5)
def _(c): noise(c, 0, 0.42, 0.5, "bandpass", 420, 1900, 2, 0.1); noise(c, 0, 0.06, 0.4, "bandpass", 1500, 700, 2)
@sound("whisper", 0.9)
def _(c): noise(c, 0, 0.8, 0.36, "bandpass", 5200, 2300, 4, 0.2); tone(c, "sine", 190, 120, 0, 0.7, 0.1, 0.2)
@sound("horn", 1.9)
def _(c):
    for t, d in ((0, 0.5), (0.62, 1.15)):
        for f, v in ((311, 0.16), (370, 0.14), (466, 0.12), (622, 0.06)): tone(c, "sawtooth", f * 0.985, f, t, d, v, 0.05)
        noise(c, t, d, 0.16, "bandpass", 1500, 1300, 2, 0.05)
@sound("brakes", 2.4)
def _(c): noise(c, 0, 2.2, 0.36, "bandpass", 4100, 2900, 12, 0.15); tone(c, "sawtooth", 1460, 1180, 0, 2.0, 0.06, 0.2); noise(c, 0, 2.2, 0.4, "lowpass", 300, 90, 2, 0.1); noise(c, 2.05, 0.2, 0.6, "lowpass", 900, 120, 1)
@sound("lever", 0.5)
def _(c):
    for i in range(4): noise(c, i * 0.07, 0.03, 0.4, "bandpass", 2600, 1400, 3); tone(c, "square", 300, 210, i * 0.07, 0.03, 0.12)
    noise(c, 0.3, 0.1, 0.7, "lowpass", 1300, 200, 1); tone(c, "sine", 190, 90, 0.3, 0.12, 0.5)
@sound("plunge", 2.8)
def _(c): noise(c, 0, 2.7, 0.55, "bandpass", 300, 1500, 1, 1.3); tone(c, "sawtooth", 210, 92, 0, 2.6, 0.2, 0.7); tone(c, "sawtooth", 317, 139, 0, 2.6, 0.12, 0.7)
@sound("lamp", 0.4)
def _(c): noise(c, 0, 0.03, 0.4, "bandpass", 2600, 1500, 2); tone(c, "sine", 740, 1110, 0.03, 0.3, 0.16, 0.02); tone(c, "sawtooth", 100, 100, 0.03, 0.3, 0.05, 0.05)
@sound("alarm", 1.7)
def _(c):
    for i in range(3): tone(c, "square", 587, 587, i * 0.5, 0.2, 0.1, 0.01); tone(c, "square", 440, 440, i * 0.5 + 0.22, 0.2, 0.1, 0.01)


def bed(name, seconds, layers, bumps=()):
    """a loop without an audible seam: filtered noise whose end is blended into its start"""
    n, k = int(seconds * RATE), int(0.5 * RATE)
    c = Clip(seconds, loop=True)
    for kind, f0, f1, q, vol, wobble in layers:
        t = np.arange(n + k) / RATE
        f = f0 + (f1 - f0) * (0.5 - 0.5 * np.cos(2 * np.pi * t / seconds * wobble))
        x = biquad(rng.uniform(-1, 1, n + k), kind, f, q) * vol * (0.75 + 0.25 * np.cos(2 * np.pi * t / seconds * wobble))
        up = np.sqrt(np.linspace(0, 1, k))
        x[:k] = x[:k] * up + x[n:] * up[::-1]
        c.a += x[:n]
    for t, f, v in bumps:
        noise(c, t, 0.09, v, "lowpass", f, f * 0.4, 2); tone(c, "sine", f * 0.3, f * 0.18, t, 0.09, v)
    save(name, c, 0.8)


bed("wind", 4.0, [("bandpass", 260, 760, 2.4, 0.9, 1), ("lowpass", 150, 210, 2, 0.7, 2), ("bandpass", 1500, 2600, 3, 0.16, 2)])
bed("train", 2.0, [("lowpass", 200, 240, 2, 0.6, 1), ("bandpass", 1500, 1700, 1, 0.07, 4)], [(i * 0.5 + o, 420, 0.5) for i in range(4) for o in (0, 0.13)])
bed("fire", 3.0, [("lowpass", 420, 620, 1, 0.3, 2), ("highpass", 3600, 4200, 1, 0.03, 3)], [(rng.random() * 2.9, 1500 + rng.random() * 1500, 0.1 + rng.random() * 0.2) for _ in range(26)])


print("made", len([f for f in os.listdir(OUT) if f.endswith(".wav")]), "sounds")
