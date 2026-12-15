#!/usr/bin/env bash
# Builds a signed release APK of Flappy Sky without Gradle.
#
# Requirements: JDK 11+, Android build-tools 34 (aapt2, d8, zipalign,
# apksigner) and the android-34 platform (android.jar).
#
#   ANDROID_BUILD_TOOLS=/path/to/build-tools/34.0.0 \
#   ANDROID_JAR=/path/to/platforms/android-34/android.jar \
#   ./android/build.sh
#
# Signing uses android/keystore/release.jks and keystore.properties
# (both git-ignored). If they are missing, a new key is generated.
# Keep that key safe: Android only accepts updates signed with the same key.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
BT="${ANDROID_BUILD_TOOLS:?set ANDROID_BUILD_TOOLS}"
JAR="${ANDROID_JAR:?set ANDROID_JAR}"
VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.2.0}"
OUT="$HERE/build"
KEYDIR="$HERE/keystore"

rm -rf "$OUT"
mkdir -p "$OUT"/{compiled,gen,classes,dex,assets/www}

echo "> Copying game files"
cp "$ROOT"/index.html "$ROOT"/manifest.json "$OUT/assets/www/"
cp -r "$ROOT"/css "$ROOT"/js "$ROOT"/assets "$OUT/assets/www/"

echo "> Compiling resources"
"$BT/aapt2" compile --dir "$HERE/res" -o "$OUT/compiled/res.zip"

echo "> Linking"
"$BT/aapt2" link \
  -o "$OUT/unsigned.apk" \
  -I "$JAR" \
  --manifest "$HERE/AndroidManifest.xml" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -A "$OUT/assets" \
  --java "$OUT/gen" \
  "$OUT/compiled/res.zip"

echo "> Compiling Java"
javac --release 11 -nowarn -classpath "$JAR" -d "$OUT/classes" \
  $(find "$HERE/src" "$OUT/gen" -name '*.java')

echo "> Dexing"
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -u "$OUT/unsigned.apk" classes.dex)

echo "> Aligning"
"$BT/zipalign" -p -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

if [ ! -f "$KEYDIR/release.jks" ]; then
  echo "> Generating a new signing key"
  mkdir -p "$KEYDIR"
  PASS="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)"
  keytool -genkeypair -keystore "$KEYDIR/release.jks" -alias flappysky \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" \
    -dname "CN=Hasnain Maqsood, OU=Flappy Sky, O=Hasnain Maqsood, C=PK" >/dev/null 2>&1
  printf 'storePassword=%s\nkeyAlias=flappysky\n' "$PASS" > "$KEYDIR/keystore.properties"
fi
PASS="$(grep '^storePassword=' "$KEYDIR/keystore.properties" | cut -d= -f2)"

echo "> Signing"
"$BT/apksigner" sign --ks "$KEYDIR/release.jks" --ks-key-alias flappysky \
  --ks-pass "pass:$PASS" --key-pass "pass:$PASS" \
  --out "$OUT/FlappySky-v$VERSION_NAME.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify "$OUT/FlappySky-v$VERSION_NAME.apk"

echo "Done: $OUT/FlappySky-v$VERSION_NAME.apk"
