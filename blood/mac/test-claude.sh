#!/bin/bash
# Tries own_claude with a pretend Mac home: the start script of the real Mac and made-up versions. Run it anywhere.
#   blood/mac/test-claude.sh WORK_DIR
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
. "$here/own-folders.sh"
work=$1/"a person's Mac"
real=$work/person
root=$real/Applications/OrcaBlood
versions="$real/Library/Application Support/Claude/claude-code"
path=$real/.local/bin:/usr/bin:/bin
failed=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got '$2', wanted '$3'"; failed=1; fi; }
has() { case $2 in *"$3"*) echo "ok   $1" ;; *) echo "FAIL $1: $2"; failed=1 ;; esac; }
version() { # number folder-inside
  mkdir -p "$versions/$1$2/claude.app/Contents/MacOS"
  printf '#!/bin/sh\necho "%s|$HOME|$*"\n' "$1" > "$versions/$1$2/claude.app/Contents/MacOS/claude"
  chmod 755 "$versions/$1$2/claude.app/Contents/MacOS/claude"
}
rm -rf "$work"
mkdir -p "$real/.local/bin" "$real/.claude"
echo '{}' > "$real/.claude/settings.json"
cp "$here/../tools/app/mac-claude.sh" "$real/.local/bin/claude" # the script on the Mac this is for
chmod 755 "$real/.local/bin/claude"
version 2.1.9 ""
version 2.1.354 /darwin-arm64
mkdir -p "$versions/2.1.400" "$versions/latest-broken"
theirs() { (cd "$real" && find . -path ./Applications -prune -o -print0 | sort -z | xargs -0 ls -ldn --time-style=full-iso 2> /dev/null); }

own_folders "$root" "$real" "$path"
before=$(theirs)
has "the Mac's own script does not start in the copy" "$(HOME=$root/home "$real/.local/bin/claude" 2>&1 || true)" "No executable Claude found"
has "so the copy gets its own" "$(own_claude "$root" "$real" "$path")" "claude: starts, through"
ask() { HOME=$root/home PATH=$root/bin:$path claude -p "two words"; }
check "it starts the newest version with the copy's home" "$(ask)" "2.1.354|$root/home|-p two words"
check "and nothing changed in the person's home" "$(theirs)" "$before"
rm -rf "$versions/2.1.354"
version 2.1.358 /darwin-arm64
check "after an update it starts the new version" "$(ask)" "2.1.358|$root/home|-p two words"
own_claude "$root" "$real" "$path" > /dev/null
check "a second build keeps it" "$(ask)" "2.1.358|$root/home|-p two words"
printf '#!/bin/sh\necho 3.0.0\n' > "$real/.local/bin/claude"
check "a claude that starts by itself is left alone" "$(own_claude "$root" "$real" "$path") $(ls "$root/bin")" "claude: starts security"
printf '#!/bin/sh\nexit 3\n' > "$real/.local/bin/claude"
rm -rf "$versions"
has "without a Claude folder it says so" "$(own_claude "$root" "$real" "$path")" "does NOT start"
check "and leaves no script behind" "$(ls "$root/bin")" security
rm "$real/.local/bin/claude"
check "without claude there is nothing to do" "$(own_claude "$root" "$real" "$path")" "claude: not installed"
mkdir -p "$versions"
touch "$versions/keep" "$root/.made-by-orca-blood"
HOME=$real bash "$here/undo.sh" --yes > /dev/null
check "undo leaves the person's Claude folder" "$(ls "$versions") $([ -e "$root" ] || echo gone)" "keep gone"
rm -rf "$work"
exit $failed
