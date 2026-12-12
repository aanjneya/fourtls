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
    # The scanner, approval line and supplier record share a three-note motif.
    # Leave space for the result to register before introducing the next sound.
    arc(25.02, 1.1, -28, (0.29, -0.16), 185)
    click(28.84, -25, 0.03, 1.44)
    arc(28.73, 1.37, -27, (-0.17, 0.29), 325)
    bell(31.55, 440, -26, 0.21, -0.18)
    arc(32.21, 1.3, -27, (0.18, -0.23), 277)
    click(34.15, -29, 0.24, 1.33)
    bell(35.39, 587.33, -26, 0.34, 0.25)
    arc(35.93, 1.46, -24, (0.25, -0.36), 157)
    for j, at in enumerate([38.32, 40.11, 41.97]):
        bell(at, [440, 523.25, 293.66][j], -27, 0.22, 0.21)
    for at, d, n in [
        (45.82, 1.86, 32),
        (50.66, 2.1, 21),
        (55.36, 2.45, 13),
        (60.56, 1.8, 24),
    ]:
        for i, u in enumerate(np.linspace(0, 1, n)):
            click(at + u * d, -35 + u * 5, -0.42 + 0.81 * u, 1.4 - 0.54 * u)
        bell(at + d, 293.66 if n in (32, 13) else 440, -26, 0.25)
    arc(60.05, 1.37, -25)
    arc(64.16, 1.58, -21, (0.4, -0.4), 181)
    for i, at in enumerate([66.42 + j * 0.18 for j in range(8)] + [74.54, 75.03]):
        pan = -0.46 + 0.1 * i
        click(at, -24, pan, 2.4)
        hit(at + 0.006, -26 if i < 8 else -22, 88 - i * 1.65, pan)
    bell(75.31, 587.33, -25, 0.32)
    arc(77.06, 1.52, -23, (0.42, -0.33), 212)
    for at, direction in [(78.53, -0.44), (80.86, 0.44)]:
        click(at, -28, direction)
        arc(at - 0.12, 1.52, -29, (direction, 0), 375)
        bell(at + 1.39, 440, -28, 0.17, direction * 0.26)
    # The scan of a box, a letter opening and a struck coin. Resolve their
    # three notes together as the agent paths return to the same fingerprint.
    for j, (at, pan) in enumerate([(84.9, -0.47), (86.13, 0), (87.6, 0.47)]):
        arc(at - 0.6, 1.28, -25, (0, pan), 164 + 78 * j)
        bell(at, (293.66, 440, 587.33)[j], -25, 0.27, pan)
    for i in range(3):
        bell(91.07 + i * 0.04, (146.83, 220, 293.66)[i], -30, 0.49, (0.23, -0.23, 0)[i])
    arc(92.28, 1.89, -23, (0.17, -0.27), 190)
    arc(94.31, 1.26, -25, (0.45, -0.22))
    arc(95.79, 0.65, -26, (-0.53, -0.34), 540)
    for j in range(9):
        click(102.82 + 0.15 * j + 0.02 * np.sin(23 * j), -32 + 0.21 * j, 0.28, 0.8)
    arc(105.4, 1.14, -24, (-0.33, 0.24), 449)
    arc(106.23, 2.32, -24, (-0.68, 0.64), 153)
    bell(108.16, 440, -25, 0.24, 0.31)
    arc(108.32, 1.39, -22, (0.45, -0.23))
    for j in range(3):
        bell(113.59 + 1.52 * j, (440, 523.25, 587.33)[j], -27, 0.21, 0.33 - 0.2 * j)
    arc(118.11, 1.76, -21, (0.35, -0.42), 183)
    for j in range(24):
        click(
            119.63 + j * 0.15,
            -33 + 3 * np.cos(0.24 * j),
            0.51 * np.sin(0.44 * j),
            1.2 - 0.017 * j,
        )
    bell(124.93, 293.66, -24, 0.31)
    bell(126.48, 440, -25, 0.38)
    # The edge of the forecast dial becomes a planetary horizon. A pair of
    # sonar returns and a gust follow the viewpoint from the water to the air.
    arc(128.77, 3.98, -19, (0.43, -0.44), 140)
    hit(130.56, -24, 55)
    for j, a in enumerate((132.69, 135.17, 138.9)):
        bell(a, (587.33, 440, 293.66)[j], -27, 0.39, 0.39 * (-1) ** j)
        bell(a + 0.27, (587.33, 440, 293.66)[j], -33, 0.21, -0.26 * (-1) ** j)
    for side in (-1, 1):
        t = times(6.7)
        q = t / t[-1]
        wind = (0.76 * air(t, 115, 421) + 0.35 * air(t, 420, 1870)) * np.sin(
            q * pi
        ) ** 1.37
        place(134.83, wind, -27, (-0.77 * side, side * 0.54), True)
    arc(139.28, 1.73, -23, (-0.42, 0.16), 174)
    arc(141.51, 2.82, -24, (0.35, -0.34), 227)
    bell(144.3, 293.66, -26, 0.32, -0.28)
    for j in range(7):
        click(146.03 + 0.20 * j, -33 + j * 0.77, 0.29, 1.28 - 0.06 * j)
    bell(147.48, 440, -25, 0.21, 0.26)
    arc(148.9, 1.92, -22, (0.08, -0.14), 132)
    for j in range(7):
        bell(
            151.47 + 0.31 * j,
            440 if j < 4 else 293.66,
            -31,
            0.15,
            -0.54 if j < 4 else 0.54,
        )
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
    arc(159.42, 1.12, -26, (-0.27, 0.12), 201)
    click(163.51, -24, 0.35)
    hit(166.97, -19, 55)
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
    arc(196.94, 1.07, -23, (0.23, -0.18), 196)
    click(200.11, -25)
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
