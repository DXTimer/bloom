#!/bin/bash
# The sidebar as WebAssembly, into the app's own sources.   . DIR/env.sh && blood/tools/build-web.sh
# Needs wasm-ld from LLVM 19 or newer: set BLOOD_WASM_LD when it is not on PATH.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
out=$here/../src/renderer/src/components/sidebar/blood/wasm
stage=$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/orca-blood-web.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp "$here"/sidebar/{feed,icons,model,pace,sidebar,theme}.blood "$here"/web/*.blood "$stage/"
if [ -f "$here/web/package.lock" ]; then cp "$here/web/package.lock" "$stage/"; fi
cd "$stage"
if [ -f package.lock ]; then blood pkg fetch; else blood pkg lock; blood pkg fetch; fi
blood build orca --emit cdylib --target wasm32-unknown-unknown --opt s -o sidebar.wasm
mkdir -p "$out"
cp sidebar.wasm "$out/sidebar.wasm"
if [ -f package.lock ]; then cp package.lock "$here/web/package.lock"; fi
ls -l "$out/sidebar.wasm"
