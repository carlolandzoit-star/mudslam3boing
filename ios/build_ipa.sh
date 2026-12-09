#!/usr/bin/env bash
set -euo pipefail

ROOT="/Users/carlo/projects/mud-slam-championship"
PROJ="$ROOT/ios"
SDK="/Users/carlo/.local/ios-sdks/iPhoneOS16.5.sdk"
BUILD="$PROJ/build"
APP_DIR="$BUILD/Payload/MudSlam2.app"
OUT_GAMES="/Users/carlo/Games/mudslam2-iphone.ipa"
OUT_DESKTOP="/Users/carlo/Desktop/mudslam2-iphone.ipa"

if [ ! -d "$SDK" ]; then
  echo "Error: iPhoneOS16.5.sdk not found at $SDK" >&2
  exit 1
fi

# 1. Build fresh Vite bundle
(cd "$ROOT" && npm run build)

# 2. Prepare Payload/MudSlam2.app bundle
rm -rf "$BUILD"
mkdir -p "$APP_DIR/www"
rsync -a "$ROOT/dist/" "$APP_DIR/www/"

# 3. Copy & convert Info.plist to binary plist + write PkgInfo
cp "$PROJ/Info.plist" "$APP_DIR/Info.plist"
plutil -convert binary1 "$APP_DIR/Info.plist"
printf 'APPL????' > "$APP_DIR/PkgInfo"

# 4. Generate opaque RGB PNG app icons for iPhone & iPad
python3 - <<'PY'
from PIL import Image
src = Image.open("/Users/carlo/projects/mud-slam-championship/public/art/portraits/roxy.jpg").convert("RGB")
app_dir = "/Users/carlo/projects/mud-slam-championship/ios/build/Payload/MudSlam2.app"
icons = {
    "AppIcon60x60@2x.png": 120,
    "AppIcon60x60@3x.png": 180,
    "AppIcon76x76@2x~ipad.png": 152,
    "AppIcon83.5x83.5@2x~ipad.png": 167,
}
for name, size in icons.items():
    src.resize((size, size), Image.LANCZOS).save(f"{app_dir}/{name}", "PNG")
PY

# 5. Compile native arm64 iOS binary (iOS 15.0+ UIKit + WebKit + AVFoundation)
clang -fobjc-arc -O2 \
  -target arm64-apple-ios15.0 \
  -isysroot "$SDK" \
  -framework Foundation \
  -framework UIKit \
  -framework WebKit \
  -framework AVFoundation \
  "$PROJ/main.m" \
  -o "$APP_DIR/MudSlam2"

# 6. Verify Mach-O arm64 iOS binary
file "$APP_DIR/MudSlam2"
otool -L "$APP_DIR/MudSlam2"
otool -l "$APP_DIR/MudSlam2" | grep -A 5 LC_BUILD_VERSION

# 7. Ad-hoc sign so bundle structure has a valid Mach-O signature slot (Sideloadly/AltStore will re-sign with user Apple ID)
codesign --force --sign - "$APP_DIR/MudSlam2"

# 8. Package .ipa (Payload/MudSlam2.app)
rm -f "$OUT_GAMES" "$OUT_DESKTOP"
(cd "$BUILD" && zip -q -r "$OUT_GAMES" Payload)
cp -f "$OUT_GAMES" "$OUT_DESKTOP"
mkdir -p "/Users/carlo/Desktop/Mudslam 2 - all systems"
cp -f "$OUT_GAMES" "/Users/carlo/Desktop/Mudslam 2 - all systems/mudslam2-iphone.ipa"
ls -lh "$OUT_GAMES" "$OUT_DESKTOP" "/Users/carlo/Desktop/Mudslam 2 - all systems/mudslam2-iphone.ipa"
