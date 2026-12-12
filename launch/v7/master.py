"""Mix the 238s cut. Uses the independent V3 DSP routines and the V7 voice edit."""

import json
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage, signal
from scipy.io.wavfile import read, write

from launch import mix

HERE = Path(__file__).parent
LINES = json.loads((HERE / "lines.json").read_text())
RATE = mix.RATE
END = 238
N = END * RATE
PHRASES = {
    0: "How do",
    2: "Should you",
    3: "One AI",
    4: "Its agents",
    5: "to your orders",
    6: "An agent",
    7: "check the",
    8: "after the",
    9: "Each light",
    10: "twenty-one",
    11: "when the factory",
    12: "far more",
    13: "Only eight",
    14: "to check",
    15: "Walter corrects",
    16: "how fast",
    17: "supplier follow-ups",
    18: "every agent",
    19: "All they",
    20: "and get",
    24: "quantity",
    25: "with hundreds",
    26: "a one in five",
    27: "can get stuck",
    28: "checks the weather",
    29: "Will ships",
    30: "raise the risk",
    32: "Yantian",
    34: "for fourteen",
    35: "Seven days",
    36: "another seventy",
    39: "a blocked port",
    40: "and four",
    42: "for the old",
    43: "and drafts",
    44: "You decide",
    45: "All three",
    46: "Just those",
    48: "could save",
    49: "about two",
    50: "four hundred",
    51: "over a million",
    52: "Keep the",
}


def equalize(x, i):
    # Compare energy across syllables rather than normalizing each individual peak.
    # Lift diction in softer takes and remove nasal build-up, keeping real dynamics.
    w, p = signal.welch(x, RATE, nperseg=3072)

    def power(a, b):
        return np.sum(p[(w >= a) & (w < b)])

    presence = 10 * np.log10(power(1600, 4500) / power(100, 1000))
    gain = np.clip((-12.7 - presence) * 0.45, -1.7, 3.8)
    for hz, q, db in [
        (135, 1.28, 1.35),
        (364, 0.85, -1.0),
        (2650, 0.70, gain),
        (6150, 0.8, -0.85),
    ]:
        b, a = signal.iirpeak(hz, q, fs=RATE)
        x += (mix.linear(db) - 1) * signal.lfilter(b, a, x)
    # Reduce isolated fricatives only when the high band dominates the syllable.
    if len(x) > RATE // 4:
        sib = signal.sosfiltfilt(
            signal.butter(2, [4900, 10400], btype="bandpass", fs=RATE, output="sos"), x
        )
        energy = ndimage.uniform_filter1d(sib * sib, 600)
        ratio = energy / (ndimage.uniform_filter1d(x * x, 600) + 1e-8)
        trigger = np.clip((ratio - 0.08) * 2.1, 0, 1) * np.clip(
            (10 * np.log10(energy.clip(min=1e-12)) + 34) / 11, 0, 1
        )
        gain_reduction = ndimage.gaussian_filter1d(trigger, 120)
        x -= 0.315 * sib * gain_reduction
    x = x * mix.linear(-17.0 - mix.loudness(x))
    # A gentle upward ride keeps ends audible, without boosting room tone or breaths.
    n = RATE // 100
    env = np.sqrt(np.mean(np.pad(x * x, (0, -len(x) % n)).reshape(-1, n), axis=1))
    peak = ndimage.maximum_filter1d(env, 12)
    lift = np.clip((-17.2 - mix.db(peak)) * 0.38, 0, 2.4) * np.clip(
        (mix.db(peak) + 45) / 14, 0, 1
    )
    x *= mix.linear(
        np.interp(
            np.arange(len(x)) / n,
            np.arange(len(lift)),
            ndimage.gaussian_filter1d(lift, 4.2),
        )
    )
    x *= mix.linear(-16.65 - mix.loudness(x))
    return x, presence, gain


def main(work):
    mix.LINES = LINES
    mix.END = END
    mix.PHRASES = PHRASES
    rate, music = read(work / "score238.wav")
    assert rate == RATE and music.shape == (N, 2)
    music = music.astype("f") / 32768
    voice = np.zeros(N, np.float32)
    cues = []
    prev = 0
    for i, (start, end, words) in enumerate(LINES):
        x, speed, _ = mix.voice(HERE / "vo" / f"{i:02}.wav", end - start)
        x, level, gain = equalize(x, i)
        a = round(start * RATE)
        b = a + len(x)
        assert prev <= a < b <= round(end * RATE)
        voice[a:b] = x
        prev = b
        # The narrator's timing drives the captions. Never borrow time from the next line.
        cues += list(mix.captions(i, start, end, words, speed, len(x) / RATE, x))
        print(
            f"{i:02} {start:.2f} to {b / RATE:.2f}, {speed:.2f}x, {level:.1f} dB presence, EQ {gain:+.1f}"
        )
    mix.save_captions(cues, HERE / "Walter-V7.vtt")
    write(work / "narrator.wav", RATE, voice)
    # Derive a dialogue key with look-ahead and a longer release. Leave wide spaces
    # for the music between lines, but do not pump between neighboring syllables.
    peaks = np.sqrt((voice.reshape(-1, 480) ** 2).mean(axis=1))
    key = ndimage.maximum_filter1d(
        np.clip((mix.db(peaks) + 42) / 16, 0, 1), 37, origin=5
    )
    key = ndimage.gaussian_filter1d(key, 6.1)
    t = np.arange(N) / RATE
    key = np.interp(t * 100, np.arange(len(key)), key)
    # Let the piano carry the opening. The hard break only occurs once, on day 12.
    beats = [
        (0, -0.8),
        (4.03, -0.6),
        (6.51, 0.7),
        (10.2, -0.25),
        (15.15, -1.3),
        (16.31, 0.2),
        (18, 0.2),
        (25.5, -0.35),
        (37.7, -0.21),
        (38, 0.35),
        (43, 0),
        (54, -0.22),
        (57, -0.8),
        (66, 0.4),
        (70, -0.16),
        (78, -0.56),
        (90, -0.35),
        (98, 0),
        (103, -0.7),
        (107.6, -0.13),
        (109.1, 0.7),
        (111.32, 0.6),
        (118, 0),
        (124, 0.55),
        (129, -0.45),
        (130.2, 0.68),
        (133.9, 0.92),
        (140, 0.32),
        (145, -0.65),
        (151.85, -0.35),
        (152, 0.65),
        (159, 1.2),
        (160, -0.7),
        (164, 0),
        (173, 0.8),
        (175.93, 1.5),
        (176, -20),
        (177.84, -20),
        (178, 1.25),
        (181.5, 0),
        (186, -0.6),
        (193, 0.1),
        (199, -0.55),
        (202.5, 1.25),
        (208, 0.75),
        (210, 0.1),
        (218, 0),
        (224, -0.15),
        (233, 0.2),
        (234, 1.9),
        (235, 1.5),
        (236, 0.1),
        (238, 0),
    ]
    ride = np.interp(t, *zip(*beats))
    for ch in range(2):
        x = music[:, ch]
        for hz, q, amount in ((2300, 0.7, 0.28), (350, 0.76, 0.14), (900, 0.92, 0.11)):
            b, a = signal.iirpeak(hz, q, fs=RATE)
            x -= amount * key * signal.lfilter(b, a, x)
        x *= mix.linear(-5.3 - 5.2 * key + ride)
    # A center voice with just a hint of short room reflections, so it remains
    # present in mono. The long tail and stereo movement belong to the score.
    dialog = np.repeat(voice[:, None], 2, axis=1)
    dry = signal.sosfilt(
        signal.butter(2, [165, 4500], fs=RATE, btype="band", output="sos"), voice
    )
    for i, offset in enumerate([0.017, 0.026, 0.037, 0.049, 0.064, 0.083]):
        n = round(offset * RATE)
        dialog[n:, i % 2] += dry[:-n] * [0.065, 0.055, 0.042, 0.036, 0.027, 0.02][i]
    print("Voice/music", round(mix.loudness(dialog), 2), round(mix.loudness(music), 2))
    from .foley import effects

    atmos = effects(RATE, END)
    atmos *= mix.linear(-3.85 * key)[:, None]
    print("Foley", round(mix.loudness(atmos), 2))
    master = dialog + music + atmos
    master = mix.limiter(master * mix.linear(-15.15 - mix.loudness(master)))
    assert np.isfinite(master).all() and np.abs(master).max() < 0.94
    write(work / "master.wav", RATE, np.round(master * 32767).astype("<i2"))
    print(
        "Final LUFS and peak",
        round(mix.loudness(master), 2),
        round(mix.db(abs(master).max()), 2),
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]))
