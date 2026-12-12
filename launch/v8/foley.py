"""Match the flight pass, stock recovery and supplier decision to the V7 soundstage."""

import numpy as np
from scipy import signal

from launch.v7.foley import effects as original


def effects(rate, duration):
    out = original(rate, duration)

    def at(t):
        return round(rate * t)

    # Preserve the return of the score at 178 and the complete tyre match cut.
    # Lift the isolated V7 mechanical cues into the new picture positions.
    source = out[at(178) : at(201.8)].copy()
    out[at(178.89) : at(201.8)] = 0

    def cue(start, stop, target, gain=1):
        segment = source[at(start - 178) : at(stop - 178)].copy()
        size = at(0.012)
        segment[:size] *= np.linspace(0, 1, size)[:, None]
        segment[-size:] *= np.linspace(1, 0, size)[:, None]
        i = at(target)
        out[i : i + len(segment)] += gain * segment

    cue(182.37, 183.65, 182.74, 0.94)
    cue(183.67, 184.95, 184.04, 0.83)
    cue(178.9, 180.7, 185.55, 0.86)
    cue(186.6, 187.62, 190.51, 0.91)
    cue(190.1, 194.29, 193.33)
    cue(194.55, 195.55, 197.67)
    cue(200.08, 200.31, 199.12, 0.69)

    # A quiet left-to-right pass. A falling turbine pitch emerges above the
    # low wake just before the camera pulls back. Keep the centre for speech.
    rng = np.random.default_rng(12828)
    t = np.arange(at(4.79)) / rate

    def air(lo, hi):
        filt = signal.butter(2, [lo, hi], btype="bandpass", fs=rate, output="sos")
        a = signal.sosfilt(filt, rng.normal(size=len(t)))
        return a / np.std(a)

    pan = 0.74 * np.tanh((t - 1.98) * 0.95)
    envelope = np.sin(np.pi * t / t[-1]) ** 1.25 / (1 + 0.43 * (t - 2.27) ** 2)
    src = 104 - 27 * np.tanh((t - 2.48) * 1.78)
    phase = 2 * np.pi * np.cumsum(src) / rate
    rotor = np.sin(phase) + 0.51 * np.sin(phase * 1.995) + 0.25 * np.sin(phase * 6.02)
    rumble = air(51, 214)
    for i, side in enumerate((-1, 1)):
        turbine = (
            0.54 * rotor
            + 0.42 * rumble
            + 0.32 * air(169, 497)
            + 0.18 * air(440, 1712)
            + 0.052 * air(2500, 6400)
        )
        layer = envelope * np.sqrt(1 + pan * side) * turbine
        out[at(178) : at(178) + len(t), i] += layer * 0.039

    # Resolve the original three-note motif when the stock lasts to day 14.
    for i, hz in enumerate((293.66, 440, 587.33)):
        t = np.arange(at(1.34)) / rate
        lo = at(184.19 + 0.078 * i)
        key = np.minimum(t / 0.014, 1) * np.exp(-5 * t)
        note = np.sin(2 * np.pi * hz * t) * key
        out[lo : lo + len(t)] += 0.022 * note[:, None] * np.array([0.78, 1.05])
    return out
