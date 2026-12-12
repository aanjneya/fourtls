"""Original 174-second Walter score. Synthesis only, no samples or network.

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

RATE, END = 48000, 174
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
    # The receipt. Two clicks mark the promise and the requested date.
    engine(.01, 5.1, .53, 780, 1790)
    theme(.04, [(0, 62), (.068, 69), (1.1, 76), (2.54, 73)], .82)
    strings(-.38, (50, 57, 61, 64), 4.7, .52, .9, .56)
    bass(.17, 38, 4.47, .44, .55)
    sweep(5.2, .82, .74, .41, dark=True)
    phrase(5.2, "Bm9 G6 Em As", .71, .1, meter=1.8)
    for i, t in enumerate([5.48, 6.77, 8.53, 10.51]):
        click(t, .5, -.43 + .26*i, 760+160*i)
        piano(t, [66, 74, 69, 64][i], .75, .21, False, True)
    for i in range(19):
        click(8.81+.084*i, .105, .52-.053*i, 1210-24*i, .04)
    sweep(12.4, .58, .92, .48)
    strings(12.3, CHORDS['D'][1], 3.65, .71, .53, .42)
    theme(12.4, [(0, 66), (.80, 69), (2, 64)], .66)
    click(16.34, .94, -.43, 1230)
    sweep(16.95, 1., .49, .85, dark=True)
    impact(17., .95, 35)
    phrase(16.5, "Bm G6 D/F# As Bm", .82, .39, [0,2,4,1,3,4,2,None], shimmer=True)
    for i in range(3):
        piano(17.16 + i*.47, [62, 69, 76][i], .68, -.3 + .3*i, False, True)
    engine(21.3, 5.55, .4, 980, 2900)
    theme(21.5, [(0, 73), (.78, 71), (2, 69), (3.49, 66), (4.93, 64)], .64)
    for i in range(7):
        click(21.78 + i * .43, .22, -.53 + .16 * i, 525 + i * 120, .12)
    # Paper, scan, then a short run of clicks tied to the buyer's actions.
    sweep(27, .73, .63, .37)
    phrase(27, "Bm9 G D/F# As", .62, .29, [0, None, 2, 3, None, 1, None, 2])
    for i, at in enumerate((27,27.38,28.76,31.43)):
        t = time(.45)
        x = breath(t, 770, 5600) * shape(t, .16, .24)
        put(at, x*(.45+.55*np.sin(t*61+i)**6), .038, .45*(-1)**i, .08, foley)
    phrase(35, 'Em G6 As', .7, .23, meter=3.)
    for at in (28.86,32.24,32.5,32.69,32.84,33.42,35.04,37.2,39.6,41.4):
        click(at, .49, rng.uniform(-.3,.3), rng.uniform(830,1300))
    # Each new supplier adds an octave to the receipt pattern.
    phrase(44, 'Bm G D/F# As Em G6 Bm A D', .77, .46, [0,2,3,None,1,2,4,None],2,True)
    theme(44, [(0, 66),(.8,69),(2,64),(5,62),(6,59),(8,61),(10,62),(11,64),(12,66),(13,69),(15,71),(17.2,69)], .66)
    for at,n in ((44,32),(49.4,8),(55,34)):
        for i in range(n):
            click(at + i * (2.23/n), .097, math.sin(i), 630+i*52, .038)
    phrase(62, "G D As", .61, .22)
    phrase(68, "D/A G6 F#m Em Bm9 As", .76, .5, [2,3,4,None,1,2,3,4], 2.5, True)
    strings(83, CHORDS['Em'][1], 3.84, .6)
    piano(84, 64, .89, -.34, False, True)
    phrase(87, "Bm Em F#m G D/F# Em A G6 Bm As", .7, .48, [1,None,3,4,0,1,None,3], 2, True)
    for j, at in enumerate((21.46,31.4,37,44,49.6,55,62.2,68,73.5,79,87,91,95,101,107)):
        for i,note in enumerate(((59, 66, 73), (66, 62), (59, 62, 69), (66, 67, 71))[j%4]):
            k = at + i * .115
            click(k, .19, -.54 + .47 * i, 1200 + i * 250)
            piano(k, note + 12, .39, -.22 + .18 * i, False, i == 0)
        sweep(at, .47, .54, .42, .6 * (-1) ** j)
    # One common port, then the day when the last impeller is used.
    harbor(107, 5.17, 1.)
    phrase(107, "D G6 Bm A Em G", .69, .34, [0,1,None,3,4,None,2,1])
    for at in (114.13,117.65):
        click(at,.71,.24)
    phrase(119, "Bm9 Bm C As Em", .78, .35, [0, None, None, 1, 3, None, 2, None])
    sweep(119.5, .82, .74, .65)
    for j in range(14):
        tick(120.09 + .425*j, .47, -.48+j*.07)
    impact(124.58, .74, 35)
    for at,n in [(129.56,71),(133.57,72)]:
        click(at,.56,.27,915)
        piano(at+.028,n,.86,.1,False,True)
    phrase(129, "Bm9 G Em As", .69, .31, [0,1,None,3,4,None,3,2], 2.4)
    sweep(137.99, .61, 1.21, .5, dark=True)
    phrase(138.6, "D G D/F# As Bm9", .74, .43, [1,0,4,1,2,None,3,4],2,True)
    for at in (140.02,142.1,143.64,144.1,144.41,145.21):
        click(at, .42, -.14, rng.uniform(870,1280))
    # Resolution. The motor returns to speed and the theme resolves in D.
    engine(148.42, 5.45, .47, 710, 1630)
    phrase(148.6,"G6 Em G A D/F# G D/A As D",.77,.5,[1,None,3,4,0,1,2,3],2.42,True)
    theme(148.68,[(0,66),(1,62),(3,67),(6,69),(6.35,71),(7,74),(9,71),(10,67),(12,64),(15,61),(17,69),(19,74)],.76)
    for at in (148.5,153.8,162.35,166.4):
        sweep(at,.67,.67,.56,-.63)
    engine(162.6,7.88,.43,2660,1320)
    for bus in (music,room,foley):
        bus[:, round(170.42*RATE):] *= np.interp(time(END-170.42),[0,.18,.21],[1,.2,0])
    impact(171,.59,38)
    bass(171,38,1.72,.66)
    strings(170.98,CHORDS["D"][1],1.3,.62,.29,1.34)
    for i,note in enumerate([50,57,66,69,74]):
        piano(171+(.04,.065,.10,.25,.51)[i],note,.67,-.32+.16*i,True,i==4)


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
        reverb[round(170.48 * RATE):round(171.02 * RATE)] *= np.interp(
            time(.54), [0, .28, .52, .54], [1, 0, 0, 1]) ** 2
        gain = np.interp(np.arange(N) / RATE,
                         [0, 16, 16.25, 16.53, 17.45, 83, 84, 87, 124.3, 124.6, 126, 170, 171, 173, 174],
                         [1, 1, .24, .38, 1, 1, .65, 1, .96, .4, .93, 1, .83, .83, 0])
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
