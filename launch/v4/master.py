"""Mix the 238s cut. Uses the independent V3 DSP routines and the V4 voice edit."""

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
    0: "Delivered",
    5: "a day",
    7: "Twenty-four|Walter holds",
    10: "on twenty",
    11: "only",
    13: "Half a day",
    16: "but left",
    17: "Eight hundred",
    18: "for Receiving",
    21: "We tested",
    22: "a hundred",
    23: "four point",
    26: "news",
    27: "Watch",
    28: "Walter caps",
    29: "nineteen",
    30: "Watch",
    31: "Close",
    32: "There’s",
    34: "seventy",
    37: "seventy percent",
    38: "falls by",
    39: "The port",
    41: "Walter",
    42: "Twenty-four",
    44: "for tooling",
    45: "Test the",
    46: "The buyer",
    47: "Over a hundred",
    49: "euro market",
}


def equalize(x, i):
    # Compare energy across syllables rather than normalizing each individual peak.
    # Lift diction in softer takes and remove nasal build-up, keeping real dynamics.
    w, p = signal.welch(x, RATE, nperseg=3072)
    power = lambda a, b: np.sum(p[(w >= a) & (w < b)])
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
    if i in (25, 36, 42, 45):
        sib = signal.sosfiltfilt(
            signal.butter(2, [4900, 10400], btype="bandpass", fs=RATE, output="sos"), x
        )
        energy = ndimage.uniform_filter1d(sib * sib, 600)
        ratio = energy / (ndimage.uniform_filter1d(x * x, 600) + 1e-8)
        trigger = np.clip((ratio - 0.08) * 2.1, 0, 1) * np.clip(
            (10 * np.log10(energy.clip(min=1e-12)) + 34) / 11, 0, 1
        )
        gain_reduction = ndimage.gaussian_filter1d(trigger, 120)
        x -= 0.435 * sib * gain_reduction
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
    rate, music = read(work / "score.wav")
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
    mix.save_captions(cues, HERE / "Walter-V4.vtt")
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
    ride = np.interp(
        t,
        [
            0,
            4.7,
            5.2,
            12.4,
            16.3,
            17.4,
            60,
            78,
            94,
            105,
            110,
            111,
            135,
            139.5,
            141,
            152,
            157.5,
            158.2,
            161.4,
            164,
            170,
            182,
            201,
            207,
            213,
            225,
            230,
            234.7,
            235,
            235.51,
            236.2,
            238,
        ],
        [
            -0.6,
            -0.6,
            0,
            0,
            0.7,
            0,
            0,
            0.2,
            0,
            -0.3,
            0,
            0.7,
            0.5,
            1.2,
            0.3,
            0.2,
            1.1,
            0,
            0,
            0.7,
            0,
            0,
            0.3,
            0,
            0.2,
            0,
            0.28,
            0.8,
            1.6,
            1.5,
            0,
            0,
        ],
    )
    for start, stop in [
        (16.65, 18),
        (21.50, 25.65),
        (140.58, 141.65),
        (203, 207.3),
        (218.3, 221.3),
        (226.7, 231),
    ]:
        ride -= (
            2.05
            * key
            * np.interp(t, [start - 0.24, start, stop, stop + 0.34], [0, 1, 1, 0])
        )
    for ch in range(2):
        x = music[:, ch]
        for hz, q, amount in ((2300, 0.7, 0.28), (350, 0.76, 0.14), (900, 0.92, 0.11)):
            b, a = signal.iirpeak(hz, q, fs=RATE)
            x -= amount * key * signal.lfilter(b, a, x)
        x *= mix.linear(-3.65 - 4.9 * key + ride)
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
    master = dialog + music
    master = mix.limiter(master * mix.linear(-15.4 - mix.loudness(master)))
    assert np.isfinite(master).all() and np.abs(master).max() < 0.94
    write(work / "master.wav", RATE, np.round(master * 32767).astype("<i2"))
    print(
        "Final LUFS and peak",
        round(mix.loudness(master), 2),
        round(mix.db(abs(master).max()), 2),
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]))
