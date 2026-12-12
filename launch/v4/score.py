"""Original 238-second Walter V4 score. Synthesis only, no samples or network.

    python score.py [/tmp/w5/score.wav]

Requires Python 3.10+, NumPy and SciPy. Cue positions are in film seconds.
The independent voice stem is mixed in the final export. The first minute
reprises the Walter receipt motif from V3. Its piano, port and bowed-string
instruments are retained locally to let either edit render in isolation.
"""

import math
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io.wavfile import write

RATE, END = 48000, 238
TAU = np.pi * 2
rng = np.random.default_rng(20261212)
N = RATE * END
music, room, foley = [np.zeros((2, N), np.float32) for _ in range(3)]


def time(length):
    return np.arange(round(RATE * length), dtype=np.float64) / RATE


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def norm(x):
    return x / max(np.std(x), 1e-8)


def shape(t, attack, release):
    a = np.minimum(t / attack, 1)
    r = np.minimum((t[-1] - t) / release, 1)
    return (a * r) ** 2 * (3 - 2 * a * r)


def band(x, lo, hi, poles=2):
    filt = signal.butter(poles, (lo, hi), btype="bandpass", fs=RATE, output="sos")
    return signal.sosfilt(filt, x)


def breath(t, lo, hi):
    return norm(band(rng.standard_normal(len(t)), lo, hi))


def put(at, x, gain, pan=0, wet=0.25, bus=music):
    start = round(at * RATE)
    if start >= N:
        return
    x = x[max(-start, 0) : N - start] * gain
    start = max(start, 0)
    sl = slice(start, start + len(x))
    p = (pan + 1) * np.pi / 4
    for ch, level in enumerate((math.cos(p), math.sin(p))):
        bus[ch, sl] += x * level
        if wet:
            room[ch, sl] += x * level * wet


# Instruments. Two slightly detuned piano strings and a short felt contact.
# Treble partials die faster, leaving a round fundamental and a second harmonic.
@lru_cache(maxsize=180)
def keys(note, touch):
    f = hz(note)
    felt = touch == "felt"
    t = time(min(5.0, 3.1 * (300 / f) ** 0.34) if felt else 1.65)
    harmonics = (
        ((1, 1.0), (2, 0.54), (3, 0.19), (4, 0.11), (5, 0.075), (6, 0.024), (7, 0.019))
        if felt
        else ((1, 1.0), (2, 0.29), (3, 0.12), (4.013, 0.05), (5.03, 0.025))
    )
    x = np.zeros_like(t)
    for h, amp in harmonics:
        phase = TAU * f * h * (1 + 0.00008 * h**2) * t
        decay = ((1.2 if felt else 0.48) * (260 / f) ** 0.31) / h**0.65
        wave = np.sin(phase + 0.04 * h)
        if felt:
            wave += 0.48 * np.sin(phase * 1.00096)
        x += amp * wave * np.exp(-t / decay)
    x *= shape(t, 0.0035 if felt else 0.011, 0.22)
    x += 0.11 * breath(t, 290, 2100) * np.exp(-t / 0.03) * shape(t, 0.002, 0.02)
    return x.astype("f")


def piano(at, note, amt, pan=0, felt=True, echo=False):
    x = keys(note, "felt" if felt else "pluck")
    gain = amt * (0.117 if felt else 0.139) * min(1.05, (300 / hz(note)) ** 0.15)
    put(at, x, gain, pan, 0.41)
    if echo:
        for i, d in enumerate((0.375, 0.75, 1.125)):
            put(at + d, x, gain * 0.33 ** (i + 1), (0.59, -0.49, 0.23)[i], 0.60)


# A slowly changing bowed choir. Three detuned voices per side, independent
# vibrato and phase, with the highest harmonics softened above the speech band.
@lru_cache(maxsize=80)
def bow(note, side):
    f = hz(note)
    t = time(7.5)
    x = np.zeros_like(t)
    for n in range(3):
        q = rng.uniform(0, TAU, 5)
        cents = (n - 1) * 6 + rng.uniform(-3.0, 3.0) + side * 2
        vibrato = 0.00133 * np.sin(TAU * rng.uniform(4.1, 5.3) * t + q[0])
        drift = 0.00112 * np.sin(TAU * rng.uniform(0.26, 0.64) * t + q[1])
        phase = np.cumsum(
            (1 + vibrato + drift) * (f * TAU / RATE * 2 ** (cents / 1200))
        )
        v = (
            np.sin(phase + q[2])
            + 0.46 * np.sin(2 * phase + q[3])
            + 0.25 * np.sin(3 * phase + q[4])
            + 0.12 * np.sin(4 * phase + q[0])
            + 0.08 * np.sin(5 * phase + q[1])
            + 0.05 * np.sin(6 * phase + q[2])
        )
        x += v * (1 + 0.16 * np.sin(TAU * 0.7 * t + q[2]))
    x += 0.065 * breath(t, 750, 3600)
    return norm(band(x, 90, 2150)).astype("f")


def strings(at, chord, length, amount, swell=0.7, release=1.1):
    t = time(length + release)
    env = shape(t, swell, release) * (
        0.8 + 0.2 * np.sin(t * np.pi / (length + release))
    )
    for i, note in enumerate(chord):
        for side in (-1, 1):
            x = bow(note, side)
            s = rng.integers(0, len(x) - len(t))
            gain = amount * 0.046 / math.sqrt(len(chord)) * (1 - i * 0.06)
            put(at + 0.027 * i, x[s : s + len(t)] * env, gain, 0.73 * side, 0.39)


def bass(at, note, length, amount, attack=0.07):
    t = time(length + 0.13)
    p = t * TAU * hz(note)
    x = np.sin(p) + 0.36 * np.sin(2 * p + 0.08) + 0.12 * np.sin(3 * p)
    x += 0.055 * np.sin(5 * p + 0.24) * np.exp(-t / 0.11)
    put(
        at,
        x * shape(t, attack, 0.13) * (0.6 + 0.4 * np.exp(-t / 0.35)),
        amount * 0.228,
        0,
        0.04,
    )


def click(at, gain, pan=0, base=1250, length=0.06):
    t = time(length)
    noise = breath(t, base * 0.72, base * 5)
    x = (
        0.7 * np.sin(TAU * base * t)
        + 0.4 * np.sin(TAU * base * 2.45 * t)
        + 0.72 * noise
    ) * np.exp(-7 * t / length)
    put(at, x * shape(t, 0.0005, 0.005), gain * 0.28, pan, 0.18, foley)


def impact(at, gain, root=38):
    t = time(2.75)
    p = TAU * (hz(root) * t + 6.4 * (1 - np.exp(-t / 0.093)))
    sub = (np.sin(p) + 0.23 * np.sin(2 * p) + 0.08 * np.sin(3 * p)) * np.exp(-t / 0.56)
    thump = breath(t, 80, 320) * np.exp(-t / 0.18)
    crack = breath(t, 190, 4500) * np.exp(-t / 0.044)
    x = (sub + 0.45 * thump + 0.25 * crack) * shape(t, 0.003, 0.3)
    put(at, x, gain * 0.76, 0, 0.32, foley)
    for side in (-1, 1):
        put(
            at + 0.008,
            breath(t, 85, 560) * shape(t, 0.018, 0.45) * np.exp(-t / 0.42),
            gain * 0.118,
            side * 0.76,
            0.50,
            foley,
        )


def sweep(at, gain, pre=0.62, post=0.52, pan=0.67, dark=False):
    # Doppler-shaped bandpass passes from left to right or vice versa.
    t = time(pre + post)
    for side in (-1, 1):
        dt = t - pre - side * 0.07
        e = np.where(dt < 0, np.exp(dt * 4.2 / pre), np.exp(-dt * 3 / post))
        low = breath(t, 85, 570 if dark else 1240)
        high = breath(t, 1200, 6700)
        frequency = 72 + 290 / (1 + np.exp(dt * 10))
        tone = np.sin(TAU * np.cumsum(frequency) / RATE)
        x = (low + high * e * (0.09 if dark else 0.26) + tone * 0.32) * e
        put(at - pre, x * shape(t, 0.12, 0.21), gain * 0.118, side * pan, 0.38, foley)


def engine(at, length, gain, rpm0, rpm1, pan=0.66):
    t = time(length)
    r = t / length
    rev = rpm0 + (rpm1 - rpm0) * r + 29 * np.sin(r * TAU)
    p = TAU * np.cumsum(rev * 0.05) / RATE
    x = np.sin(p) + 0.36 * np.sin(p * 2) + 0.19 * np.sin(p * 3 + 0.24)
    x += 0.52 * breath(t, 62, 275) + 0.11 * breath(t, 800, 3600)
    env = shape(t, length * 0.35, length * 0.37)
    for side in (-1, 1):
        put(
            at,
            x * env * ((1 - r) if side < 0 else r),
            0.137 * gain,
            side * pan,
            0.15,
            foley,
        )


def harbor(at, duration, level):
    """Port atmosphere and a distant two-pipe ship whistle."""
    t = time(duration)
    for side in (-1, 1):
        waves = breath(t, 260, 1840) + 0.21 * breath(t, 1900, 6200)
        shore = 0.48 + 0.52 * np.sin(t * 3.2 + side * 0.56) ** 2
        put(
            at,
            waves * shore * shape(t, 0.35, 0.76),
            0.022 * level,
            side * 0.77,
            0.31,
            foley,
        )
    p = TAU * (146.8 * t - 0.09 * t**2 + 0.013 * np.sin(12 * t))
    whistle = (
        np.sin(p)
        + 0.59 * np.sin(p * 1.498)
        + 0.36 * np.sin(2 * p)
        + 0.13 * np.sin(3 * p)
    )
    put(
        at + 0.15,
        whistle * shape(t, 0.39, duration - 0.8),
        0.039 * level,
        -0.35,
        0.67,
        foley,
    )


def kick(at, gain):
    t = time(0.54)
    p = TAU * (55 * t + 2.27 * (1 - np.exp(-t / 0.026)))
    x = (
        np.sin(p)
        + 0.15 * np.sin(2 * p)
        + 0.1 * breath(t, 500, 3000) * np.exp(-t / 0.006)
    )
    put(at, x * shape(t, 0.002, 0.06) * np.exp(-t / 0.119), 0.345 * gain, 0, 0.11)


def tick(at, gain, pan=0, rim=False):
    t = time(0.16 if rim else 0.09)
    x = breath(t, 1650, 6650) if rim else breath(t, 6500, 11100)
    if rim:
        x += 1.4 * np.sin(TAU * 340 * t) + 0.57 * np.sin(TAU * 730 * t)
    put(
        at,
        x * shape(t, 0.001, 0.01) * np.exp(-6 * t / t[-1]),
        gain * (0.082 if rim else 0.050),
        pan,
        0.27,
    )


# Bass note, keyboard voicing. A common upper E connects the harmony.
CHORDS = {
    "D": (38, (54, 57, 62, 64, 69)),
    "D/F#": (30, (50, 57, 62, 64, 69)),
    "G": (31, (50, 57, 59, 66, 69)),
    "G6": (31, (50, 55, 59, 64, 69)),
    "Bm": (35, (54, 57, 62, 66, 71)),
    "Bm9": (35, (50, 54, 57, 61, 66)),
    "A": (33, (52, 57, 61, 64, 69)),
    "As": (33, (52, 57, 62, 64, 69)),
    "Em": (40, (52, 55, 59, 62, 66)),
    "F#m": (30, (52, 57, 61, 66, 69)),
    "C": (36, (52, 55, 59, 62, 67)),
    "D/A": (33, (54, 57, 62, 64, 69)),
    "Ds": (38, (50, 57, 62, 64, 69)),
}


def phrase(at, sequence, amount=1.0, pulse=0.0, pattern=None, meter=2.0, shimmer=False):
    """Tie the harmony across edits. Meter is the length of one bar in seconds."""
    for bar, name in enumerate(sequence.split()):
        b = at + bar * meter
        root, voicing = CHORDS[name]
        strings(b - 0.18, voicing, meter + 0.04, amount, 0.83, 0.78)
        bass(b, root, meter - 0.115, amount * 0.88)
        if not pattern:
            piano(b, voicing[0], amount * 0.57, -0.31)
            piano(b + 0.029, voicing[2], amount * 0.52, 0.28)
        else:
            for j, k in enumerate(pattern):
                if k is None:
                    continue
                onset = b + j * meter / len(pattern) + rng.uniform(-0.009, 0.009)
                note = voicing[k % 5] + (k // 5) * 12
                amt = amount * (0.61 if j % 3 == 0 else 0.38) * rng.uniform(0.86, 1.08)
                piano(
                    onset,
                    note,
                    amt,
                    0.41 * math.sin(j * 2.1 + bar),
                    not shimmer,
                    j % 4 == 2,
                )
        if pulse:
            for j in (0, 4, 7) if bar % 2 == 1 else (0, 3, 5):
                kick(b + j * meter / 8, pulse * (1.0 if j == 0 else 0.59))
            for j in (2, 6):
                tick(b + j * meter / 8 + 0.006, pulse * 0.83, 0.15, True)
            for j in range(1, 8, 2):
                tick(
                    b + j * meter / 8 + rng.uniform(-0.005, 0.005),
                    pulse * (0.72 if j != 7 else 1.0),
                    -0.32,
                )
            if shimmer:
                for j in (3, 7, 9, 15):
                    tick(b + j * meter / 16, pulse * 0.44, 0.48)


def theme(at, notes, amount=1.0):
    for i, (offset, note) in enumerate(notes):
        piano(
            at + offset,
            note,
            amount * (0.87 if i % 2 else 1),
            0.16 * math.sin(i),
            True,
            True,
        )


# V4 sound design. The same metal resonance links the physical and diagram shots.
def ring(at, note, amt, pan=0, duration=1.4, glass=False, send=0.57):
    """Strike a small tuned metal plate. Its higher modes damp more quickly."""
    t = time(duration)
    partials = (1, 2.71, 5.26, 8.53, 12.83) if glass else (1, 1.49, 2.14, 3.19, 5.38)
    x = np.zeros_like(t)
    for k, ratio in enumerate(partials):
        f = hz(note) * ratio
        if f > 11500:
            continue
        p = TAU * f * t
        x += (
            (np.sin(p) + 0.62 * np.sin(p * 1.00165 + 0.22))
            * (0.44**k)
            * np.exp(-t * (3.93 + 2.65 * k) / duration)
        )
    x += 0.41 * breath(t, 580, 4200) * np.exp(-t / 0.011)
    put(at, x * shape(t, 0.0013, 0.071), 0.085 * amt, pan, send, foley)


def clutch(at, amt=0.65, pan=0, low=47):
    """Small dry latch, cylindrical lower knock, spring settling."""
    t = time(0.36)
    p = TAU * (hz(low) * t + 0.21 * (1 - np.exp(-43 * t)))
    x = np.sin(p) * np.exp(-22 * t) + 0.39 * breath(t, 145, 850) * np.exp(-34 * t)
    put(at, x * shape(t, 0.002, 0.045), 0.35 * amt, pan, 0.18, foley)
    click(at, 0.49 * amt, pan, 1612, 0.049)
    click(at + 0.036, 0.27 * amt, pan * 0.86, 695, 0.104)
    ring(at + 0.016, low + 18, 0.38 * amt, pan, 0.31)


def arc(at, note, amt, duration, pan=0, ascending=True):
    """A bowed, rising harmonic that lands exactly on a new visual position."""
    t = time(duration)
    b = t / duration
    start, stop = (-12.0, 0.0) if ascending else (7.0, 0.0)
    pitch = start + (stop - start) * b * b * (3 - 2 * b)
    f = hz(note) * 2.0 ** (pitch / 12)
    p = TAU * np.cumsum(f) / RATE
    tonal = np.sin(p) + 0.33 * np.sin(p * 2.002) + 0.16 * np.sin(p * 3.003)
    x = (tonal + 0.42 * breath(t, 300, 2400)) * b**3
    put(at - duration + 0.017, x * shape(t, 0.13, 0.032), 0.1 * amt, pan, 0.33, foley)


def bow_stroke(at, note, amount, duration, side):
    """Short brushed strokes using independent traces of the viola and cello."""
    t = time(duration)
    s = np.minimum(t / duration, 1)
    env = shape(t, 0.032, duration * 0.58) * np.exp(-1.72 * s)
    for hand in (1, -1):
        wood = bow(note, hand)
        start = rng.integers(0, len(wood) - len(t))
        x = wood[start : start + len(t)] + 0.22 * breath(t, 760, 4200) * np.exp(-36 * t)
        p = side if hand == 1 else -0.71 * side
        put(
            at + 0.009 * hand,
            env * x,
            amount * (0.071 if hand == 1 else 0.043),
            p,
            0.39,
        )


def drive(at, chord_names, bar, amount, surge=0.0, pattern=(0, 3, 5, 6)):
    """Metrically offset accents. Eight subdivisions to the bar."""
    chords = chord_names.split()
    for i, name in enumerate(chords):
        _, keys_ = CHORDS[name]
        for j in pattern:
            t = at + (i + j / 8) * bar + rng.uniform(-0.006, 0.006)
            gain = amount * (1 + surge * (i + j / 8) / len(chords))
            index = (0, 1, 2, 1, 0, 2, 1, 3)[j]
            gain *= (0.96, 0.54, 0.62, 0.83, 0.67, 0.78, 0.54, 0.43)[j]
            bow_stroke(t, keys_[index], gain, bar * 0.154, 0.69 if j % 2 else -0.66)
            if j in (0, 5):
                bow_stroke(t + 0.012, keys_[index] + 12, gain * 0.51, bar * 0.136, 0.72)


def tom(at, pitch=38, amount=0.5, pan=0):
    """Large coated drum. The slow rolling membrane gliss is keyed to the bass."""
    t = time(1.7)
    p = TAU * (hz(pitch) * t + 1.18 * (1 - np.exp(-21 * t)))
    x = (
        np.sin(p) + 0.52 * np.sin(1.501 * p + 0.16) + 0.21 * np.sin(2.14 * p)
    ) * np.exp(-t / 0.217)
    x += 0.56 * breath(t, 97, 1030) * np.exp(-t / 0.034) + 0.11 * breath(
        t, 1300, 3400
    ) * np.exp(-t / 0.017)
    put(at, x * shape(t, 0.0023, 0.27), 0.41 * amount, pan, 0.57)


def press(at, duration, note, amt):
    """A slowly opening horn section with moving formants above a mono foundation."""
    t = time(duration)
    u = t / duration
    dynamic = np.sin(u * np.pi) ** 0.75
    for side in (-1, 1):
        principal = np.zeros_like(t)
        for j in range(3):
            pitch = hz(note) * 2 ** (((j - 1) * 7 + side * 2.5) / 1200)
            deviation = 0.004 * np.sin(TAU * t * 0.42 + side * j)
            f = pitch * (1 - 0.021 * np.exp(-12 * t) + deviation)
            p = rng.random() * TAU + TAU * np.cumsum(f) / RATE
            principal += (
                np.sin(p)
                + 0.64 * np.sin(2 * p + 0.15)
                + (0.16 + 0.41 * dynamic) * np.sin(3 * p)
                + 0.31 * dynamic * np.sin(4 * p + 0.47)
                + 0.19 * dynamic**2 * np.sin(5 * p + 0.8)
            )
        x = norm(principal) + 0.029 * breath(t, 375, 1800)
        put(at, x * dynamic * shape(t, 0.19, 0.49), amt * 0.073, 0.49 * side, 0.42)


def fireflies(at, note, amt, pan):
    """Two offset glints. The first two tones of the logo, shortened for replies."""
    for j in range(2):
        k = at + j * 0.104
        click(k, 0.189 * amt, pan, 1120 + 260 * j)
        ring(
            k + 0.004,
            note + 7 * j,
            (0.74 if j else 0.96) * amt,
            pan - 0.07 * j,
            0.74 + j * 0.47,
            True,
        )


def radar(at, pitch, pan, amt):
    """One restrained echo, then a smaller reflected tone near the centre."""
    t = time(0.87)
    p = TAU * (hz(pitch) * t + 0.54 * (1 - np.exp(-33 * t)))
    x = np.sin(p) + 0.31 * np.sin(p * 2.006) + 0.18 * breath(t, 620, 1700)
    x *= np.exp(-7 * t) * shape(t, 0.012, 0.054)
    put(at, x, 0.135 * amt, pan, 0.63, foley)
    put(at + 0.254, x, 0.041 * amt, -pan * 0.3, 0.57, foley)


def soften(at, end, stop, level=0.0):
    """Ramp down any currently sustaining sounds, leaving new cues untouched."""
    sl = slice(round(at * RATE), round(stop * RATE))
    ramp = np.interp(np.arange(sl.stop - sl.start) / RATE, [0, end - at], [1.0, level])
    for bus in (music, room, foley):
        bus[:, sl] *= ramp


def page_one():
    # The receipt. Two clicks mark the promise and the requested date.
    engine(0.01, 5.1, 0.53, 780, 1790)
    theme(0.04, [(0, 62), (0.068, 69), (1.1, 76), (2.54, 73)], 0.82)
    strings(-0.38, (50, 57, 61, 64), 4.7, 0.52, 0.9, 0.56)
    bass(0.17, 38, 4.47, 0.44, 0.55)
    sweep(5.2, 0.82, 0.74, 0.41, dark=True)
    phrase(5.2, "Bm9 G6 Em As", 0.71, 0.1, meter=1.8)
    for i, t in enumerate([5.48, 6.77, 8.53, 10.51]):
        click(t, 0.5, -0.43 + 0.26 * i, 760 + 160 * i)
        piano(t, [66, 74, 69, 64][i], 0.75, 0.21, False, True)
    for i in range(19):
        click(8.81 + 0.084 * i, 0.105, 0.52 - 0.053 * i, 1210 - 24 * i, 0.04)
    sweep(12.4, 0.58, 0.92, 0.48)
    strings(12.3, CHORDS["D"][1], 3.65, 0.71, 0.53, 0.42)
    theme(12.4, [(0, 66), (0.80, 69), (2, 64)], 0.66)
    click(16.34, 0.94, -0.43, 1230)
    sweep(16.95, 1.0, 0.49, 0.85, dark=True)
    impact(17.0, 0.95, 35)
    phrase(
        16.5, "Bm G6 D/F# As Bm", 0.82, 0.39, [0, 2, 4, 1, 3, 4, 2, None], shimmer=True
    )
    for i in range(3):
        piano(17.16 + i * 0.47, [62, 69, 76][i], 0.68, -0.3 + 0.3 * i, False, True)
    engine(21.3, 5.55, 0.4, 980, 2900)
    theme(21.5, [(0, 73), (0.78, 71), (2, 69), (3.49, 66), (4.93, 64)], 0.64)
    for i in range(7):
        click(21.78 + i * 0.43, 0.22, -0.53 + 0.16 * i, 525 + i * 120, 0.12)
    # Paper, scan, then a short run of clicks tied to the buyer's actions.
    sweep(27, 0.73, 0.63, 0.37)
    phrase(27, "Bm9 G D/F# As", 0.62, 0.29, [0, None, 2, 3, None, 1, None, 2])
    for i, at in enumerate((27, 27.38, 28.76, 31.43)):
        t = time(0.45)
        x = breath(t, 770, 5600) * shape(t, 0.16, 0.24)
        put(
            at,
            x * (0.45 + 0.55 * np.sin(t * 61 + i) ** 6),
            0.038,
            0.45 * (-1) ** i,
            0.08,
            foley,
        )
    phrase(35, "Em G6 As", 0.7, 0.23, meter=3.0)
    for at in (28.86, 32.24, 32.5, 32.69, 32.84, 33.42, 35.04, 37.2, 39.6, 41.4):
        click(at, 0.49, rng.uniform(-0.3, 0.3), rng.uniform(830, 1300))
    # Each new supplier adds an octave to the receipt pattern.
    phrase(
        44,
        "Bm G D/F# As Em G6 Bm A",
        0.77,
        0.46,
        [0, 2, 3, None, 1, 2, 4, None],
        2,
        True,
    )
    theme(
        44,
        [
            (0, 66),
            (0.8, 69),
            (2, 64),
            (5, 62),
            (6, 59),
            (8, 61),
            (10, 62),
            (11, 64),
            (12, 66),
            (13, 69),
            (15, 71),
        ],
        0.66,
    )
    for at, n in ((44, 32), (49.4, 8), (55, 34)):
        for i in range(n):
            click(at + i * (2.23 / n), 0.097, math.sin(i), 630 + i * 52, 0.038)
    # Windscreen, opening badge, impeller, then three planes separating.
    ring(0.044, 74, 0.74, 0.3, 2.2, True)
    engine(0.15, 4.93, 0.26, 1760, 3250, -0.77)
    arc(5.18, 62, 0.44, 0.49, -0.41)
    tom(12.4, 38, 0.51)
    arc(16.33, 69, 0.81, 1.48, 0.22)
    drive(16.5, "Bm G6 D/F# As Bm", 2, 0.51, 0.5)
    for j in range(3):
        ring(17.16 + j * 0.47, 62 + j * 7, 0.52, -0.55 + j * 0.53, 0.86, True)
    drive(27, "Bm9 G D/F# As", 2, 0.47, -0.16, (0, 3, 6))
    press(37.24, 4.92, 43, 0.37)
    arc(44.0, 71, 0.72, 1.65)
    sweep(44.0, 0.78, 0.74, 0.72, 0.74, True)
    tom(44, 35, 0.76)
    drive(44, "Bm G D/F# As Em G6 Bm A", 2, 0.64, 0.24)
    for j, at in enumerate((21.46, 31.4, 37.15, 49.4, 55.0)):
        sweep(at, 0.46, 0.54, 0.42, 0.6 * (-1) ** j)
    fireflies(49.43, 64, 0.61, -0.3)
    fireflies(55.06, 69, 0.75, 0.49)


def receipt():
    # The supplier histories become the stopwatch. Switch from seven eighth
    # notes under the moving marks to strong alternating beats on replies.
    sweep(59.61, 0.72, 0.71, 0.67, -0.74, True)
    clutch(60.3, 0.73, 0.02, 50)
    phrase(60, "D G6 Bm As", 0.56, 0.14, [0, None, 1, 3, None, 4, 2], 2)
    for j, at in enumerate((63.5, 65.3)):
        tick(at, 0.6, 0.51 * (-1) ** j, True)
        ring(at, (71, 66)[j], 0.92, 0.4 * (-1) ** j, 1.43, True)
    phrase(
        68.0, "D/F# G A Bm9", 0.62, 0.21, [2, 3, None, 1, None, 4, 1, None], 2.35, True
    )
    for j in range(12):
        tick(68.51 + j * 0.294, 0.62, 0.31 * (-1) ** j, j % 4 == 0)
    fireflies(71.18, 69, 0.89, -0.42)
    fireflies(71.98, 66, 0.72, 0.42)
    clutch(73.98, 0.53, 0.27, 47)
    # The count is audible. Eight strikes on metal rollers, then two absent
    # beats. Their return at the dock also resolves the suspended chord.
    arc(77.53, 54, 0.68, 0.86, 0.32, False)
    sweep(77.53, 0.61, 0.52, 0.62)
    engine(77.19, 5.97, 0.41, 1580, 690, -0.65)
    phrase(77.5, "G6 As", 0.61, 0.21, meter=2.75)
    for i in range(8):
        clutch(
            79.56 + 0.173 * i,
            0.38 + 0.13 * (i % 3 == 0),
            -0.51 + i * 0.12,
            (50, 57)[i % 2],
        )
    soften(82.19, 82.34, 84.0)
    ring(82.67, 59, 1.11, 0.16, 2.1)
    tom(82.69, 35, 0.55)
    strings(83.0, CHORDS["Bm9"][1], 4.61, 0.49, 1.52, 1.06)
    phrase(87.5, "Em G6 As", 0.61, 0.13, [0, 3, None, 2, None, 3], 7 / 3)
    clutch(87.93, 0.74, 0.34, 40)
    ring(87.95, 64, 0.62, 0.34, 2.16)
    arc(91.65, 69, 0.46, 0.9, -0.36)
    for i, t in enumerate((91.67, 92.2)):
        clutch(t, 0.73, -0.22 + i * 0.68, (50, 57)[i])
        ring(t + 0.02, (69, 74)[i], 0.73, 0.46 - i * 0.23, 1.27, True)
    sweep(94.46, 0.75, 0.66, 0.42, -0.75)


def prediction():
    # Pair two almost identical figures, differing only in their final note.
    phrase(94.5, "D G6", 0.72, 0.24, meter=2.05)
    sweep(98.79, 0.64, 0.74, 0.55, -0.86, True)
    phrase(98.5, "Bm D/F# G As", 0.8, 0.4, [4, 1, 3, 2, None, 4, 2, 1], 2.25, True)
    drive(98.5, "Bm D/F# G As", 2.25, 0.48, 0.56)
    theme(
        98.83,
        [
            (0, 71),
            (0.26, 69),
            (0.54, 66),
            (1.6, 62),
            (4.5, 71),
            (4.76, 69),
            (5.04, 66),
            (6.1, 64),
        ],
        0.65,
    )
    for i in range(22):
        k = i / 22
        click(
            98.82 + 2.55 * k**1.47,
            0.157 - 0.08 * k,
            0.75 * math.sin(13 * k),
            830 + k * 2100,
            0.031,
        )
    chord = CHORDS["Em"][1]
    strings(107.45, chord, 2.92, 0.47, 0.29, 0.8)
    ring(107.76, 64, 0.91, -0.44, 2.49)
    arc(110.56, 71, 0.52, 1.41, 0.7)


def shortage():
    # Route watch. The two sides of the stereo field begin to converge.
    sweep(110.47, 0.85, 0.66, 0.95, -0.66, True)
    impact(110.55, 0.59, 35)
    chords = "Bm G D/F# Em Bm9 A G F#m Em As"
    phrase(110.5, chords, 0.7, 0.42, [1, None, 3, 4, 0, 1, None, 3], 2, True)
    drive(110.5, chords, 2, 0.48, 0.61)
    for i, t in enumerate((114.62, 119.97, 121.26, 124.83, 127.51, 129.36)):
        sign = (-1) ** i
        sweep(t, 0.48, 0.51, 0.52, 0.62 * sign)
        ring(t, (69, 71, 69, 66, 64, 69)[i], 0.61, -0.52 * sign, 1.13, True)
    press(125.11, 4.92, 45, 0.47)
    sweep(130.55, 0.69, 1.31, 0.84, -0.74, True)
    tom(130.54, 35, 0.68)
    phrase(
        130.5, "Bm9 As G F#m Em", 0.69, 0.32, [1, 2, None, 0, 2, None, 3, 0], 2, True
    )
    drive(130.5, "Bm9 As G F#m Em", 2, 0.78, 0.26, (0, 1, 3, 5, 6))
    for j, at in enumerate(
        (130.56, 132.54, 134.58, 136.17, 137.42, 138.51, 138.92, 139.43)
    ):
        p = (0.78 - 0.11 * j) * (-1) ** j
        radar(at, (71, 69, 67, 66, 64, 69, 64, 62)[j], p, 0.62 + j * 0.04)
    press(136.38, 3.98, 40, 0.58)
    arc(139.43, 62, 0.76, 1.65, 0.23, False)
    clutch(139.43, 0.48, 0.0, 50)
    soften(139.75, 139.95, 141.5)
    # Port and live product. Heard low on the left before the camera arrives.
    harbor(140.22, 5.85, 1.39)
    sweep(140.51, 0.91, 0.49, 1.04, -0.73, True)
    impact(140.53, 0.84, 38)
    phrase(140.5, "D G6 Bm A Em G", 0.69, 0.31, [0, 1, None, 3, 4, None, 2, 1], 2.08)
    for at in (147.64, 151.14):
        click(at, 0.71, 0.24)
        ring(at + 0.016, 69, 0.48, 0.41, 0.81, True)
    drive(144.66, "Bm A Em G", 2.08, 0.46, 0.86)
    sweep(153.0, 0.83, 0.77, 0.71)
    # Build for eleven production days, then lose the motor as the graph
    # crosses zero. The only sound left under the shortage is a ringing plate.
    phrase(153.0, "Bm9 Em", 0.83, 0.49, [0, 1, 2, 3, 2, 4, 2, 1], 2.47, True)
    drive(153.0, "Bm9 Em", 2.47, 0.91, 0.34, range(8))
    press(153.0, 4.89, 47, 0.54)
    for j in range(11):
        tick(153.32 + j * 0.412, 0.72, -0.47 + j * 0.082, True)
        if j in (0, 3, 5, 7, 9, 10):
            tom(153.32 + j * 0.412, (35 if j < 6 else 40), 0.44 + j * 0.019)
    engine(153.98, 4.26, 0.68, 2300, 1600)
    arc(157.89, 76, 0.94, 1.58)
    soften(157.75, 157.915, 163.7)
    t = time(0.568)
    p = TAU * np.cumsum(28 + 94 * np.maximum(0, 1 - t / 0.48) ** 1.37) / RATE
    wind_down = (np.sin(p) + 0.43 * np.sin(2 * p) + 0.26 * breath(t, 160, 770)) * shape(
        t, 0.047, 0.31
    )
    put(157.64, wind_down, 0.17, 0.04, 0.05, foley)
    clutch(157.925, 0.95, 0, 40)
    ring(157.95, 76, 0.94, 0.06, 2.26, True, 0.18)
    # A quiet re-entry before Sourcing Scout. Allow a full beat of silence.
    strings(160.92, CHORDS["Bm9"][1], 2.1, 0.41, 1.34, 0.73)
    piano(161.54, 66, 0.55, -0.34)
    arc(163.0, 57, 0.43, 1.3, -0.56, False)


def sourcing():
    # Run the two allocations against each other in complementary stereo parts.
    sweep(163.0, 0.71, 0.68, 0.49)
    tom(163.01, 31, 0.74)
    chords = "G D/F# Bm As G D/F# Em As"
    phrase(163.0, chords, 0.70, 0.38, [0, 2, None, 4, 1, 3, 2, None], 2.25, True)
    drive(163.0, chords, 2.25, 0.57, 0.28)
    for i in range(6):
        at = 165.22 + i * 1.126
        piano(at, (66, 69, 71, 69, 66, 64)[i], 0.52, (-1) ** i * 0.61)
        tick(at + 0.2, 0.59, (-1) ** i * 0.47, True)
    for j, at in enumerate((165.12, 168.93, 170.48, 175.61, 178.32)):
        sweep(at, 0.43, 0.48, 0.51, 0.56 * (-1) ** j)
        ring(at, (69, 71, 74, 69, 64)[j], 0.64, 0.18 * (-1) ** j, 1.37, True)
    # Revisions B and C. A semitone shift makes the previous figure untenable.
    soften(180.51, 180.95, 182.0)
    for at, n in ((181.16, 71), (185.32, 72)):
        clutch(at, 0.63, 0.24, n - 24)
        piano(at + 0.028, n, 0.98, 0.14, False, True)
        ring(at + 0.048, n, 0.76, -0.28, 2.5)
    strings(181.01, CHORDS["Bm9"][1], 4.02, 0.58, 0.72, 0.6)
    engine(181.15, 8.48, 0.42, 1340, 2220)
    press(181.45, 3.62, 35, 0.37)
    bass(185.33, 36, 3.76, 0.66, 0.14)
    strings(185.21, CHORDS["C"][1], 3.72, 0.64, 0.48, 0.59)
    for i in range(4):
        bow_stroke(185.78 + 0.54 * i, (55, 52, 55, 59)[i], 0.62, 0.37, 0.31)
    sweep(189.08, 0.7, 1.16, 0.5, dark=True)
    # Put the two costs under one clock, then lift into the buyer's decision.
    phrase(190.0, "Em G6 A Bm9 G6 As", 0.59, 0.18, [0, None, 2, 1, None, 4], 13 / 6)
    for i in range(8):
        tick(190.18 + 0.192 * i, 0.87, 0.13 * i - 0.39, i % 2 == 0)
    for j, at in enumerate((194.79, 197.67, 200.16)):
        clutch(at, 0.5, -0.4 + 0.34 * j, (45, 43, 45)[j])
    press(199.04, 3.69, 43, 0.32)
    drive(198.67, "G6 As", 13 / 6, 0.53, 0.3)
    arc(203.0, 69, 0.78, 1.77, 0.45)
    phrase(203.0, "D G D/F# As Bm9", 0.72, 0.37, [1, 0, 4, 1, 2, None, 3, 4], 2, True)
    sweep(203.0, 0.62, 0.7, 0.47)
    theme(203.06, [(0, 62), (0.31, 69), (1.18, 76), (3.25, 71), (4.11, 69)], 0.65)
    for at in (204.49, 206.72, 208.65, 209.65, 210.72):
        click(at, 0.47, -0.15, rng.uniform(870, 1280))
    ring(210.74, 69, 0.47, -0.39, 0.87, True)


def resolution():
    # Bring back the machinery and finish the motif over a broad cadence.
    engine(212.92, 5.28, 0.61, 710, 1630)
    # The receipt opens into the purchase-order values. Three bell tones
    # land with the successive addressable markets.
    engine(218.14, 3.38, 0.30, 850, 1800, -0.8)
    for i, (at, note) in enumerate(
        [
            (215.24, 67),
            (218.37, 69),
            (222.05, 71),
            (225.45, 67),
            (228.32, 69),
            (231.44, 74),
        ]
    ):
        ring(at, note, 0.64, -0.42 + 0.117 * i, 1.10, True)
    clutch(215.68, 0.74, 0.11, 50)
    ring(216.32, 74, 0.86, 0.43, 1.37, True)
    for t in (213.0, 215.3, 218.2, 222.0, 224.92, 228.08, 230.9):
        sweep(t, 0.63, 0.65, 0.52, -0.65)
    chords = "G6 Em G A D/F# G D/A As D"
    phrase(213.0, chords, 0.73, 0.47, [1, None, 3, 4, 0, 1, 2, 3], 2.4, True)
    drive(213.0, chords, 2.4, 0.62, 0.52, (0, 2, 3, 5, 6, 7))
    theme(
        213.07,
        [
            (0, 66),
            (1.2, 62),
            (2.4, 67),
            (5.4, 69),
            (6.0, 71),
            (7.2, 74),
            (9.0, 71),
            (9.6, 69),
            (12.0, 67),
            (14.4, 66),
            (16.8, 69),
            (18.0, 73),
            (19.2, 74),
        ],
        0.85,
    )
    press(217.69, 4.67, 43, 0.39)
    press(222.78, 4.45, 45, 0.44)
    engine(226.51, 7.66, 0.16, 2670, 1300)
    for i, note in enumerate((38, 33, 38)):
        press(227.4 + i * 2.4, 2.65, note, 0.64 + i * 0.08)
        tom(227.4 + i * 2.4, note, 0.68 + i * 0.08)
    strings(231.89, (62, 66, 69, 74, 76), 2.42, 0.84, 0.63, 0.89)
    arc(234.35, 74, 0.65, 1.53, 0.51)
    soften(234.24, 234.59, 238.0)
    impact(235.0, 0.66, 38)
    bass(235.0, 38, 1.76, 0.65)
    strings(234.98, CHORDS["D"][1], 1.29, 0.71, 0.27, 1.36)
    for i, note in enumerate((50, 57, 66, 69, 74)):
        piano(
            235.0 + (0.04, 0.065, 0.10, 0.25, 0.52)[i],
            note,
            0.73,
            -0.35 + 0.17 * i,
            True,
            i == 4,
        )
    ring(235.56, 74, 0.69, 0.32, 2.31, True)


def render(out):
    page_one()
    receipt()
    prediction()
    shortage()
    sourcing()
    resolution()
    # Diffuse stereo room with cross-feed and physical early reflections.
    t = time(2.35)
    for ch in range(2):
        ir = band(rng.standard_normal(len(t)), 298, 5600) * np.exp(-3.2 * t)
        ir[t < 0.033] = 0
        ir *= 0.76 / np.linalg.norm(ir)
        for delay, gain in ((0.019, 0.19), (0.037, 0.18), (0.063, 0.13), (0.085, 0.11)):
            ir[int((delay + 0.005 * ch) * RATE)] += gain
        source = room[ch] * 0.72 + room[1 - ch] * 0.45
        reverb = signal.oaconvolve(source, ir.astype("f"))[:N]
        for trigger in (157.93, 235.0):
            a = round((trigger - 0.38) * RATE)
            b = round((trigger + 0.18) * RATE)
            reverb[a:b] *= (
                np.interp(time(0.56), [0, 0.34, 0.38, 0.56], [1, 0.04, 0.06, 1]) ** 2
            )
        # The relay hits dead centre. Keep the narrow plate tail stable in mono.
        a, b = round(158.11 * RATE), round(161.42 * RATE)
        reverb[a:b] *= np.interp(
            time(3.31), [0, 0.035, 0.68, 2.9, 3.31], [1, 0.34, 0.53, 0.53, 1.0]
        )
        gain = np.interp(
            np.arange(N) / RATE,
            [
                0,
                16,
                16.25,
                16.53,
                17.45,
                59.7,
                62.0,
                94.0,
                99.0,
                109.0,
                111.0,
                130.0,
                138.0,
                140.0,
                142.0,
                153.0,
                157.0,
                162.0,
                164.0,
                181.0,
                190.0,
                201.0,
                203.0,
                213.0,
                233.0,
                235.0,
                237.0,
                238.0,
            ],
            [
                1,
                1,
                0.24,
                0.38,
                1,
                1,
                0.97,
                1,
                1,
                0.71,
                1.0,
                0.98,
                0.97,
                0.87,
                0.95,
                1.0,
                1,
                0.9,
                0.95,
                1.0,
                0.93,
                1.0,
                1.0,
                0.97,
                0.99,
                0.96,
                0.8,
                0.0,
            ],
        )
        x = music[ch] * gain + reverb * 0.89 + foley[ch]
        x = band(x, 31, 16600)
        music[ch] = np.tanh(x * 1.53)
    # Preserve the shape of the transient when the motor cuts.
    music[:, -RATE:] *= np.cos(np.linspace(0, np.pi / 2, RATE)) ** 2
    music[:, :960] *= np.linspace(0, 1, 960)
    music[:] *= 0.84 / np.max(np.abs(music))
    assert np.isfinite(music).all()
    print(
        f"Stereo {RATE} Hz, {END} s, peak {20 * np.log10(abs(music).max()):.1f} dBFS, "
        f"RMS {10 * np.log10((music * music).mean()):.1f} dBFS"
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    write(out, RATE, np.round(music.T * 32767).astype("<i2"))


if __name__ == "__main__":
    render(Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/w5/score.wav"))
