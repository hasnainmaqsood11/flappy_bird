#!/usr/bin/env bash
# Packs the game's web files as an in-app update (see GameUpdater.java):
#   game.zip   the files in android/build/assets/www (run build.sh first)
#   game.json  build number, version, minimum native version, zip checksum
#   game.sig   ECDSA P-256 / SHA-256 signature of game.json
#
#   GAME_SIGNING_KEY=<base64 of the PEM private key> \
#   VERSION_CODE=123 VERSION_NAME=1.2.123 ./android/game-bundle.sh <out-dir>
#
# The app only installs a bundle whose signature matches the public key
# built into GameUpdater.java, so keep the private key secret.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
OUTDIR="${1:?usage: game-bundle.sh <out-dir>}"
: "${GAME_SIGNING_KEY:?set GAME_SIGNING_KEY}"
: "${VERSION_CODE:?set VERSION_CODE}"
: "${VERSION_NAME:?set VERSION_NAME}"
WWW="$HERE/build/assets/www"
[ -f "$WWW/index.html" ] || { echo "Run android/build.sh first." >&2; exit 1; }

SHELL_VERSION="$(grep -oE 'SHELL_VERSION = [0-9]+' "$HERE/src/com/hasnainmaqsood/flappysky/GameUpdater.java" | grep -oE '[0-9]+$')"
mkdir -p "$OUTDIR"
OUTDIR="$(cd "$OUTDIR" && pwd)"
rm -f "$OUTDIR/game.zip" "$OUTDIR/game.json" "$OUTDIR/game.sig"

(cd "$WWW" && zip -q -r -X "$OUTDIR/game.zip" .)
SHA="$(sha256sum "$OUTDIR/game.zip" | cut -d' ' -f1)"
SIZE="$(stat -c %s "$OUTDIR/game.zip")"
printf '{"build":%s,"version":"%s","minShell":%s,"zipSha256":"%s","zipSize":%s}\n' \
  "$VERSION_CODE" "$VERSION_NAME" "$SHELL_VERSION" "$SHA" "$SIZE" > "$OUTDIR/game.json"

KEY="$(mktemp)"
trap 'rm -f "$KEY"' EXIT
echo "$GAME_SIGNING_KEY" | base64 -d > "$KEY"
openssl dgst -sha256 -sign "$KEY" -out "$OUTDIR/game.sig" "$OUTDIR/game.json"

echo "Game bundle: $(cat "$OUTDIR/game.json")"
