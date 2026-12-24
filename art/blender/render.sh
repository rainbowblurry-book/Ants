#!/bin/bash
# Renders every part of a biome and writes the game files. PY = a Python with bpy and Pillow.
set -euo pipefail
cd "$(dirname "$0")"
B=${1:?biome number}; PY=${PY:-python3}; RAW=${RAW:-$(mktemp -d)}
F=$(printf 'biome%02d.py' "$B")
for part in $("$PY" -c "import re,sys; print(' '.join(dict.fromkeys(re.findall(r\"'(\w+)'\", ' '.join(re.findall(r'part (?:==|in) (.*):', open('$F').read()))))))"); do
  "$PY" "$F" "$part" "$RAW/$part.png" 100 "${SAMPLES:-40}" > /dev/null
  echo "rendered $part"
done
"$PY" compose.py "$RAW" "$B"
