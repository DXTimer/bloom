#!/bin/bash
# Everything the speed test needs beside Blood itself, with no root, on Debian 13 x86-64:
# Orca's Electron version, a virtual display, both programs and the driver.
#   . ~/.cache/orca-blood/env.sh && blood/tools/speed/setup.sh DIR
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../../.." && pwd)
mkdir -p "$1"/{debs,sysroot,electron}
root=$(cd "$1" && pwd)
libs=$root/sysroot/usr/lib/x86_64-linux-gnu

version=$(node -p "require('$repo/node_modules/electron/package.json').version")
zip=electron-v$version-linux-x64.zip
sum=$(node -p "require('$repo/node_modules/electron/checksums.json')['$zip']")
if [ ! -x "$root/electron/electron" ]; then
  curl -sfL -o "$root/electron.zip" "https://github.com/electron/electron/releases/download/v$version/$zip"
  echo "$sum  $root/electron.zip" | sha256sum -c --quiet
  python3 -I -m zipfile -e "$root/electron.zip" "$root/electron"
  chmod +x "$root/electron/electron" "$root/electron/chrome_crashpad_handler"
fi

want="libgtk-3-0t64 libnss3 libgbm1 libasound2t64 libxcomposite1 libxdamage1 libxrandr2 libxkbcommon0 libatspi2.0-0t64
  libcups2t64 libatk-bridge2.0-0t64 xvfb x11-xkb-utils"
dev="libx11-dev libxtst-dev libxdamage-dev libxext-dev libxfixes-dev libxi-dev x11proto-dev"
if [ ! -x "$root/sysroot/usr/bin/Xvfb" ]; then
  missing=$dev
  for p in $(apt-cache depends --recurse --no-recommends --no-suggests --no-conflicts --no-breaks --no-replaces \
    --no-enhances $want libxtst6 | grep '^\w' | sort -u); do
    dpkg -s "$p" >/dev/null 2>&1 || missing="$missing $p"
  done
  (cd "$root/debs" && apt-get download -qq $missing)
  for deb in "$root"/debs/*.deb; do dpkg -x "$deb" "$root/sysroot"; done
fi

clang -std=c23 -O2 -Wall -Wextra "$here/driver.c" -o "$root/driver" -isystem "$root/sysroot/usr/include" \
  -L"$libs" -Wl,-rpath,"$libs" \
  -l:libX11.so.6 -l:libXtst.so.6 -l:libXdamage.so.1 -l:libXext.so.6 -l:libXfixes.so.3

(cd "$repo" && pnpm run build:packages >/dev/null &&
  pnpm exec vite build --config blood/tools/speed/react/vite.config.mts --outDir "$root/app" --logLevel error)
cp "$here/react/electron-main.cjs" "$root/app/main.cjs"
(cd "$repo/blood" && blood pkg fetch && blood build orca.main --release -o "$root/sidebar")
echo "ready: node blood/tools/speed/run.mjs $root"
