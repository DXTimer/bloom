#!/bin/sh
# Stands in for an AI agent on the test server. It reports its state the way real ones do (OSC 7501) and does what
# it is told on stdin: working, ask, done, fail, or quit. No model is called.
app=$1
# Pictures of this must not show whose machine it ran on.
printf '\033[H\033[2J\033[3J'
say() { printf '\033]7501;state=%s:app=%s\033\\' "$1" "$app"; }
act() {
  case $1 in
    working) say working; echo "[$app stand-in] working" ;;
    ask) say 'blocked:kind=question'; echo "[$app stand-in] asks a question" ;;
    done) say done; echo "[$app stand-in] finished" ;;
    fail) say error; echo "[$app stand-in] failed" ;;
  esac
}
act "$2"
# "shell" leaves a prompt to type at, with the thread still there.
[ "$3" = shell ] && exec bash
while read -r word; do
  [ "$word" = quit ] && exit
  act "$word"
done
