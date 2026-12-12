"""Generate original lower-register narration locally with a preset speaker."""
import json
from pathlib import Path
import sys

import mlx.core as mx
from mlx_audio.tts.utils import load_model
import numpy as np
from scipy import signal
import soundfile as sf

# Retained takes, indexed in the order of the filmed conversation.
SEEDS = {
    4: 248, 9: 149, 11: 178, 13: 171, 15: 167, 18: 177, 20: 212,
    21: 73, 22: 85, 25: 231, 26: 160, 28: 148, 29: 82, 30: 73,
    33: 99, 34: 291, 35: 171, 36: 66,
}
# Selected quiet regions in these exact performances, in seconds.
TRIMS = {
    18: [(1.2, 1.43)], 19: [(1.94, 2.38)],
    20: [(1.34, 1.70), (2.50, 2.71), (3.61, 3.89)],
    21: [(2.58, 2.76)], 23: [(2.04, 2.66)],
    29: [(2.04, 2.54), (3.13, 3.69)],
    30: [(1.17, 1.39), (3.38, 3.64)], 36: [(1.81, 2.16)],
}


def conform(i, samples, rate):
    for a, b in reversed(TRIMS.get(i, [])):
        lo, hi = round(rate * a), round(rate * b)
        width = int(rate * .012)
        if hi + width > len(samples):
            raise ValueError(f"Check pause in take {i}. This performance has different timing.")
        blend = np.linspace(0, 1, width)
        fade = samples[lo:lo+width] * (1-blend) + blend * samples[hi:hi+width]
        samples = np.r_[samples[:lo], fade, samples[hi+width:]]
    if i in (4, 19, 21, 23, 30, 34, 36):
        samples = signal.resample_poly(samples, 106, 100)
    return np.clip(samples, -.997, .997)


def main():
    lines = json.loads(Path(__file__).with_name('lines.json').read_text())
    out = Path(sys.argv[1])
    raw = out / 'raw'
    raw.mkdir(exist_ok=True, parents=True)
    model = load_model("mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit")
    for i, (start, end, text) in enumerate(lines):
        if len(sys.argv) > 2 and str(i) not in sys.argv[2:]:
            continue
        mx.random.seed(SEEDS.get(i, (90 if i in (1, 14, 17) else 42) + i))
        spoken = text.replace('’', "'").replace('revision B.', 'revision Bee.')
        spoken = spoken.replace('revision C,', 'revision See,')
        take = next(model.generate_custom_voice(
            text=spoken, speaker="Ryan", language="English", temperature=.43, max_tokens=170,
            instruct="Adult male, very deep resonant baritone voice. Speak in a sustained low register, "
                     "calmly and clearly, like an intimate documentary narrator. Natural American English, "
                     "even conversational pace. No pitch jumps."))
        name = f'{i:02}.wav'
        sf.write(raw / name, np.array(take.audio).reshape(-1), take.sample_rate)
        pcm, rate = sf.read(raw / name)
        wave = conform(i, pcm, rate)
        sf.write(out / name, wave, rate)
        print(i, 'available', round(end-start, 2), 'used', round(len(wave)/rate, 2), text, flush=True)


if __name__ == '__main__':
    main()
