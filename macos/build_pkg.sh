#!/usr/bin/env bash
set -euo pipefail

ROOT="/Users/carlo/projects/mud-slam-3-boing"
MACOS_DIR="$ROOT/macos"
BUILD_DIR="$MACOS_DIR/build"
APP_NAME="MudSlam 3 - The BOING.app"
APP_DIR="$BUILD_DIR/$APP_NAME"
COMPONENT_PKG="$BUILD_DIR/MudSlam3TheBOING-component.pkg"
OUTPUT_PKG="${1:-/Users/carlo/Desktop/MudSlam 3 - The BOING/MudSlam3_TheBOING_macOS.pkg}"
OUTPUT_GAMES="/Users/carlo/Games/MudSlam3_TheBOING_macOS.pkg"

echo "==> Building web bundle..."
cd "$ROOT"
npm run build

echo "==> Preparing macOS .app bundle..."
rm -rf "$BUILD_DIR"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"

echo "==> Compiling native Objective-C wrapper..."
clang -O2 -fobjc-arc \
  -framework Cocoa \
  -framework WebKit \
  -framework UniformTypeIdentifiers \
  "$MACOS_DIR/main.m" \
  -o "$APP_DIR/Contents/MacOS/MudSlam3TheBOING"

echo "==> Writing Info.plist..."
cat > "$APP_DIR/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleDisplayName</key>
  <string>MudSlam 3: The BOING</string>
  <key>CFBundleExecutable</key>
  <string>MudSlam3TheBOING</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.twobrothers.mudslam3boing</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>MudSlam 3: The BOING</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>3.0</string>
  <key>CFBundleVersion</key>
  <string>30</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
PLIST

echo "==> Generating AppIcon.icns from Two Brothers Entertainment logo..."
ICONSET="$BUILD_DIR/AppIcon.iconset"
mkdir -p "$ICONSET"
python3 - "$ROOT/public/art/two_brothers_logo.png" "$BUILD_DIR/icon_1024.png" <<'PY'
import sys
from PIL import Image, ImageDraw

src = Image.open(sys.argv[1]).convert("RGBA")
size = 1024

# Pure pitch-black rounded icon tile (matches logo backdrop seamlessly)
bg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
draw = ImageDraw.Draw(bg)
draw.rounded_rectangle([24, 24, size - 24, size - 24], radius=210, fill=(0, 0, 0, 255))

# Fit logo cleanly inside the square badge
target_w = int(size * 0.90)
scale = target_w / src.width
new_w = target_w
new_h = int(src.height * scale)
resized = src.resize((new_w, new_h), Image.LANCZOS)

overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
ox = (size - new_w) // 2
oy = (size - new_h) // 2
overlay.paste(resized, (ox, oy))

# Composite logo cleanly on top of black tile, then apply rounded tile alpha + crisp gold rim
combined = Image.alpha_composite(bg, overlay)
mask = Image.new("L", (size, size), 0)
ImageDraw.Draw(mask).rounded_rectangle([24, 24, size - 24, size - 24], radius=210, fill=255)
out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
out.paste(combined, (0, 0), mask)

rim = Image.new("RGBA", (size, size), (0, 0, 0, 0))
ImageDraw.Draw(rim).rounded_rectangle([28, 28, size - 28, size - 28], radius=206, outline=(250, 204, 21, 235), width=14)
out = Image.alpha_composite(out, rim)
out.save(sys.argv[2], "PNG")
PY

for px in 16 32 128 256 512; do
  sips -z "$px" "$px" "$BUILD_DIR/icon_1024.png" --out "$ICONSET/icon_${px}x${px}.png" >/dev/null
  px2=$((px * 2))
  sips -z "$px2" "$px2" "$BUILD_DIR/icon_1024.png" --out "$ICONSET/icon_${px}x${px}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP_DIR/Contents/Resources/AppIcon.icns"

echo "==> Copying dist/ assets into app bundle..."
rsync -a --delete "$ROOT/dist/" "$APP_DIR/Contents/Resources/dist/"

echo "==> Ad-hoc code signing .app..."
codesign --force --deep --sign - "$APP_DIR"

echo "==> Building component .pkg..."
pkgbuild \
  --component "$APP_DIR" \
  --install-location "/Applications" \
  --identifier "com.twobrothers.mudslam3boing.pkg" \
  --version "3.0" \
  "$COMPONENT_PKG"

echo "==> Building final distribution installer .pkg..."
mkdir -p "$(dirname "$OUTPUT_PKG")"
productbuild \
  --distribution "$MACOS_DIR/distribution.xml" \
  --resources "$MACOS_DIR" \
  --package-path "$BUILD_DIR" \
  "$OUTPUT_PKG"

mkdir -p "$(dirname "$OUTPUT_GAMES")"
cp -f "$OUTPUT_PKG" "$OUTPUT_GAMES"

ls -lh "$OUTPUT_PKG" "$OUTPUT_GAMES"
echo "==> Done: $OUTPUT_PKG"
