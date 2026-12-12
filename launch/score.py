"""Original 298-second Walter score. Synthesis only, no samples or network.

    python score.py [/tmp/waltercut/score.wav]

Requires Python 3.10+, NumPy and SciPy. Cue positions are in film seconds.
The independent voice stem is mixed in the final export.
"""
from functools import lru_cache
from pathlib import Path
import math
import sys

import numpy as np
from scipy import signal
from scipy.io.wavfile import write

RATE, END = 48000, 298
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


def put(at, x, gain, pan=0, wet=.25, bus=music):
    start = int(round(at * RATE))
    if start >= N:
        return
    x = x[max(-start, 0):N - start] * gain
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
    t = time(min(5., 3.1 * (300 / f) ** .34) if felt else 1.65)
    harmonics = ((1, 1.), (2, .54), (3, .19), (4, .11), (5, .075), (6, .024), (7, .019)) if felt else (
        (1, 1.), (2, .29), (3, .12), (4.013, .05), (5.03, .025))
    x = np.zeros_like(t)
    for h, amp in harmonics:
        phase = TAU * f * h * (1 + .00008 * h ** 2) * t
        decay = ((1.2 if felt else .48) * (260 / f) ** .31) / h ** .65
        wave = np.sin(phase + .04 * h)
        if felt:
            wave += .48 * np.sin(phase * 1.00096)
        x += amp * wave * np.exp(-t / decay)
    x *= shape(t, .0035 if felt else .011, .22)
    x += .11 * breath(t, 290, 2100) * np.exp(-t / .03) * shape(t, .002, .02)
    return x.astype("f")


def piano(at, note, amt, pan=0, felt=True, echo=False):
    x = keys(note, "felt" if felt else "pluck")
    gain = amt * (.117 if felt else .139) * min(1.05, (300 / hz(note)) ** .15)
    put(at, x, gain, pan, .41)
    if echo:
        for i, d in enumerate((.375, .75, 1.125)):
            put(at + d, x, gain * .33 ** (i + 1), (.59, -.49, .23)[i], .60)


# A slowly changing bowed choir. Three detuned voices per side, independent
# vibrato and phase, with the highest harmonics softened above the speech band.
@lru_cache(maxsize=80)
def bow(note, side):
    f = hz(note)
    t = time(7.5)
    x = np.zeros_like(t)
    for n in range(3):
        q = rng.uniform(0, TAU, 5)
        cents = (n - 1) * 6 + rng.uniform(-3., 3.) + side * 2
        vibrato = .00133 * np.sin(TAU * rng.uniform(4.1, 5.3) * t + q[0])
        drift = .00112 * np.sin(TAU * rng.uniform(.26, .64) * t + q[1])
        phase = np.cumsum((1 + vibrato + drift) * (f * TAU / RATE * 2 ** (cents / 1200)))
        v = (np.sin(phase + q[2]) + .46 * np.sin(2 * phase + q[3])
             + .25 * np.sin(3 * phase + q[4]) + .12 * np.sin(4 * phase + q[0])
             + .08 * np.sin(5 * phase + q[1]) + .05 * np.sin(6 * phase + q[2]))
        x += v * (1 + .16 * np.sin(TAU * .7 * t + q[2]))
    x += .065 * breath(t, 750, 3600)
    return norm(band(x, 90, 2150)).astype("f")


def strings(at, chord, length, amount, swell=.7, release=1.1):
    t = time(length + release)
    env = shape(t, swell, release) * (.8 + .2 * np.sin(t * np.pi / (length + release)))
    for i, note in enumerate(chord):
        for side in (-1, 1):
            x = bow(note, side)
            s = rng.integers(0, len(x) - len(t))
            gain = amount * .046 / math.sqrt(len(chord)) * (1 - i * .06)
            put(at + .027 * i, x[s:s + len(t)] * env, gain, .73 * side, .39)


def bass(at, note, length, amount, attack=.07):
    t = time(length + .13)
    p = t * TAU * hz(note)
    x = np.sin(p) + .36 * np.sin(2 * p + .08) + .12 * np.sin(3 * p)
    x += .055 * np.sin(5 * p + .24) * np.exp(-t / .11)
    put(at, x * shape(t, attack, .13) * (.6 + .4 * np.exp(-t / .35)), amount * .228, 0, .04)


def click(at, gain, pan=0, base=1250, length=.06):
    t = time(length)
    noise = breath(t, base * .72, base * 5)
    x = (.7 * np.sin(TAU * base * t) + .4 * np.sin(TAU * base * 2.45 * t)
         + .72 * noise) * np.exp(-7 * t / length)
    put(at, x * shape(t, .0005, .005), gain * .28, pan, .18, foley)


def impact(at, gain, root=38):
    t = time(2.75)
    p = TAU * (hz(root) * t + 6.4 * (1 - np.exp(-t / .093)))
    sub = (np.sin(p) + .23 * np.sin(2 * p) + .08 * np.sin(3 * p)) * np.exp(-t / .56)
    thump = breath(t, 80, 320) * np.exp(-t / .18)
    crack = breath(t, 190, 4500) * np.exp(-t / .044)
    x = (sub + .45 * thump + .25 * crack) * shape(t, .003, .3)
    put(at, x, gain * .76, 0, .32, foley)
    for side in (-1, 1):
        put(at + .008, breath(t, 85, 560) * shape(t, .018, .45) * np.exp(-t / .42),
            gain * .118, side * .76, .50, foley)


def sweep(at, gain, pre=.62, post=.52, pan=.67, dark=False):
    # Doppler-shaped bandpass passes from left to right or vice versa.
    t = time(pre + post)
    for side in (-1, 1):
        dt = t - pre - side * .07
        e = np.where(dt < 0, np.exp(dt * 4.2 / pre), np.exp(-dt * 3 / post))
        low = breath(t, 85, 570 if dark else 1240)
        high = breath(t, 1200, 6700)
        frequency = 72 + 290 / (1 + np.exp(dt * 10))
        tone = np.sin(TAU * np.cumsum(frequency) / RATE)
        x = (low + high * e * (.09 if dark else .26) + tone * .32) * e
        put(at - pre, x * shape(t, .12, .21), gain * .118, side * pan, .38, foley)


def engine(at, length, gain, rpm0, rpm1, pan=.66):
    t = time(length)
    r = t / length
    rev = rpm0 + (rpm1 - rpm0) * r + 29 * np.sin(r * TAU)
    p = TAU * np.cumsum(rev * .05) / RATE
    x = np.sin(p) + .36 * np.sin(p * 2) + .19 * np.sin(p * 3 + .24)
    x += .52 * breath(t, 62, 275) + .11 * breath(t, 800, 3600)
    env = shape(t, length * .35, length * .37)
    for side in (-1, 1):
        put(at, x * env * ((1 - r) if side < 0 else r), .137 * gain, side * pan, .15, foley)


def harbor(at, duration, level):
    """Port atmosphere and a distant two-pipe ship whistle."""
    t = time(duration)
    for side in (-1, 1):
        waves = breath(t, 260, 1840) + .21 * breath(t, 1900, 6200)
        shore = .48 + .52 * np.sin(t * 3.2 + side * .56) ** 2
        put(at, waves * shore * shape(t, .35, .76), .022 * level, side * .77, .31, foley)
    p = TAU * (146.8 * t - .09 * t ** 2 + .013 * np.sin(12 * t))
    whistle = np.sin(p) + .59 * np.sin(p * 1.498) + .36 * np.sin(2 * p) + .13 * np.sin(3 * p)
    put(at + .15, whistle * shape(t, .39, duration - .8), .039 * level, -.35, .67, foley)


def kick(at, gain):
    t = time(.54)
    p = TAU * (55 * t + 2.27 * (1 - np.exp(-t / .026)))
    x = np.sin(p) + .15 * np.sin(2 * p) + .1 * breath(t, 500, 3000) * np.exp(-t / .006)
    put(at, x * shape(t, .002, .06) * np.exp(-t / .119), .345 * gain, 0, .11)


def tick(at, gain, pan=0, rim=False):
    t = time(.16 if rim else .09)
    x = breath(t, 1650, 6650) if rim else breath(t, 6500, 11100)
    if rim:
        x += 1.4 * np.sin(TAU * 340 * t) + .57 * np.sin(TAU * 730 * t)
    put(at, x * shape(t, .001, .01) * np.exp(-6 * t / t[-1]),
        gain * (.082 if rim else .050), pan, .27)


# Bass note, keyboard voicing. A common upper E connects the harmony.
CHORDS = {
    "D": (38, (54, 57, 62, 64, 69)), "D/F#": (30, (50, 57, 62, 64, 69)),
    "G": (31, (50, 57, 59, 66, 69)), "G6": (31, (50, 55, 59, 64, 69)),
    "Bm": (35, (54, 57, 62, 66, 71)), "Bm9": (35, (50, 54, 57, 61, 66)),
    "A": (33, (52, 57, 61, 64, 69)), "As": (33, (52, 57, 62, 64, 69)),
    "Em": (40, (52, 55, 59, 62, 66)), "F#m": (30, (52, 57, 61, 66, 69)),
    "C": (36, (52, 55, 59, 62, 67)), "D/A": (33, (54, 57, 62, 64, 69)),
    "Ds": (38, (50, 57, 62, 64, 69)),
}


def phrase(at, sequence, amount=1., pulse=0., pattern=None, meter=2., shimmer=False):
    """Tie the harmony across edits. Meter is the length of one bar in seconds."""
    for bar, name in enumerate(sequence.split()):
        b = at + bar * meter
        root, voicing = CHORDS[name]
        strings(b - .18, voicing, meter + .04, amount, .83, .78)
        bass(b, root, meter - .115, amount * .88)
        if not pattern:
            piano(b, voicing[0], amount * .57, -.31)
            piano(b + .029, voicing[2], amount * .52, .28)
        else:
            for j, k in enumerate(pattern):
                if k is None:
                    continue
                onset = b + j * meter / len(pattern) + rng.uniform(-.009, .009)
                note = voicing[k % 5] + (k // 5) * 12
                amt = amount * (.61 if j % 3 == 0 else .38) * rng.uniform(.86, 1.08)
                piano(onset, note, amt, .41 * math.sin(j * 2.1 + bar), not shimmer, j % 4 == 2)
        if pulse:
            for j in (0, 4, 7) if bar % 2 == 1 else (0, 3, 5):
                kick(b + j * meter / 8, pulse * (1. if j == 0 else .59))
            for j in (2, 6):
                tick(b + j * meter / 8 + .006, pulse * .83, .15, True)
            for j in range(1, 8, 2):
                tick(b + j * meter / 8 + rng.uniform(-.005, .005), pulse * (.72 if j != 7 else 1.), -.32)
            if shimmer:
                for j in (3, 7, 9, 15):
                    tick(b + j * meter / 16, pulse * .44, .48)


def theme(at, notes, amount=1.):
    for i, (offset, note) in enumerate(notes):
        piano(at + offset, note, amount * (.87 if i % 2 else 1), .16 * math.sin(i), True, True)


def compose():
    # 00. An unfinished three-note question. The click supplies the downbeat.
    theme(.04, [(0, 62), (.068, 69), (1.1, 76), (2.54, 73)], .82)
    strings(-.38, (50, 57, 61, 64), 3., .43, .9, .56)
    bass(.17, 38, 2.97, .44, .55)
    sweep(3.76, .32, .94, .17, dark=True)
    click(4, 1.06, -.06, 1350, .071)
    click(4.066, .52, -.04, 825, .053)
    sweep(4.30, 1.12, .19, 1.36, dark=True)
    impact(4.30, 1.07, 35)
    strings(4.3, CHORDS["Bm9"][1], 4.3, .97, .44)
    bass(4.43, 35, 4.1, .77, .31)
    for i, note in enumerate((50, 57, 64, 69)):
        at = 4.67 + i * .51
        piano(at, note, .84, -.36 + .23 * i, True, True)
        click(at, .34 - i * .047, -.61 + .34 * i, 616 + 215 * i)
    sweep(6.26, .52, .44, .62)
    sweep(9, .77, 1.18, .77, -.6)
    impact(9, .46, 31)

    # 09. The physical supply chain. A restrained pulse becomes a conveyor.
    phrase(9, "G D/F# Em As", .81, .38, [0, None, 2, 3, None, 1, None, 2])
    theme(9, [(0, 71), (.76, 69), (1.49, 66), (3, 64), (4, 66), (6, 62)], .70)
    engine(9.05, 3.8, .38, 880, 910)
    harbor(9, 3.67, .81)
    engine(12.45, 5.7, .72, 1310, 1930)
    sweep(13, .57, .41, .56, dark=True)
    for at in (14.33, 14.49, 16.15, 16.31):
        click(at, .18, -.4, 509)
    sweep(18, .61, .65, .56)
    phrase(17, "Bm G6 D/F# As", .76, .49, [0, 2, 4, 1, 3, 4, 2, None], shimmer=True)
    theme(17.99, [(0, 73), (.78, 71), (2, 69), (3.49, 66), (5.03, 64)], .67)
    for i in range(7):
        at = 18.4 + i * .47
        click(at, .22, -.53 + .16 * i, 525 + i * 120, .12)
        click(at + .047, .10, .45, 340, .076)
    engine(18, 7., .44, 1340, 3130)
    sweep(21.3, .58, .63, .67)
    sweep(25, .79, .79, .4, dark=True)
    impact(25, .65, 35)
    # The moving line loses power and the rhythm drops away.
    engine(24.6, 2., .77, 2230, 340)
    for i in range(8):
        click(25.15 + .057 * i + .014 * i * i, .48 - .04 * i, .13, 455, .083)
    strings(25, (47, 54, 60, 64), 3.86, .64, .29, .66)
    bass(25.08, 35, 3.43, .77)
    for at, note in ((26.34, 72), (26.64, 71), (27.84, 72), (28.14, 71)):
        t = time(.28)
        p = TAU * hz(note) * t
        put(at, (np.sin(p) + .21 * np.sin(2 * p)) * shape(t, .013, .17), .091, .04, .36, foley)

    # 30. A quieter human scale, with paper and single keystrokes.
    phrase(30, "Bm9 G", .51, meter=4.)
    theme(30.05, [(0, 66), (1.45, 64), (3.95, 62), (5.22, 59), (6.7, 57)], .78)
    for i, at in enumerate((30.12, 31.52, 33.26, 34.68)):
        t = time(.50)
        x = breath(t, 770, 5600) * shape(t, .16, .24)
        x *= .45 + .55 * np.sin(t * 61 + i) ** 6
        put(at, x, .033, .46 * (-1) ** i, .08, foley)
    for i, at in enumerate((32.32, 32.39, 32.57, 32.78, 33.04, 35., 35.10, 36.57, 36.69, 36.87)):
        click(at, .19 if at != 35 else .52, rng.uniform(-.25, .25), rng.uniform(610, 1000), .085)
    sweep(35, .50, .26, .42, -.62)
    piano(35.05, 74, .41, .3, False, True)
    sweep(39, .87, 1.59, .64)
    impact(39, .62, 35)

    # A paper trail becomes a network. Velocity increases as signals converge.
    phrase(39, "Bm9 G D/F# As", .72, .44, [0,2,None,3,4,1,2,3], 2.25, True)
    phrase(48, "Bm Em F#m G D/F# Em A", .70, .52, [1,None,3,4,0,1,None,3], 2, True)
    phrase(62, "G D As Bm9", .63, .28, [0,2,4,None,1,3,2,4])
    phrase(70, "Em G6 Bm A", .73, .57, [0,2,3,None,1,2,4,None])
    phrase(78, "D/A G6 F#m Em", .78, .51, [2,3,4,None,1,2,3,4], 2.5, True)
    for j, at in enumerate((39.5,43.6,48,52.4,57,61.3,69,73.4,78,83,88)):
        for i,note in enumerate(((59, 66, 73), (66, 62), (59, 62, 69), (66, 67, 71))[j%4]):
            k = at + i * .115
            click(k, .21, -.54 + .47 * i, 1200 + i * 250)
            piano(k, note + 12, .43, -.22 + .18 * i, False, i == 0)
        sweep(at, .37, .4, .44, .6 * (-1) ** j)
    theme(43, [(0, 66), (.80, 69), (2, 64), (5, 62), (6, 59), (8, 61),
               (10, 62), (11, 64), (12, 66), (13, 69), (15, 71), (17.2, 69), (19.9, 66)], .59)
    for i in range(13):
        click(57.16 + i * .20, .12, math.sin(i), 980 + 114*i, .044)
    theme(74,[(0, 71), (.5, 74), (1.5, 76), (3, 73), (4, 69), (7, 64), (9.5, 61), (10.4, 59)], .71)
    # Rotor follow-up and the buyer's bilingual question.
    phrase(88, "G6 D/F# Bm9 Em", .62, meter=4)
    theme(88,[(0,66),(2,64),(4,61),(7,64),(8,62),(11,69),(13,67)],.58)
    for at in (36, 39.41, 88.97, 91.14, 93.25, 99.3, 110.83, 116.9, 117.52,
               121.26, 124.55, 140.2, 150.6, 152.93, 164.82, 181.15, 182.73,
               186.93, 189.33, 217, 229.95, 231.7, 239.77):
        click(at,.5, .15*math.sin(at), 1340, .076)
    for i in range(24):
        click(94.6+i*.083,.12,math.sin(i)*.27,600 + i%3*140,.04)
    sweep(104,.75,.9,.51, dark=True)
    impact(104,.6,36)
    engine(104,4.2,.46,870,820)
    harbor(104,3.8,.93)
    phrase(104,"C Bm",.7)
    # Port switch. Transfer the heartbeat to the graph and slow at the zero crossing.
    phrase(108,"G D/F# As Bm Em G D/A A Bm",.69,.55,[1,None,2,4,1,0,2,3],shimmer=True)
    theme(108,[(0,69),(1,74),(3,73),(5,69),(8,66),(8.5,61),(9,64),(11,69),(13,67),(15,64)],.74)
    for at in (108,111,117,121.35,126,133.7,138.5,142,146,153,158,163,169,173,177,183,187,190):
        sweep(at,.45,.59,.56,.63*math.sin(at))
    impact(121.35,.49,35)
    phrase(126,"Bm9 F#m G As", .72,.26, [0,2,4,1,3,4,2,None])
    for i in range(22):
        tick(126.47 + .33*i, .21 + i*.019, -.6 + .055*i, True)
    bass(134,35,3.6,.6)
    impact(134,.47,35)
    theme(134,[(0,71),(1,66),(3,64),(5,59),(6.1,62)],.89)
    strings(137,CHORDS["Em"][1],4.7,.74)
    # Recover stock. The first phrase returns over the drawing check.
    phrase(142, "G D/F# Bm Em", .69,.33,[0,None,1,4,2,3,4,1],meter=2.75)
    phrase(153, "A D G6 As",.76,.31,[0,3,None,4,3,4,1,0],meter=2.5)
    theme(153,[(0,62),(.13,66),(.25,69),(.46,74),(2,71),(4,66),(6,62)],.84)
    phrase(163, "Bm G6 D/F# A Em",.68,.46,[1,3,2,None,4,3,2,None])
    phrase(173, "Bm G Em F#m D/A As G",.69,.51,[1,0,4,1,2,None,3,4],1.5,True)
    phrase(183.5,"D/A G6 As",.72,.44,[0,None,3,4,3,2,1,4],3.5)
    theme(178,[(0,66),(.75,62),(3,67),(6,69),(6.35,71),(7,74),(9,71),(10,67),(12,64),(15,61)],.78)
    sweep(194, .63, .73, .36)
    phrase(194, "Bm9 Bm C As", .78, .29, [0, None, None, 1, 3, None, 2, None])
    for s, n in ((194, 71), (197.8, 72)):
        click(s, .46, 0, 899)
        piano(s + .01, n, .94, .1, False, True)
        piano(s + .24, n - 12, .54, -.1, False)
    for i in range(6):
        click(199.4 + .25 * i, .17 + i * .016, -.56 + i * .22, 670 + 155 * i)
    sweep(202, .93, 1.24, 1.1, -.62, True)
    impact(202, .85, 31)

    # 202. Physical parts retract. A reversed piano bloom leads to the answer.
    phrase(202, "G As", .80, meter=2.5)
    theme(202.01, [(0, 66), (.97, 64), (2.49, 62), (3.27, 57)], .77)
    sweep(207, .78, 1.04, .6)
    phrase(207, "D/A A", .73, .35, [0, None, 2, 3, 4, 3, 2, 1], shimmer=True)
    for i, note in enumerate((69, 64, 57, 50)):
        s = 207.37 + .68 * i
        click(s, .24, .38 - .22 * i, 1070 - 143 * i)
        piano(s, note, .54, .38 - .22 * i)
    for note in (50, 57, 62, 66):
        x = keys(note, "felt")[::-1]
        put(210.88 - len(x) / RATE, x, .045, rng.uniform(-.52, .52), .23)
    sweep(210.87, .74, 1.21, .29, dark=True)
    click(211, .64, 0, 975, .072)
    impact(211.03, .49, 38)
    phrase(211, "D G A", .71, meter=3.5)
    theme(211.04, [(0, 66), (.76, 69), (1.54, 76), (3, 74), (4.02, 71), (6, 69), (7.5, 64)], .86)
    for i, at in enumerate((212.1, 213.35, 214.53, 216.75)):
        click(at, .17, .24, 870 + 95 * i)
    piano(217, 81, .5, .27, False, True)

    phrase(222, "G6 D/F# Em As G A Bm G", .69, .34, [0,None,2,3,None,1,2,None])
    theme(222, [(0,71),(1.51,69),(3,66),(5,67),(5.75,71),(7,69),(8.5,74),(9.5,71),(10.7,73)], .65)
    sweep(222,.55,.42,.52)
    engine(222,4.25,.25,1600,1810)
    sweep(227,.41,.38,.45)
    phrase(238, "Em D/A Bm As G6", .69,.35,[0,3,4,1,2,None,1,3],2.6)
    sweep(238,.59,.46,.74)
    for i in range(12):
        click(241.5+i*.14,.16,.03*i,710+83*i)
    piano(245.37,69,.68)
    sweep(251,.85,1.3,.89)
    impact(251,.59,35)
    phrase(251, "Bm G D As Bm G6 D A", .88,.62,[0,2,3,4,1,2,4,3],1.875,True)
    theme(251, [(0,74),(.75,73),(1.5,71),(3,69),(4,66),(6,64),(8,66),(8.75,69),(9.5,74),(11,71),(12,69),(13.5,66)],.90)
    for i,note in enumerate((74,71,69,76,74,71)):
        strings(251+1.86*i,[note],1.7,.33,.72,1.05)
    sweep(261,.63,.61,.95,dark=True)
    engine(260.7,5.53,.74,1260,2180)
    phrase(266,"Em G D/F# As Bm D/A G A",.73,.46,[0,None,3,4,1,2,None,3],2.25)
    phrase(284,"G A",.82,.52,[0,2,4,2,1,3],2.5,True)
    for k,n in ((266,71),(271,74),(277,76),(282,78)):
        sweep(k,.46,.57,.53)
        piano(k,n,.7,.29,False,True)
    sweep(289, .75, .94, .77)
    impact(289, .54, 35)
    phrase(289, "Bm G As", .99, .76, [0, 2, 4, 3, 2, 3, 4, 1], shimmer=True)
    theme(289.02, [(0, 74), (.74, 73), (1.51, 71), (2.5, 69), (3.52, 71), (4, 76)], .86)
    for i in range(3):
        sweep(290.33 + 1.41 * i, .39 + .082 * i, .35, .52, (-1) ** i * .7, True)
    for n in (74, 81):
        strings(292.7, [n], 1.51, .41, 1.11, .33)
    # Purposeful half-beat of silence, then the original question resolved.
    for bus in (music, room, foley):
        bus[:, round(294.42 * RATE):] *= np.interp(
            time(END - 294.42), [0, .18, .21], [1, .2, 0])
    impact(295, .59, 38)
    bass(295, 38, 1.72, .66)
    strings(294.98, CHORDS["D"][1], 1.3, .62, .29, 1.34)
    for i, note in enumerate([50, 57, 66, 69, 74]):
        piano(295 + (.04, .065, .10, .25, .51)[i], note, .67, -.32 + .16 * i, True, i == 4)


def render(out):
    compose()
    # Diffuse stereo room with cross-feed and physical early reflections.
    t = time(2.35)
    for ch in range(2):
        ir = band(rng.standard_normal(len(t)), 298, 5000) * np.exp(-3.2 * t)
        ir[t < .033] = 0
        ir *= .73 / np.linalg.norm(ir)
        for delay, gain in ((.019, .19), (.037, .18), (.063, .13), (.085, .11)):
            ir[int((delay + .005 * ch) * RATE)] += gain
        source = room[ch] * .72 + room[1 - ch] * .45
        reverb = signal.oaconvolve(source, ir.astype("f"))[:N]
        reverb[round(294.48 * RATE):round(295.02 * RATE)] *= np.interp(
            time(.54), [0, .28, .52, .54], [1, 0, 0, 1]) ** 2
        # Dim the orchestra briefly to leave room for the opening signature.
        gain = np.interp(np.arange(N) / RATE,
                         [0, 3.57, 3.87, 4.37, 5.6, 24.62, 25.02, 26.77, 200.67, 201.68, 202.74,
                          210.13, 210.88, 211.19, 212.4, 289, 294, 295, 297.05, 298],
                         [1, 1, .06, .35, 1, 1, .43, .93, .93, .15, .95,
                          .95, .53, .53, 1, 1.03, 1, .83, .83, 0])
        x = music[ch] * gain + reverb * .89 + foley[ch]
        x = band(x, 31, 16600)
        # Gentle soft knee. Preserve the differences between room and impacts.
        music[ch] = np.tanh(x * 1.50)
    # The last transient and room tail go to true silence before the final frame.
    music[:, -RATE:] *= np.cos(np.linspace(0, np.pi / 2, RATE)) ** 2
    music[:, :960] *= np.linspace(0, 1, 960)
    music[:] *= .84 / np.max(np.abs(music))
    assert np.isfinite(music).all()
    print(f"Stereo {RATE} Hz, {END} s, peak {20*np.log10(abs(music).max()):.1f} dBFS, "
          f"RMS {10*np.log10((music*music).mean()):.1f} dBFS")
    out.parent.mkdir(parents=True, exist_ok=True)
    write(out, RATE, np.round(music.T * 32767).astype('<i2'))


if __name__ == "__main__":
    render(Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/waltercut/score.wav"))
