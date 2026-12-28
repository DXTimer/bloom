#!/bin/bash
# Everything the speed test needs on an Apple Silicon Mac (macOS 15 or newer), with no sudo.
# First: xcode-select --install, then node and pnpm, then `pnpm install` in this repository.
#   blood/tools/speed/setup-mac.sh ~/.cache/orca-speed
set -euo pipefail
[ "$(uname -sm)" = "Darwin arm64" ] || { echo "this is for an Apple Silicon Mac; use setup.sh on Linux" >&2; exit 1; }
for tool in clang node pnpm; do
  command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 1; }
done
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
[ -d "$repo/node_modules/electron" ] || { echo "run pnpm install in $repo first" >&2; exit 1; }
mkdir -p "$1"
root=$(cd "$1" && pwd)

fetch() { # url sha256 file
  [ -f "$3" ] || curl -fL --progress-bar -o "$3.part" "$1"
  [ -f "$3" ] || mv "$3.part" "$3"
  echo "$2  $3" | shasum -a 256 -c - >/dev/null || { echo "wrong checksum: $3" >&2; rm -f "$3"; exit 1; }
}
version=$(node -p "require('$repo/node_modules/electron/package.json').version")
zip=electron-v$version-darwin-arm64.zip
fetch "https://github.com/electron/electron/releases/download/v$version/$zip" \
  "$(node -p "require('$repo/node_modules/electron/checksums.json')['$zip']")" "$root/$zip"
[ -d "$root/electron/Electron.app" ] || { mkdir -p "$root/electron" && ditto -xk "$root/$zip" "$root/electron"; }
fetch https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-macos-arm64.tar.gz \
  d480f13c805a11a829297fd5dcc9cb0cef71fbcbbacae87725dd3edaabdbe566 "$root/blood.tar.gz"
[ -d "$root/blood" ] || { mkdir "$root/blood" && tar -xf "$root/blood.tar.gz" -C "$root/blood"; }
PATH=$(dirname "$(find "$root/blood" -name blood -type f -perm -u+x | head -1)"):$PATH

clang -fobjc-arc -O2 -Wall -Wextra "$here/driver-mac.m" -o "$root/driver" -framework AppKit -framework CoreMedia \
  -framework CoreVideo -framework CoreGraphics -framework ScreenCaptureKit -framework QuartzCore
(cd "$repo" && pnpm run build:packages >/dev/null &&
  pnpm exec vite build --config blood/tools/speed/react/vite.config.mts --outDir "$root/app" --logLevel error)
cp "$here/react/electron-main.cjs" "$root/app/main.cjs"
(cd "$repo/blood" && blood pkg fetch && blood build orca.main --release -o "$root/sidebar")
cat <<EOF
ready. The test takes over the mouse and keyboard for about an hour, so leave the Mac alone, plugged in, with
notifications off. macOS asks once to let this terminal record the screen and control the Mac; restart it after that.
  node blood/tools/speed/run.mjs $root $root/raw-mac.jsonl
  node blood/tools/speed/report.mjs $root/raw-mac.jsonl
EOF
