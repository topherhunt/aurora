# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["torch==2.8.0", "torchaudio==2.8.0", "numpy"]
# ///
"""Where each word of a recording starts and ends, by forced alignment (wav2vec2; 360 MB of weights, fetched once).

    uv run tools/voice/align.py jobs.json     # jobs: [[recording, its words, json to write]], each written [[WORD, start s, end s], ...]
"""
import json
import subprocess
import sys
import warnings

import numpy as np
import torch
import torchaudio
import torchaudio.functional as F

warnings.filterwarnings("ignore", message=".*deprecated")
BUNDLE = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
RATE = 16000


def align(model, ids, path, text):
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    wave = torch.from_numpy(np.frombuffer(pcm, np.float32).copy())[None]
    with torch.inference_mode():
        odds = torch.log_softmax(model(wave)[0], -1)
    letters = "|".join("".join(c for c in w.upper() if c.isalpha() or c == "'") for w in text.split())
    spans, score = F.forced_align(odds, torch.tensor([[ids[c] for c in letters]]), blank=0)
    step = wave.shape[1] / odds.shape[1] / RATE
    words, now = [], None
    for c, span in zip(letters, F.merge_tokens(spans[0], score[0].exp())):
        if c == "|":
            now = None
        elif now is None:
            now = [c, span.start * step, span.end * step]
            words.append(now)
        else:
            now[0] += c
            now[2] = span.end * step
    return words


if __name__ == "__main__":
    model = BUNDLE.get_model().eval()
    ids = {c: i for i, c in enumerate(BUNDLE.get_labels())}
    for recording, text, out in json.load(open(sys.argv[1])):
        words = align(model, ids, recording, text)
        with open(out, "w") as f:
            json.dump(words, f)
