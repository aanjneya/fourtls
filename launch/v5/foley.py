"""Picture-synchronous sound, synthesized at the mix rate. All cues in seconds."""

import numpy as np
from scipy import signal


def effects(rate, duration):
    out = np.zeros((rate * duration, 2), np.float32)
    rng = np.random.default_rng(12827)
    pi = np.pi

    def times(length):
        return np.arange(round(rate * length)) / rate

    def wave(freq, t):
        return np.sin(2 * pi * np.cumsum(freq + 0 * t) / rate)

    def air(t, low=140, high=2000):
        filt = signal.butter(2, [low, high], btype="band", fs=rate, output="sos")
        x = signal.sosfilt(filt, rng.standard_normal(len(t)))
        return x / (x.std() + 1.0e-9)

    def place(at, x, db, pan=0, space=False):
        # Normalize peaks before the dialogue ride. Use a short stereo early
        # reflection for metals, with the direct signal preserved in mono.
        i = round(rate * at)
        n = min(len(x), len(out) - i)
        if n < 12:
            return
        y = x[:n].copy()
        size = min(120, n // 5)
        y[:size] *= np.linspace(0, 1, size)
        y[-size:] *= np.linspace(1, 0, size)
        y *= 10 ** (db / 20) / (max(abs(y).max(), 1.0e-12))
        p = np.linspace(*pan, n) if isinstance(pan, tuple) else pan
        out[i : i + n, 0] += y * np.sqrt(1 - p)
        out[i : i + n, 1] += y * np.sqrt(1 + p)
        if space:
            for j, (delay, gain) in enumerate(
                [(0.027, 0.16), (0.049, 0.11), (0.093, 0.08), (0.153, 0.05)]
            ):
                pos = i + round(delay * rate)
                m = min(n, len(out) - pos)
                if m > 0:
                    out[pos : pos + m, j % 2] += gain * y[:m]

    def bell(at, hz, db=-25, decay=0.18, pan=0):
        t = times(4.5 * decay)
        x = (
            wave(hz, t)
            + 0.27 * wave(hz * 2.013, t) * np.exp(-t / decay)
            + 0.17 * wave(3.43 * hz, t) * np.exp(-2 * t / decay)
        )
        place(
            at,
            (x + 0.25 * air(t, 900, 5700) * np.exp(-220 * t)) * np.exp(-t / decay),
            db,
            pan,
            True,
        )

    def hit(at, db=-17, freq=56, pan=0):
        t = times(0.82)
        x = (
            wave(freq + 137 * np.exp(-56 * t), t) + 0.38 * wave(1.995 * freq, t)
        ) * np.exp(-8 * t)
        x += 0.49 * air(t, 310, 1970) * np.exp(-72 * t) + 0.21 * air(
            t, 70, 230
        ) * np.exp(-14 * t)
        place(at, np.tanh(1.05 * x), db, pan, True)

    def click(at, db=-23, pan=0, weight=1):
        t = times(0.18)
        x = air(t, 780 / weight, 4550 / weight) * np.exp(-128 * t / weight)
        x += 0.84 * wave(653 / weight, t) * np.exp(-54 * t / weight)
        place(at, x, db, pan)

    def arc(at, d, db=-22, pan=(-0.65, 0.65), f=155):
        # Doppler sweep falls away beyond the camera.
        t = times(d)
        q = t / d
        x = (
            air(t, f, 4 * f)
            + 0.19 * air(t, 6 * f, 16 * f)
            + 0.55 * wave(1.26 * f / (0.48 + q), t)
        )
        place(at, x * (np.sin(q * pi) ** 2 / (1 + (q - 0.59) ** 2 * 40)), db, pan, True)

    def machine(at, d, db, rev):
        t = times(d)
        q = t / d
        hz = rev * (0.71 + 0.49 * np.sin(q * 2.33) + 0.025 * np.sin(2 * pi * t * 1.1))
        x = wave(hz, t) + 0.53 * wave(hz * 2.01, t) + 0.23 * wave(hz * 5, t)
        x += 0.52 * air(t, 62, 220) + 0.28 * air(t, 390, 1440) * (
            0.62 + 0.38 * wave(hz / 2, t)
        )
        place(at, x * np.clip((1 - q) * 4, 0, 1), db, (-0.22, 0.25))

    # Two belts rolling, then power cuts. Leave the day 12 question dry.
    machine(0, 3.54, -16, 75)
    for i in range(13):
        click(0.11 + i * 0.236, -23 + i * 0.18, 0.32 * (-1) ** i, 2.1)
    hit(0.014, -12, 49)
    arc(0.21, 1.21, -17)
    hit(1.28, -17, 73)
    t = times(0.69)
    place(
        2.94,
        (wave(780 * (1 - t / 0.7) ** 2 + 69, t) + 0.72 * air(t, 250, 1950))
        * np.sin(pi * t / 0.69),
        -23,
        (0.4, -0.25),
    )
    hit(3.49, -15, 47)
    arc(4.81, 0.78, -17, (0.51, -0.47), 116)
    hit(5.2, -12, 55)
    machine(5.21, 3.05, -22, 115)
    arc(6.34, 1.39, -20)
    arc(8.06, 0.39, -17, (0.16, -0.17), 596)
    click(10.21, -19, 0, 1.6)
    hit(12.51, -19, 73)
    arc(14.86, 1.26, -18, (0.26, -0.32), 180)
    for i, hz in enumerate((293.66, 440, 587.33)):
        bell(15.63 + 0.57 * i, hz, -24, 0.38, (-0.24, 0.24, 0)[i])
    # The physical layer has weight. The higher two layers share the harmonic
    # signature that returns when the network converges on Yantian.
    hit(19.51, -15, 55)
    for j, f in enumerate((146.83, 220, 293.66)):
        a = 19.84 + 1.53 * j
        arc(a - 0.49, 1.06, -22, (-0.45, 0.24), 130 + 61 * j)
        bell(a, f, -24, 0.31)
    for at in (24.31, 26.49, 27.75, 31.7, 33.66, 35.6, 36.69):
        click(at, -19, 0.09, 1.33)
    bell(35.62, 440, -24, 0.22, -0.38)
    bell(36.69, 293.66, -21, 0.28, 0.4)
    arc(37.38, 1.22, -16, (0.41, -0.41))
    # Each delivery becomes one light. Fast transients give the three
    # different counts a rhythm even when the viewer is following the text.
    for j, at in enumerate([40.05, 42.06, 43.25]):
        bell(at, [440, 523.25, 587.33][j], -24, 0.17, 0.27)
    for at, d, n in [
        (44, 2.07, 32),
        (50.66, 2.19, 21),
        (55.77, 3.02, 13),
        (64.14, 2.5, 24),
    ]:
        for i, u in enumerate(np.linspace(0, 1, n)):
            click(at + u * d, -29 + u * 5, -0.51 + 0.97 * u, 1.4 - 0.54 * u)
        bell(at + d, 293.66 if n in (32, 13) else 440, -24, 0.25)
    arc(60.84, 1.39, -21)
    arc(72.57, 1.49, -15, (0.56, -0.56), 181)
    for i, at in enumerate([75.6 + j * 0.18 for j in range(8)] + [85.94, 86.65]):
        pan = -0.46 + 0.1 * i
        click(at, -20, pan, 2.4)
        hit(at + 0.006, -23 if i < 8 else -18, 88 - i * 1.65, pan)
    bell(87.11, 587.33, -25, 0.32)
    for i, at in enumerate((89.29, 91.13, 92.96)):
        arc(at - 0.12, 1.53, -23, ((-0.7 if i == 0 else 0.7), 0), 190 + i * 37)
        bell(at + 0.88, (293.66, 349.23, 440)[i], -25, 0.35)
    for i in range(12):
        click(98.33 + i * 0.25, -27, 0.17 * (-1) ** i)
    # First two negotiation attempts failed. Only the last three light up.
    for i in range(5):
        a = 109.7 + i * 0.75
        click(a, -21, -0.37, 1.5)
        if i >= 2:
            bell(a + 0.01, (440, 523.25, 587.33)[i - 2], -24, 0.14, -0.27)
    arc(118.07, 1.06, -19, (0.78, -0.4))
    for j in range(9):
        click(120.54 + j * 0.5, -25, -0.28, 1.9)
    for j in range(3):
        arc(125.98 + j * 0.25, 0.44, -22, (-0.52, -0.08), 471)
    arc(131.32, 1.11, -19, (-0.26, 0.53), 320)
    bell(132.11, 440, -25, 0.31)
    # The profiles lift into separate forecasts. Two glissandi meet at the
    # port, converging in frequency and location.
    arc(137.64, 1.53, -16)
    hit(138.48, -14, 49)
    for i, side in enumerate((-0.52, 0.52)):
        for j in range(12):
            click(140.06 + 0.23 * i + 0.16 * j, -26, side, 1.45 - 0.05 * j)
        bell(142.41 + 0.28 * i, 293.66 if i == 0 else 440, -21, 0.43, side)
    arc(145.82, 1.34, -16, (0.36, -0.45))
    for j in range(4):
        bell(147.53 + 0.67 * j, (440, 349, 587, 293)[j], -25, 0.19, 0.57 * (-1) ** j)
    hit(150.96, -18, 73)
    t = times(2.94)
    w = t / t[-1]
    for side in (-1, 1):
        hz = 146.83 * (1 + 0.34 * side * (1 - w) ** 2)
        place(
            152.37,
            (wave(hz, t) + 0.35 * wave(2.01 * hz, t) + 0.28 * air(t, 128, 640))
            * np.sin(w * pi) ** 0.75,
            -25,
            (side * 0.89, 0),
        )
    hit(155.12, -17, 73)
    arc(156.08, 1.37, -16, (-0.53, 0.32), 105)
    # Foam and a distant two-pipe whistle underneath the ship.
    t = times(3.21)
    for side in (-0.64, 0.64):
        place(
            156.69,
            air(t, 370, 3330) * (1.2 + 0.49 * np.cos(t * 7)) * np.sin(pi * t / 3.21),
            -25,
            side,
        )
    t = times(2.59)
    u = 109.5 - 0.61 * t + 0.21 * np.sin(6 * t)
    horn = sum(
        wave(u * ratio, t) * amp
        for ratio, amp in [(1, 1), (1.5, 0.51), (2.01, 0.26), (3.01, 0.19)]
    )
    place(
        157.15,
        horn * np.minimum(1, t / 0.35) * np.minimum(1, (2.59 - t) / 1.34),
        -24,
        (-0.32, 0.19),
        True,
    )
    click(160.63, -20)
    click(164.28, -17)
    hit(166.97, -17, 55)
    for j in range(16):
        click(168 + 0.5 * j, -25 + 0.45 * j, (-1) ** j * 0.32, 1.83 - 0.04 * j)
    t = times(6.6)
    place(169.3, wave(55 + 120 * (t / 6.6) ** 3, t) * (t / 6.6) ** 1.35, -21)
    click(175.82, -14, 0, 1.55)
    # Hold the gap under "You're out" free of effects.
    hit(178, -11, 48.99)
    for i in range(3):
        arc(178.91 + i * 0.39, 0.69, -24, (-0.45, 0.17), 235)
    bell(182.39, 587.33, -22, 0.23, 0.33)
    bell(183.69, 440, -24, 0.24, 0.31)
    hit(186.62, -17, 55)
    arc(190.13, 0.77, -17, (0.59, -0.3), 263)
    click(191.94, -19, -0.4, 1.97)
    click(193.47, -18, -0.21, 1.66)
    arc(194.59, 0.55, -22, (-0.24, 0.39), 519)
    click(197.41, -21)
    click(200.7, -23)
    arc(201.8, 1.29, -18, (0.42, -0.22))
    machine(202.53, 3.39, -20, 96)
    hit(206.01, -16, 49)
    machine(206, 3.7, -17, 54)
    arc(207.27, 2.38, -17, (0.68, -0.54), 106)
    for j in range(26):
        click(209.69 + j * 0.049, -32 + j * 0.29, 0.49 - j * 0.034, 0.81)
    bell(213.99, 293.66, -22, 0.29)
    arc(217.41, 1.48, -19, (-0.64, 0.35), 155)
    for j, at in enumerate([223.42, 226.18, 229.17]):
        arc(at - 0.54, 1.16, -21, (0.52, -0.55), 157)
        bell(at, [293.66, 349.23, 440][j], -25, 0.36)
    arc(233.39, 1.1, -19, (0.24, -0.24))
    for i, hz in enumerate((146.83, 220, 293.66)):
        bell(234.12 + 0.09 * i, hz, -24, 0.56, (-0.19, 0.19, 0)[i])
    return out
