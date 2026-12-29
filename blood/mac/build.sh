#!/bin/bash
# Builds "Orca Blood", a private copy of Orca with the Blood sidebar, for the Mac it runs on. No sudo.
#   blood/mac/build.sh                 from a checkout at ~/Applications/OrcaBlood/code (see README.md)
#   blood/mac/build.sh --test FOLDER   "Orca Blood Test" into FOLDER, from any checkout, next to the real copy
# Everything goes into that one folder. undo.sh removes it again.
set -euo pipefail
. "$(dirname "$0")/place.sh"
place "$@"

node_version=24.24.0
node_sha=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
pnpm_version=12.18.0

here=$(cd "$(dirname "$0")" && pwd -P)
code=$(cd "$here/../.." && pwd -P)
real=$HOME
log=$root/build.log
step=

say() { printf '\n== %s\n' "$*"; }
stop() { step=; printf '\nStopped: %s\n' "$*" >&2; exit 1; }
# On EXIT, not ERR: a command that fails inside a function would otherwise end the script without a word.
explain() {
  [ -z "$step" ] && return
  printf '\nStopped while %s. The end of %s says why:\n\n' "$step" "$log" >&2
  tail -n 25 "$log" >&2 || true
}
trap explain EXIT
quiet() { "$@" >> "$log" 2>&1; }

say "1/7 Checking this Mac"
[ "$(uname -sm)" = "Darwin arm64" ] || stop "this is for a Mac with an Apple chip."
[ "$(id -u)" != 0 ] || stop "run it as yourself, not with sudo."
[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || stop "it needs macOS 14 or newer."
case $code in *" "*) stop "the checkout may not have a space in its path: $code" ;; esac
[ -n "$test" ] || [ "$code" = "$(cd "$root" 2>/dev/null && pwd -P)/code" ] || stop "put the checkout at $root/code first (see blood/mac/README.md); this one is at $code."
if [ -n "$test" ]; then
  # The real copy runs from its checkout, so a test build there would change it while it is open.
  [ ! "$code" -ef "$HOME/Applications/OrcaBlood/code" ] || stop "make a test copy from another checkout; this one belongs to the real copy."
  # undo.sh removes the whole folder, so it may hold nothing else.
  [ -f "$root/.made-by-orca-blood" ] || [ -z "$(ls -A "$root" 2> /dev/null)" ] || stop "$root is not empty and not a test copy; choose a new folder."
fi
xcode-select -p > /dev/null 2>&1 || stop "Apple's developer tools are missing. Run: xcode-select --install"
for tool in clang git python3 curl shasum codesign plutil ditto; do
  command -v "$tool" > /dev/null || stop "missing: $tool"
done
printf 'int main(void) { return 0; }\n' | clang -x c - -o /dev/null 2> /dev/null || stop "clang does not work. Open Xcode once and accept its licence."
mkdir -p "$root"
free=$(df -g "$root" | awk 'NR == 2 { print $4 }')
[ "$free" -ge 15 ] || stop "it needs 15 GB of free space for the build; there are $free GB."
# Only the app itself is started with this flag; its terminal helper, which outlives it on purpose, is not.
if ps -axo command= | grep -F "$root/$name.app/" | grep -F -e --use-mock-keychain | grep -vq grep; then stop "$name is open. Quit it first."; fi
printf '   macOS %s, %s GB free, code at %s\n' "$(sw_vers -productVersion)" "$free" "$(git -C "$code" rev-parse --short HEAD)"

mkdir -p "$root/tools" "$root/build-home"
touch "$root/.made-by-orca-blood"
: > "$log"
"$here/check.sh" "$@" --remember
person_path=$PATH

# From here every tool gets a home folder of its own, so its caches and settings stay in $root too.
export HOME=$root/build-home
for variable in $(compgen -e | grep -E '^(ORCA_|npm_|PNPM_|NODE_|ELECTRON_|XDG_|CLAUDE|CODEX|BLOOD_)'); do unset "$variable"; done
# CI: pnpm then keeps every package inside the checkout. HUSKY: no commit hooks are set up.
export CI=1 HUSKY=0 ORCA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
fetch() { # url sha256 file
  [ -f "$3" ] || { curl -fsSL -o "$3.part" "$1" && mv "$3.part" "$3"; }
  echo "$2  $3" | shasum -a 256 -c - > /dev/null 2>&1 || { rm -f "$3"; stop "wrong checksum for $1; nothing of it was used."; }
}

say "2/7 Fetching Node $node_version and pnpm $pnpm_version into $root/tools"
step="fetching the tools"
tar=node-v$node_version-darwin-arm64
fetch "https://nodejs.org/dist/v$node_version/$tar.tar.gz" "$node_sha" "$root/tools/$tar.tar.gz"
[ -x "$root/tools/$tar/bin/node" ] || tar -xzf "$root/tools/$tar.tar.gz" -C "$root/tools"
export PATH=$root/tools/$tar/bin:/usr/bin:/bin:/usr/sbin:/sbin
[ -x "$root/tools/pnpm/node_modules/.bin/pnpm" ] || quiet npm install --prefix "$root/tools/pnpm" --no-fund --no-audit "pnpm@$pnpm_version"
export PATH=$root/tools/pnpm/node_modules/.bin:$PATH
[ "$(cd "$root/tools" && pnpm --version)" = "$pnpm_version" ] || stop "pnpm $pnpm_version does not start; see $log."

say "3/7 Installing Orca's packages (the longest step; it downloads a lot)"
step="installing the packages"
cd "$code"
quiet pnpm install --frozen-lockfile
quiet node config/scripts/native-build/node-addons/ensure-native-runtime.mjs --runtime=electron
[ -d node_modules/electron/dist/Electron.app ] || stop "Electron was not downloaded; see $log."

say "4/7 Building Orca; the Blood sidebar in it is ready-made"
step="building Orca"
quiet node config/scripts/workspace-package-build/build-workspace-packages.mjs
quiet node config/scripts/desktop-build/execution/run-electron-vite-build.mjs
# Not "pnpm build:cli": that also puts a link in /usr/local/bin.
quiet node config/scripts/cli-build/build-cli.mjs
quiet node config/scripts/cli-build/verify-cli-bin.mjs --fix-executable --fix-package-json
ls out/renderer/assets/sidebar-*.wasm > /dev/null 2>&1 || stop "the Blood sidebar is not in the build; see $log."

say "5/7 Making $name.app, shown as $shown"
step="making the app"
app=$root/$name.app
. "$here/own-folders.sh"
end_helpers "$root" "$name"
rm -rf "$app"
ditto node_modules/electron/dist/Electron.app "$app"
plist=$app/Contents/Info.plist
for pair in "CFBundleIdentifier=$id" "CFBundleName=$name" "CFBundleDisplayName=$name" CFBundleExecutable=orca-blood; do
  plutil -replace "${pair%%=*}" -string "${pair#*=}" "$plist"
done
# The file keeps its name, by which macOS, undo.sh and the check above find it; people read the shown one.
plutil -replace LSHasLocalizedDisplayName -bool true "$plist"
for language in "$app/Contents/Resources"/*.lproj; do
  printf '"CFBundleName" = "%s";\n"CFBundleDisplayName" = "%s";\n' "$shown" "$shown" > "$language/InfoPlist.strings"
done
plutil -remove CFBundleIconName "$plist" 2> /dev/null || true
plutil -replace CFBundleURLTypes -json "[{\"CFBundleURLName\":\"$name\",\"CFBundleURLSchemes\":[\"$scheme\"]}]" "$plist"
plutil -replace CFBundleIdentifier -string "$id.helper" "$app/Contents/Frameworks/Electron Helper.app/Contents/Info.plist"
cp "$here/icon.icns" "$app/Contents/Resources/electron.icns"
ditto "$here/app" "$app/Contents/Resources/app"
plutil -replace productName -string "$name" "$app/Contents/Resources/app/package.json"
quiet clang -O2 -Wall -Wextra "-DAPP_ID=\"$id\"" "-DAPP_NAME=\"$shown\"" "-DPHONE_PORT=\"$port\"" ${test:+-DTEST_COPY} "$here/start.c" -o "$app/Contents/MacOS/orca-blood"
quiet node --input-type=module -e "
  import { buildDevSwiftCliHelpers } from '$code/config/scripts/native-build/macos/swift-cli-helper-macos.mjs'
  buildDevSwiftCliHelpers(process.argv[1])" "$app/Contents/MacOS" || echo "   (left out: Orca's small keyboard helpers; the app works without them)"

say "6/7 Giving it folders of its own"
step="making its folders"
own_folders "$root" "$real" "$person_path"
own_cli "$root" "$code" "$root/tools/$tar/bin/node" "$app"
echo "   $(own_claude "$root" "$real" "$person_path")"
for agent in codex gemini opencode cursor-agent copilot droid grok; do
  theirs=$(PATH=$person_path command -v "$agent") || continue
  if starts_in_copy "$root" "$theirs"; then echo "   $agent: starts"; else echo "   $agent: does NOT start with the copy's home folder"; fi
done
printf '%s\n' "$code" > "$root/code.txt"
[ -f "$root/data/orca-data.json" ] || cp "$here/first-settings.json" "$root/data/orca-data.json"

say "7/7 Signing it for this Mac"
step="signing the app"
quiet xattr -cr "$app"
for program in "$app/Contents/MacOS"/*; do
  [ "$(basename "$program")" = orca-blood ] || quiet codesign --force --identifier "$id" --sign - "$program"
done
quiet codesign --force --deep --sign - "$app"
quiet codesign --verify --deep --strict "$app"
# Else macOS may keep showing the name it knew this file by.
quiet /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app"

step=
HOME=$real "$here/check.sh" "$@"
cat <<EOF

Ready. Open it with:   open "$app"
Remove it all with:    $here/undo.sh${test:+ --test "$root"}
EOF
