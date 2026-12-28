#!/bin/bash
# Compares the settings files that Orca is known to write in a home folder with how they were before the first build.
#   blood/mac/check.sh [--test FOLDER]
# A changed file does not have to come from Orca Blood: the installed Orca and the agents write these too.
set -euo pipefail
. "$(dirname "$0")/place.sh"
place "$@"
[ -z "$test" ] || shift 2
saved=$root/before.txt
watched=(
  .claude/settings.json .claude/settings.local.json .codex/config.toml .codex/hooks.json .gemini/settings.json
  .cursor/hooks.json .copilot/config.json .config/opencode/opencode.json .factory/settings.json .grok/settings.json
  .zshrc .zprofile .bash_profile .bashrc .gitconfig .ssh/config .local/bin/orca .local/bin/orca-dev
  "Library/Application Support/orca/orca-data.json" /usr/local/bin/orca /usr/local/bin/orca-dev
)
state() {
  for file in "${watched[@]}"; do
    case $file in /*) path=$file ;; *) path=$HOME/$file ;; esac
    if [ -L "$path" ]; then echo "link to $(readlink "$path")  $path"
    elif [ -f "$path" ]; then echo "$(shasum -a 256 < "$path" | cut -c1-64)  $path"
    else echo "none  $path"; fi
  done
}
if [ "${1:-}" = --remember ]; then
  [ -f "$saved" ] || state > "$saved"
  exit 0
fi
[ -f "$saved" ] || { echo "Nothing to compare with: Orca Blood was not built here." >&2; exit 1; }
if changed=$(diff "$saved" <(state) | sed -n 's/^> [^/]*\(\/.*\)/   \1/p') && [ -z "$changed" ]; then
  echo "Your settings files are as they were before the first build (${#watched[@]} places checked)."
else
  printf 'Changed since the first build, by Orca Blood or by any other program:\n%s\n' "$changed"
fi
