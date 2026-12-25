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


def speak(a, want=0.32):
    """A phone speaker plays almost nothing below 300 Hz. A deep sound gets overtones, made from itself, until about a third of it is above that.
    The ear hears the deep tone from its overtones, and on headphones the bass is still there."""
    f = np.fft.rfftfreq(len(a), 1 / RATE)
    share = lambda x: (lambda p: p[f > 300].sum() / max(p.sum(), 1e-9))(np.abs(np.fft.rfft(x)) ** 2)
    top = np.abs(a).max()
    if top < 1e-6 or share(a) >= want:
        return a
    x = a / top
    bent = np.tanh(5 * x) + 0.6 * np.abs(np.tanh(3 * x))
    F = np.fft.rfft(bent)
    F *= np.clip((f - 230) / 140, 0, 1) / (1 + (f / 2600) ** 2)  # only the part a small speaker can play, without hiss
    over = np.fft.irfft(F, len(a))
    over /= max(np.abs(over).max(), 1e-9)
    low, high = 0.0, 3.0
    for _ in range(14):
        k = (low + high) / 2
        low, high = (k, high) if share(x + k * over) < want else (low, k)
    y = x + high * over
    return y / np.abs(y).max() * top


def save(name, c, peak=0.9, fade=0.01):
    c.a = speak(c.a)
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


def _(c): noise(c, 0, 0.13, 0.55, "lowpass", 5000, 700, 0.7); tone(c, "triangle", 340, 95, 0, 0.12, 0.5)
def _(c): noise(c, 0, 0.22, 0.65, "lowpass", 2800, 300, 0.7); tone(c, "sine", 175, 45, 0, 0.2, 0.85); tone(c, "square", 95, 40, 0, 0.07, 0.12)
def _(c): noise(c, 0, 0.38, 0.85, "lowpass", 1900, 140, 0.8); tone(c, "sine", 115, 28, 0, 0.34, 1.0); tone(c, "sawtooth", 70, 30, 0, 0.16, 0.2)
@sound("pickup", 0.5)
def _(c):
    for i, f in enumerate((523, 659, 784, 1047)): tone(c, "square", f, f, i * 0.055, 0.11, 0.11)
    tone(c, "sine", 1047, 2093, 0.2, 0.22, 0.14)
@sound("heal", 0.4)
def _(c):
    for i, f in enumerate((392, 523, 659)): tone(c, "triangle", f, f * 1.01, i * 0.07, 0.2, 0.2)
@sound("shield", 0.2)
def _(c): tone(c, "sine", 820, 1500, 0, 0.16, 0.25); noise(c, 0, 0.12, 0.2, "highpass", 5200, 3000, 1)
def _(c): tone(c, "sawtooth", 3200, 110, 0, 0.48, 0.32); noise(c, 0, 0.32, 0.4, "bandpass", 6500, 800, 3); tone(c, "sine", 85, 38, 0, 0.32, 0.6)
@sound("missile", 0.5)
def _(c): noise(c, 0, 0.45, 0.45, "bandpass", 500, 2600, 2, 0.04); tone(c, "triangle", 210, 80, 0, 0.15, 0.3)
@sound("dash", 0.5)
def _(c): noise(c, 0, 0.42, 0.5, "bandpass", 380, 3200, 1.2, 0.03); tone(c, "sawtooth", 90, 180, 0, 0.3, 0.12)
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
def _(c): tone(c, "sine", 880, 880, 0, 0.16, 0.3); tone(c, "sine", 1320, 1320, 0.07, 0.3, 0.3)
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
def _(c):
    for m, o in ((60, 0), (64, 0.14), (67, 0.28), (72, 0.42), (67, 0.62), (72, 0.76)): tone(c, "square", midi(m), 0, o, 0.32, 0.12); tone(c, "sawtooth", midi(m) / 2, 0, o, 0.3, 0.06)
def _(c):
    for m, o in ((64, 0), (62, 0.22), (60, 0.44), (55, 0.7)): tone(c, "triangle", midi(m), 0, o, 0.4, 0.2)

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
@sound("honk_1", 0.7)  # the player's own horn: a truck, a ship, a duck
def _(c): tone(c, "sawtooth", 311, 308, 0, 0.55, 0.2, 0.02); tone(c, "sawtooth", 392, 389, 0, 0.55, 0.2, 0.02); tone(c, "square", 233, 231, 0, 0.55, 0.08, 0.02)
@sound("honk_2", 1.7)
def _(c): tone(c, "sawtooth", 147, 145, 0, 1.5, 0.26, 0.09); tone(c, "sawtooth", 220, 218, 0, 1.5, 0.14, 0.09); tone(c, "triangle", 294, 291, 0, 1.4, 0.16, 0.12)
@sound("honk_3", 0.5)
def _(c):
    for t in (0, 0.19): tone(c, "sawtooth", 520, 330, t, 0.13, 0.26, 0.008); tone(c, "square", 1040, 700, t, 0.1, 0.07, 0.008)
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


# ---------- guns, blasts and hits: a crack, a body that also a small speaker can play, and an echo from the hills ----------
def hiss(n, low, high):
    """noise between two frequencies, made in one go"""
    x, f = np.fft.rfft(rng.uniform(-1, 1, n)), np.fft.rfftfreq(n, 1 / RATE)
    return np.fft.irfft(x / np.sqrt((1 + (low / np.maximum(f, 1)) ** 6) * (1 + (f / high) ** 6)), n) * 2.2


def sec(d): return np.arange(int(d * RATE)) / RATE


def puff(c, t0, d, vol, low, high, fall, attack=0.001):
    """a burst of noise that dies away; fall = how fast"""
    t = sec(d)
    c.add(t0, hiss(len(t), low, high) * np.exp(-t * fall) * np.minimum(t / attack, 1) * vol)


def punch(c, t0, d, vol, f0, f1, drop, fall, drive=2.5):
    """a falling tone, driven hard so it has overtones"""
    t = sec(d)
    c.add(t0, np.tanh(np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / drop)) / RATE) * np.exp(-t * fall) * drive) * vol)


def ring(c, t0, parts, vol):
    """struck metal: (frequency, volume, fall)"""
    t = sec(max(5 / d for _, _, d in parts))
    c.add(t0, sum(v * np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, v, d in parts) * vol)


def echo(c, wet, fall, low=200, high=2200, late=0.03):
    """the answer of the land around"""
    n = len(c.a)
    t = sec(n / RATE)[:n]
    h = hiss(n, low, high) * np.exp(-t * fall) * (t > late) * np.minimum(np.maximum(t - late, 0) / 0.05, 1)
    h /= np.sqrt((h ** 2).sum())
    size = 2 * n
    c.a = c.a + np.fft.irfft(np.fft.rfft(c.a, size) * np.fft.rfft(h, size), size)[:n] * wet


@sound("shoot_scout", 0.45)
def _(c): puff(c, 0, 0.1, 0.9, 1800, 9000, 60); punch(c, 0, 0.14, 0.6, 620, 170, 0.018, 26); puff(c, 0, 0.16, 0.6, 400, 3000, 30); ring(c, 0.05, ((2900, 0.5, 40), (4100, 0.3, 55)), 0.12); echo(c, 0.3, 12, 500, 4000)
@sound("shoot_striker", 0.8)
def _(c): puff(c, 0, 0.12, 0.9, 1200, 7500, 48); punch(c, 0, 0.32, 0.85, 380, 82, 0.03, 12); puff(c, 0, 0.34, 0.8, 180, 2200, 15); ring(c, 0.12, ((1250, 0.5, 26), (2130, 0.3, 34)), 0.1); echo(c, 0.42, 7)
@sound("shoot_titan", 1.3)
def _(c): puff(c, 0, 0.16, 0.8, 800, 6000, 38); punch(c, 0, 0.6, 1.0, 300, 54, 0.045, 6.5, 3.4); puff(c, 0, 0.6, 0.95, 90, 1500, 8); ring(c, 0.2, ((720, 0.5, 15), (1180, 0.4, 20), (1930, 0.2, 28)), 0.12); echo(c, 0.55, 4.4, 120, 1800)
@sound("shoot_guardian", 0.7)
def _(c): puff(c, 0, 0.1, 0.7, 900, 5000, 50); punch(c, 0, 0.26, 0.8, 300, 104, 0.04, 14); puff(c, 0.045, 0.12, 0.6, 700, 4200, 44); punch(c, 0.045, 0.24, 0.6, 270, 96, 0.04, 14); ring(c, 0.02, ((540, 0.6, 12), (867, 0.4, 16)), 0.16); echo(c, 0.34, 8)
@sound("shoot_sapper", 0.6)
def _(c): puff(c, 0, 0.07, 0.9, 2200, 8000, 80); punch(c, 0, 0.2, 0.75, 460, 120, 0.02, 18, 4); ring(c, 0, ((980, 0.6, 22), (1570, 0.5, 28), (2650, 0.3, 40)), 0.26); puff(c, 0.09, 0.05, 0.4, 1500, 5000, 90); echo(c, 0.3, 9)
@sound("shoot_longbow", 1.7)
def _(c): puff(c, 0, 0.05, 1.0, 2500, 12000, 110, 0.0004); punch(c, 0, 0.4, 0.8, 520, 72, 0.02, 9, 3); puff(c, 0.004, 0.4, 0.7, 300, 3200, 13); echo(c, 0.8, 3.2, 260, 3400, 0.09); puff(c, 0.34, 0.2, 0.1, 900, 2600, 16, 0.03)
@sound("lob", 1.1)
def _(c): punch(c, 0, 0.5, 1.0, 210, 66, 0.05, 8, 3); puff(c, 0, 0.4, 0.8, 150, 1100, 11); ring(c, 0, ((330, 0.6, 9), (505, 0.4, 12)), 0.22); puff(c, 0.05, 0.6, 0.26, 900, 3600, 5, 0.2); echo(c, 0.4, 5, 120, 1500)
@sound("shoot_turret", 0.3)
def _(c): puff(c, 0, 0.07, 0.8, 1500, 7000, 75); punch(c, 0, 0.1, 0.6, 520, 210, 0.015, 34); echo(c, 0.22, 16, 500, 3500)
@sound("shoot_machine", 0.36)
def _(c): puff(c, 0, 0.09, 0.7, 1000, 5200, 50); tone(c, "sawtooth", 760, 150, 0, 0.1, 0.4, 0.001); punch(c, 0, 0.12, 0.5, 330, 120, 0.02, 24, 5); echo(c, 0.22, 13)
@sound("shoot_cannon", 0.95)
def _(c): puff(c, 0, 0.16, 0.7, 700, 4600, 34); punch(c, 0, 0.46, 0.9, 240, 58, 0.05, 8, 6); tone(c, "sawtooth", 300, 60, 0, 0.3, 0.3, 0.001); puff(c, 0, 0.42, 0.8, 120, 1400, 10); ring(c, 0.02, ((410, 0.5, 10), (690, 0.4, 13)), 0.14); echo(c, 0.42, 5.5, 130, 1700)
@sound("rail", 1.0)
def _(c): tone(c, "sawtooth", 3600, 140, 0, 0.42, 0.34); puff(c, 0, 0.3, 0.9, 2500, 11000, 22, 0.0004); punch(c, 0, 0.35, 0.7, 420, 64, 0.03, 9, 4); ring(c, 0, ((1840, 0.4, 9), (2770, 0.3, 12)), 0.12); echo(c, 0.5, 5, 400, 4500)
@sound("barrage", 0.8)
def _(c):
    for i in range(5): puff(c, i * 0.028, 0.12, 0.6, 900, 6500, 40); punch(c, i * 0.028, 0.2, 0.42, 380 - i * 22, 90, 0.03, 15)
    puff(c, 0, 0.4, 0.5, 160, 1800, 11); echo(c, 0.42, 7)


def blast(size):
    def f(c):
        puff(c, 0, 0.2, 1.0, 900, 9000, 26, 0.0006); punch(c, 0, 0.8 * size, 1.0, 230, 44, 0.06, 4.6 / size, 4)
        puff(c, 0, 1.0 * size, 1.0, 70, 1500, 4.8 / size, 0.003); puff(c, 0.03, 0.9 * size, 0.42, 1200, 5000, 6 / size, 0.02)
        for _ in range(int(9 * size)): puff(c, 0.12 + rng.random() * 0.75 * size, 0.05, 0.1 + rng.random() * 0.2, 1400, 5200, 70)  # stones and pieces coming down
        echo(c, 0.5, 3.6 / size, 90, 1600)
    return f
sound("explosion", 1.7)(blast(1.0))
sound("explosion_big", 2.8)(blast(1.7))
@sound("hit", 0.5)
def _(c): puff(c, 0, 0.09, 0.9, 1200, 7500, 48, 0.0005); punch(c, 0, 0.16, 0.6, 420, 130, 0.02, 20, 3); ring(c, 0, ((731, 0.5, 15), (1187, 0.5, 19), (1973, 0.34, 26), (3110, 0.2, 36)), 0.42); echo(c, 0.16, 12)
@sound("hit_me", 0.7)
def _(c): punch(c, 0, 0.3, 1.0, 230, 70, 0.03, 11, 4); puff(c, 0, 0.16, 0.8, 300, 2600, 26, 0.0005); ring(c, 0, ((262, 0.6, 8), (418, 0.5, 10), (655, 0.4, 14), (1040, 0.2, 20)), 0.5)
@sound("wall", 0.45)
def _(c):
    puff(c, 0, 0.12, 0.8, 350, 2800, 34, 0.0005); punch(c, 0, 0.12, 0.5, 260, 90, 0.02, 24)
    for _ in range(7): puff(c, 0.05 + rng.random() * 0.26, 0.03, 0.08 + rng.random() * 0.14, 1600, 5000, 110)
@sound("ricochet", 0.6)
def _(c): ring(c, 0, ((1460, 0.4, 24), (2310, 0.4, 30)), 0.36); puff(c, 0, 0.04, 0.6, 2500, 9000, 110, 0.0004); tone(c, "sine", 3300, 900, 0.015, 0.42, 0.26, 0.004); tone(c, "sine", 3350, 930, 0.015, 0.42, 0.16, 0.004)
@sound("shut", 0.8)  # a shell on closed armor
def _(c): ring(c, 0, ((196, 0.7, 6), (311, 0.6, 7), (523, 0.4, 10), (841, 0.26, 14)), 0.55); puff(c, 0, 0.05, 0.5, 900, 4000, 80, 0.0005); tone(c, "sine", 1240, 1210, 0, 0.3, 0.07)
@sound("hitmark", 0.09)
def _(c): ring(c, 0, ((2350, 0.7, 70), (3520, 0.4, 90)), 0.34); puff(c, 0, 0.012, 0.2, 3500, 9000, 260, 0.0004)
@sound("crit", 0.4)
def _(c): ring(c, 0, ((1568, 0.6, 16), (2349, 0.5, 18), (3136, 0.3, 24)), 0.42); puff(c, 0, 0.1, 0.7, 2200, 9000, 44, 0.0004); punch(c, 0, 0.16, 0.6, 520, 130, 0.02, 20, 3)
@sound("kill", 0.7)
def _(c): ring(c, 0, ((880, 0.6, 12), (1760, 0.25, 16)), 0.42); ring(c, 0.075, ((1319, 0.7, 8), (2637, 0.25, 12)), 0.48); puff(c, 0, 0.05, 0.4, 900, 5000, 70)
@sound("ready", 0.22)  # an ability can be used again
def _(c): ring(c, 0, ((1175, 0.6, 26), (2350, 0.2, 40)), 0.2); ring(c, 0.05, ((1568, 0.6, 22),), 0.2)

# ---------- water, falling pieces, the abilities and bosses of long runs ----------
@sound("splash", 1.0)
def _(c):
    puff(c, 0, 0.5, 0.9, 500, 4200, 9, 0.004); punch(c, 0, 0.16, 0.5, 260, 90, 0.03, 18, 2); puff(c, 0.12, 0.7, 0.42, 1800, 7000, 6, 0.09)
    for _ in range(12): f = 500 + rng.random() * 1100; tone(c, "sine", f, f * 1.7, 0.2 + rng.random() * 0.6, 0.045, 0.1, 0.005)
@sound("rubble", 1.1)
def _(c):
    for i in range(22): t = rng.random() ** 1.5 * 0.9; puff(c, t, 0.05, (0.12 + rng.random() * 0.3) * (1 - t * 0.6), 700, 4000, 80); punch(c, t, 0.05, 0.12, 300 + rng.random() * 260, 150, 0.01, 60)
@sound("well", 2.2)
def _(c): tone(c, "sine", 220, 44, 0, 2.1, 0.7, 0.3); tone(c, "triangle", 440, 88, 0, 1.9, 0.3, 0.3); puff(c, 0, 2.0, 0.42, 200, 1500, 1.4, 0.5); tone(c, "sine", 1300, 160, 0, 1.2, 0.12, 0.1)
@sound("slow", 1.7)  # time brake
def _(c):
    tone(c, "sawtooth", 660, 82, 0, 1.4, 0.16, 0.02); tone(c, "sine", 1320, 165, 0, 1.5, 0.26, 0.02)
    t = 0.0
    for i in range(7): puff(c, t, 0.03, 0.6, 1800, 5200, 120, 0.0005); ring(c, t, ((1900, 0.5, 60),), 0.24); t += 0.07 + i * 0.05
@sound("ironclad", 1.0)
def _(c):
    for t in (0, 0.13, 0.24): puff(c, t, 0.06, 0.6, 700, 4200, 60, 0.0005); ring(c, t, ((330 + t * 500, 0.6, 9), (547 + t * 700, 0.5, 11), (903, 0.3, 16)), 0.36)
    tone(c, "sine", 110, 165, 0.2, 0.7, 0.3, 0.05)
@sound("salvo", 0.7)
def _(c): puff(c, 0, 0.6, 0.7, 500, 3800, 6, 0.03); tone(c, "sawtooth", 160, 420, 0, 0.5, 0.12, 0.04); punch(c, 0, 0.1, 0.4, 300, 120, 0.02, 26)
@sound("open", 1.6)  # the armor of a boss breaks
def _(c):
    puff(c, 0, 0.3, 1.0, 1800, 10000, 16, 0.0005); punch(c, 0, 0.6, 0.9, 260, 52, 0.05, 6, 4)
    for _ in range(16): f = 1500 + rng.random() * 3600; ring(c, rng.random() ** 2 * 0.8, ((f, 0.6, 16), (f * 1.51, 0.3, 22)), 0.13)
    echo(c, 0.4, 4, 300, 4000)
@sound("mirage", 1.1)
def _(c):
    for i in range(3): tone(c, "sine", 900 + i * 180, 2100 - i * 420, i * 0.12, 0.6, 0.2, 0.1); tone(c, "triangle", 450 + i * 90, 1050 - i * 210, i * 0.12, 0.6, 0.12, 0.1)
@sound("gaze", 1.0)  # a beam strikes a mirror
def _(c): ring(c, 0, ((1318, 0.6, 5), (1976, 0.5, 6), (2637, 0.4, 7), (3951, 0.2, 10)), 0.3); puff(c, 0, 0.5, 0.6, 2500, 11000, 10, 0.001); punch(c, 0, 0.3, 0.6, 320, 80, 0.03, 10, 3)


# ---------- engines: one set for each weight. The game blends the calm loop into the hard one and turns the pitch with the speed ----------
def engine(name, fire, body, whine, rattle):
    """fire = explosions per second, body = where the exhaust booms"""
    seconds = 2.0
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    for hard in (0, 1):
        c = Clip(seconds, loop=True)
        r = np.random.default_rng(int(fire * 7))
        base = round(fire * seconds / 4) * 4 / seconds
        x = np.zeros(n)
        for k in range(1, int(4200 / base * 4)):  # overtones of a whole turn of four cylinders, so it is a little uneven
            f = k * base / 4
            shape = sum(a * np.exp(-((f - m) / w) ** 2) for m, w, a in ((body, body * 0.5, 1.0), (body * 2.6, body * 0.8, 0.7), (body * 6, body * 2, 0.22 + 0.4 * hard), (body * 13, body * 5, 0.05 + 0.16 * hard)))
            x += shape * (1.0 if k % 4 == 0 else 0.34) * np.sin(2 * np.pi * f * t + r.random() * 0.9)
        x /= np.sqrt((x ** 2).mean())
        beat = (0.5 + 0.5 * np.cos(2 * np.pi * base * t)) ** 3
        air = np.tile(hiss(n, 300, 3500 + 2500 * hard), 1)
        x = np.tanh(x * (0.7 + 0.6 * hard)) + air * beat * (0.25 + 0.35 * hard)
        if whine: x += (0.05 + 0.09 * hard) * np.sin(2 * np.pi * round(whine * seconds) / seconds * t + 0.7 * np.sin(2 * np.pi * 2 * t))
        c.a = x / np.sqrt((x ** 2).mean()) * 0.2
        if hard and rattle:  # links of the treads
            for i in range(rattle * int(seconds)):
                puff(c, i / rattle, 0.03, 0.16 + 0.1 * (i % 3 == 0), 1500, 5200, 110, 0.0006)
        save("engine_" + name + ("_run" if hard else ""), c)


engine("light", 58, 150, 940, 26)
engine("medium", 40, 112, 620, 20)
engine("heavy", 26, 84, 380, 14)
engine("machine", 72, 210, 1330, 0)


# ---------- the places: long loops in stereo ----------
class Wide:
    """a loop with a left and a right side"""
    def __init__(self, seconds):
        self.n = int(seconds * RATE)
        self.seconds = seconds
        self.s = [Clip(seconds, loop=True), Clip(seconds, loop=True)]

    def air(self, low, high, vol, waves=1, depth=0.4):
        t = np.arange(self.n) / self.n
        for i, c in enumerate(self.s):
            swell = 1 + depth * np.sin(2 * np.pi * (waves * t + i * 0.17)) * np.sin(2 * np.pi * (t * (waves + 1) + 0.3 + i * 0.1))
            c.a += hiss(self.n, low, high) * swell * vol

    def at(self, t, pan, x):
        self.s[0].add(t, x * np.sqrt(1 - pan))
        self.s[1].add(t, x * np.sqrt(pan))

    def save(self, name, loud):
        a = np.stack([c.a for c in self.s])
        a *= loud / np.sqrt((a ** 2).mean())
        a = np.tanh(a)
        with wave.open(OUT + name + ".wav", "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
            w.writeframes((a.T * 32767).astype("<i2").tobytes())


def chirp(f0, f1, d, vol, trill=0.0):
    t = sec(d)
    f = np.linspace(f0, f1, len(t)) * (1 + trill * np.sin(2 * np.pi * 28 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.sin(np.linspace(0, np.pi, len(t))) ** 1.5 * vol


w = Wide(8); w.air(120, 420, 0.5, 1, 0.7); w.air(500, 1400, 0.16, 2, 0.9); w.air(3000, 7500, 0.05, 2, 0.9)
w.save("amb_desert", 0.09)
w = Wide(8); w.air(160, 520, 0.45, 1, 0.8); w.air(900, 1300, 0.2, 2, 1.0); w.air(1900, 2300, 0.07, 3, 1.0)
w.save("amb_snow", 0.09)
w = Wide(10); w.air(200, 900, 0.16, 1, 0.5)
for i in range(9):  # birds
    f, p, t0 = 1900 + rng.random() * 2300, rng.random(), rng.random() * 9
    for k in range(int(2 + rng.integers(4))): w.at(t0 + k * 0.13, p, chirp(f, f * (1.25 if k % 2 else 0.82), 0.08, 0.32))
for k in range(150): w.at(k / 15.0, 0.2, chirp(5200, 5100, 0.03, 0.05)); w.at(k / 15.0 + 0.02, 0.85, chirp(4600, 4550, 0.03, 0.045))
w.save("amb_steppe", 0.06)
w = Wide(10); w.air(300, 1500, 0.1, 1, 0.4)
for k in range(230): w.at(k / 23.0, 0.15, chirp(4350, 4300, 0.026, 0.12)); w.at(k / 23.0 + 0.017, 0.8, chirp(5150, 5080, 0.024, 0.1))
for i in range(7):
    f, p, t0 = 900 + rng.random() * 1500, rng.random(), rng.random() * 9
    for k in range(3): w.at(t0 + k * 0.21, p, chirp(f, f * 1.5, 0.14, 0.3, 0.04))
w.save("amb_jungle", 0.06)
w = Wide(10); w.air(120, 500, 0.24, 1, 0.6)
for k in range(180):  # crickets in groups
    if (k // 6) % 3: w.at(k / 18.0, 0.25, chirp(4150, 4120, 0.03, 0.2))
    if (k // 9) % 2: w.at(k / 18.0 + 0.025, 0.78, chirp(3720, 3700, 0.032, 0.16))
for t0, p in ((2.2, 0.3), (7.1, 0.75)):  # an owl, far off
    for k, d in ((0, 0.2), (0.42, 0.16), (0.62, 0.42)): w.at(t0 + k, p, chirp(420, 395, d, 0.42))
w.save("amb_valley", 0.06)
w = Wide(8); w.air(70, 260, 0.5, 1, 0.3); w.air(700, 1500, 0.07, 3, 0.6)
t = np.arange(w.n) / RATE
for i, c in enumerate(w.s): c.a += 0.16 * np.sin(2 * np.pi * 100 * t + i) + 0.08 * np.sin(2 * np.pi * 150 * t) + 0.05 * np.sin(2 * np.pi * 300 * t + i)
for i in range(6):
    c = Clip(1.4); ring(c, 0, ((380 + rng.random() * 300, 0.6, 5), (900 + rng.random() * 400, 0.4, 8)), 0.3); puff(c, 0, 0.06, 0.2, 800, 3000, 60); w.at(rng.random() * 8, rng.random(), c.a)
w.save("amb_foundry", 0.08)
w = Wide(6); w.air(900, 7000, 0.32, 1, 0.12); w.air(250, 900, 0.12, 2, 0.2)
for i in range(420): w.at(rng.random() * 6, rng.random(), chirp(1400 + rng.random() * 3800, 900 + rng.random() * 1500, 0.012, 0.16 + rng.random() * 0.4))
w.save("rain", 0.12)
bed("beam", 1.5, [("bandpass", 900, 1300, 3, 0.5, 3), ("highpass", 4200, 5200, 1, 0.1, 2), ("lowpass", 240, 300, 2, 0.5, 2)])
bed("hum", 2.0, [("bandpass", 180, 210, 9, 1.3, 2), ("bandpass", 540, 620, 12, 0.5, 4)])

print("made", len([f for f in os.listdir(OUT) if f.endswith(".wav")]), "sounds")

# ---------- things on the maps that can be used (step 5) ----------
@sound("glass", 0.9)
def _(c):
    puff(c, 0, 0.05, 0.9, 3000, 12000, 90, 0.0004)
    for i in range(16): ring(c, 0.01 + rng.random() ** 2 * 0.5, ((2600 + rng.random() * 4200, 0.6, 26), (5200 + rng.random() * 3800, 0.3, 40)), 0.2 * (1 - i / 22))


@sound("gong", 4.5)
def _(c):
    ring(c, 0, ((98, 0.8, 0.9), (147, 0.5, 1.1), (211, 0.6, 1.2), (287, 0.4, 1.6), (402, 0.35, 2.1), (563, 0.3, 3), (811, 0.2, 4.5)), 0.6)
    puff(c, 0, 0.12, 0.5, 300, 2600, 30, 0.002); puff(c, 0.1, 2.2, 0.18, 900, 3800, 1.8, 0.4)


w = Wide(10); w.air(90, 380, 0.4, 2, 0.9); w.air(500, 2200, 0.16, 3, 1.0)  # small waves against the pier
for t0, p in ((1.4, 0.7), (6.3, 0.25), (6.9, 0.3)): w.at(t0, p, chirp(1250, 830, 0.34, 0.12, 0.03))  # gulls
c = Clip(3.2); tone(c, "triangle", 116, 113, 0, 3.0, 0.5, 0.5); w.at(3.6, 0.6, c.a)  # a fog horn, far off
w.save("amb_harbour", 0.075)
w = Wide(10); w.air(250, 1100, 0.12, 1, 0.5)
for k in range(300): w.at(rng.random() * 10, 0.3 + rng.random() * 0.4, chirp(700 + rng.random() * 1500, 1100 + rng.random() * 1800, 0.05, 0.1))  # the fountain
for i in range(8):
    f, p, t0 = 2300 + rng.random() * 1800, rng.random(), rng.random() * 9
    for k in range(int(3 + rng.integers(4))): w.at(t0 + k * 0.1, p, chirp(f * (1 + 0.06 * k), f * 1.2, 0.07, 0.26))
w.save("amb_garden", 0.06)
