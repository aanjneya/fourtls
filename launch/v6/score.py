"""Reorchestrate Walter's first 76 bars, then play the unaltered port and finale.

From the repo root, python -m launch.v6.score <destination.wav> [<v5-stem.wav>].
If the stem isn't available, render it with the original session first.
The editing Mac supplies its Logic acoustic piano and GarageBand strings.
Only the performance is rendered. The sampler recordings stay in their library.
"""

import sys
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

from launch.v5 import score as original

SR = original.SR
HANDOVER = 152
N = HANDOVER * SR
PIANO = (
    original.LIB
    / "Logic/EXS Factory Samples/01 Acoustic Pianos/Steinway Piano_consolidated.caf"
)
# Key-down landmarks within Logic's consolidated instrument. Tune the upper
# register down five cents to match the first string desk.
KEYS = {
    36: 116.28,
    42: 156.13,
    46: 173.12,
    48: 194.23,
    51: 212.60,
    54: 226.46,
    57: 244.22,
    60: 257.53,
    63: 265.47,
    66: 278.91,
    69: 287.50,
    72: 298.26,
    75: 307.75,
    78: 313.23,
    81: 317.48,
}

# V5's chord changes include the three extra measures for the layers,
# eight for the discussion with Receiving, and ten leading to the map.
CHART = (
    "ddbdgbsdbbgbdcfggsA"  # opening through the date change
    "dbfcdbgcbbffggsA"  # supplier profiles
    "dddqbgdsgbcs"  # evidence
    "bgdcdbgs"  # supplier response
    "bgsA"  # prediction
    "dfgbdcdbfc"  # signal families
    "bfcdgcd"  # convergence
)
assert len(CHART) * 2 == HANDOVER


@lru_cache(maxsize=60)
def key(note):
    src = min(KEYS, key=lambda n: abs(note - n))
    rate = sf.info(PIANO).samplerate
    v = sf.read(
        PIANO,
        start=round((KEYS[src] - 0.026) * rate),
        frames=round(2.94 * rate),
        dtype="float32",
    )[0].T
    start = max(0, np.argmax(np.max(abs(v), axis=0) > v.std() * 0.16) - 60)
    v = v[:, start:]
    ratio = 2 ** ((note - src - (0.05 if src >= 48 else 0.01)) / 12)
    v = signal.resample(v, round(v.shape[1] * SR / rate / ratio), axis=1)
    # Dark felt over the hammers. The second pole takes the edge off the
    # attack so the initial consonant of a spoken line stays clean.
    v = original.band(v, 65, 1230 + original.hz(note) * 1.02)
    return (v / np.std(v[:, : SR // 3])).astype("f")


@lru_cache(maxsize=45)
def pulse(note):
    t = original.tline(0.82)
    phase = original.TAU * original.hz(note) * (t + 0.00077 * (1 - np.exp(-53 * t)))
    x = np.sin(phase) + 0.48 * np.sin(phase * 2 + 0.11) + 0.21 * np.sin(phase * 3 + 0.4)
    x += 0.12 * np.sin(4 * phase) * np.exp(-22 * t)
    return (x * original.env(t, 0.013, 0.21) * np.exp(-5.4 * t)).astype("f")


def perform():
    o = original.Orchestra(HANDOVER)

    def piano(at, n, level, pan=0, hold=1.6):
        x = key(n)
        u = original.tline(min(hold, x.shape[1] / SR))
        x = (
            x[:, : len(u)]
            * original.env(u, 0.008, min(0.46, hold * 0.55))
            * np.exp(-0.4 * u)
        )
        o.add(o.notes, at, x, level, pan, 0.6)

    def pluck(at, n, g, pan=0):
        o.add(o.low, at, pulse(n), g, pan, 0.12)
        o.add(o.notes, at + 0.013, original.spark(n + 12), g * 0.18, pan, 0.61)

    def swell(at, n, level, pan):
        t = original.tline(2.48)
        ph = original.hz(n) * original.TAU * t
        shift = 0.28 * np.sin(t * 5.7)
        x = (
            np.sin(ph)
            + 0.62 * np.sin(ph * 1.005 + shift)
            + 0.3 * np.sin(ph * 2.005 - 0.45)
        )
        shape = np.sin(np.pi * t / t[-1]) ** 1.48
        o.add(o.notes, at - 0.39, shape * x, level, pan, 0.53)

    # A two-note question in the upper voice and a low, short answer.
    # Let that phrase expand into the V5 melody over the three planes.
    for i, k in enumerate(CHART):
        t = 2 * i
        r, ch = original.CHORDS[k]
        if t < 16:
            pluck(t, r + 12, 0.081)
            pluck(t + 0.75, r + 12, 0.043)
            if t not in (2, 14):
                pluck(t + 1.5, r + 19, 0.057, 0.11)
            if t in (2, 6, 14):
                continue
            o.play(
                t - 0.08, "strings", ch[0] + 12, 2.39, 0.004 if t < 6 else 0.013, -0.51
            )
            swell(t, ch[2] + 12, 0.012, 0.48)
            if t >= 8:
                o.play(t - 0.08, "strings", ch[2], 2.2, 0.015, 0.39)
                piano(t + 0.5, ch[1] + 12, 0.032, 0.21)
        elif t < 38:
            # One more sustained voice is added as each glass layer rises.
            low = t < 26
            for j, (step, n) in enumerate([(0, r + 12), (0.75, r + 12), (1.5, r + 19)]):
                pluck(t + step, n, (0.117, 0.064, 0.073)[j])
            o.play(t - 0.14, "strings", ch[0] + 12, 2.37, 0.018, -0.63)
            o.play(t - 0.07, "strings", ch[2], 2.42, 0.019, 0.55)
            swell(t, ch[3] + 12, 0.021, 0.61)
            if t in (16, 20, 22, 24):
                n = {16: 69, 20: 62, 22: 65, 24: 69}[t]
                piano(t, n, 0.066, 0.15)
                o.play(t + 0.05, "strings", n + 7 if t == 20 else n, 1.96, 0.018, 0.4)
                if t == 24:
                    piano(t + 0.385, 74, 0.048, -0.32)
            elif not low:
                piano(t + 0.38, ch[1] + 12, 0.029, -0.37, 0.93)
                piano(t + 1.13, ch[2] + 12, 0.023, 0.34, 0.82)
        elif t < 70:
            # The first verified delivery blooms into a profile. Carry the
            # same piano higher as the dots appear, with no percussion fill.
            for j, n in enumerate([ch[0] + 12, ch[2] + 12]):
                o.play(t - 0.10, "strings", n, 2.42, 0.017, (-0.58, 0.59)[j])
            if t < 46:
                pluck(t, r + 12, 0.095)
                pluck(t + 0.75, r + 12, 0.056)
                piano(t, ch[2] + 12, 0.049, -0.34)
                piano(t + 0.372, ch[3] + 12, 0.038, 0.29)
                if t in (38, 42):
                    piano(t + 1, ch[1] + 12, 0.034, -0.15)
            elif t < 60:
                piano(t + 0.375, ch[(i + 1) % 3] + 12, 0.042, 0.32, 1.33)
                piano(t + 1.5, ch[3] + 12, 0.03, -0.33, 1.10)
            else:
                swell(t, ch[3], 0.019, -0.2)
        elif t < 98:
            # Make room for the pallets. Keep just two distant piano notes
            # around the receiving question, above the existing percussion.
            if t in (70, 74, 78, 82, 86, 94):
                piano(t, ch[2] + 12, 0.039, 0.41)
                piano(t + 0.756, ch[0] + 12, 0.025, -0.43, 1.06)
            o.play(t - 0.08, "strings", ch[1] + 12, 2.27, 0.011, -0.37)
        elif t < 114:
            # One party sends a phrase, the other replies in a lower register.
            for j, side in enumerate((-0.54, 0.55)):
                piano(t + j * 0.77, ch[j + 1] + (12 if i % 2 else 0), 0.044, side)
            pluck(t, r + 12, 0.092)
            pluck(t + 1.5, r + 12, 0.045)
            swell(t, ch[3] + 12, 0.019, 0.54)
            o.play(t - 0.11, "strings", ch[1] + 12, 2.34, 0.014, 0.61)
        else:
            for j, n in enumerate((ch[0] + 12, ch[2] + 12, ch[3] + 12)):
                o.play(
                    t - 0.12,
                    "strings",
                    n,
                    2.35,
                    (0.021, 0.016, 0.009)[j],
                    (-0.54, 0.56, -0.39)[j],
                )
            if t < 138:
                pluck(t, r + 12, 0.109)
                pluck(t + 0.75, r + 12, 0.065)
                pluck(t + 1.5, r + 19, 0.064, 0.14)
                swell(t, ch[2], 0.019, -0.14)
            if 118 <= t < 130:
                piano(t, ch[1] + 24, 0.044, -0.37)
                piano(t + 0.75, ch[0] + 24, 0.029, 0.44)
                if i % 2:
                    piano(t + 1.5, ch[2] + 12, 0.031, -0.23)
            if 130 <= t < 146:
                piano(t + 0.38, ch[2] + 12, 0.048, 0.29)
                piano(t + 1.13, ch[3] + 12, 0.035, -0.36)
    # A quiet, slowly opening fifth supplies the weight of the machinery.
    # Lift the bass by a fifth above the thump of the original kick.
    for side in (-1, 1):
        u = original.tline(16)
        p = original.TAU * u * original.hz(38)
        d = 0.2 * side * np.sin(u * 2.9)
        x = np.sin(p + d) + 0.55 * np.sin(1.499 * p + d) + 0.21 * np.sin(3.003 * p + d)
        x += 0.24 * np.sin(2.997 * p + 0.4 * np.sin(0.65 * u * side))
        x += 0.19 * np.sin(5.998 * p + 0.23 * side * np.sin(3.21 * u))
        g = np.interp(
            u,
            [0, 0.35, 2, 4.21, 5.36, 6.46, 7.7, 9.3, 10.1, 13.35, 15.8, 16],
            [
                0,
                0.029,
                0.022,
                0.033,
                0.012,
                0.038,
                0.024,
                0.021,
                0.017,
                0.007,
                0.003,
                0,
            ],
        )
        o.add(o.low, 0, x * g, 1, 0.76 * side, 0.15)
        glass = np.sin(12 * p + side * 0.21) + 0.36 * np.sin(18.005 * p + side * 0.12)
        glass += 0.24 * np.sin(24 * p + 0.29 * np.sin(u * 3.1 * side))
        shimmer = 0.41 + 0.59 * np.sin(np.pi * u / 1.5 + 0.32 * side) ** 2
        o.add(o.notes, 0, glass * g * shimmer, 0.094, 0.84 * side, 0.92)
    # Reversed piano strings swell into the wheel reveal and the two
    # moments a new pattern emerges in the supplier history.
    for t, n, g in [
        (6.55, 62, 0.058),
        (15.56, 69, 0.037),
        (37.9, 69, 0.056),
        (114.02, 76, 0.034),
    ]:
        u = original.tline(1.52)
        x = key(n)[:, round(0.12 * SR) : round(1.64 * SR)][:, ::-1]
        o.add(o.notes, t - 1.42, x * original.env(u, 1.35, 0.17) ** 1.72, g, 0.17, 0.78)
    # The upper voice echoes the question with a soft dotted 8th
    # delay. Strip the low end from these repeats before the pedal enters.
    for t, n, pan in [
        (0.053, 69, -0.47),
        (0.794, 74, 0.44),
        (2.01, 72, -0.34),
        (4.03, 65, 0.4),
        (6.544, 74, -0.45),
    ]:
        for i in range(1, 4):
            piano(t + i * 0.375, n, 0.018 * 0.65 ** (i - 1), pan * (-1) ** i, 1.12)
        piano(t + 0.036, n + 12, 0.016, pan, 0.98)
    # Dreamy rising fourth becomes the bright theme of the final minute.
    for start, note, gain, pan in [
        (0.055, 69, 0.040, -0.22),
        (0.793, 74, 0.033, 0.28),
        (2.009, 72, 0.021, -0.37),
        (4.013, 65, 0.019, -0.32),
        (6.513, 57, 0.061, 0.23),
        (6.533, 74, 0.054, -0.25),
        (8.756, 67, 0.038, 0.16),
        (10.007, 65, 0.043, -0.27),
        (12.021, 64, 0.052, 0.31),
        (15.55, 57, 0.059, -0.17),
        (16.76, 74, 0.057, -0.41),
        (38.01, 50, 0.047, 0.12),
        (38.765, 81, 0.025, 0.5),
        (114.012, 64, 0.058, -0.27),
        (114.767, 69, 0.045, 0.29),
        (116.011, 73, 0.049, -0.16),
        (117.25, 76, 0.029, 0.42),
        (118.015, 50, 0.051, 0.23),
        (118.75, 81, 0.033, -0.31),
    ]:
        piano(start, note, gain, pan, 2.22)
    for t, d, g in [
        (16, 1.42, 0.18),
        (38, 2.3, 0.24),
        (114, 1.68, 0.22),
        (118, 2.74, 0.34),
        (140, 1.82, 0.32),
    ]:
        o.rise(t, d, g)
    # A longer natural decay for the opening, rolling away before the
    # drums enter. The two sides use different reflections of the same keys.
    u = original.tline(5)
    for side in range(2):
        ir = original.band(o.rng.standard_normal(len(u)), 188, 3800)
        ir *= np.exp(-1.26 * u) * original.env(u, 0.3, 0.43)
        ir *= 0.33 / np.linalg.norm(ir)
        source = o.notes[side, : 17 * SR] * 0.84 + o.notes[1 - side, : 17 * SR] * 0.68
        tail = signal.oaconvolve(source, ir.astype("f"))
        o.notes[side, : len(tail)] += tail
    return original.mix(o).T


# V5's percussion enters quietly beneath the sustained parts. Thin it for
# the supplier letters and the first pass over the late-order probabilities.
DRIVE = [
    (0, 0),
    (12, 0),
    (16, 0.09),
    (20, 0.14),
    (24, 0.20),
    (26, 0.29),
    (31, 0.33),
    (34, 0.31),
    (37.9, 0.15),
    (38, 0.31),
    (39, 0.38),
    (44, 0.50),
    (46, 0.61),
    (54, 0.72),
    (62, 0.64),
    (67, 0.82),
    (70, 0.77),
    (79, 0.69),
    (86, 0.75),
    (94, 0.64),
    (98, 0.46),
    (102, 0.29),
    (108, 0.44),
    (110, 0.51),
    (114, 0.29),
    (117, 0.18),
    (118, 0.36),
    (121, 0.46),
    (128, 0.53),
    (130, 0.58),
    (135.4, 0.62),
    (136.1, 0.24),
    (137.7, 0.26),
    (138.1, 0.38),
    (139.94, 0.72),
    (143, 0.81),
    (146, 0.76),
    (150, 0.85),
    (152, 1),
]
PIANO_AND_STRINGS = [
    (0, 1.03),
    (3.8, 1.14),
    (8, 0.98),
    (16, 1),
    (24, 1.03),
    (35, 0.92),
    (37.6, 0.74),
    (38, 1.1),
    (43, 1),
    (47, 0.89),
    (57, 0.67),
    (70, 0.77),
    (94, 0.76),
    (98, 1),
    (110, 0.96),
    (114, 1),
    (118, 1.09),
    (126, 0.98),
    (135, 0.81),
    (137, 0.92),
    (140, 0.97),
    (146, 0.74),
    (152, 0),
]


def curve(points):
    return np.interp(np.arange(N) / SR, *zip(*points)).astype("f")[:, None]


def render(out, source=None):
    if source is None:
        with tempfile.TemporaryDirectory() as w:
            stem = Path(w) / "original.wav"
            original.render(stem)
            return render(out, stem)
    locked, sr = sf.read(source, dtype="int16")
    assert sr == SR and locked.shape == (SR * original.END, 2)
    assert not np.any(locked[176 * sr : 178 * sr])
    bed = perform() * curve(PIANO_AND_STRINGS)
    v5 = locked[:N].astype("f") / 32768
    # Reintroduce the lowest octave gradually behind the melody.
    sub = signal.sosfiltfilt(signal.butter(2, 94, fs=SR, output="sos"), v5, axis=0)
    v5 -= sub * curve(
        [(0, 0.71), (38, 0.50), (70, 0.21), (112, 0.40), (143, 0.15), (152, 0)]
    )
    bed += v5 * curve(DRIVE)
    print("New passages, max amplitude", float(abs(bed).max()))
    assert np.isfinite(bed).all() and abs(bed).max() < 0.99
    locked[:N] = np.rint(bed * 32768).astype("int16")
    out.parent.mkdir(exist_ok=True, parents=True)
    sf.write(out, locked, SR, subtype="PCM_16")


if __name__ == "__main__":
    render(*map(Path, sys.argv[1:]))
