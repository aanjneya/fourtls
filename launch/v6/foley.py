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

    # The moving line is distant. One coasting motor and three quiet metal
    # clicks leave the first question clear, even on a small speaker.
    machine(0, 4.61, -28, 67)
    for i in range(3):
        click(0.81 + 1.23 * i, -32, 0.17 * (-1) ** i, 2.1)
    arc(3.43, 1.08, -30, (0.2, -0.15), 149)
    machine(6.53, 3.54, -28, 112)
    arc(7.39, 1.65, -27, (0.31, -0.23))
    arc(9.94, 0.39, -25, (0.1, -0.15), 513)
    click(11.64, -23, 0, 1.6)
    arc(14.86, 1.26, -25, (0.19, -0.18), 180)
    for i, hz in enumerate((293.66, 440, 587.33)):
        bell(15.63 + 0.57 * i, hz, -24, 0.38, (-0.24, 0.24, 0)[i])
    # The physical layer has weight. The higher two layers share the harmonic
    # signature that returns when the network converges on Yantian.
    hit(19.51, -20, 55)
    for j, f in enumerate((146.83, 220, 293.66)):
        a = 19.84 + 1.53 * j
        arc(a - 0.49, 1.06, -22, (-0.45, 0.24), 130 + 61 * j)
        bell(a, f, -24, 0.31)
    for at in (24.31, 26.49, 27.75, 31.7, 33.66, 35.6, 36.69):
        click(at, -23, 0.09, 1.33)
    bell(35.62, 440, -24, 0.22, -0.38)
    bell(36.69, 293.66, -21, 0.28, 0.4)
    arc(37.47, 1.22, -21, (0.35, -0.3))
    # One tone per date. Each ring later uses the same three pitches.
    for j, at in enumerate([41.3, 42.71, 44.12]):
        bell(at, [440, 523.25, 587.33][j], -27, 0.19, 0.23)
    for at, d, n in [
        (46.03, 1.74, 32),
        (52.51, 2.17, 21),
        (57.78, 2.92, 13),
        (65.12, 1.82, 24),
    ]:
        for i, u in enumerate(np.linspace(0, 1, n)):
            click(at + u * d, -34 + u * 5, -0.42 + 0.81 * u, 1.4 - 0.54 * u)
        bell(at + d, 293.66 if n in (32, 13) else 440, -25, 0.25)
    arc(64.42, 1.43, -23)
    arc(69.23, 1.42, -20, (0.4, -0.4), 181)
    for i, at in enumerate([72.21 + j * 0.18 for j in range(8)] + [80.91, 81.54]):
        pan = -0.46 + 0.1 * i
        click(at, -23, pan, 2.4)
        hit(at + 0.006, -25 if i < 8 else -21, 88 - i * 1.65, pan)
    bell(82.07, 587.33, -25, 0.32)
    for i in range(11):
        click(84.33 + i * 0.25, -27, 0.17 * (-1) ** i)
    for i in range(5):
        a = 90.97 + i * 0.51
        click(a, -24, -0.37, 1.5)
        if i >= 2:
            bell(a + 0.01, (440, 523.25, 587.33)[i - 2], -27, 0.14, -0.27)
    # Paper fold and keystrokes, followed by one reply crossing the stereo field.
    arc(98.39, 1.22, -22, (0.45, -0.22))
    arc(100.06, 0.62, -25, (-0.53, -0.34), 540)
    for j in range(9):
        click(107.29 + 0.17 * j + 0.02 * np.sin(23 * j), -32 + 0.21 * j, 0.28, 0.8)
    arc(110.2, 1.14, -23, (-0.33, 0.24), 449)
    arc(111.15, 2.37, -23, (-0.68, 0.64), 153)
    bell(113.17, 440, -24, 0.24, 0.31)
    # A quiet chime expands into a moving field and resolves on the probability.
    arc(113.6, 1.13, -19, (0.45, -0.23))
    for j in range(3):
        bell(119.1 + 1.52 * j, (440, 523.25, 587.33)[j], -26, 0.21, 0.33 - 0.2 * j)
    arc(123.31, 1.76, -19, (0.35, -0.42), 183)
    for j in range(24):
        click(
            125.11 + j * 0.15,
            -32 + 3 * np.cos(0.24 * j),
            0.51 * np.sin(0.44 * j),
            1.2 - 0.017 * j,
        )
    bell(130.21, 293.66, -24, 0.31)
    bell(132.04, 440, -25, 0.38)
    arc(134.87, 2.68, -19, (0.43, -0.44), 180)
    for j, a in enumerate((140.51, 141.62, 142.79, 143.65)):
        bell(a, (440, 349, 587, 293)[j], -27, 0.19, 0.37 * (-1) ** j)
    arc(146.17, 2.4, -22, (-0.24, 0.58), 144)
    hit(149.39, -22, 73)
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
    machine(202.17, 3.12, -20, 96)
    # One continuous rotation. The braking blade shares its centre and
    # direction with the truck wheel. Land the rim on the same downbeat.
    t = times(2.26)
    q = t / t[-1]
    place(
        202.75,
        (wave(66 + 117 * q * q, t) + 0.3 * air(t, 132, 917)) * q**2,
        -22,
        (-0.23, 0.13),
    )
    arc(204.38, 1.06, -17, (-0.36, 0.41), 202)
    hit(205, -16, 49)
    bell(205, 293.66, -25, 0.16, 0.12)
    machine(205, 4.60, -18, 54)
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
