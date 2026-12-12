"""Generate locally directed spoken takes using an unmodified stock speaker."""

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
directions = [
    "Speak with the excitement and confidence of an American sports broadcaster in a powerful, warm, low male register. Charismatic and relatable. Punch the key words, strong crisp consonants, dynamic rhythm, high energy. Talk to one listener. Keep it natural and brisk.",
    "Strong, charismatic American male movie trailer host, rich resonant low baritone. Speak with real excitement and a sense of discovery, as if seeing something incredible. Big clear voice, emphatic, quick and very direct. Command the room.",
    "An enthusiastic American science presenter explaining a surprising discovery. Speak quickly, in a deep, full male voice. Engaging, animated, vivid, loud and bright. Infectious excitement. Hit each number hard, enunciate clearly, finish strong.",
    "A mature American male with a deep, forceful baritone, filling a stadium with his voice. The big game begins now. Confident, with punchy, lively pacing and exciting emphasis. Conversational, clear and unscripted.",
    "A low, rich and resonant male voice delivering a live product launch. Speak American English in a strong, authoritative baritone. Deep pitch throughout with punch and precision. Brisk and engaging, confident and exciting, a broad smile in the voice. Complete conviction.",
    "Powerful full voiced baritone in a sustained deep register. Warm and clear American English. Speak fast, emphasizing the contrasts with energetic rhythm. Strong, very confident, decisive. Deep male announcer, make it feel important.",
    "Deep male voice, sustained bass register. Clean American English. A heavy, rich, resonant, projected documentary voice with an urgent tone and a brisk pace. Hit consonants with precision. Speak with enthusiasm and dynamic emphasis.",
    "A charismatic American male sports presenter. Deep bass baritone, strong low register, engaged and expressive. Briskly and with great timing, project your voice confidently. Strong driving rhythm. Exciting, vivid, grounded and clear.",
]
model = load_model("mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit")
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for arg in sys.argv[2:] or map(str, range(len(lines))):
    i, *variation = map(int, arg.split("/"))
    start, end, script = lines[i]
    seed = (
        variation[0] if variation else json.loads((base / "cast.json").read_text())[i]
    )
    prompt = directions[(seed // 100) % len(directions)]
    if seed >= 1600:
        prompt = [
            "Mature male voice. Deep baritone, sustained low register, speaking with power and conviction. Crisp American English. Deliver it briskly like a live keynote speaker telling a surprising story. Strong, purposeful and compelling.",
            "Deep male voice, sustained bass register. Clean American English. A deep rich baritone delivering a bold keynote with confidence. Urgent, direct, brisk, powerful. Clear articulation and strong projection.",
            "Deep American male narrator with a commanding voice. Sustained bass register. Fast pace, punchy storytelling, powerful consonants, warm low-pitched baritone and a touch of mischief.",
            "A powerful, mature male American voice speaking in a low and sustained baritone. Lean forward and tell the listener a secret with real force. Bold, rhythmic, crisp and projected. Commanding and assured, with a lively cadence.",
        ][(seed // 100) % 4]
    if seed >= 2000:
        prompt = [
            "Mature American man, deep and resonant, decisive. Keep the delivery precise, natural and dynamic. Use a low-pitched baritone and project clearly with authority. Clarity, power, brisk pace.",
            "Deep male voice, sustained bass register. Clean American English. A full, clear and rich baritone delivering a keynote with confidence. Urgent, direct, brisk, powerful.",
            "Adult male, very deep resonant baritone voice. Speak in a sustained low register, firmly and clearly like an authoritative news anchor. Natural American English, strong, measured, purposeful. No pitch jumps.",
            "A deep, low-register male voice speaking standard American English in a strong, matter-of-fact and steady tone. Use a sustained low register throughout. Direct and articulate, like a broadcast journalist. Speak briskly, with authority.",
        ][(seed // 100) % 4]
    text = script.replace("’", "'")
    if "yuan" in text:
        text = text.replace("yuan", ["yuan", "yoo-ahn", "yoo ahn", "yüan"][seed % 4])
    mx.random.seed(seed)
    take = next(
        model.generate_custom_voice(
            text=text,
            speaker="Ryan",
            language="English",
            temperature=0.42 if seed >= 2000 else 0.49 if seed >= 1600 else 0.56,
            max_tokens=170,
            instruct=prompt,
        )
    )
    x = np.asarray(take.audio).reshape(-1).astype("float32")
    sr = take.sample_rate
    sf.write(out / f"{i:02}-{seed}.wav", x, sr)
    p = (
        pm.Sound(x, sampling_frequency=sr)
        .to_pitch(0.01, 65, 350)
        .selected_array["frequency"]
    )
    print(
        i,
        seed,
        round(end - start, 1),
        round(len(x) / sr, 2),
        np.round(np.percentile(p[p > 0], [10, 50, 90])) if np.any(p > 0) else "-",
        script,
        flush=True,
    )
