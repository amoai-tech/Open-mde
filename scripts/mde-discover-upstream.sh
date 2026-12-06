#!/usr/bin/env bash
# Runs only trusted main code with read access, before any candidate code executes.
set -euo pipefail
repo=CopilotKit/OpenBot
tag=${UPSTREAM_TAG:-}
commit=${UPSTREAM_COMMIT:-}
baseline=${UPSTREAM_BASELINE:-}
branch=$(git rev-parse HEAD)
if [[ -f .openbot-upstream.json ]]; then
  recorded_repo=$(jq -er .upstreamRepository .openbot-upstream.json)
  recorded_repo=${recorded_repo#https://github.com/}
  recorded_repo=${recorded_repo%.git}
  [[ "${recorded_repo,,}" == "${repo,,}" ]]
  recorded=$(jq -er .upstreamCommit .openbot-upstream.json)
  [[ -z "$baseline" || "$baseline" == "$recorded" ]] || {
    echo "::error::Remove stale OPENBOT_UPSTREAM_COMMIT; the committed baseline is authoritative."
    exit 1
  }
  baseline=$recorded
fi
[[ "$baseline" =~ ^[0-9a-f]{40}$ ]]
git merge-base --is-ancestor "$baseline" "$branch"
if [[ -z "$tag" && -z "$commit" ]]; then
  tag=$(gh api "repos/$repo/releases/latest" --jq .tag_name)
elif [[ -z "$tag" || -z "$commit" ]]; then
  echo "::error::Manual upgrades require both tag and commit."
  exit 1
fi
[[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]
current="v$(jq -er .version package.json)"
[[ "$current" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
skip() {
  echo "needed=false" >> "$GITHUB_OUTPUT"
  echo "$*" >> "$GITHUB_STEP_SUMMARY"
  echo "$*"
  exit 0
}
if [[ "$tag" == "$current" ]]; then
  skip "Already on $tag; no upgrade needed."
fi
[[ "$(printf '%s\n' "$current" "$tag" | sort -V | tail -1)" == "$tag" ]] ||
  { echo "::error::Refusing downgrade from $current to $tag"; exit 1; }
# Dedupe automation PRs; never queue a second upgrade against the same baseline.
open=$(gh pr list --repo "$GITHUB_REPOSITORY" --base main --state open --limit 1000 --json headRefName,title,url)
if jq -e 'any(.[]; (.headRefName | startswith("upgrade/upstream-")) or (.title | startswith("Integrate upstream v")))' <<<"$open" >/dev/null; then
  skip "An upstream upgrade PR is already open; review it before proposing another."
fi
manifest=$(mktemp)
trap 'rm -f -- "$manifest"' EXIT
bash scripts/mde-upstream-release.sh "$tag" "$commit" > "$manifest"
commit=$(jq -er .source.commit "$manifest")
image=$(jq -er .artifacts.images.openbot.reference "$manifest")
# Fetch the exact tag again to check ancestry; no checkout or execution of its code.
git fetch --no-tags "https://github.com/$repo.git" "refs/tags/$tag"
[[ "$(git rev-parse 'FETCH_HEAD^{commit}')" == "$commit" ]]
git merge-base --is-ancestor "$baseline" "$commit"
if git merge-base --is-ancestor "$commit" "$branch"; then
  skip "Release commit already integrated; reconcile pins rather than opening another PR."
fi
{
  echo "needed=true"
  echo "tag=$tag"
  echo "commit=$commit"
  echo "baseline=$baseline"
  echo "base=$branch"
  echo "image=$image"
} >> "$GITHUB_OUTPUT"
{
  echo "### Verified upstream release: $tag"
  echo "- Current: $current"
  echo "- Release: https://github.com/$repo/releases/tag/$tag"
  echo "- Verified backend: $image"
  echo "- Documentation and skills are integrated from the same release tag."
  echo "- Source integration only; no merge, migration or deployment."
} >> "$GITHUB_STEP_SUMMARY"
