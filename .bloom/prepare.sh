#!/usr/bin/env bash
set -euo pipefail
[[ $TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ $(git rev-parse HEAD) == "$GITHUB_SHA" ]]
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git remote add upstream https://github.com/stablyai/orca.git
git remote set-url --push upstream DISABLED
git config remote.upstream.promisor true
git config remote.upstream.partialclonefilter blob:none
git fetch --no-tags --unshallow --filter=blob:none origin fork/main
git switch -C fork/main "$GITHUB_SHA"
node .bloom/sync.mjs prepare "$TAG"
ref="sync/orca-$TAG"
test "$(git rev-parse "$ref^1")" = "$GITHUB_SHA"
test "$(git rev-parse "$ref^2")" = "$(git rev-parse "$TAG^{commit}")"
git diff --quiet "$GITHUB_SHA" "$ref" -- .github/workflows
git diff --check "$GITHUB_SHA" "$ref"
echo "tree=$(git rev-parse "$ref^{tree}")" >> "$GITHUB_OUTPUT"
echo "upstream=$(git rev-parse "$ref^2")" >> "$GITHUB_OUTPUT"
