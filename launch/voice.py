"""Generate original speech locally. Use a preset voice, never a speaker sample."""
import json, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model
import mlx.core as mx

lines = json.loads(Path(__file__).with_name('lines.json').read_text())
out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
model = load_model("mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit")
for i, (start, end, text) in enumerate(lines):
    if len(sys.argv)>2 and str(i) not in sys.argv[2:]:
        continue
    mx.random.seed({30: 74, 33: 99, 36: 66}.get(i, (90 if i in (1,13,14,15,17,22,26,28) else 42)+i))
    spoken = text.replace('’',"'").replace('revision B.', 'revision Bee.').replace('revision C.', 'revision See.')
    g = next(model.generate_custom_voice(text=spoken, speaker="Ryan", language="English",
        instruct="Read in a warm, rich lower register. Confident documentary presenter. Crisp, natural, conversational, quietly excited.", temperature=.55, max_tokens=170))
    wav = np.array(g.audio).reshape(-1)
    sf.write(out/f'{i:02}.wav',wav,g.sample_rate)
    print(i, 'available', round(end-start,1), 'used', round(len(wav)/g.sample_rate,2),text,flush=True)
