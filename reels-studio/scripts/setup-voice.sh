#!/usr/bin/env bash
# Installs the Kokoro neural voice used for narration (free, runs locally).
# Downloads about 350 MB of model files once, to ~/.cache/reels-studio/kokoro
# (or $KOKORO_DIR).
set -euo pipefail
DIR="${KOKORO_DIR:-$HOME/.cache/reels-studio/kokoro}"
BASE="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
python3 -m pip install --user --quiet kokoro-onnx soundfile 2>/dev/null \
  || python3 -m pip install --quiet --break-system-packages kokoro-onnx soundfile
mkdir -p "$DIR"
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [ -f "$DIR/$f" ] || curl -fL --progress-bar -o "$DIR/$f" "$BASE/$f"
done
echo "Kokoro voice ready in $DIR"
