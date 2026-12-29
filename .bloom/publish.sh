#!/usr/bin/env bash
set -euo pipefail
repo=DXTimer/bloom
ref="sync/orca-$TAG"
[[ $(git rev-parse "$ref^{tree}") == "$CHECKED_TREE" ]]
[[ $(git rev-parse "$ref^2") == "$UPSTREAM" ]]
[[ $(git ls-remote origin refs/heads/fork/main | cut -f1) == "$GITHUB_SHA" ]]
existing=$(gh api "repos/$repo/pulls?state=all&head=DXTimer:$ref&base=fork%2Fmain" --jq '.[0].html_url // empty')
if [[ -n $existing ]]; then
  echo "Already reviewed or pending: $existing"
  exit 0
fi
if [[ -n $(git ls-remote origin "refs/heads/$ref") ]]; then
  git fetch --no-tags origin "refs/heads/$ref"
  [[ $(git rev-parse 'FETCH_HEAD^{tree}') == "$CHECKED_TREE" ]]
  [[ $(git show -s --format=%P FETCH_HEAD) == "$GITHUB_SHA $UPSTREAM" ]]
else
  git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin "$ref:refs/heads/$ref"
fi
args=()
if [[ $CHECK_STATE == failure ]]; then args+=(--draft); fi
gh pr create "${args[@]}" --repo "$repo" --base fork/main --head "$ref" --title "Sync Orca $TAG" --body "$(cat <<BODY
Bring [Orca $TAG](https://github.com/stablyai/orca/releases/tag/$TAG) into Bloom for review.

- Upstream commit $UPSTREAM
- Bloom base $GITHUB_SHA
- Verified tree $CHECKED_TREE
- Preflight **$CHECK_STATE**. [Changed-file checks and merge diagnostics](https://github.com/$repo/actions/runs/$GITHUB_RUN_ID)

Review the upstream changes and any overlapping Bloom paths. The sync preserves Bloom's workflow directory. Provider behavior still requires live testing where applicable.

Use a **merge commit** to retain both parents. Closing without merging skips this release.
BODY
)" | tee -a "$GITHUB_STEP_SUMMARY"
