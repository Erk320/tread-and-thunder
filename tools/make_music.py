"""Composes and plays all music of the game: every note is written below and every instrument is calculated here. Nothing is recorded or downloaded.
The battle songs come in layers of the same length; the game plays them together and fades the louder ones in when the fight gets hot.
Run from the project folder:  python tools/make_music.py [song ...]     (needs numpy, and ffmpeg to pack the result)"""
import os
import subprocess
import sys
from functools import lru_cache
import numpy as np

RATE = 44100
OUT = "game/sound/music/"
os.makedirs(OUT, exist_ok=True)
TAU = 2 * np.pi
NAMES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def pitch(name):
    """'Bb3' -> 58"""
    n = NAMES[name[0]] + name.count("#") - name[1:].count("b")
    return n + 12 * (int(name[-1]) + 1)


def hz(m): return 440.0 * 2 ** ((m - 69) / 12)


# ---------- instruments: each gives one stereo note (2, n) at volume 1 ----------
def ramp(n, attack, release):
    e = np.ones(n)
    a, r = min(n, int(attack * RATE)), min(n, int(release * RATE))
    if a: e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r: e[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e


def partials(f, n, amps, vibrato=0.0, seed=0):
    """a sum of overtones; amps is a list of (number, volume or curve)"""
    t = np.arange(n) / RATE
    wob = vibrato * np.sin(TAU * 5.3 * t + seed) * np.clip(t * 2 - 0.4, 0, 1)
    ph = TAU * f * (t + np.cumsum(wob) / RATE)
    out = np.zeros(n)
    for k, a in amps:
        if k * f < 13000: out += a * np.sin(k * ph + (k * 1.7 + seed) % TAU)
    return out


def cut(k, f, corner, slope=2.0):
    """how much of overtone k gets through a filter at corner (which may be a curve)"""
    return 1 / (1 + (k * f / corner) ** (2 * slope)) ** 0.5


def stereo(f, n, cents, amps_of, vibrato=0.0):
    """several slightly different players, spread from left to right"""
    out = np.zeros((2, n))
    for i, c in enumerate(cents):
        x = partials(f * 2 ** (c / 1200), n, amps_of(f), vibrato, i * 1.3)
        p = 0.5 if len(cents) == 1 else 0.2 + 0.6 * i / (len(cents) - 1)
        out[0] += x * np.sqrt(1 - p)
        out[1] += x * np.sqrt(p)
    return out / len(cents) ** 0.5


@lru_cache(maxsize=None)
def note(kind, m, dur):
    f, n = hz(m), int(dur * RATE)
    t = np.arange(n) / RATE
    K = range(1, max(2, min(46, int(12000 / f))))
    if kind == "brass":
        open_ = 260 + 1900 * np.minimum(t / 0.09, 1) * np.exp(-t * 0.9) + 500 * np.exp(-t * 6)
        x = stereo(f, n, (-7, 5, 1), lambda f: [(k, cut(k, f, open_) / k) for k in K], 0.004) * ramp(n, 0.045, 0.16)
        return np.tanh(x * 1.4) * 0.8
    if kind == "horn":
        open_ = 240 + 800 * np.minimum(t / 0.16, 1)
        return stereo(f, n, (-4, 4), lambda f: [(k, cut(k, f, open_, 2.4) / k) for k in K], 0.005) * ramp(n, 0.09, 0.3) * 1.3
    if kind == "strings":
        return stereo(f, n, (-11, -4, 4, 11), lambda f: [(k, cut(k, f, 1500, 1.3) / k) for k in K], 0.004) * ramp(n, min(0.7, dur * 0.3), min(0.9, dur * 0.35)) * 0.7
    if kind == "spic":  # short, bowed
        return stereo(f, n, (-8, 0, 8), lambda f: [(k, cut(k, f, 700 + 2600 * np.exp(-t * 14)) / k) for k in K]) * ramp(n, 0.008, 0.05) * np.exp(-t * 7)
    if kind == "bass":
        x = partials(f, n, [(k, cut(k, f, 420 + 2400 * np.exp(-t * 10), 1.6) / k ** 0.8) for k in K])  # a growl that also a small speaker can play
        x = np.tanh(x * 2.2) * ramp(n, 0.004, 0.04)
        return np.stack([x, x]) * 0.75
    if kind == "grit":  # a low, distorted riff
        x = sum(partials(f * r, n, [(k, cut(k, f, 1300, 1.5) / k) for k in K], seed=i) for i, r in enumerate((1, 1.0035, 1.498)))
        x = np.tanh(x * 3.2) * ramp(n, 0.003, 0.03) * np.exp(-t * 1.6)
        y = np.roll(x, 340)
        return np.stack([x, y]) * 0.5
    if kind == "pluck":
        return stereo(f, n, (-3, 3), lambda f: [(k, np.exp(-t * (2.2 + 1.5 * k)) * abs(np.sin(k * 0.62)) / k ** 0.8) for k in range(1, 18)]) * ramp(n, 0.002, 0.05) * 1.2
    if kind == "bell":
        return stereo(f, n, (-2, 2), lambda f: [(k, v * np.exp(-t * d)) for k, v, d in ((1, 0.6, 1.2), (2.01, 0.5, 1.9), (2.98, 0.26, 2.8), (4.2, 0.2, 4), (5.43, 0.12, 6), (8.2, 0.05, 9))]) * ramp(n, 0.002, 0.2)
    if kind == "choir":  # overtones shaped like an open vowel
        shape = lambda h: np.exp(-((h - 620) / 210) ** 2) + 0.55 * np.exp(-((h - 1080) / 190) ** 2) + 0.16 * np.exp(-((h - 2650) / 420) ** 2) + 0.1 * np.exp(-(h / 420) ** 2)
        return stereo(f, n, (-13, -5, 4, 12), lambda f: [(k, shape(k * f) / k ** 0.3) for k in K], 0.007) * ramp(n, min(0.28, dur * 0.3), min(0.6, dur * 0.35)) * 0.75
    raise KeyError(kind)


rng = np.random.default_rng(5)


def coloured(n, low, high, seed=None):
    """noise between two frequencies"""
    x = np.fft.rfft((np.random.default_rng(seed) if seed is not None else rng).uniform(-1, 1, n))
    f = np.fft.rfftfreq(n, 1 / RATE)
    return np.fft.irfft(x * (1 / (1 + (low / np.maximum(f, 1)) ** 6)) ** 0.5 * (1 / (1 + (f / high) ** 6)) ** 0.5, n)


def thump(n, f0, f1, fall, decay):
    t = np.arange(n) / RATE
    return np.sin(TAU * np.cumsum(f1 + (f0 - f1) * np.exp(-t / fall)) / RATE) * np.exp(-t * decay)


@lru_cache(maxsize=None)
def drum(kind, take):
    s = take * 17 + 3
    def t(n): return np.arange(n) / RATE
    if kind == "kick":
        n = int(0.42 * RATE)
        x = np.tanh(thump(n, 260, 52, 0.03, 9) * 2.6) * 0.8 + coloured(n, 1500, 7000, s) * np.exp(-t(n) * 120) * 1.0
    elif kind == "taiko":
        n = int(1.1 * RATE)
        x = np.tanh(thump(n, 210 + take * 12, 88 + take * 4, 0.05, 6) * 2.4) * 0.8 + coloured(n, 250, 2400, s) * np.exp(-t(n) * 22) * 2.2 + coloured(n, 120, 600, s + 1) * np.exp(-t(n) * 8) * 0.7
    elif kind == "tom":
        n = int(0.6 * RATE)
        x = np.tanh(thump(n, 330 - take * 36, 165 - take * 18, 0.04, 9) * 2) * 0.9 + coloured(n, 500, 4500, s) * np.exp(-t(n) * 34) * 1.3
    elif kind == "snare":
        n = int(0.32 * RATE)
        x = coloured(n, 900, 8500, s) * (np.exp(-t(n) * 17) * 0.9 + np.exp(-t(n) * 90)) * 1.3 + thump(n, 330, 185, 0.012, 24) * 0.8
    elif kind == "march":  # a dry field drum
        n = int(0.2 * RATE)
        x = coloured(n, 1400, 9000, s) * np.exp(-t(n) * 32) * 1.2 + thump(n, 420, 260, 0.01, 40) * 0.6
    elif kind == "hat":
        n = int(0.07 * RATE)
        x = coloured(n, 7000, 15000, s) * np.exp(-t(n) * 75) * 1.2
    elif kind == "open":
        n = int(0.35 * RATE)
        x = coloured(n, 6000, 14000, s) * np.exp(-t(n) * 11)
    elif kind == "shake":
        n = int(0.12 * RATE)
        x = coloured(n, 4500, 11000, s) * np.sin(np.linspace(0, np.pi, n)) ** 2 * 0.8
    elif kind == "crash":
        n = int(2.6 * RATE)
        x = coloured(n, 2500, 14000, s) * np.exp(-t(n) * 1.9) + coloured(n, 700, 5000, s + 1) * np.exp(-t(n) * 4) * 0.5
    elif kind == "anvil":  # struck steel
        n = int(0.9 * RATE)
        x = sum(v * np.sin(TAU * f * t(n)) * np.exp(-t(n) * d) for f, v, d in ((613, 0.5, 7), (1127, 0.5, 9), (1789, 0.4, 12), (2711, 0.3, 17), (4103, 0.2, 26))) + coloured(n, 2000, 9000, s) * np.exp(-t(n) * 90)
    elif kind == "swell":  # rises into the next part
        n = int(2.0 * RATE)
        x = coloured(n, 1800, 11000, s) * np.linspace(0, 1, n) ** 3
    return x / np.abs(x).max()


PLACE = {"hat": 0.32, "open": 0.36, "shake": 0.7, "anvil": 0.66, "march": 0.42, "crash": 0.6, "tom": 0.5}


class Layer:
    def __init__(self, song, name, wet=0.2):
        self.song, self.name, self.wet = song, name, wet
        self.a = np.zeros((2, song.n))

    def put(self, x, beat, vol, pan=0.5):
        i = int(round(beat * self.song.beat * RATE))
        at = (i + np.arange(x.shape[-1])) % self.song.n  # what rings on at the end continues at the start
        if x.ndim == 1: x = np.stack([x * np.sqrt(1 - pan) * 1.414, x * np.sqrt(pan) * 1.414])
        self.a[0][at] += x[0] * vol
        self.a[1][at] += x[1] * vol

    def play(self, kind, what, beat, beats, vol):
        for w in what.split() if isinstance(what, str) else what:
            self.put(note(kind, pitch(w) if isinstance(w, str) else w, round(beats * self.song.beat, 4)), beat, vol)

    def line(self, kind, text, bar, vol, hold=0.96):
        """'D4:1.5 E4:.5 -:2': notes with their length in beats"""
        b = bar * 4.0
        for w in text.split():
            if w == "|": continue
            what, d = w.split(":")
            if what != "-": self.play(kind, what.replace("+", " "), b, float(d) * hold, vol)
            b += float(d)

    def hits(self, kind, pattern, bar, vol, step=0.25):
        """'x..o': x loud, o soft, one letter for every sixteenth"""
        for i, c in enumerate(pattern.replace(" ", "")):
            if c != ".": self.put(drum(kind, (bar * 7 + i) % 3), bar * 4 + i * step, vol * {"x": 1.0, "o": 0.5, "-": 0.26}[c], PLACE.get(kind, 0.5))


class Song:
    def __init__(self, name, bpm, bars, end=0.0):
        self.name, self.beat, self.bars = name, 60 / bpm, bars
        self.n = int(round(bars * 4 * self.beat * RATE)) + int(end * RATE)
        self.end = end
        self.layers = []

    def layer(self, name, wet=0.2):
        self.layers.append(Layer(self, name, wet))
        return self.layers[-1]

    def save(self, loud=0.13):
        # one hall for everybody
        n = int(2.4 * RATE)
        t = np.arange(n) / RATE
        hall = np.stack([coloured(n, 160, 5200, 90 + c) * np.exp(-t * 3.1) * np.minimum(t / 0.012, 1) for c in range(2)])
        hall /= np.sqrt((hall ** 2).sum(1, keepdims=True))
        H = np.fft.rfft(hall, self.n)
        for l in self.layers: l.a = l.a + np.fft.irfft(np.fft.rfft(l.a) * H, self.n) * l.wet
        # tone: less of what only a big speaker can play, more of what makes a small one clear
        f = np.fft.rfftfreq(self.n, 1 / RATE)
        eq = np.interp(np.log2(np.maximum(f, 1)), np.log2([20, 40, 70, 120, 260, 700, 1600, 4000, 9000, 20000]), [0.05, 0.25, 0.42, 0.6, 0.85, 1.1, 1.7, 2.3, 2.1, 1.0])
        for l in self.layers: l.a = np.fft.irfft(np.fft.rfft(l.a) * eq, self.n)
        mix = sum(l.a for l in self.layers)
        gain = loud / np.sqrt((mix ** 2).mean())
        peaks = np.abs(mix * gain).max()
        # peaks are rounded off in every layer alike, so all layers together never overload
        safe = np.minimum(1, 0.92 / np.maximum(np.max(np.abs(mix * gain), 0), 1e-9))
        k = 441
        slow = np.convolve(np.r_[safe[-k:], safe, safe[:k]], np.hanning(2 * k + 1) / np.hanning(2 * k + 1).sum(), "same")[k:-k]
        safe = np.minimum(slow, safe)
        for l in self.layers:
            a = l.a * gain * safe
            if self.end: a[:, -int(0.4 * RATE):] *= np.linspace(1, 0, int(0.4 * RATE))
            raw = (np.clip(a, -1, 1) * 32767).astype("<i2").T.tobytes()
            file = OUT + self.name + ("_" + l.name if l.name else "") + ".ogg"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", "3", file], input=raw, check=True)
        print("%-10s %5.1f s, layers %s, highest peak before rounding %.2f, %d KB" % (self.name, self.n / RATE, [l.name or "all" for l in self.layers], peaks, sum(os.path.getsize(OUT + self.name + ("_" + l.name if l.name else "") + ".ogg") for l in self.layers) // 1024))


TRIAD = {"Dm": "D F A", "Bb": "Bb D F", "C": "C E G", "A": "A C# E", "Gm": "G Bb D", "F": "F A C", "Eb": "Eb G Bb", "Cm": "C Eb G", "Ab": "Ab C Eb", "Fm": "F Ab C", "G": "G B D", "Em": "E G B", "Am": "A C E", "B": "B D# F#", "D": "D F# A", "F5": "F A C"}


def tones(chord, low):
    """the three notes of a chord, each as low as possible but not under 'low'"""
    out = []
    for w in TRIAD[chord].split():
        m = pitch(w + "2")
        while m < low: m += 12
        while m >= low + 12: m -= 12
        out.append(m)
    return sorted(out)


def root(chord, low): return min(tones(chord, low), key=lambda m: (m - pitch(TRIAD[chord].split()[0] + "2")) % 12)


# ---------- the menu: a slow march, far away ----------
def menu():
    s = Song("menu", 82, 16)
    a = s.layer("", 0.42)
    chords = "Dm Dm Bb C Dm Bb Gm A Dm F Bb C Gm Bb A A".split()
    for i, c in enumerate(chords):
        for m in tones(c, 53): a.play("strings", [m], i * 4, 4.4, 0.05)
        a.play("bass", [root(c, 33)], i * 4, 2.6, 0.13)
        a.play("bass", [root(c, 33) + 7 if i % 2 else root(c, 33)], i * 4 + 3, 0.9, 0.08)
        up = tones(c, 62) + [tones(c, 62)[0] + 12]
        for k, j in enumerate((0, 1, 2, 3, 2, 1, 2, 1)): a.play("pluck", [up[j]], i * 4 + k * 0.5, 1.6, 0.075 if k % 4 == 0 else 0.05)
        a.hits("taiko", "x.......o.o....." if i % 2 == 0 else "x.....o.o...o...", i, 0.2)
        a.hits("march", "....-...o.--o-o-" if i % 4 != 3 else "....-...o.-oo-oo", i, 0.05)
    a.line("horn", "D4:1.5 E4:.5 F4:2 | A4:1.5 G4:.5 F4:1 E4:1 | F4:1.5 G4:.5 D4:2 | E4:3 -:1", 0, 0.15)
    a.line("horn", "D4:1.5 E4:.5 F4:2 | D5:2 A4:2 | Bb4:1.5 A4:.5 G4:1 F4:1 | E4:3.5 -:.5", 4, 0.15)
    a.line("horn", "D5:2 A4:2 | C5:2 A4:1 F4:1 | D5:1.5 C5:.5 Bb4:2 | G4:2 C5:2", 8, 0.15)
    a.line("horn", "Bb4:2 D5:2 | D5:1.5 C5:.5 Bb4:2 | A4:4 | -:4", 12, 0.15)
    a.line("strings", "D4:4 | F4:4 | F4:4 | E4:4 | G4:4 | F4:4 | E4:4 | C#4:4", 8, 0.04)
    s.save(0.1)


# ---------- battle: free-for-all, teams, Frontline ----------
def battle():
    s = Song("battle", 116, 32)
    calm, drive, heat = s.layer("calm", 0.34), s.layer("drive", 0.14), s.layer("heat", 0.26)
    A, B = "Dm Dm Bb C Dm Dm Bb A", "Gm Dm Bb F Gm Dm Eb A"
    chords = (A + " " + B + " " + A + " Bb C Dm Dm Bb C A A").split()
    for i, c in enumerate(chords):
        part, low, three = i // 8, root(c, 33), tones(c, 57)
        for m in tones(c, 50): calm.play("strings", [m], i * 4, 4.3, 0.05)
        for k in (0, 1.5, 3): calm.play("bass", [low], i * 4 + k, 0.9, 0.12)
        for k, j in enumerate((0, 2, 1, 2, 0, 2, 1, 2)): calm.play("pluck", [three[j] + (12 if part % 2 else 0)], i * 4 + k * 0.5, 0.9, 0.055)
        calm.hits("shake", "o.-.o.-.o.-.o.--", i, 0.045)
        # drums and a galloping bass
        broken = part == 3
        drive.hits("kick", "x.......x......." if broken else ("x.....x.x......." if i % 2 == 0 else "x.....x.x..x...."), i, 0.42)
        drive.hits("snare", "........x......." if broken else ("....x.......x..." if i % 4 != 3 else "....x.......x.ox"), i, 0.24)
        drive.hits("hat", "x-o-x-o-x-o-x-o-", i, 0.06)
        drive.hits("tom", "............xoxo" if i % 8 == 7 else "................", i, 0.3)
        if i % 8 == 0: drive.put(drum("crash", 0), i * 4, 0.14, 0.6)
        if i % 8 == 7: drive.put(drum("swell", 0), i * 4 + 4 - 2 / s.beat, 0.1)
        for k in range(16):
            if (k % 4 != 1) and not (broken and k % 8 > 2): drive.play("bass", [low + (12 if k in (6, 14) else 0)], i * 4 + k * 0.25, 0.23, 0.17 if k % 4 == 0 else 0.12)
        # bowed sixteenths and the tune
        for k in range(16):
            j = (0, 1, 2, 1)[k % 4] if part % 2 == 0 else (2, 1, 0, 1)[k % 4]
            heat.play("spic", [three[j] + 12 * (k % 8 == 7)], i * 4 + k * 0.25, 0.25, 0.13 if k % 4 == 0 else 0.085)
        heat.hits("taiko", "x..o..o.x..o..o." if i % 2 == 0 else "x..o..o.x.oxo.xx", i, 0.24)
        if i % 4 == 0: heat.hits("anvil", "x...............", i, 0.09)
    TUNE = "D4:1.5 E4:.5 F4:2 | A4:1.5 G4:.5 F4:1 E4:1 | F4:1.5 G4:.5 D4:2 | E4:1.5 F4:.5 G4:1 E4:1 | D4:1.5 E4:.5 F4:2 | A4:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 F4:1 D4:1 | E4:2 C#4:2"
    HIGH = "D5:2 Bb4:1 C5:1 | A4:3 F4:1 | D5:2 F5:1 D5:1 | C5:3 A4:1 | Bb4:2 D5:1 C5:1 | A4:2 D5:2 | G4:2 Bb4:1 Eb5:1 | C#5:2 E5:2"
    LAST = "F4:4 | G4:2 E4:2 | F4:1.5 E4:.5 D4:2 | A4:4 | D5:2 F4:2 | G4:2 C5:2 | C#5:4 | E5:2 A4:2"
    for bar, text in ((0, TUNE), (8, HIGH), (16, TUNE), (24, LAST)):
        heat.line("brass", text, bar, 0.17)
        if bar in (16, 24): heat.line("horn", text, bar, 0.09)
        calm.line("horn", text, bar, 0.035 if bar != 8 else 0.05)
    s.save(0.135)


# ---------- Survival: the valley at dusk ----------
def valley():
    s = Song("valley", 98, 24)
    calm, drive, heat = s.layer("calm", 0.5), s.layer("drive", 0.22), s.layer("heat", 0.34)
    chords = "Cm Cm Ab Ab Fm Fm Cm G Ab Bb Cm Cm Fm Ab G G Cm Cm Ab Ab Fm Ab G G".split()
    for i, c in enumerate(chords):
        part, low, three = i // 8, root(c, 31), tones(c, 55)
        for m in tones(c, 48): calm.play("strings", [m], i * 4, 4.6, 0.055)
        calm.play("bass", [low], i * 4, 3.6, 0.1)
        if i % 2 == 0: calm.hits("taiko", "o.....-.........", i, 0.12)
        if i % 4 == 3: calm.hits("anvil", "........-.......", i, 0.07)
        drive.hits("taiko", ("x..x..x.o..x..o." if i % 2 == 0 else "x..x..x.x.o.xoxo"), i, 0.36)
        drive.hits("kick", "x.......x.......", i, 0.3)
        drive.hits("tom", "..o..o....o..o.o", i, 0.16)
        drive.hits("shake", "x-o-x-o-x-o-x-oo", i, 0.05)
        drive.hits("snare", "............x..." if i % 4 != 3 else "........x...x.xx", i, 0.14)
        for k in (0, 3, 6, 8, 11, 14): drive.play("bass", [low + (12 if k == 14 else 7 if k == 11 else 0)], i * 4 + k * 0.25, 0.42, 0.17)
        if i % 8 == 0: drive.put(drum("crash", 1), i * 4, 0.1, 0.4)
        for k in range(16):
            if k % 8 in (0, 2, 3, 5, 6): heat.play("spic", [three[(k * 5) % 3] + (12 if k % 8 in (3, 6) else 0)], i * 4 + k * 0.25, 0.25, 0.14 if k % 8 == 0 else 0.1)
        for m in tones(c, 60): heat.play("choir", [m], i * 4, 4.2, 0.05)
        heat.hits("hat", "x-x-x-x-x-x-x-xx", i, 0.05)
        heat.hits("anvil", "....x.......x..." if part else "............x...", i, 0.1)
    for bar, text in ((0, "G5:3 Eb5:1 | -:4 | C5:2 Eb5:2 | -:4 | Ab4:3 C5:1 | -:4 | G4:4 | -:4"), (8, "Eb5:2 C5:2 | D5:2 F5:2 | Eb5:4 | -:4 | C5:2 Ab4:2 | C5:4 | B4:4 | -:4"), (16, "G5:3 Eb5:1 | -:2 C5:2 | Eb5:4 | -:4 | F5:3 C5:1 | Eb5:2 C5:2 | D5:4 | -:4")):
        calm.line("bell", text, bar, 0.13, 1.6)
    MELODY = "C4:3 D4:1 | Eb4:2 G4:2 | Ab4:3 G4:1 | Eb4:4 | F4:3 G4:1 | Ab4:2 F4:2 | G4:4 | D4:2 B3:2"
    heat.line("brass", MELODY, 0, 0.15)
    heat.line("brass", "Eb4:2 C5:2 | D5:2 Bb4:2 | C5:3 G4:1 | Eb4:4 | F4:2 Ab4:2 | C5:3 Ab4:1 | G4:4 | B4:2 D5:2", 8, 0.15)
    heat.line("brass", "C5:3 Bb4:1 | G4:2 Eb4:2 | Ab4:3 Bb4:1 | C5:4 | Ab4:2 F4:2 | Eb4:2 Ab4:2 | G4:4 | B3:4", 16, 0.15)
    s.save(0.125)


# ---------- a boss ----------
def boss():
    s = Song("boss", 140, 32)
    base, rage = s.layer("base", 0.16), s.layer("rage", 0.3)
    chords = "Em Em F5 Em Em Em G F5 Em Em F5 Em C D B B Am Am Em Em C D Em Em Em Em F5 Em C D B B".split()
    for i, c in enumerate(chords):
        part, low = i // 8, root(c, 28)
        riff = "x.xx.xx.x.xx.x.x" if i % 2 == 0 else "x.xx.xx.x.x.xxx."
        for k, h in enumerate(riff):
            if h == "x": base.play("grit", [low + (1 if k == 13 and c == "Em" else 0) + 12 * (k in (6, 14))], i * 4 + k * 0.25, 0.24, 0.15)
        base.play("bass", [low], i * 4, 1.8, 0.14)
        base.hits("kick", "x...x...x...x..." if part != 2 else "x.......x.......", i, 0.42)
        base.hits("snare", "....x.......x..." if i % 4 != 3 else "....x.....x.x.xx", i, 0.24)
        base.hits("hat", "x-x-x-x-x-x-x-x-", i, 0.05)
        base.hits("anvil", "x..............." if i % 2 == 0 else "........o.......", i, 0.12)
        if i % 8 == 0: base.put(drum("crash", 2), i * 4, 0.15, 0.6)
        for m in tones(c, 52): base.play("strings", [m], i * 4, 4.2, 0.035)
        for m in tones(c, 59): rage.play("choir", [m], i * 4, 2.1 if i % 2 else 4.1, 0.065)
        rage.hits("taiko", "x.o.x.o.x.o.xoxo" if i % 2 == 0 else "x.o.xxo.x.oox.xx", i, 0.3)
        three = tones(c, 64)
        for k in range(16): rage.play("spic", [three[(0, 1, 2, 1, 0, 2, 1, 2)[k % 8]] + 12 * (k % 16 > 11)], i * 4 + k * 0.25, 0.22, 0.12 if k % 4 == 0 else 0.08)
    rage.line("brass", "E4:3 F4:1 | E4:2 B3:2 | C5:2 A4:2 | B4:4 | E4:3 F4:1 | G4:2 B4:2 | D5:2 B4:2 | C5:4", 0, 0.18)
    rage.line("brass", "E5:3 D5:1 | B4:4 | C5:2 A4:2 | B4:2 G4:2 | C5:2 E5:2 | D5:2 F#5:2 | D#5:4 | B4:4", 8, 0.18)
    rage.line("brass", "A4:3 B4:1 | C5:2 E5:2 | B4:4 | G4:4 | C5:3 B4:1 | D5:3 A4:1 | E5:4 | B4:4", 16, 0.18)
    rage.line("brass", "E4:3 F4:1 | E4:2 B4:2 | C5:2 A4:2 | B4:4 | E5:3 C5:1 | F#5:3 D5:1 | D#5:4 | F#5:2 B4:2", 24, 0.18)
    s.save(0.14)


# ---------- the end of a battle ----------
def victory():
    s = Song("victory", 120, 3, 2.0)
    a = s.layer("", 0.4)
    a.line("brass", "D4+A4:.5 D4+A4:.25 D4+A4:.25 F#4+D5:1 A4+E5:.75 A4+F#5:.25 D4+A4+D5+F#5:5", 0, 0.16, 1.1)
    a.line("horn", "D3:2 A2:1 D3:6", 0, 0.14, 1.1)
    for m in ("D3", "A3", "D4", "F#4", "A4"): a.play("strings", m, 3, 5, 0.06)
    a.hits("taiko", "x.oox...x..xx...", 0, 0.3); a.hits("march", "x.xxx.o.x.oxx.xx", 0, 0.12)
    a.put(drum("crash", 0), 3, 0.2); a.put(drum("taiko", 0), 3, 0.4); a.put(drum("kick", 0), 3, 0.4)
    for k, m in enumerate(("D5", "F#5", "A5", "D6")): a.play("bell", m, 3.5 + k * 0.5, 3, 0.09)
    s.save(0.14)


def defeat():
    s = Song("defeat", 72, 2, 2.0)
    a = s.layer("", 0.5)
    a.line("horn", "D4+F4:1 C4+E4:1 Bb3+D4:1 A3+C#4:1 D3+A3+D4:3", 0, 0.17, 1.2)
    a.line("bass", "D2:1 C2:1 Bb1:1 A1:1 D1:3", 0, 0.12)
    for m in ("D3", "F3", "A3"): a.play("strings", m, 4, 3.4, 0.07)
    a.hits("taiko", "x.......o.......", 0, 0.25); a.put(drum("taiko", 1), 4, 0.35)
    s.save(0.12)


SONGS = [menu, battle, valley, boss, victory, defeat]
if __name__ == "__main__":
    todo = [f for f in SONGS if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]]
    if len(todo) == 1: todo[0]()
    else:  # each song in a process of its own, all at the same time
        jobs = [subprocess.Popen([sys.executable, sys.argv[0], f.__name__]) for f in todo]
        sys.exit(sum(j.wait() for j in jobs))
