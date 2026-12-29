#!/usr/bin/env bash
set -euo pipefail
repo=DXTimer/bloom
base=fork/main
pin=$(gh api "repos/$repo/contents/.bloom/upstream.json?ref=$GITHUB_SHA" --jq '.content | @base64d | fromjson | .tag')
[[ $pin =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
prs=$(gh api --paginate "repos/$repo/pulls?base=fork%2Fmain&state=all&per_page=100" \
  --jq '.[] | select(.head.repo.full_name=="DXTimer/bloom") | [.head.ref,.state,.html_url] | @tsv')
pending=$(awk '$1 ~ /^sync\/orca-v[0-9]+\.[0-9]+\.[0-9]+$/ && $2=="open" {print $3}' <<< "$prs")
if [[ -n $pending ]]; then
  echo "Awaiting review: $pending"
  exit 0
fi

# Orca also publishes mobile artifacts, and a previously pinned release may have been withdrawn.
page=1
versions=$pin
while true; do
  releases=$(gh api "repos/stablyai/orca/releases?per_page=100&page=$page")
  tags=$(jq -r '.[] | select(.draft == false and .prerelease == false)
    | .tag_name | select(test("^v[0-9]+\\.[0-9]+\\.[0-9]+$"))' <<< "$releases")
  versions=$(printf '%s\n%s\n' "$versions" "$tags" | sed '/^$/d' | sort -Vu)
  if [[ $(jq length <<< "$releases") -lt 100 ]] || grep -Fxq "$pin" <<< "$tags" || [[ $(head -1 <<< "$versions") != "$pin" ]]; then
    break
  fi
  ((page+=1))
done
while read -r tag; do
  if awk -v ref="sync/orca-$tag" '$1==ref {found=1} END {exit !found}' <<< "$prs"; then
    continue
  fi
  echo "Checking $tag after $pin on $base"
  echo "tag=$tag" >> "$GITHUB_OUTPUT"
  exit 0
done < <(awk -v pin="$pin" 'newer {print} $0==pin {newer=1}' <<< "$versions")
echo "No unreviewed stable release after $pin"
