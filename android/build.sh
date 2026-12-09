#!/usr/bin/env bash
set -euo pipefail

ROOT="/Users/carlo/projects/mud-slam-championship"
PROJ="$ROOT/android"
JAVA_HOME="/Users/carlo/.local/jdk/jdk-17.0.21.1+2/Contents/Home"
SDK="/Users/carlo/Library/Android/sdk"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"

export PATH="$JAVA_HOME/bin:$PATH"

# 1. Build fresh Vite production bundle and sync dist/ into assets/www/
(cd "$ROOT" && npm run build)
rm -rf "$PROJ/assets/www"
mkdir -p "$PROJ/assets/www" "$PROJ/res/drawable"
rsync -a "$ROOT/dist/" "$PROJ/assets/www/"

# 2. Generate crisp 192x192 PNG launcher icon from game portrait
python3 - <<'PY'
from PIL import Image
im = Image.open("/Users/carlo/projects/mud-slam-championship/public/art/portraits/roxy.jpg").convert("RGBA")
im = im.resize((192, 192), Image.LANCZOS)
im.save("/Users/carlo/projects/mud-slam-championship/android/res/drawable/ic_launcher.png", "PNG")
PY

BUILD="$PROJ/build"
rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/obj" "$BUILD/dex" "$BUILD/res_compiled"

# 3. Compile Android resources
"$BT/aapt2" compile --dir "$PROJ/res" -o "$BUILD/res_compiled/resources.zip"

# 4. Link resources + embed offline game assets/www
"$BT/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest "$PROJ/AndroidManifest.xml" \
  -A "$PROJ/assets" \
  -0 m4a -0 jpg -0 png -0 glb \
  --java "$BUILD/gen" \
  -o "$BUILD/app-unsigned.apk" \
  "$BUILD/res_compiled/resources.zip"

# 5. Compile Java sources
javac --release 11 \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD/obj" \
  $(find "$PROJ/src" "$BUILD/gen" -name "*.java")

# 6. Convert to Dalvik bytecode
"$BT/d8" \
  --min-api 26 \
  --lib "$ANDROID_JAR" \
  --output "$BUILD/dex" \
  $(find "$BUILD/obj" -name "*.class")

# 7. Package classes.dex and zipalign
(cd "$BUILD/dex" && zip -q -u "$BUILD/app-unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$BUILD/app-unsigned.apk" "$BUILD/app-aligned.apk"

# 8. Sign APK
KEYSTORE="$PROJ/release.keystore"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass twobrothers123 \
    -keypass twobrothers123 \
    -alias mudcatching \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=MudCatchingChampionship, OU=Games, O=TwoBrothersEntertainment, L=Local, C=BE" >/dev/null 2>&1
fi

OUT_APK="/Users/carlo/Games/mudslam2.apk"
A16_APK="/Users/carlo/Games/mudslam2-galaxy-a16.apk"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:twobrothers123 \
  --ks-key-alias mudcatching \
  --key-pass pass:twobrothers123 \
  --out "$OUT_APK" \
  "$BUILD/app-aligned.apk"

cp -f "$OUT_APK" "$A16_APK"
mkdir -p "/Users/carlo/Desktop/Mudslam 2 - all systems"
cp -f "$OUT_APK" "/Users/carlo/Desktop/Mudslam 2 - all systems/mudslam2-galaxy-a16.apk"
"$BT/apksigner" verify --verbose "$OUT_APK"
ls -lh "$OUT_APK" "$A16_APK" "/Users/carlo/Desktop/Mudslam 2 - all systems/mudslam2-galaxy-a16.apk"
