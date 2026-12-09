"""Local neural TTS with Kokoro (Apache-2.0, runs on CPU, no API).

Reads a JSON list of {"text", "out"} on stdin and writes one WAV per item,
loading the model once. Called by scripts/tts.ts; set it up with
scripts/setup-voice.sh.

Usage: python3 kokoro_tts.py <model_dir> <voice> <speed> <lang>
"""
import json
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

model_dir, voice, speed, lang = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
kokoro = Kokoro(f"{model_dir}/kokoro-v1.0.onnx", f"{model_dir}/voices-v1.0.bin")
for item in json.load(sys.stdin):
    samples, sample_rate = kokoro.create(item["text"], voice=voice, speed=speed, lang=lang)
    sf.write(item["out"], samples, sample_rate, subtype="PCM_24")
    print(f"  {item['out']}  {len(samples) / sample_rate:.2f}s", file=sys.stderr)
