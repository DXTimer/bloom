# Which copy the scripts here work on: the person's own, or with "--test FOLDER" one to try things in.
#   place "$@"      sets root, id, name, scheme, port, and test (empty for the person's own)
# Test copies run side by side when their folders are called orca-WORD-test: each WORD is an app of its own.
place() {
  test=
  root=$HOME/Applications/OrcaBlood id=blood.orca.private name="Orca Blood" scheme=orca-blood port=6769
  [ "${1:-}" = --test ] || return 0
  case ${2:-} in /*) ;; *) echo "--test needs a full path to a folder of its own." >&2; exit 1 ;; esac
  case $2/ in "$root"/*) echo "$2 is in the folder of the real copy." >&2; exit 1 ;; esac
  test=1
  root=${2%/} id=blood.orca.test name="Orca Blood Test" scheme=orca-blood-test
  local word=${root##*/}
  word=${word#orca-} word=${word%-test}
  case $word in blood | *[!a-z]*) return 0 ;; esac
  id=blood.orca.test.$word name="Orca Test $word" scheme=orca-$word-test port=$((6770 + $(printf %s "$word" | cksum | cut -d' ' -f1) % 200))
}
