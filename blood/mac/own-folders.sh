# Fills the copy's own folders. Used by build.sh and by the test in try-copy.mjs.
#   own_folders ROOT REAL_HOME SEARCH_PATH
own_folders() {
  local root=$1 real=$2 path=$3
  mkdir -p "$root"/{home/projects,data,tmp,bin}
  chmod 700 "$root" "$root/home" "$root/data" "$root/tmp"
  printf '%s\n' "$path" > "$root/path.txt"
  # Stands in for macOS's keychain tool: "not found", so nothing here reads or changes the real keychain.
  printf '#!/bin/sh\necho "security: this copy does not use the keychain; the item could not be found." >&2\nexit 44\n' > "$root/bin/security"
  chmod 755 "$root/bin/security"
  # The system's own start-up files put /usr/bin first again, so the terminals repeat the copy's search path.
  local line="export PATH='$root/data/cli/bin:$root/bin:$path'"
  for file in .zprofile .bash_profile; do printf '%s\n' "$line" > "$root/home/$file"; done
  printf '%s\n' "PROMPT='%1~ %# '" > "$root/home/.zshrc"
  if [ -f "$real/.gitconfig" ] && [ ! -f "$root/home/.gitconfig" ]; then
    printf '[include]\n\tpath = %s/.gitconfig\n' "$real" > "$root/home/.gitconfig"
  fi
  if [ ! -d "$root/home/projects/practice" ]; then
    git init -q -b main "$root/home/projects/practice"
    printf '# Practice\n\nA project to try Bloom with.\n' > "$root/home/projects/practice/README.md"
    git -C "$root/home/projects/practice" add README.md
    git -C "$root/home/projects/practice" -c user.name=Practice -c user.email=practice@example.invalid -c commit.gpgsign=false commit -qm Start
  fi
}

# Whether a program answers --version within 20 seconds, started the way the copy starts it.
#   starts_in_copy ROOT PROGRAM
starts_in_copy() {
  local root=$1 program=$2 pid tries
  (cd "$root/home" && exec env -i HOME="$root/home" PATH="$root/bin:$(cat "$root/path.txt")" TMPDIR="$root/tmp" SHELL="${SHELL:-/bin/sh}" \
    USER="${USER:-}" LOGNAME="${LOGNAME:-}" LANG="${LANG:-en_US.UTF-8}" DISABLE_AUTOUPDATER=1 "$program" --version) < /dev/null > /dev/null 2>&1 &
  pid=$!
  for ((tries = 0; tries < 100; tries++)); do
    kill -0 "$pid" 2> /dev/null || { wait "$pid"; return; }
    sleep 0.2
  done
  kill "$pid" 2> /dev/null || true
  wait "$pid" 2> /dev/null || true
  return 1
}

# Claude's own start script can look for the program under $HOME, which in the copy is another folder. Then the copy
# gets a script that looks in the person's folder, at every start because Claude replaces its version folder. It only
# reads there: the program runs with the copy's home, so sign-ins and settings stay apart.
#   own_claude ROOT REAL_HOME SEARCH_PATH      one line on what it found
own_claude() {
  local root=$1 real=$2 path=$3 theirs versions file=$1/bin/claude
  rm -f "$file"
  theirs=$(PATH=$path command -v claude) || { echo "claude: not installed"; return 0; }
  if starts_in_copy "$root" "$theirs"; then echo "claude: starts"; return 0; fi
  versions="$real/Library/Application Support/Claude/claude-code"
  if [ -d "$versions" ]; then
    {
      printf '#!/bin/sh\n# Made by Bloom: the newest Claude on this Mac, with the home folder of the copy.\n'
      printf 'D=%s\nHOME=%s\nexport HOME\n' "$(quoted "$versions")" "$(quoted "$root/home")"
      cat << 'END'
for version in $(ls -1 "$D" | grep -Ex '[0-9]+([.][0-9]+)*' | sort -Vr); do
  for app in "$D/$version"/*/claude.app "$D/$version/claude.app"; do
    program="$app/Contents/MacOS/claude"
    if [ -f "$program" ] && [ -x "$program" ]; then exec "$program" "$@"; fi
  done
done
echo "No Claude program found in $D" >&2
exit 127
END
    } > "$file"
    chmod 755 "$file"
    if starts_in_copy "$root" "$file"; then echo "claude: starts, through $file"; return 0; fi
    rm -f "$file"
  fi
  echo "claude: does NOT start with the copy's home folder; try: HOME='$root/home' '$theirs' --version"
}

# The command agents and terminals reach this copy with, as orca-dev and as orca. Orca's development start makes it;
# the copy starts without that. It talks to this copy's data only, so never to an installed Orca.
#   own_cli ROOT CODE NODE APP
own_cli() {
  local bin=$1/data/cli/bin cli=$2/out/cli/index.js name
  mkdir -p "$bin"
  for name in orca-dev orca; do
    {
      printf '#!/bin/sh\n# Made by Bloom.\n'
      printf 'export ORCA_USER_DATA_PATH=%s ORCA_CLI_COMMAND=%s ORCA_APP_EXECUTABLE=%s ORCA_DEV_CLI_INVOCATION=1\n' \
        "$(quoted "$1/data")" "$(quoted "$bin/orca-dev")" "$(quoted "$4/Contents/MacOS/orca-blood")"
      printf 'unset ORCA_APP_EXECUTABLE_NEEDS_APP_ROOT ORCA_OPEN_COMMAND\n'
      printf 'exec %s %s "$@"\n' "$(quoted "$3")" "$(quoted "$cli")"
    } > "$bin/$name"
    chmod 755 "$bin/$name"
  done
}

quoted() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }

# Quits the app, if it is open, as a person would. Fails when it is still there after 30 seconds.
#   quit_app ROOT NAME
quit_app() {
  local tries pids
  for ((tries = 0; tries < 150; tries++)); do
    # Only the app itself is started with this flag; its terminal helper, which outlives it on purpose, is not.
    pids=$(ps -axo pid=,command= | awk -v app="$1/$2.app/" '{ pid = $1; sub(/^ *[0-9]+ +/, ""); if (index($0, app) == 1 && index($0, "--use-mock-keychain")) print pid }')
    [ -n "$pids" ] || return 0
    [ "$tries" -gt 0 ] || kill $pids 2> /dev/null || true
    sleep 0.2
  done
  return 1
}

# Ends what still runs from the old app: the helper that keeps terminals open after quitting. Threads are kept on disk.
#   end_helpers ROOT NAME
end_helpers() {
  local round pids
  for round in TERM KILL; do
    pids=$(ps -axo pid=,command= | awk -v app="$1/$2.app/" -v data="$1/data/" '{ pid = $1; sub(/^ *[0-9]+ +/, ""); if (index($0, app) == 1 || index($0, data) == 1) print pid }')
    [ -n "$pids" ] || return 0
    [ "$round" = KILL ] || echo "   ending the terminals the old copy left open"
    kill "-$round" $pids 2> /dev/null || true
    sleep 2
  done
}
