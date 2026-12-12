"""Conform the directed takes before mixing. The resulting WAVs are included with the cut."""

import json
import sys
from pathlib import Path

import numpy as np
import parselmouth as pm
from parselmouth.praat import call
from scipy import ndimage, signal
from scipy.io.wavfile import read, write

HERE = Path(__file__).parent
LINES = json.loads((HERE / "lines.json").read_text())
SELECT = json.loads((HERE / "cast.json").read_text())


def pitch(x, sr):
    track = (
        pm.Sound(x, sampling_frequency=sr)
        .to_pitch(0.0075, 65, 300)
        .selected_array["frequency"]
    )
    return np.percentile(track[track > 0], [10, 50, 90])


def pauses(x, sr, budget):
    # Shorten only silence. Leave the onset and natural decay of each word in place.
    n = round(0.005 * sr)
    rms = np.sqrt((x[: len(x) // n * n].reshape(-1, n) ** 2).mean(axis=1))
    silent = ndimage.maximum_filter1d(rms, 9) < np.max(rms) * 0.012
    cuts = np.flatnonzero(np.diff(np.r_[False, silent, False].astype(int))).reshape(
        -1, 2
    )
    for a, b in reversed(cuts):
        length = b - a
        keep = 26 if len(x) > budget * sr else 58
        if a == 0:
            keep = 4
        if b == len(rms):
            keep = 10
        if length < keep + 3:
            continue
        lo = (a + keep // 2) * n
        hi = lo + (length - keep) * n
        k = n * 2
        w = np.linspace(0, 1, k)
        x = np.r_[x[:lo], x[lo : lo + k] * (1 - w) + x[hi : hi + k] * w, x[hi + k :]]
    return x


def take(i, seed, folder):
    a, b, _ = LINES[i]
    path = folder / f"{i:02}-{seed}.wav"
    sr, x = read(path)
    x = pauses(x.astype(float) / 32768, sr, b - a - 0.1)
    _lo, mid, _hi = pitch(x, sr)
    # Keep the performance's contour, matching disparate reads to the lead baritone.
    # Small natural varispeed changes are preferred when the shot has enough space.
    slow = min(1.056, max(1.0, (b - a - 0.1) / (len(x) / sr)), max(1.0, mid / 122))
    x = signal.resample_poly(x, round(1000 * slow), 1000)
    _, m, _ = pitch(x, sr)
    target = 120 + (m - 120) * 0.22
    if m > 136:
        x = call(
            pm.Sound(x, sampling_frequency=sr),
            "Change gender",
            65,
            325,
            min(1.0, 0.945 * slow),
            max(m * 0.80, target),
            0.92,
            1.0,
        ).values[0]
    p = pitch(x, sr)
    print(
        f"{i:2}  {seed:4}  raw {mid:3.0f} → {p[1]:3.0f}Hz  {len(x) / sr:.2f} / {b - a:.2f}s  "
        f"{len(x) / sr / (b - a - 0.072):.2f}  {LINES[i][2][:19]}"
    )
    if not np.isfinite(x).all():
        raise ValueError(path)
    return sr, (x * (29800 / np.max(np.abs(x)))).round().astype("<i2")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    out = HERE / "vo"
    out.mkdir(exist_ok=True)
    assert len(SELECT) == len(LINES)
    for i, seed in enumerate(SELECT):
        if len(sys.argv) > 2 and str(i) not in sys.argv[2:]:
            continue
        sr, x = take(i, seed, folder)
        write(out / f"{i:02}.wav", sr, x)
