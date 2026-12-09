#!/usr/bin/env bash
set -euo pipefail

PS3_DIR="/Users/carlo/projects/mud-slam-3-boing/ps3"
OUT_GAMES="/Users/carlo/Games/MudSlam3_TheBOING_PS3_HEN.pkg"
OUT_DESKTOP="/Users/carlo/Desktop/MudSlam3_TheBOING_PS3_HEN.pkg"
OUT_ALL="/Users/carlo/Desktop/MudSlam 3 - The BOING/MudSlam3_TheBOING_PS3_HEN.pkg"

docker run --rm \
  -v "$PS3_DIR:/work" \
  -w /work \
  zefie/ps3dev:latest \
  sh -c 'make clean && make && make pkg'

mkdir -p "$(dirname "$OUT_ALL")"
cp -f "$PS3_DIR/mudslam3_boing_ps3.gnpdrm.pkg" "$OUT_GAMES"
cp -f "$PS3_DIR/mudslam3_boing_ps3.gnpdrm.pkg" "$OUT_DESKTOP"
cp -f "$PS3_DIR/mudslam3_boing_ps3.gnpdrm.pkg" "$OUT_ALL"
ls -lh "$OUT_GAMES" "$OUT_DESKTOP" "$OUT_ALL"
