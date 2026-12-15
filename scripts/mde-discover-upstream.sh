#!/usr/bin/env bash
# Trusted main, read-only. Scheduled runs discover only; manual runs request reviewed integration.
set -euo pipefail
helpers=$(cd "$(dirname "$0")" && pwd)
repo=CopilotKit/OpenBot
tag=${UPSTREAM_TAG:-}
commit=${UPSTREAM_COMMIT:-}
baseline=${UPSTREAM_BASELINE:-}
main_commit=$(git rev-parse HEAD)
fail() { echo "::error::$*" >&2; exit 1; }
for name in GITHUB_REPOSITORY GITHUB_OUTPUT GITHUB_STEP_SUMMARY; do
  [[ -n "${!name:-}" ]] || fail "Missing required environment variable: $name"
done
[[ -w "$GITHUB_OUTPUT" || (! -e "$GITHUB_OUTPUT" && -w "$(dirname "$GITHUB_OUTPUT")") ]] || fail "Cannot write GITHUB_OUTPUT"
[[ -w "$GITHUB_STEP_SUMMARY" || (! -e "$GITHUB_STEP_SUMMARY" && -w "$(dirname "$GITHUB_STEP_SUMMARY")") ]] || fail "Cannot write GITHUB_STEP_SUMMARY"
if [[ -f .openbot-upstream.json ]]; then
  recorded_repo=$(jq -er .upstreamRepository .openbot-upstream.json) || fail "Missing recorded upstream repository"
  recorded_repo=${recorded_repo#https://github.com/}
  recorded_repo=${recorded_repo%.git}
  [[ "${recorded_repo,,}" == "${repo,,}" ]] || fail "Recorded upstream repository is not CopilotKit/OpenBot"
  recorded=$(jq -er .upstreamCommit .openbot-upstream.json) || fail "Missing recorded upstream commit"
  [[ -z "$baseline" || "$baseline" == "$recorded" ]] || fail "Remove stale OPENBOT_UPSTREAM_COMMIT; the committed baseline is authoritative."
  baseline=$recorded
fi
[[ "$baseline" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid recorded baseline"
git merge-base --is-ancestor "$baseline" "$main_commit" || fail "Recorded baseline is not an ancestor of main"
if [[ -z "$tag" && -z "$commit" ]]; then
  tag=$(bash "$helpers/gh.sh" api "repos/$repo/releases/latest" --jq .tag_name) || fail "Cannot discover official stable release"
elif [[ -z "$tag" || -z "$commit" ]]; then
  fail "Manual upgrades require both tag and commit."
fi
[[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "Expected a stable vX.Y.Z release tag"
package_version=$(jq -er .version package.json) || fail "Missing package.json version"
[[ "$package_version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "Expected canonical package.json version X.Y.Z without v"
current="v$package_version"
skip() {
  echo "needed=false" >> "$GITHUB_OUTPUT"
  echo "$*" >> "$GITHUB_STEP_SUMMARY"
  echo "$*"
  exit 0
}
if [[ "$tag" == "$current" ]]; then
  skip "Already on $tag; no upgrade needed."
fi
[[ "$(printf '%s\n' "$current" "$tag" | sort -V | tail -1)" == "$tag" ]] || fail "Refusing downgrade from $current to $tag"
manifest=$(mktemp)
trap 'rm -f -- "$manifest"' EXIT
bash scripts/mde-upstream-release.sh "$tag" "$commit" > "$manifest"
commit=$(jq -er .source.commit "$manifest")
image=$(jq -er .artifacts.images.openbot.reference "$manifest")
bash "$helpers/retry.sh" git fetch --no-tags "https://github.com/$repo.git" "refs/tags/$tag"
[[ "$(git rev-parse 'FETCH_HEAD^{commit}')" == "$commit" ]] || fail "Fetched release tag does not match verified commit"
git merge-base --is-ancestor "$baseline" "$commit" || fail "Recorded baseline is not an ancestor of the target release"
if git merge-base --is-ancestor "$commit" "$main_commit"; then
  skip "Release commit already integrated; reconcile pins rather than opening another PR."
fi
existing=$(bash scripts/mde-find-upgrade-pr.sh "$commit" "$baseline") || fail "Cannot establish whether an upgrade PR exists; retry discovery"
[[ -z "$existing" ]] || skip "An upgrade PR for $tag is already open: $existing"
{
  echo "needed=true"
  echo "tag=$tag"
  echo "commit=$commit"
  echo "baseline=$baseline"
  echo "base=$main_commit"
  echo "image=$image"
  echo "branch=upgrade/upstream-$commit-$main_commit"
} >> "$GITHUB_OUTPUT"
{
  echo "### Verified upstream release: $tag"
  echo "- Current: $current"
  echo "- Release: https://github.com/$repo/releases/tag/$tag"
  echo "- Compare upstream: https://github.com/$repo/compare/$baseline...$commit"
  echo "- Verified backend: $image"
  echo "- Review exact upstream commit $commit against MDE base $main_commit before dispatch."
  echo "- Scheduled discovery does not execute candidate code or publish a PR."
  echo "- Documentation and skills are integrated from the same release tag."
} >> "$GITHUB_STEP_SUMMARY"
