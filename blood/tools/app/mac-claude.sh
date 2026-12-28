#!/bin/sh
D="$HOME/Library/Application Support/Claude/claude-code"
for version in $(ls -1 "$D" | grep -Ex "[0-9]+([.][0-9]+)*" | sort -Vr); do
    V="$D/$version"
    [ -d "$V" ] || continue
    for app in "$V"/*/claude.app "$V/claude.app"; do
        binary="$app/Contents/MacOS/claude"
        if [ -f "$binary" ] && [ -x "$binary" ]; then
            exec "$binary" "$@"
        fi
    done
done
echo "No executable Claude found in $D" >&2
exit 127
