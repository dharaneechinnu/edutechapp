"""Local neural TTS with Kokoro (Apache-2.0, runs on CPU, no API).

Reads a JSON list of {"text", "out", "voice", "speed", "lang"} on stdin and
writes one WAV per item, loading the model once. Called by scripts/tts.ts;
set it up with scripts/setup-voice.sh.

Usage: python3 kokoro_tts.py <model_dir>
"""
import json
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

model_dir = sys.argv[1]
kokoro = Kokoro(f"{model_dir}/kokoro-v1.0.onnx", f"{model_dir}/voices-v1.0.bin")
for item in json.load(sys.stdin):
    samples, sample_rate = kokoro.create(item["text"], voice=item["voice"], speed=float(item["speed"]), lang=item["lang"])
    sf.write(item["out"], samples, sample_rate, subtype="PCM_24")
    print(f"  {item['voice']:<11} {len(samples) / sample_rate:5.2f}s  {item['text']}", file=sys.stderr)
