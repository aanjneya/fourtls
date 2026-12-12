"""Re-record the new cut locally using an off-the-shelf speaker. Never uses reference audio."""

import json
import sys
from pathlib import Path

import mlx.core as mx
import numpy as np
import parselmouth as pm
import soundfile as sf
from mlx_audio.tts.utils import load_model

base = Path(__file__).parent
lines = json.loads((base / "lines.json").read_text())
direction = (
    "Very deep male voice, sustained bass register. Clean American English. A heavy, rich, resonant, "
    "projected documentary voice with a serious tone and a brisk pace. Firm plosives. "
    "Strong clear, measured and decisive."
)
model = load_model("mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit")
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for arg in sys.argv[2:] or map(str, range(len(lines))):
    i, *variation = map(int, arg.split("/"))
    start, end, script = lines[i]
    seed = (
        variation[0] if variation else json.loads((base / "cast.json").read_text())[i]
    )
    prompt = (
        direction
        if seed < 300
        else (
            "Adult male, very deep resonant baritone voice. Speak in a sustained low register, "
            "firmly and clearly, like an authoritative news anchor. Natural American English, "
            "strong, measured, purposeful. No pitch jumps."
        )
    )
    if seed >= 500:
        prompt = (
            "Adult male, very deep resonant baritone voice. Speak in a sustained low register, "
            "calmly and clearly like a serious documentary narrator. Natural American English, "
            "even conversational pace. No pitch jumps. Confident, firm, crisp projection."
        )
    if seed >= 600:
        prompt = (
            "Speak American English in a strong, deep and sustained low baritone, at a steady "
            "conversational pace. Crisp precise articulation, formal and decisive, firm low pitch "
            "throughout, dark rich male voice, steady rhythm and clear projected tone."
        )
    if seed >= 700:
        prompt = (
            "A deep, low-register male voice speaking standard American English in a strong, "
            "matter-of-fact and steady tone. Use a sustained low register throughout. "
            "Direct and articulate, like a broadcast journalist. Speak briskly, with authority."
        )
    if seed >= 800:
        prompt = (
            "Mature American man, deep and resonant, decisive. Keep the delivery precise, natural and dynamic. "
            "Use a low-pitched baritone and project clearly with authority. Clarity, power, brisk pace."
        )
    if seed >= 900:
        prompt = (
            "Deep male voice, sustained bass register. Clean American English. A full, clear and "
            "rich baritone delivering a keynote with confidence. Urgent, direct, brisk, powerful."
        )
    text = (
        script.replace("’", "'")
        .replace("Revision B.", "Revision Bee.")
        .replace("need C.", "need See.")
    )
    if i == 48:
        text = text.replace(
            "yuan", {0: "yoo-ahn", 1: "yuán", 2: "yoo ahn", 3: "yüan"}[seed % 4]
        )
    mx.random.seed(seed)
    take = next(
        model.generate_custom_voice(
            text=text,
            speaker="Ryan",
            language="English",
            temperature=0.42,
            max_tokens=164,
            instruct=prompt,
        )
    )
    x = np.asarray(take.audio).reshape(-1).astype("float32")
    sr = take.sample_rate
    sf.write(out / f"{i:02}-{seed}.wav", x, sr)
    p = (
        pm.Sound(x, sampling_frequency=sr)
        .to_pitch(0.01, 65, 300)
        .selected_array["frequency"]
    )
    print(
        i,
        seed,
        round(end - start, 1),
        round(len(x) / sr, 2),
        np.round(np.percentile(p[p > 0], [10, 50, 90])),
        script,
        flush=True,
    )
