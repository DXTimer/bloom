# Which copy the scripts here work on: the person's own, or with "--test FOLDER" one to try things in.
#   place "$@"      sets root, id, name, scheme, and test (empty for the person's own)
place() {
  test=
  root=$HOME/Applications/OrcaBlood id=blood.orca.private name="Orca Blood" scheme=orca-blood
  [ "${1:-}" = --test ] || return 0
  case ${2:-} in /*) ;; *) echo "--test needs a full path to a folder of its own." >&2; exit 1 ;; esac
  case $2/ in "$root"/*) echo "$2 is in the folder of the real copy." >&2; exit 1 ;; esac
  test=1
  root=${2%/} id=blood.orca.test name="Orca Blood Test" scheme=orca-blood-test
}
