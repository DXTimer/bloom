# Which copy the scripts here work on: the person's own, or with "--test FOLDER" one to try things in.
#   place "$@"      sets root, id, name, old, scheme, port, icon, and test, apart, yes, remember (each empty when not asked for)
# `apart` is a copy that runs from its own copy of the checkout, so the checkout can change while the app is open.
# `name` is the app: its file, the Dock, the menu bar. `old` is what its file was called before; build.sh replaces that one.
# The folder, the app ID and the link scheme keep their first names, so threads, permissions and sign-ins stay.
# Test copies run side by side when their folders are called orca-WORD-test: each WORD is an app of its own.
place() {
  # In a terminal of a copy, HOME is that copy's own home folder; these scripts are about the person's.
  if [ "${HOME##*/}" = home ] && [ -f "$HOME/../.made-by-orca-blood" ]; then HOME=$(eval echo "~$(id -un)"); fi
  local own=$HOME/Applications/OrcaBlood
  test= apart= yes= remember= icon=icon.icns
  root=$own id=blood.orca.private name=Bloom old="Orca Blood" scheme=orca-blood port=6769
  while [ $# -gt 0 ]; do
    case $1 in
      --yes) yes=1 ;;
      --remember) remember=1 ;;
      --apart) apart=1 ;;
      --dev) apart=1 root=$HOME/Applications/BloomDev id=blood.bloom.dev name="Bloom Dev" old="Bloom Dev" scheme=bloom-dev port=6759 icon=icon-dev.icns ;;
      --test)
        case ${2:-} in /*) ;; *) echo "--test needs a full path to a folder of its own." >&2; exit 1 ;; esac
        test=1 root=$(real_path "$2") id=blood.orca.test name="Bloom Test" old="Orca Blood Test" scheme=orca-blood-test icon=icon-test.icns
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
  if holds "$root" "$own" || holds "$root" "$HOME" || { [ -z "$apart" ] && holds "$root" "$checkout"; }; then
    echo "$root holds the real copy, your home folder or this checkout; choose a folder of its own." >&2; exit 1
  fi
  local word=${root##*/}
  word=${word#orca-} word=${word%-test}
  case $word in blood | *[!a-z]*) return 0 ;; esac
  [ "$word" != dev ] || icon=icon-dev.icns
  id=blood.orca.test.$word name="Bloom Test $word" old="Orca Test $word" scheme=orca-$word-test port=$((6770 + $(printf %s "$word" | cksum | cut -d' ' -f1) % 200))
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

# A search path without what an Orca or a copy of it put there for its own terminals; bloom.py has the same for `dev`.
#   clean_path SEARCH_PATH REAL_HOME
clean_path() {
  local each at kept= rest=$1:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:
  while [ -n "$rest" ]; do
    each=${rest%%:*} rest=${rest#*:}
    case $each/ in [!/]* | /Applications/Orca.app/* | "$2/Applications/OrcaBlood/"* | "$2/Applications/BloomDev/"* | "$2/Library/Application Support/"*) continue ;; esac
    case :$kept: in *":$each:"*) continue ;; esac
    at=$each
    while [ "$at" != / ] && [ ! -f "$at/.made-by-orca-blood" ]; do at=$(dirname "$at"); done
    [ "$at" = / ] && kept=$kept${kept:+:}$each
  done
  printf '%s\n' "$kept"
}
