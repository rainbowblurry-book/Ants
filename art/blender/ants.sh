#!/bin/bash
# Renders every ant frame, both teams, and packs the atlas. PY = a Python with bpy and Pillow.
set -euo pipefail
cd "$(dirname "$0")"
PY=${PY:-python3}; RAW=${RAW:-$(mktemp -d)}; mkdir -p "$RAW"
export SCALE=200 SAMPLES=${SAMPLES:-28}
"$PY" ant.py "$RAW" blue > /dev/null & "$PY" ant.py "$RAW" amber > /dev/null & wait %1; wait %2
"$PY" pack_ants.py "$RAW"
