"""Mix the Walter launch film and write synchronized English WebVTT.

Run after score.py and voice.py. Python 3.10+, NumPy, SciPy and ffmpeg.
Optional arguments are the work directory and destination caption path.
"""
from pathlib import Path
import json
import subprocess
import sys

import numpy as np
from scipy import ndimage, signal
from scipy.io.wavfile import read, write

ROOT = Path(__file__).resolve().parents[1]
LINES = json.loads(Path(__file__).with_name('lines.json').read_text())
RATE = 48000
END = 298


def linear(db):
    return 10 ** (db / 20)


def db(x):
    return 20 * np.log10(np.maximum(1e-10, x))


def loudness(x):
    """BS.1770 K weighting and gated 400 ms windows at 48 kHz. Mono is dual mono."""
    y = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285],
                       [1., -1.69065929318241, .73248077421585], x, axis=0)
    y = signal.lfilter([1., -2., 1.], [1., -1.99004745483398, .99007225036621], y, axis=0)
    energy = np.sum(y*y, axis=1) if y.ndim > 1 else 2*y*y
    block = RATE // 10
    mean_square = energy[:len(energy)//block*block].reshape(-1, block).mean(axis=1)
    means = np.convolve(mean_square, np.full(4, .25), mode="valid")
    means = means[means > 10 ** ((-70 + .691) / 10)]
    if not len(means):
        raise ValueError("Empty or silent source")
    return -.691 + 10 * np.log10(means[means >= .1 * np.mean(means)].mean())


def tempo(x, budget):
    """Compress time only on long takes. Pad the tail so WSOLA has full lookahead."""
    if len(x) <= round((budget - .04) * RATE):
        return x, 1.
    pad = round(RATE * .22)
    factor = len(x) / (RATE * (budget - .072))
    if factor > 1.14:
        raise ValueError("Record a shorter voice take to preserve natural pacing")
    command = ["ffmpeg", "-v", "error", "-f", "f32le", "-ac", "1", "-ar", str(RATE),
               "-i", "-", "-af", f"atempo={factor:.8f}", "-f", "f32le", "-"]
    data = np.pad(x, (0, pad)).astype('<f4').tobytes()
    out = np.frombuffer(subprocess.check_output(command, input=data), dtype='<f4')
    # Only remove the zero padding added by this function.
    last = np.flatnonzero(out)[-1] + 1
    if last > int(RATE * budget):
        raise ValueError("Voice exceeds its allocated scene")
    return out[:last].copy(), factor


def voice(path, budget):
    rate, x = read(path)
    if x.ndim != 1 or x.dtype != np.int16:
        raise ValueError(f"{path} needs mono 16-bit PCM")
    x = x.astype(float) / 32768
    if rate != RATE:
        x = signal.resample_poly(x, RATE, rate)
    x, speed = tempo(x, budget)
    x = signal.sosfilt(signal.butter(2, 69, 'highpass', fs=RATE, output='sos'), x)
    # Light presence lift and a low-mid cut to keep the voice clear of the strings.
    for center, q, amount in ((2550, .85, .105), (236, .81, -.078)):
        b, a = signal.iirpeak(center, q, fs=RATE)
        x += amount * signal.lfilter(b, a, x)
    x[:240] *= np.linspace(0, 1, 240)
    x[-240:] *= np.linspace(1, 0, 240)
    before = loudness(x)
    x *= linear(-17.7 - before)
    # Compress only the louder syllables. Compute the envelope at 200 Hz.
    k = RATE // 200
    rms = np.sqrt((np.pad(x, (0, -len(x) % k)).reshape(-1, k) ** 2).mean(axis=1))
    window = np.sqrt(np.maximum(0., ndimage.uniform_filter1d(rms ** 2, 7)))
    reduction = np.maximum(0., db(window) + 18) * .52
    broad = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(reduction, 15), 4.)
    x *= linear(-np.interp(np.arange(len(x))/k, np.arange(len(broad)), broad))
    x *= linear(-17.25 - loudness(x))
    return x, speed, before



# Waveform-relative boundaries, measured within the recorded take before fitting it.
BREAKS = {
    1: [(2.30, 'Would')], 3: [(1.37, 'One')], 4: [(2.95, 'is')], 6: [(2.31, 'just')],
}
# For the additional takes, look for a natural speech pause near each phrase break.
PHRASES = {
    7:'the supplier’s', 10:'the exact', 11:'and traces', 12:'Trade', 13:'These', 17:'Here,',
    18:'on forty-two',19:'The tracker', 20:'Walter drafts', 21:'on Acme’s', 23:'Pick', 24:'Forty percent',
    25:'We’re covered.',26:'We’re short',27:'every working',28:'the last',29:'Verify another',
    30:'The shipping',31:'Check that',32:'usable cartons',33:'The rotors',34:'The letter|Our impeller',36:'Could',
    37:'some of',38:'Every',39:'They’ve|but which',41:'from December',42:'The quote',
    43:'to one',44:'Ask for',45:'and decides',46:'is a chance',47:'and show',48:'Walter keeps',
    49:'on a hundred',50:'in this|Let’s',51:'a supplier’s',52:'Clearer|and suppliers',
    53:'Suppliers',54:'manufacturing businesses',55:'Over twenty|with at least',
    56:'per plant|starting with',57:'three hundred|euros a year',58:'Give',
}


def phrase_breaks(i, text, line, speed):
    if i not in PHRASES:
        return BREAKS.get(i, [])
    # Search a 700ms window around the expected word boundary.
    chunk = RATE // 100
    n = len(line) // chunk
    power = np.mean(line[:n * chunk].reshape(n, chunk)**2, axis=1)
    power = ndimage.uniform_filter1d(power, 5)
    result, last = [], 0
    for part in PHRASES[i].split('|'):
        pos = text.index(' ' + part, last) + 1
        center = n * pos / len(text)
        minimum = result[-1][0] / speed * 100 + 93 if result else 90
        frames = np.arange(max(round(minimum), round(center-36)), min(n-67,round(center+36)))
        if not len(frames):
            continue
        best = frames[np.argmin(db(power[frames]) + .035 * (frames - center)**2)]
        result.append((best * speed / 100, part))
        last = pos
    return result


def wrap(text):
    if len(text) <= 41:
        return text
    # Prefer keeping nouns with their determiners and prepositions.
    candidates = []
    for i, char in enumerate(text):
        if char != " ":
            continue
        left, right = text[:i], text[i+1:]
        if max(len(left), len(right)) > 41:
            continue
        penalty = 15 if left.split()[-1].lower() in {'a', 'the', 'on', 'and', 'of', 'to', 'for'} else 0
        if left.endswith((',', '.', '?')):
            penalty -= 12
        candidates.append((abs(len(left) - len(right)) + penalty, left, right))
    _, a, b = min(candidates)
    return a + '\n' + b


def captions(i, start, end, text, speed, duration, line):
    offsets, positions = [0], [0]
    for elapsed, phrase in phrase_breaks(i, text, line, speed):
        offsets.append(elapsed / speed)
        positions.append(text.index(' ' + phrase, positions[-1]) + 1)
    offsets.append(min(end - start, max(duration + .46, 1.42, len(text)/17)))
    positions.append(len(text))
    # Bound reading speed and keep edits close to the phrase pauses.
    minimum = np.array([max(1.05, len(text[a:b].strip()) / 17)
                        for a, b in zip(positions, positions[1:])])
    offsets[-1] = min(end - start, max(offsets[-1], minimum.sum()))
    minimum *= min(1., offsets[-1] / minimum.sum())
    latest = offsets[-1] - np.cumsum(minimum[::-1])[::-1]
    for k in range(1, len(positions) - 1):
        offsets[k] = min(latest[k], max(offsets[k], offsets[k-1] + minimum[k-1]))
    for j in range(len(positions) - 1):
        segment = text[positions[j]:positions[j+1]].strip()
        yield start + offsets[j], start + offsets[j+1], wrap(segment)


def timestamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}"


def save_captions(cues, dest):
    if ' '.join(text.replace('\n', ' ') for _, _, text in cues) != ' '.join(r[2] for r in LINES):
        raise ValueError("Captions must preserve every word")
    cues += [(3.83, 4.84, '[Click, low boom]')]
    chunks, last = ['WEBVTT'], 0
    peak = 0
    for start, end, text in sorted(cues):
        if not (last <= start < end <= END):
            raise ValueError(f"Caption overlap at {start}")
        peak = max(peak, len(text)/(end-start))
        chunks.append(f"{timestamp(start)} --> {timestamp(end)}\n{text}")
        last = end
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_text('\n\n'.join(chunks) + '\n')
    print(f"{len(cues)} captions, highest reading speed {peak:.1f} chars/sec")


def limiter(mix):
    # Stereo-linked limiter with 4 ms of look-ahead and a smooth 55 ms release.
    n = RATE // 1000
    maxima = np.max(np.abs(mix.reshape(-1, n * 2)), axis=1)
    reductions = np.maximum(0., db(maxima) + 1.86)
    extended = ndimage.maximum_filter1d(reductions, 11)
    for i in range(1, len(extended)):
        extended[i] = max(extended[i], extended[i-1] * .982)
    curve = ndimage.gaussian_filter1d(extended, 1.11)
    gain = np.interp(np.arange(len(mix)) / n, np.arange(len(curve)), curve)
    print(f"Peak reduction {curve.max():.2f} dB, {np.mean(curve > 1)*100:.2f}% limited above 1 dB")
    return mix * linear(-gain)[:, None]


def main(work, dest):
    rate, score = read(work / 'score.wav')
    if rate != RATE or score.shape != (RATE * END, 2) or score.dtype != np.int16:
        raise ValueError("Re-render the 298-second 48 kHz stereo score first")
    score = score.astype('f') / 32768
    narration = np.zeros(len(score), np.float32)
    points, cues, last = [(0, 0)], [], 0
    for i, (start, end, text) in enumerate(LINES):
        line, speed, before = voice(work / f'vo/{i:02}.wav', end - start)
        first = round(start * RATE)
        stop = first + len(line)
        if not last <= first < stop <= round(end * RATE):
            raise ValueError(f"Check speech overlap at line {i}")
        last = stop
        narration[first:stop] = line
        length = len(line)/RATE
        cues.extend(captions(i, start, end, text, speed, length, line))
        # One slow volume envelope per sentence, preserving internal pauses.
        points.extend([(start - .11, 0), (start + .055, 1), (stop/RATE - .028, 1),
                       (min(stop/RATE + .36, LINES[i+1][0] - .12) if i+1 < len(LINES)
                        else stop/RATE + .38, 0)])
        print(f'{i:02}  {start:6.2f} → {stop/RATE:6.2f}s  {speed:.3f}x  '
              f'{before:.2f} → {loudness(line):.2f} LUFS')
    t = np.arange(len(narration))/RATE
    xs, ys = zip(*points)
    activity = np.interp(t, xs, ys)
    # Lift the bass impact and title coda. The score already makes room for
    # the interface click and a deliberate pause before the final logo.
    ride = np.interp(t, [0, 3.4, 3.8, 4.6, 5.2, 8.6, 10, 288, 289, 294.5, 295, 296, 296.6, 298],
                     [-1.4, -1.4, 1.2, 1.2, -1.6, -1.6, 0, 0, -.5, .8, .8, .8, 1.8, 1.8])
    for ch in range(2):
        tone = score[:, ch]
        for center, q, amount in ((1900, .65, .19), (325, .88, .11)):
            b, a = signal.iirpeak(center, q, fs=RATE)
            tone -= activity * amount * signal.lfilter(b, a, tone)
        tone *= linear(-4.2 - 4.7 * activity + ride)
    print(f"Score {loudness(score):.2f} LUFS, narration {loudness(narration):.2f} LUFS")
    mix = score + narration[:, None]
    mix = limiter(mix * linear(-16 - loudness(mix)))
    if not np.all(np.isfinite(mix)) or np.max(np.abs(mix)) >= .91:
        raise ValueError("Headroom check failed")
    save_captions(cues, dest)
    write(work / 'master.wav', RATE, np.round(mix * 32767).astype('<i2'))
    print(f"Master {loudness(mix):.2f} LUFS, peak {db(np.max(np.abs(mix))):.2f} dBFS")


if __name__ == '__main__':
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/tmp/waltercut'),
         Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'frontend/public/launch/Walter.vtt')
