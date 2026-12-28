# Maintaining Bloom

Bloom follows stable [Orca releases](https://github.com/stablyai/orca/releases). The default branch is `fork/main`. The initial GitHub `main` branch records the original fork point and is not a release channel. Work on short-lived branches based on `fork/main`. Always target DXTimer/bloom explicitly when creating pull requests from this fork.

## Local setup

Use Node 24, the pnpm version pinned in package.json, Git with `merge-tree --merge-base` support and authenticated GitHub CLI access for release discovery.

```sh
git clone https://github.com/DXTimer/bloom.git
cd bloom
git remote add upstream https://github.com/stablyai/orca.git
git remote set-url --push upstream DISABLED
git config remote.pushDefault origin
node .bloom/sync.mjs check
```

## Review a release

1. Start on a clean `fork/main` synced with origin. Run `node .bloom/sync.mjs check`. It reads the committed pin and latest stable release, fetches the exact tag from Orca, lists overlapping paths and computes a candidate tree. It can write local Git objects and tags. It never changes the index, working files or branch heads.
2. Read the release notes. Check the target tag and commit. To create a candidate, run `node .bloom/sync.mjs prepare vX.Y.Z` with the reviewed version. This requires the local branch to match origin. It creates a local `sync/orca-vX.Y.Z` branch and updates the pin there. It never pushes, deploys, runs upstream scripts or replaces an existing candidate.
3. Inspect in a separate worktree. Compare the result to the new upstream tag as well as to Bloom. Check every overlapping path for lost behavior, especially provider instructions, permission checks, update feeds, workflows and service endpoints.

```sh
git worktree add ../bloom-review sync/orca-vX.Y.Z
cd ../bloom-review
git diff --stat vX.Y.Z HEAD
git diff --stat HEAD^1 HEAD
git show HEAD:.bloom/upstream.json
```

4. Read the candidate's AGENTS.md. Review dependency and build changes before installing. Run focused checks for each ledger entry. Before pushing, run `pnpm check:changed --base=HEAD^1` on the initial candidate, or use its original Bloom parent as the base if there are follow-up commits. Record results, unresolved risks and actual provider evidence separately. A clean merge proves only Git compatibility.
5. Push only the candidate to origin and open a PR in DXTimer/bloom against `fork/main`. Preserve the merge parents when integrating. Do not squash or rebase release merges. Keep the last working build available. If a release fails after integration, revert the integration using its Bloom parent and confirm that the pin was restored. Never rewrite shared history.

## Why use the pinned base?

Orca release tags can be on separate lines of history. A normal merge may carry an old release-only change into the next release. The script instead merges the delta from the previous pinned tag to Bloom onto the new upstream tree. It uses an isolated index to record a two-parent commit. The first parent is Bloom and the second is the exact Orca release. The path check detects complete disappearance of a fork difference. Partial losses still require review.

If a tag moved, pause and verify it with upstream. If a conflict or disappearing path stops preparation, keep the current branch intact. Inspect the base, fork and target versions. In a separate branch, reconcile or retire the affected Bloom change with evidence, update the ledger, and retry after review. Do not resolve an entire subtree in favor of either side by default.

## Change ledger

| Area                | Fork files                                | Verification                                                                                                                     |
| ------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Repository identity | `.github/README.md`, `FORK.md`            | Check rendered links and keep upstream README and notices intact                                                                 |
| Release intake      | `.bloom/upstream.json`, `.bloom/sync.mjs` | Check current release, rehearse successive tags, verify both parents and the complete fork diff, reject downgrades and conflicts |

For each product change record the user outcome, upstream files touched, reason for each hook, focused verification and when the patch can be retired.

## Next milestones

- **Automated checks.** Keep inherited GitHub Actions disabled. Isolate Bloom-owned workflows before enabling hosted automation. Start with read-only release detection and candidate validation. Keep merging and publishing separate.
- **Independent builds.** Choose application identity, storage, signing, telemetry, connector hosting and update channels before distributing binaries. Preserve original license notices.
- **Team trial.** Run a named reviewer on real Claude Code and Codex sessions. Verify restricted access with two people, recovery after interrupted delivery and evidence for decisions. Repeat across an upstream update. Record actual merge effort and provider-specific changes.
