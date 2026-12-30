#!/bin/bash
# Removes Bloom: the app, its folders with all its threads and settings, the build and its tools. No sudo.
#   blood/mac/undo.sh [--dev | --test FOLDER] [--yes]
set -euo pipefail
. "$(dirname "$0")/place.sh"
undo() {
  local root id name old scheme port icon test apart yes remember
  place "$@"
  [ -f "$root/.made-by-orca-blood" ] || { echo "$name is not at $root; nothing removed." >&2; exit 1; }
  echo "This removes $root, with everything made inside $name: its threads, its settings, and any work that is only in $root/home."
  if [ -z "$yes" ]; then
    read -r -p "Type yes to go on: " answer
    [ "$answer" = yes ] || { echo "Nothing removed."; exit 1; }
  fi
  cd /
  # Orca leaves a terminal helper running on purpose; everything started from this folder ends here.
  local round pids
  for round in TERM KILL; do
    pids=$(ps -axo pid=,command= | awk -v root="$root/" '{ pid = $1; sub(/^ *[0-9]+ +/, ""); if (index($0, root) == 1) print pid }')
    [ -z "$pids" ] || { kill "-$round" $pids 2> /dev/null || true; sleep 2; }
  done
  local app register=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
  for app in "$name" "$old"; do [ ! -x "$register" ] || "$register" -u "$root/$app.app" > /dev/null 2>&1 || true; done
  if command -v tccutil > /dev/null; then tccutil reset All "$id" > /dev/null 2>&1 || true; fi
  local domain library=$HOME/Library
  for domain in "$id" "$id.helper" orca-sidebar; do
    if command -v defaults > /dev/null; then defaults delete "$domain" > /dev/null 2>&1 || true; fi
    rm -rf "$library/Preferences/$domain.plist" "$library/Caches/$domain" "$library/HTTPStorages/$domain" \
      "$library/HTTPStorages/$domain.binarycookies" "$library/WebKit/$domain" "$library/Saved Application State/$domain.savedState"
  done
  # Not "$name": another maker's app can be called Bloom, and this copy keeps nothing under that name.
  rm -rf "$library/Application Support/$old" "$library/Logs/$old" "$library/Caches/$old"
  chmod -R u+w "$root" 2> /dev/null || true
  rm -rf "$root"
  echo "Removed. The installed Orca and your own settings were left alone."
}
undo "$@"
exit
