# Which copy the scripts here work on: the person's own, or with "--test FOLDER" one to try things in.
#   place "$@"      sets root, id, name, shown, scheme, port, and test, yes, remember (each empty when not asked for)
# `name` is the app's file and never changes; `shown` is what the Dock and the menu bar say, from look-app-name.ts.
# Test copies run side by side when their folders are called orca-WORD-test: each WORD is an app of its own.
place() {
  local own=$HOME/Applications/OrcaBlood
  local names
  names=$(dirname "${BASH_SOURCE[0]}")/../../src/renderer/src/components/looks/look-app-name.ts
  test= yes= remember=
  root=$own id=blood.orca.private name="Orca Blood" scheme=orca-blood port=6769
  shown=$(sed -n "s/^export const LOOK_APP_NAME = '\([A-Za-z0-9 ]*\)'$/\1/p" "$names")
  shown=${shown:-$name}
  while [ $# -gt 0 ]; do
    case $1 in
      --yes) yes=1 ;;
      --remember) remember=1 ;;
      --test)
        case ${2:-} in /*) ;; *) echo "--test needs a full path to a folder of its own." >&2; exit 1 ;; esac
        test=1 root=$(real_path "$2") id=blood.orca.test name="Orca Blood Test" scheme=orca-blood-test shown="$shown Test"
        [ -n "$root" ] || { echo "Choose a folder of its own." >&2; exit 1; }
        shift ;;
      *) echo "Not known here: $1" >&2; exit 1 ;;
    esac
    shift
  done
  [ -n "$test" ] || return 0
  local checkout
  checkout=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
  if holds "$own" "$root"; then echo "$root is in the folder of the real copy." >&2; exit 1; fi
  if holds "$root" "$own" || holds "$root" "$HOME" || holds "$root" "$checkout"; then
    echo "$root holds the real copy, your home folder or this checkout; choose a folder of its own." >&2; exit 1
  fi
  local word=${root##*/}
  word=${word#orca-} word=${word%-test}
  case $word in blood | *[!a-z]*) return 0 ;; esac
  id=blood.orca.test.$word name="Orca Test $word" shown="$shown $word" scheme=orca-$word-test port=$((6770 + $(printf %s "$word" | cksum | cut -d' ' -f1) % 200))
}

# Whether the first folder is the second or one above it, however the two are spelled.
holds() {
  local at=$2
  while :; do
    if [ "$1" = "$at" ] || [ "$1" -ef "$at" ]; then return 0; fi
    [ "$at" != / ] || return 1
    at=$(dirname "$at")
  done
}

# The path without links, also for a folder that is not there yet.
real_path() {
  local at=$1 rest=
  case $1/ in */../* | */./*) echo "Give the path without . or .. in it: $1" >&2; return 1 ;; esac
  while [ ! -d "$at" ]; do
    if [ -e "$at" ] || [ -L "$at" ]; then echo "Not a folder: $at" >&2; return 1; fi
    rest=/$(basename "$at")$rest at=$(dirname "$at")
  done
  at=$(cd "$at" && /bin/pwd -P) || return 1
  printf '%s\n' "${at%/}$rest"
}
