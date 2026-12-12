"""Reproduce the V8 stem rides, then lower only the score by ten percent."""

import sys
from pathlib import Path

import numpy as np
from scipy import ndimage, signal
from scipy.io.wavfile import read, write

from launch import mix
from launch.v8.foley import effects
from launch.v8.master import END, LINES, PHRASES, RATE, N, equalize
from launch.v8.master import HERE as V8

HERE = Path(__file__).parent
MUSIC_GAIN = 0.9


def reference_gain(reference):
    # Reuse the V8 normalization and its exact stereo limiter curve for both
    # prints. Triggering a fresh limiter with a quieter score could move speech.
    gain = mix.linear(-15.15 - mix.loudness(reference))
    n = RATE // 1000
    maxima = np.max(np.abs((reference * gain).reshape(-1, n * 2)), axis=1)
    reductions = np.maximum(0.0, mix.db(maxima) + 1.86)
    extended = ndimage.maximum_filter1d(reductions, 11)
    for i in range(1, len(extended)):
        extended[i] = max(extended[i], extended[i - 1] * 0.982)
    curve = ndimage.gaussian_filter1d(extended, 1.11)
    envelope = np.interp(np.arange(len(reference)) / n, np.arange(len(curve)), curve)
    return gain * mix.linear(-envelope)[:, None]


def main(work):
    work = Path(work)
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
        x, speed, _ = mix.voice(V8 / "vo" / f"{i:02}.wav", end - start)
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
    mix.save_captions(cues, HERE / "Walter-V9.vtt")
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

    atmos = effects(RATE, END)
    atmos *= mix.linear(-3.85 * key)[:, None]
    print("Foley", round(mix.loudness(atmos), 2))
    reference = dialog + music + atmos
    envelope = reference_gain(reference)
    # Verify the original print when its scratch directory is supplied.
    if len(sys.argv) > 2:
        original = Path(sys.argv[2])
        pcm = np.round(reference * envelope * 32767).astype("<i2")
        assert np.array_equal(pcm, read(original / "master.wav")[1])
        for file in ("narrator.wav", "score238.wav"):
            assert (work / file).read_bytes() == (original / file).read_bytes()
        print(
            "V8 print reproduced sample for sample. Narrator and source score identical."
        )
    assert (HERE / "Walter-V9.vtt").read_bytes() == (V8 / "Walter-V8.vtt").read_bytes()
    # Subtract only the music difference, preserving the prior summing order.
    score = music * envelope
    master = reference * envelope - (1 - MUSIC_GAIN) * score
    ratio = 1 - np.sum((reference * envelope - master) * score) / np.sum(score * score)
    assert abs(ratio - MUSIC_GAIN) < 1e-10
    print(f"Score ratio {ratio:.12f} ({mix.db(ratio):.6f} dB)")
    assert np.isfinite(master).all() and np.abs(master).max() < 0.94
    write(work / "master.wav", RATE, np.round(master * 32767).astype("<i2"))
    print(
        "Final LUFS and peak",
        round(mix.loudness(master), 2),
        round(mix.db(abs(master).max()), 2),
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]))
