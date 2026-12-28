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
  local line="export PATH='$root/bin:$path'"
  for file in .zprofile .bash_profile; do printf '%s\n' "$line" > "$root/home/$file"; done
  printf '%s\n' "PROMPT='%1~ %# '" > "$root/home/.zshrc"
  if [ -f "$real/.gitconfig" ] && [ ! -f "$root/home/.gitconfig" ]; then
    printf '[include]\n\tpath = %s/.gitconfig\n' "$real" > "$root/home/.gitconfig"
  fi
  if [ ! -d "$root/home/projects/practice" ]; then
    git init -q -b main "$root/home/projects/practice"
    printf '# Practice\n\nA project to try Orca Blood with.\n' > "$root/home/projects/practice/README.md"
    git -C "$root/home/projects/practice" add README.md
    git -C "$root/home/projects/practice" -c user.name=Practice -c user.email=practice@example.invalid -c commit.gpgsign=false commit -qm Start
  fi
}
