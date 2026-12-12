"""Keep the line running. Original V5 cue in D minor, 119 bars, 120 BPM.

Run python score.py <output.wav>. Requires NumPy, SciPy, soundfile, and the
GarageBand orchestra and Logic SoCal instruments installed on the editing Mac.
All notes, rhythms and automation are written here. Instrument recordings stay
in the sampler library. No imported songs, loops, renders or network calls.
"""

import re
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

SR, LOCKED_END, END = 48000, 184, 238
TAU = np.pi * 2
LIB = Path("/Library/Application Support")
ORCH = LIB / "GarageBand/Instrument Library/Sampler/Sampler Files"
KIT = (
    LIB
    / "Logic/EXS Factory Samples/Drum Kit Designer Consolidated/Drum Kit Designer/Stereo"
)


def tline(d):
    return np.arange(round(SR * d)) / SR


def env(t, rise, fall):
    return np.minimum(1, t / rise) * np.minimum(1, (t[-1] - t) / fall)


def band(x, lo, hi, order=2):
    sos = signal.butter(order, (lo, hi), btype="bandpass", fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=-1).astype("f")


def unit(x):
    return x / max(np.std(x), 1e-8)


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


# Layer the studio kit with synthetic low end. Positions in the locally installed
# multisamples are in seconds. Use different takes on successive hits.
ART = {
    "kick": ("Kick", [0, 24.94, 25.56, 26.19, 26.81], 0.46),
    "snare": (
        "Snare",
        [3.11, 3.73, 15.81, 30.30, 67.94, 81.17, 105.6, 126.89, 163.93, 175.91],
        0.48,
    ),
    "low": ("Toms", [0, 2.55, 10.51], 0.87),
    "mid": ("Toms", [24.61, 32.57, 159.56, 216.96], 0.78),
    "high": ("Toms", [45.14, 56.07, 252.72, 268.46], 0.62),
    "hat": ("HiHat", [2.11, 3.06, 3.69, 28.16, 427.61], 0.30),
    "open": ("HiHat", [63.71, 505.1, 585.35], 0.48),
    "crash": ("Crash", [8.05, 19.64, 34.29, 43.88], 1.47),
}


@lru_cache(maxsize=100)
def kit(name, variant, ratio):
    instrument, offsets, span = ART[name]
    path = KIT / f"SoCal Kit {instrument}_consolidated.caf"
    rate = sf.info(path).samplerate
    v = sf.read(
        path,
        start=round(rate * offsets[variant]),
        frames=round(rate * span),
        dtype="float32",
    )[0].T
    start = max(int(np.argmax(np.max(abs(v), axis=0) > 0.035)) - 35, 0)
    v = signal.resample(
        v[:, start:], round((v.shape[1] - start) * SR / rate / ratio), axis=1
    )
    v = band(v, 98 if name == "kick" else 42, 15700)
    t = np.arange(v.shape[1]) / SR
    v *= env(t, 0.0006, t[-1] * 0.27)
    return (v / np.std(v[:, :4800])).astype("f")


@lru_cache
def orchestra(section):
    names = {
        "strings": "String Ensemble/*f*.wav",
        "bone": "Trombones/*_sus_ff/*.wav",
        "short": "Trombones/*_stac_ff1/*.wav",
    }
    out = {}
    for path in sorted(ORCH.glob(names[section])):
        note, sharp, octave = re.search(
            r"([A-G])(#?)([1-7])(?: M)?$", path.stem
        ).groups()
        midi = (
            12 * (int(octave) + 1)
            + [0, 2, 4, 5, 7, 9, 11]["CDEFGAB".index(note)]
            + int(bool(sharp))
        )
        out[midi] = path
    return out


@lru_cache(maxsize=100)
def section_note(section, note):
    choices = orchestra(section)
    src = min(choices, key=lambda p: abs(p - note))
    v, rate = sf.read(choices[src], frames=4 * 44100, dtype="float32", always_2d=True)
    v = v.T
    start = max(0, np.argmax(np.max(abs(v), axis=0) > np.max(abs(v)) * 0.105) - 700)
    v = v[:, start:]
    samples = round(v.shape[1] * SR / rate * 2 ** ((src - note) / 12))
    v = band(signal.resample(v, samples, axis=1), 68, 7300)
    return (v / np.std(v[:, :21000])).astype("f")


# Plucked, asymmetric bass. The fundamental stays mono while the detuned
# upper partials get wider on the longer notes. A brief pick transient
# leads the pitch by a semitone. Its overtones close as the string damps.
@lru_cache(maxsize=100)
def motor(note, length):
    t = tline(length + 0.05)
    f = hz(note)
    p = TAU * f * (t + 0.0015 * (1 - np.exp(-66 * t)))
    x = np.sin(p) + 0.31 * np.sin(p * 2) + 0.18 * np.sin(p * 3)
    y = []
    for side in (-1, 1):
        a = p * (1 + 0.0041 * side) + side * 0.32
        growl = np.sin(2 * a + 0.71 * np.sin(3 * a) * np.exp(-8 * t))
        for i in range(3, 14):
            growl += 1.55 / i * np.sin(i * a + side * 0.27) * np.exp(-i * 0.85 * t)
        z = x + 0.43 * growl
        z = 0.84 * np.tanh(z * 1.58) + 0.23 * np.sin(p)
        y.append(z * env(t, 0.005, 0.056) * (0.76 + 0.24 * np.exp(-17 * t)))
    return np.array(y, dtype="f")


@lru_cache(maxsize=120)
def spark(note):
    t = tline(0.94)
    p = TAU * hz(note) * (t + 0.00011 * (1 - np.exp(-72 * t)))
    x = np.zeros_like(t)
    for k in range(1, 9):
        x += (
            (np.sin(p * k) + 0.69 * np.sin(p * k * 1.004 + 0.25))
            * np.exp((-5 - k * 3.3) * t)
            / k**0.85
        )
    return (x * env(t, 0.0028, 0.1)).astype("f")


class Orchestra:
    def __init__(self, duration=LOCKED_END):
        self.rng = np.random.default_rng(515705)
        self.n = duration * SR
        self.kit, self.low, self.notes, self.hall = [
            np.zeros((2, self.n), "f") for _ in range(4)
        ]
        self.key = np.ones(self.n, "f")
        self.count = {}

    def add(self, bus, at, v, level, pan=0, send=0.15):
        if v.ndim == 1:
            v = v[None, :]
        i = round(at * SR)
        v = v[:, max(-i, 0) : self.n - i]
        if v.size == 0:
            return
        i = max(i, 0)
        sl = slice(i, i + v.shape[-1])
        w = np.sqrt([1 - pan, 1 + pan]).astype("f")[:, None]
        v = v * w * level
        bus[:, sl] += v
        self.hall[:, sl] += v * send

    def strike(self, at, name, level, pan=0, rate=1, send=0.22):
        n = (self.count.get(name, -1) + 1) % len(ART[name][1])
        self.count[name] = n
        self.add(self.kit, at, kit(name, n, rate), level, pan, send)

    def boom(self, t, a=1):
        self.strike(t, "kick", 0.118 * a, send=0.085)
        u = tline(0.44)
        p = TAU * (51 * u + 1.97 * (1 - np.exp(-49 * u)))
        x = np.tanh(1.34 * np.sin(p) + 0.16 * np.sin(2 * p)) * np.exp(-10 * u)
        self.add(self.kit, t, x * env(u, 0.0018, 0.071), 0.43 * a, 0, 0.045)
        i = round(t * SR)
        self.key[i : i + len(u)] *= 1 - a * 0.57 * np.exp(-14 * u)

    def backbeat(self, t, a, wide=True):
        self.strike(t, "snare", a * 0.13, -0.086, 0.92, 0.35)
        if wide:
            for j in [-1, 1]:
                self.strike(
                    t + 0.014 * j,
                    "snare",
                    a * 0.055,
                    0.64 * j,
                    0.79 if j < 0 else 1.06,
                    0.43,
                )
            # Multiple offset impulses mimic a large group of hand claps.
            u = tline(0.34)
            shape = sum(np.exp(-np.abs(u - h) * 610) for h in (0.014, 0.025, 0.039))
            shape += 0.49 * np.exp(-19 * u)
            x = unit(band(self.rng.standard_normal(len(u)), 780, 8300))
            self.add(
                self.kit,
                t - 0.014,
                x * shape * env(u, 0.003, 0.03),
                0.06 * a,
                0.12,
                0.43,
            )

    def floor(self, t, a=1):
        self.strike(t, "low", 0.106 * a, 0.29, 0.88, 0.45)
        self.strike(t + 0.012, "mid", 0.082 * a, -0.42, 0.96, 0.53)
        self.strike(t + 0.018, "high", 0.066 * a, 0.14, 0.83, 0.62)

    def play(self, t, sec, n, d, g, pan=0):
        v = section_note(sec, n)
        length = min(round(SR * d), v.shape[1])
        u = np.arange(length) / SR
        if sec == "strings":
            # Different bow starts keep the eighth notes from machine-gunning.
            off = self.rng.integers(21000, v.shape[1] - length)
            v = v[:, off : off + length]
            envl = env(u, min(0.35, d * 0.13), min(0.38, d * 0.54))
            envl *= 0.89 + 0.11 * np.sin(u * 6)
            if d < 0.4:
                envl *= np.exp(-u * 3.2)
        else:
            v = v[:, :length]
            envl = env(u, 0.016, min(0.32, d * 0.34))
        self.add(self.notes, t, v * envl, g, pan, 0.41)

    def gleam(self, t, n, g, pan=0, echo=True):
        x = spark(n)
        self.add(self.notes, t, x, g, pan, 0.53)
        if echo:
            self.add(self.notes, t + 0.375, x, g * 0.32, -pan, 0.45)
            self.add(self.notes, t + 0.75, x, g * 0.13, pan, 0.53)

    def rise(self, t, d, level):
        u = tline(d)
        q = u / d
        for side in [-1, 1]:
            x = unit(band(self.rng.standard_normal(len(u)), 330, 2300))
            y = unit(band(self.rng.standard_normal(len(u)), 2100, 12500))
            pulse = 1 - 0.3 * np.sin(u * TAU * 4)
            self.add(
                self.notes,
                t - d,
                (x * 0.52 + y * q**2) * q**3 * env(u, 0.1, 0.047) * pulse,
                level * 0.04,
                0.86 * side,
                0.33,
            )
        reverse = kit("crash", 2, 1)[:, ::-1]
        l = min(len(u), reverse.shape[1])
        self.add(
            self.notes,
            t - l / SR,
            reverse[:, -l:] * env(tline(l / SR), 0.06, 0.031),
            level * 0.032,
            -0.32,
            0.16,
        )

    def machine(self, t, bar):
        # A low cast drum with a much smaller spring returning to rest.
        # Across bars its offbeats answer the 3 + 3 + 2 bass figure.
        for j in (2, 5, 10, 15) if bar % 2 == 0 else (3, 7, 9, 13):
            u = tline(0.145)
            pitch = (176, 228, 293)[(bar + j) % 3]
            phase = TAU * (pitch * u + 0.67 * (1 - np.exp(-66 * u)))
            steel = (
                np.sin(phase)
                + 0.47 * np.sin(phase * 3.13)
                + 0.29 * np.sin(phase * 5.56)
            )
            grit = unit(band(self.rng.standard_normal(len(u)), 390, 2800))
            tap = env(u, 0.0009, 0.03) * (
                steel * np.exp(-41 * u) + grit * np.exp(-80 * u)
            )
            pan = 0.61 * (-1) ** j
            self.add(self.kit, t + j / 8, tap, 0.064, pan, 0.41)
            self.add(self.kit, t + j / 8 + 0.041, tap, 0.024, -0.61 * pan, 0.5)

    def pickup(self, t, n):
        # Bend the incoming bass into the downbeat from an octave below.
        u = tline(0.63)
        r = u / 0.63
        p = TAU * np.cumsum(hz(n) * 2 ** (r * r - 1)) / SR
        growl = np.sin(2 * p) + 0.37 * np.sin(4 * p) + 0.32 * np.sin(6 * p)
        v = np.tanh(np.sin(p) + growl * r)
        self.add(self.low, t - 0.63, v * env(u, 0.61, 0.037), 0.106, 0, 0.06)

    def impact(self, t, n, g):
        self.floor(t, g)
        self.strike(t, "crash", 0.041 * g, 0.43, 0.85, 0.39)
        self.growl(t - 0.013, n + 12, 0.83, 1.21 * g)
        # A hard-edged tower of filtered metal partials falls away behind
        # the impact before the next sixteenth comes into focus.
        v = tline(1.56)
        p = TAU * (hz(n + 12) * v + 2.9 * (1 - np.exp(-19 * v)))
        for side in (-1, 1):
            partials = sum(
                np.sin(h * p * (1 + side * 0.008)) for h in (1, 1.51, 2.01, 3.98, 5.82)
            )
            grit = unit(band(self.rng.standard_normal(len(v)), 195, 3260))
            edge = np.tanh(partials + 0.74 * grit)
            self.add(
                self.notes,
                t,
                band(edge, 157, 2520) * np.exp(-4.3 * v) * env(v, 0.004, 0.26),
                0.125 * g,
                0.75 * side,
                0.62,
            )
        u = tline(1.86)
        p = TAU * (hz(n) * u + 5.33 * (1 - np.exp(-22 * u)))
        self.add(
            self.low,
            t,
            (np.sin(p) + 0.17 * np.sin(2 * p))
            * np.exp(-3.64 * u)
            * env(u, 0.003, 0.29),
            0.24 * g,
            0,
            0.08,
        )

    def kit_bar(self, t, style, g, fill=False):
        kicks, snares = {
            "stomp": ([0, 3, 6, 10, 14], [8]),
            "drive": ([0, 3, 6, 8, 11], [4, 12]),
            "break": ([0, 2, 7, 10, 13], [4, 12]),
            "chase": ([0, 4, 8, 12], [4, 12]),
            "pulse": ([0, 6, 10], [4, 12]),
            "lift": ([0, 3, 8, 10, 14], [4, 12]),
            "clock": ([0, 8], []),
        }[style]
        full = style not in ("pulse", "clock")
        for i in kicks:
            if fill and i >= 12:
                continue
            self.boom(t + i / 8, g * (1 if i % 4 == 0 else 0.78))
        for i in snares:
            self.backbeat(t + i / 8 + 0.006, g if full else g * 0.69, full)
        if style == "stomp":
            for j in [0, 3, 6, 11]:
                self.strike(t + j / 8, "mid", g * 0.056, -0.2, 0.9, 0.51)
        if style == "clock":
            for j in [2, 6, 10, 14]:
                self.strike(t + j / 8, "high", g * 0.046, 0.45, 0.9, 0.33)
        for j in range(16):
            if j % 2 and (style in ("clock", "stomp") or j in (1, 5, 9)):
                continue
            op = j % 8 == 6 and full
            v = 0.029 if j % 4 == 2 else 0.017 if j % 2 == 0 else 0.011
            if style == "clock":
                v *= 0.53
            self.strike(
                t + j / 8 + self.rng.uniform(0.001, 0.009),
                "open" if op else "hat",
                v * g * self.rng.uniform(0.83, 1.14),
                0.38 if j % 2 else -0.4,
                0.97,
                0.18,
            )
        if fill:
            for j, n in enumerate(["snare", "high", "mid", "low", "low"]):
                self.strike(
                    t + 1.375 + j * 0.125,
                    n,
                    g * (0.053 + 0.008 * j),
                    -0.54 + j * 0.26,
                    0.92,
                    0.37,
                )
        elif int(t) % 4 == 2 and full:
            self.strike(t + 1.383, "snare", 0.024 * g, 0.08, 0.92, 0.08)
            self.strike(t + 1.888, "snare", 0.04 * g, 0.07, 0.92, 0.17)

    def riff(self, t, r, style, g, i):
        fifth = r + 7
        pattern = [
            [
                (0, r, 3),
                (3, r + 12, 1),
                (6, r, 2),
                (9, fifth, 2),
                (12, r + 12, 1),
                (14, fifth, 2),
            ],
            [
                (0, r, 2),
                (3, r, 2),
                (6, r + 12, 2),
                (8, r, 3),
                (11, fifth, 1),
                (14, r + 12, 2),
            ],
            [
                (0, r, 3),
                (3, fifth, 2),
                (6, r + 12, 2),
                (10, r, 2),
                (13, fifth, 1),
                (14, r + 12, 2),
            ],
            [(0, r, 5), (6, r, 2), (8, r + 12, 3), (12, fifth, 2), (15, r, 1)],
        ][i % 4]
        if style == "clock":
            pattern = [(j, r + 12 * (j % 4 != 0), 1) for j in range(0, 16, 2)]
        if style == "pulse":
            pattern = [(0, r, 3), (6, r, 2), (10, r + 12, 2), (13, fifth, 2)]
        for j, n, d in pattern:
            self.add(
                self.low,
                t + j / 8,
                motor(n, d / 8 - 0.039),
                0.156 * g * (1 if n == r else 0.77),
                0,
                0.037,
            )

    def orbit(self, t, chord, g, i):
        # Eighth notes with dotted accents rotating through each inversion.
        for j, k in enumerate([0, 2, 1, 3, 1, 2, 0, 1]):
            offset = (j / 4) + 0.003 * np.sin(t + j)
            self.gleam(
                t + offset,
                chord[(k + i) % 4] + 12,
                g * (0.031 if j % 3 == 0 else 0.017),
                0.68 * np.sin(j * 1.8 + t),
            )

    def bows(self, t, chord, g):
        for j, k in enumerate([0, 1, 0, 2, 1, 0, 2, 1]):
            a = 0.036 if j % 3 == 0 else 0.024
            self.play(t + j / 4 - 0.014, "strings", chord[k], 0.228, g * a, -0.49)
            self.play(
                t + j / 4 - 0.005,
                "strings",
                chord[(k + 1) % 3] + 12,
                0.209,
                g * a * 0.78,
                0.54,
            )

    def bed(self, t, chord, g):
        for i, n in enumerate(chord):
            self.play(
                t - 0.13 + self.rng.uniform(-0.04, 0.04),
                "strings",
                n + 12,
                2.49,
                g * 0.016,
                (-0.63, 0.65, -0.45, 0.31)[i],
            )

    def growl(self, at, n, d, g):
        # The same trombone players in two registers through a driven low
        # cabinet. A short bend at the onset gives each stroke its own bite.
        u = tline(d)
        f = hz(n)
        v = section_note("bone" if d > 0.59 else "short", n)
        q = 1 + 0.09 * np.exp(-30 * u) + 0.003 * np.sin(TAU * 6.9 * u)
        p = TAU * f * np.cumsum(q) / SR
        body = []
        for i, side in enumerate((-1, 1)):
            phase = p * (1 + side * 0.006) + 0.6 * side
            index = np.cumsum(q) * (1 + 0.007 * side)
            horn = np.interp(index, np.arange(v.shape[-1]), v[i])
            rasp = np.sin(0.5 * phase + 0.61 * np.sin(phase))
            rasp += 0.53 * np.sin(2 * phase + np.sin(2.51 * phase) * 0.83)
            # Blend the pitch sweep with a detuned saw and drive them
            # through the same narrow cabinet as the low brass.
            detune = phase + side * 0.012 * p + 0.6 * np.exp(-25 * u)
            saw = (detune / TAU % 1) - 0.5
            edge = band(saw, 142, 1950)
            grit = np.sin(phase * 1.5 + np.sin(2.5 * detune) * np.exp(-7 * u))
            crunch = (
                np.tanh(
                    2.53 * (0.33 * horn + 0.78 * rasp + 0.96 * edge + 0.37 * grit)
                    + 0.17
                )
                - 0.1
            )
            body.append(
                0.59 * crunch
                + 0.22 * np.sin(phase)
                + 0.13 * horn
                + 0.17 * rasp
                + 0.22 * edge
            )
        x = band(np.asarray(body), 79, 2530)
        x *= env(u, 0.009, min(d * 0.51, 0.21)) * (0.71 + 0.29 * np.exp(-14 * u))
        self.add(self.notes, at, x, 0.112 * g, -0.14, 0.32)

    def hook(self, t, pattern, g):
        for j, n, d in pattern:
            a = t + j / 8
            self.growl(
                a - 0.014, n - 12, d / 8 + 0.067, g * (1.09 if j % 3 == 0 else 0.86)
            )
            self.play(a - 0.009, "strings", n, d / 8 + 0.06, g * 0.018, 0.62)
            if j in (0, 6, 16):
                self.gleam(a, n + 12, g * 0.021, 0.33, False)


# Bass note followed by a compact voicing for each section of the orchestra.
# Keep D as a common note through the pivot to the major refrain.
CHORDS = {
    "d": (38, [50, 53, 57, 62]),
    "b": (34, [50, 53, 58, 62]),
    "g": (31, [50, 55, 58, 62]),
    "f": (29, [48, 53, 57, 60]),
    "c": (36, [48, 52, 55, 62]),
    "s": (33, [52, 57, 62, 64]),
    "A": (33, [52, 57, 61, 64]),
    "e": (39, [51, 55, 58, 63]),
    "q": (38, [50, 55, 58, 62]),
}

# A rising fourth, a response a step lower, then a sustained resolution.
CALL = [
    (0, 57, 2),
    (3, 62, 2),
    (6, 60, 3),
    (10, 57, 5),
    (16, 53, 3),
    (22, 55, 2),
    (26, 57, 5),
]
ANSWER = [(0, 57, 2), (3, 62, 2), (6, 65, 3), (10, 64, 5), (16, 62, 8), (26, 60, 4)]
FINAL = [
    (0, 62, 2),
    (3, 65, 2),
    (6, 69, 3),
    (10, 67, 5),
    (16, 65, 5),
    (22, 64, 2),
    (26, 62, 4),
]


def arrange(o, section="original"):

    def passage(t, chords, beat, power, bow, arp, bed, ramp=0, last=False):
        for i, k in enumerate(chords):
            a = t + i * 2
            r, ch = CHORDS[k]
            level = power + ramp * (i / (len(chords) - 1 or 1))
            end = i == len(chords) - 1 and last
            o.kit_bar(a, beat, level, end)
            o.riff(a, r, beat, level, i)
            if bow:
                o.bows(a, ch, bow * level)
            if arp:
                o.orbit(a, ch, arp * level, i % 2)
            if bed:
                o.bed(a, ch, bed * level)

    if section == "planes":
        # 20–26. Build a D minor triad from the three planes. The first
        # plane carries the pulse. Each later one adds a voice above it.
        passage(2, "gbd", "lift", 0.84, 0.77, 0.53, 0.69, 0.19)
        for i, (root, note) in enumerate([(31, 62), (34, 65), (38, 69)]):
            a = 2 + 2 * i
            pan = (i - 1) * 0.52
            o.impact(a, root, 0.73 + 0.095 * i)
            o.gleam(a + 0.037, note, 0.112, pan)
            o.play(a, "strings", note, 2.38, 0.032, pan)
            o.play(a + 0.15, "strings", note + 12, 1.94, 0.014, pan)
            if i >= 1:
                o.machine(a, i)
                o.play(a, "strings", 62, 2.14, 0.017, -0.58)
            if i == 2:
                o.play(a, "strings", 65, 2.06, 0.021, 0.34)
                o.gleam(a + 0.375, 74, 0.063, 0.17)
            if i < 2:
                o.rise(a + 2, 0.84, 0.48 + 0.14 * i)
        o.rise(8, 5.86, 0.94)
        return
    if section == "supplier":
        # 118–122. Answer the buyer's opening phrase from the other side.
        passage(2, "df", "lift", 1.01, 0.93, 0.69, 1.10)
        o.hook(2, ANSWER, 0.97)
        o.impact(2, 38, 0.96)
        # 122–130. The supplier and its anonymous peers share a common
        # rhythm while the notes move in opposite directions.
        passage(6, "gbdc", "break", 0.87, 0.69, 0.52, 0.67, 0.085, True)
        for i, (left, right) in enumerate(((50, 62), (53, 58), (57, 53), (60, 48))):
            a = 6 + 2 * i
            for j, n, pan in [
                (0, left, -0.65),
                (0.375, right, 0.65),
                (1, left, -0.4),
                (1.375, right, 0.4),
            ]:
                o.gleam(a + j, n + 12, 0.053, pan)
                o.strike(a + j, "high", 0.037, pan, 0.9, 0.29)
            o.machine(a, i)
        o.rise(14, 1.45, 0.82)
        # 130–138. Reunite the figures under the same high strings.
        passage(14, "dbfc", "drive", 0.96, 1.09, 0.93, 1.11, 0.1, True)
        o.impact(14, 38, 0.83)
        o.hook(14, CALL, 1.14)
        for i, n in enumerate((62, 65, 69, 67)):
            a = 14 + i * 2
            o.play(a, "strings", n, 2.14, 0.026, 0.55)
            o.play(a + 0.02, "strings", n + 7, 2.12, 0.017, -0.61)
            o.machine(a, i)
        o.rise(22, 2.34, 0.87)
        o.pickup(22, 34)
        return
    if section == "bridges":
        # Four seconds of handles between cues allow the room to decay.
        # 94–110. A call to Receiving and its answer from the supplier.
        # A second pulse joins the first as Walter learns from both people.
        passage(2, "bgdc", "pulse", 0.898, 0.53, 0.88, 0.81, 0.055)
        passage(10, "dbgs", "break", 0.93, 1.08, 0.9, 0.92, 0.16, True)
        o.hook(10, CALL, 0.914)
        o.impact(2, 34, 0.61)
        o.impact(10, 38, 0.79)
        for t, n, pan in (
            (2, 53, -0.71),
            (6, 57, 0.71),
            (10, 57, -0.61),
            (12, 58, 0.59),
        ):
            for j, k in ((0, 0), (0.375, 7), (0.75, 5)):
                o.gleam(t + j, n + k, 0.067, pan)
                o.strike(t + j, "mid", 0.039, pan, 0.9, 0.42)
        for bar in range(8):
            o.machine(2 + bar * 2, bar)
        o.rise(10, 1.9, 0.8)
        o.rise(18, 3.8, 0.93)
        # 182–190. Alternate the two sourcing options over one ostinato.
        passage(22, "dgbs", "stomp", 0.94, 0.97, 0.72, 0.81, 0.065, True)
        for i, n in enumerate((50, 55, 53, 52)):
            a = 22 + 2 * i
            o.growl(a, n - 12, 0.69, 0.76)
            o.growl(a + 0.75, n - 12, 0.34, 0.49)
            o.play(a - 0.025, "strings", n + 12, 1.71, 0.033, 0.49)
            o.machine(a, i)
        o.rise(30, 1.1, 0.69)
        # 222–226. One more turn of the refrain, with a higher cadence.
        passage(34, "bd", "lift", 1.01, 1.1, 0.9, 1.03, 0.06, True)
        o.hook(34, ANSWER, 1.12)
        o.impact(34, 34, 0.91)
        o.rise(38, 1.35, 0.86)
        return

    # The pump. Establish the three asymmetric accents before opening up the kit.
    passage(0, "ddbd", "stomp", 1.01, 1, 0.43, 0.54, last=True)
    passage(8, "gbsd", "drive", 0.94, 0.8, 1, 0.88, last=True)
    o.hook(0, CALL, 1.22)
    for t, chord in [(4, "b"), (6, "d"), (12, "s")]:
        n = CHORDS[chord][0]
        for j in (0, 3, 6):
            o.growl(t + j / 8, n + 12, 0.32, 0.73)
    # Reveal. The motif breaks into alternating, orbiting metal harmonics.
    passage(16, "bbcf", "break", 0.91, 0.54, 1.03, 1)
    passage(24, "ggsA", "pulse", 0.86, 0.68, 1.1, 0.69, 0.19, True)
    o.hook(16, CALL, 0.89)
    # Supplier profile. Reprise the figure over the new harmony, then
    # trade the foreground between brass, strings and metallic arpeggios.
    passage(32, "dbfc", "drive", 1.07, 1.1, 0.95, 1.17, last=True)
    passage(40, "dbgc", "break", 0.94, 0.94, 1.14, 0.86, last=True)
    passage(48, "bbff", "stomp", 0.94, 1.13, 0.37, 1.04)
    passage(56, "ggsA", "drive", 0.95, 0.94, 1.04, 0.93, 0.12, True)
    o.hook(32, CALL, 1.17)
    o.hook(36, ANSWER, 1.05)
    o.hook(48, ANSWER, 1.07)
    for t, n in ((44, 43), (46, 48), (56, 43), (58, 46), (60, 45), (62, 45)):
        o.play(t - 0.07, "bone", n, 1.86, 0.029, -0.27)
    # Learning. Keep the tempo but narrow the frame with a clipped, close kit.
    passage(64, "dddq", "pulse", 0.87, 0.37, 1.15, 0.42)
    passage(72, "bgds", "break", 0.89, 0.78, 0.85, 0.85, last=True)
    passage(80, "gbcs", "drive", 0.89, 1.12, 0.96, 0.80, 0.15, True)
    o.hook(72, CALL, 0.83)
    # Four exposed bars for the prediction test. The answer breaks the
    # pattern established by the first pair and leaves a beat of air.
    for i, sym in enumerate("bgsA"):
        t = 88 + i * 2
        r, ch = CHORDS[sym]
        o.bed(t, ch, 0.95)
        if i < 2:
            o.boom(t, 0.83)
        for k, j in zip((0, 3, 6, 10, 14), (0, 2, 1, 3, 2)):
            o.gleam(
                t + k / 8, ch[j] + 12, 0.059 if k == 0 else 0.026, 0.42 * np.sin(i + k)
            )
            o.strike(t + k / 8, "hat", 0.017, -0.37, 0.78)
        if i == 3:
            for j in range(3):
                o.strike(t + 1 + j / 6, "mid", 0.039 + j * 0.01, -0.3, 0.92, 0.38)
        else:
            o.add(o.low, t, motor(r, 0.74), 0.104, 0, 0.07)
    # Alternative supplier. Six bright bars lead into the two-route squeeze.
    passage(96, "bfcdgc", "lift", 0.99, 0.89, 0.98, 0.84, last=True)
    o.hook(96, ANSWER, 1.11)
    passage(108, "dqdegs", "stomp", 0.92, 0.81, 0.45, 0.69, 0.12, True)
    for i, n in enumerate([50, 55, 57, 58, 55, 57]):
        o.growl(108 + 2 * i - 0.022, n - 12, 1.9, 0.52)
    # Countdown. A rising line over a pedal point. Double the snare rate in stages.
    passage(120, "ddddsss", "clock", 0.86, 1.22, 0.93, 0.73, 0.19)
    for i in range(7):
        a = 120 + i * 2
        n = (50, 53, 55, 57, 57, 62, 64)[i]
        o.growl(a, n - 12, 2.1, 0.39 + i * 0.06)
        o.play(a, "strings", n + 12, 2.18, 0.011 + i * 0.0017, 0.54)
        o.floor(a, 0.76)
        steps = [2, 2, 4, 4, 8, 8, 16][i]
        for j in range(steps):
            power = 0.028 + 0.006 * i + 0.015 * (j % 4 == 0)
            o.strike(
                a + j * 2 / steps + o.rng.uniform(0.001, 0.009),
                "snare",
                power,
                (-1) ** j * 0.32,
                0.91,
                0.42,
            )
    # The bus is gated after convolution. The two seconds after the last roll
    # contain digital silence, even on headphones.
    passage(136, "dbfc", "lift", 1.04, 1.09, 0.88, 0.94, last=True)
    passage(144, "gbfcsA", "break", 0.91, 0.94, 1, 0.73, 0.14, True)
    o.hook(136, CALL, 1.12)
    o.hook(144, CALL, 0.91)
    # The melody now opens over a major chord with a final low brass response.
    passage(156, "fcbg", "drive", 1.03, 0.96, 1.01, 1.12, last=True)
    passage(164, "dbfc", "lift", 1.01, 0.95, 0.93, 1.26, last=True)
    passage(172, "gbsA", "chase", 1.06, 1.02, 1.14, 1.21, 0.09, True)
    o.hook(156, ANSWER, 1.19)
    o.hook(164, FINAL, 1.21)
    o.hook(172, FINAL, 1.29)
    for i, n in enumerate((41, 48, 46, 43, 50, 46, 41, 48, 43, 46, 45, 45)):
        o.play(156 + i * 2, "bone", n, 1.64, 0.027, -0.21)
    for t, n, g in [
        (0, 38, 1.05),
        (8, 31, 0.64),
        (16, 34, 0.91),
        (32, 38, 1.13),
        (40, 38, 0.68),
        (48, 34, 0.93),
        (64, 38, 0.83),
        (72, 34, 0.57),
        (96, 34, 0.98),
        (108, 38, 0.89),
        (120, 38, 0.73),
        (136, 38, 1.13),
        (156, 29, 1.14),
        (164, 38, 0.84),
        (172, 31, 0.81),
        (180, 38, 1.12),
    ]:
        o.impact(t, n, g)
    for t, d, g in (
        (8, 0.95, 0.68),
        (16, 2, 1),
        (24, 0.88, 0.56),
        (32, 3.8, 1.27),
        (48, 1.9, 0.86),
        (64, 1, 0.7),
        (80, 1.3, 0.65),
        (96, 1.2, 0.92),
        (108, 1.95, 0.93),
        (120, 2, 1.15),
        (134, 4.4, 1.34),
        (156, 2.7, 1.08),
        (172, 1.35, 0.86),
        (180, 3.87, 1.27),
    ):
        o.rise(t, d, g)
    for t in (
        0,
        2,
        4,
        6,
        22,
        24,
        26,
        34,
        36,
        38,
        40,
        42,
        64,
        66,
        68,
        70,
        72,
        74,
        80,
        82,
        102,
        104,
        106,
        108,
        120,
        122,
        124,
        126,
        128,
        130,
        132,
        146,
        148,
        150,
        152,
        154,
    ):
        o.machine(t, t // 2)
    for t, n in (
        (8, 31),
        (16, 34),
        (32, 38),
        (48, 34),
        (96, 34),
        (108, 38),
        (120, 38),
        (156, 29),
        (164, 38),
        (180, 38),
    ):
        o.pickup(t, n)
    # Logo. A major third at the end brings the opening D home.
    a = 180
    o.boom(a, 1)
    for j, n in enumerate([50, 57, 62, 66, 69, 74]):
        o.play(
            a - 0.025 + j * 0.024,
            "strings",
            n,
            2.5 + 0.11 * j,
            0.028,
            np.sin(j * 2.7) * 0.69,
        )
        o.gleam(
            a + [0, 0.02, 0.08, 0.28, 0.39, 0.61][j], n, 0.091, 0.53 * np.sin(j * 2)
        )
    o.play(a, "bone", 38, 1.68, 0.041, -0.38)
    o.growl(a, 45, 1.28, 0.72)
    o.add(o.low, a, motor(38, 1.1), 0.124)


def mix(o):
    # Band-limit the early reflections, reserve the center for the spoken word.
    t = tline(2.6)
    y = np.zeros_like(o.kit)
    for side in range(2):
        ir = band(o.rng.standard_normal(len(t)), 212, 6700) * np.exp(-3.23 * t)
        ir[t < 0.036] = 0
        ir *= 0.97 / np.linalg.norm(ir)
        for delay, g in ((0.018, 0.26), (0.033, 0.21), (0.059, 0.16), (0.088, 0.13)):
            ir[int((delay + side * 0.007) * SR)] += g
        src = o.hall[side] * 0.73 + o.hall[1 - side] * 0.41
        room = signal.oaconvolve(src, ir.astype("f"))[: o.n]
        inst = o.notes[side] * (0.64 + 0.36 * o.key) + o.low[side] * o.key
        # Drum-bus parallel saturation adds body to live hits between peaks.
        drums = 0.69 * o.kit[side] + 0.17 * np.tanh(3.43 * o.kit[side])
        chan = band(inst + drums + room, 31, 16800)
        for f, q, depth in [(290, 0.82, 0.16), (1840, 0.74, 0.15)]:
            b, a = signal.iirpeak(f, q, fs=SR)
            chan -= depth * signal.lfilter(b, a, chan)
        y[side] = np.tanh(chan * 1.55)
    return y


def expand(locked, section, span, edits):
    """Insert bars while preserving every sample of the previous edit.

    Crossfades consume only the new material. Each borrows 9 ms from the
    leading edge and 35 ms from the tail of the neighboring phrase.
    """
    extra = Orchestra(span)
    arrange(extra, section)
    bars = mix(extra)
    bars *= 0.883 / max(np.max(abs(bars)), 0.98)
    pieces = []
    last = 0
    for where, start, length in edits:
        cut = where * SR
        pieces.append(locked[:, last:cut])
        insert = bars[:, start * SR : (start + length) * SR]
        left = round(0.009 * SR)
        right = round(0.035 * SR)
        attack = np.sin(np.linspace(0, np.pi / 2, left)) ** 2
        release = np.sin(np.linspace(0, np.pi / 2, right)) ** 2
        insert[:, :left] = insert[:, :left] * attack + locked[:, cut : cut + left] * (
            1 - attack
        )
        insert[:, -right:] = (
            insert[:, -right:] * (1 - release) + locked[:, cut - right : cut] * release
        )
        pieces.append(insert)
        last = cut
    pieces.append(locked[:, last:])
    return np.concatenate(pieces, axis=1)


def render(out):
    o = Orchestra()
    arrange(o)

    # Drop individual sections out of the arrangement to let questions land.
    # Soft edges avoid clicks at the edit points.
    def dip(bus, begin, end, depth, speed=0.08):
        l, r = round(begin * SR), round(end * SR)
        bus[:, l:r] *= 1 - depth * env(np.arange(r - l) / SR, speed, speed)

    for bus in (o.kit, o.low, o.notes):
        dip(bus, 12.41, 12.91, 0.73)
        dip(bus, 15.30, 16.0, 0.95)
        dip(bus, 31.25, 32, 0.88)
        dip(bus, 63.25, 64, 0.77)
        dip(bus, 95.44, 96, 0.86)
        dip(bus, 114.04, 115.91, 0.47)
        dip(bus, 144.01, 145.60, 0.55)
        dip(bus, 179.43, 180, 0.93)
    for bus in (o.kit, o.notes):
        dip(bus, 12.84, 15.36, 0.63, 0.18)
        dip(bus, 28.82, 31.32, 0.66, 0.23)
        dip(bus, 49.70, 52.92, 0.47, 0.23)
        dip(bus, 76.45, 79.96, 0.61, 0.16)
        dip(bus, 104.72, 107.91, 0.48, 0.18)
    dip(o.kit, 45.21, 47.98, 0.51, 0.19)
    dip(o.notes, 39.65, 41.50, 0.43, 0.20)
    dip(o.kit, 65.12, 67.48, 0.67, 0.2)
    dip(o.kit, 138.00, 139.88, 0.5, 0.18)
    y = mix(o)
    gate = 134
    y[:, SR * gate - 4200 : SR * gate] *= np.cos(np.linspace(0, np.pi / 2, 4200)) ** 2
    y[:, SR * gate : SR * (gate + 2)] = 0
    y[:, SR * (gate + 2) : SR * (gate + 2) + 80] *= np.linspace(0, 1, 80)
    y[:, :100] *= np.linspace(0, 1, 100)
    y[:, -SR:] *= np.cos(np.linspace(0, np.pi / 2, SR)) ** 2
    y *= 0.883 / np.max(abs(y))
    del o
    y = expand(y, "bridges", 42, ((88, 2, 16), (140, 22, 8), (172, 34, 4)))
    y = expand(y, "supplier", 26, ((112, 2, 20),))
    y = expand(y, "planes", 12, ((20, 2, 6),))
    assert y.shape == (2, SR * END)
    assert np.isfinite(y).all() and not np.any(y[:, 176 * SR : 178 * SR])
    print(
        "RMS",
        round(10 * np.log10(np.mean(y * y)), 2),
        "peak",
        round(20 * np.log10(abs(y).max()), 2),
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out, y.T, SR, subtype="PCM_16")


if __name__ == "__main__":
    render(Path(sys.argv[1]))
