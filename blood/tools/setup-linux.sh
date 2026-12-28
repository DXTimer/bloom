#!/bin/bash
# Blood 0.0.25 and everything pkg/ui needs to draw without a screen on Debian 13 x86-64, with no root.
#   blood/tools/setup-linux.sh DIR    then    . DIR/env.sh
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$1"/{debs,sysroot,bin,lib,wgpu,blood}
root=$(cd "$1" && pwd)

fetch() { # url sha256 file
  curl -sfL -o "$3" "$1" && echo "$2  $3" | sha256sum -c --quiet
}
fetch https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-linux-x86_64.tar.gz \
  0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84 "$root/blood.tar"
tar -xf "$root/blood.tar" -C "$root/blood"
fetch https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip \
  95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a "$root/wgpu.zip"
python3 -I -m zipfile -e "$root/wgpu.zip" "$root/wgpu"

(cd "$root/debs" && xargs apt-get download -qq < "$repo/blood/tools/linux-packages.txt")
for deb in "$root"/debs/*.deb; do dpkg -x "$deb" "$root/sysroot"; done
libs=$root/sysroot/usr/lib/x86_64-linux-gnu
# Some -dev links name a library this machine already has rather than one we unpacked.
find "$libs" -xtype l | while read -r link; do
  host=/usr/lib/x86_64-linux-gnu/$(basename "$(readlink "$link")")
  if [ -e "$host" ]; then ln -sf "$host" "$link"; fi
done

# Blood lets a downloaded package read headers only below the compiler's own prefix, so give it one.
cp -r "$root"/wgpu/include/* "$root/sysroot/usr/include/"
ln -sfn sysroot/usr/include "$root/include"
ln -sfn ../sysroot/usr/lib/llvm-19/lib/clang "$root/lib/clang"
cat > "$root/bin/clang" <<EOF
#!/bin/sh
S=$root/sysroot; L=$libs
export LD_LIBRARY_PATH=\$L:\$S/usr/lib/llvm-19/lib:\$LD_LIBRARY_PATH
exec \$S/usr/lib/llvm-19/bin/clang -Wno-unused-command-line-argument -DUI_LINUX_HAS_WGPU=1 \\
  -isystem \$S/usr/include -isystem \$S/usr/include/x86_64-linux-gnu \\
  -isystem \$S/usr/include/freetype2 -isystem \$S/usr/include/harfbuzz \\
  -B\$S/usr/lib/llvm-19/bin -L\$L -L$root/wgpu/lib \\
  -Wl,--disable-new-dtags -Wl,-rpath,$root/wgpu/lib -Wl,-rpath,\$L "\$@"
EOF
chmod +x "$root/bin/clang"
echo "{\"ICD\":{\"api_version\":\"1.4.305\",\"library_path\":\"$libs/libvulkan_lvp.so\"},\"file_format_version\":\"1.0.0\"}" > "$root/lvp.json"
cat > "$root/fonts.conf" <<EOF
<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>
<dir>$repo/src/renderer/src/assets/fonts</dir><dir>$root/sysroot/usr/share/fonts</dir>
<alias binding="same"><family>monospace</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
<cachedir>$root/font-cache</cachedir></fontconfig>
EOF
cat > "$root/env.sh" <<EOF
export PATH=$(dirname "$(find "$root/blood" -name blood -type f | head -1)"):$root/bin:\$PATH
export BLOOD_CC=$root/bin/clang
export LD_LIBRARY_PATH=$libs:$root/sysroot/usr/lib/llvm-19/lib:$root/wgpu/lib
export VK_DRIVER_FILES=$root/lvp.json FONTCONFIG_FILE=$root/fonts.conf
EOF
echo "ready: . $root/env.sh"
