#!/usr/bin/env bash
# MDE wrapper around the upstream integration action. Never merge or deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
upstream=CopilotKit/OpenBot
mode="${1:-check}"
if [[ "$mode" != check && "$mode" != sync && "$mode" != discover ]]; then
  echo "Usage: $0 check|sync|discover" >&2
  exit 2
fi
fail() { echo "::error::$*" >&2; exit 1; }
note() {
  printf '%s\n' "$*"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    printf '%s\n' "$*" >> "$GITHUB_STEP_SUMMARY"
  fi
}
stable() { [[ "$1" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; }
sha() { [[ "$1" =~ ^[a-f0-9]{40}$ ]]; }

current="v$(jq -er .version package.json)"
baseline=$(jq -er .upstreamCommit .openbot-upstream.json)
repository=$(jq -er .upstreamRepository .openbot-upstream.json)
repository="${repository#https://github.com/}"
repository="${repository%.git}"
stable "$current" && sha "$baseline" &&
  [[ "${repository,,}" == "${upstream,,}" ]] ||
  fail "Expected an exact recorded CopilotKit stable release."
git merge-base --is-ancestor "$baseline" HEAD || fail "Recorded upstream commit is not an ancestor of this checkout."
tag="$current"
if [[ "$mode" == discover ]]; then
  tag=$(gh api "repos/$upstream/releases/latest" --jq 'select(.draft == false and .prerelease == false) | .tag_name')
  stable "$tag" || fail "Latest release is not a stable semantic version."
fi

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
manifest="$scratch/release-manifest.json"
gh release download "$tag" --repo "$upstream" --pattern release-manifest.json --dir "$scratch"
gh attestation verify "$manifest" --repo "$upstream" \
  --signer-workflow "$upstream/.github/workflows/publish-release.yml" >/dev/null

# Independently resolve the exact tag, including annotated tags.
refs=$(git ls-remote --exit-code "https://github.com/$upstream.git" "refs/tags/$tag" "refs/tags/$tag^{}")
commit=$(awk -v tag="refs/tags/$tag" '$2 == tag { plain=$1 } $2 == tag "^{}" { peeled=$1 } END { print (peeled ? peeled : plain) }' <<< "$refs")
sha "$commit" || fail "Could not resolve exact upstream release commit."
jq -e --arg tag "$tag" --arg commit "$commit" --arg repository "${upstream,,}" '
  .schemaVersion == 1 and .version == $tag and
  (.distribution.repository | ascii_downcase) == $repository and
  (.distribution.id | ascii_downcase) == $repository and
  .distribution.channel == "stable" and
  .source.commit == $commit and .source.upstreamCommit == $commit and
  (.source.upstreamRepository | ascii_downcase) == $repository and
  .source.modified == false
' "$manifest" >/dev/null || fail "Release manifest does not match the trusted repository, tag and commit."
image=$(jq -er '.artifacts.images.openbot.reference' "$manifest")
[[ "$image" =~ ^ghcr\.io/copilotkit/openbot@sha256:[a-f0-9]{64}$ ]] ||
  fail "Expected an immutable official OpenBot image reference."
note "Verified official $tag release: $commit"
note "Backend image: $image"
note "Release notes: https://github.com/$upstream/releases/tag/$tag"
note "Version-matched docs: https://github.com/$upstream/tree/$tag/docs"
note "Database target: $(jq -er .compatibility.database.to "$manifest"); recovery: $(jq -er .upgrade.recovery "$manifest")"

if [[ "$mode" == discover ]]; then
  if [[ "$tag" == "$current" ]]; then
    [[ "$commit" == "$baseline" ]] || fail "Current tag differs from recorded upstream commit."
    note "Already current; no proposal needed."
    exit 0
  fi
  [[ "$(printf '%s\n' "$current" "$tag" | sort -V | tail -1)" == "$tag" ]] ||
    fail "Refusing to propose a downgrade."
  [[ "$(gh api "repos/$upstream/compare/$baseline...$commit" --jq .status)" == ahead ]] ||
    fail "New release is not a descendant of the recorded baseline."
  repo="${GITHUB_REPOSITORY:-amoai-tech/Open-mde}"
  # Do not overlap an existing proposal, including a manually prepared conflict-resolution PR.
  prs=$(gh api --paginate "repos/$repo/pulls?state=open&per_page=100" |
    jq -s 'add // []')
  if jq -e --arg tag "$tag" 'any(.[]; (.head.ref | startswith("upgrade/upstream-")) or (.title | ascii_downcase | contains("integrate upstream")) or ((.title | ascii_downcase | contains("openbot")) and (.title | contains($tag))))' <<< "$prs" >/dev/null; then
    note "An upgrade PR is already open; no duplicate proposal."
    exit 0
  fi
  runs=$(gh api --paginate "repos/$repo/actions/workflows/upstream-upgrade.yml/runs?event=workflow_dispatch&per_page=100" |
    jq -s '[.[].workflow_runs[]]')
  title="Integrate upstream $tag ($commit)"
  if jq -e --arg title "$title" 'any(.[]; .status != "completed" or .display_title == $title)' <<< "$runs" >/dev/null; then
    note "An integration is active or this release has already been attempted. Inspect the existing run; manually retry after fixing conflicts."
    exit 0
  fi
  if [[ "${MDE_UPSTREAM_DRY_RUN:-true}" != false ]]; then
    note "Dry run: would dispatch the existing upstream-upgrade.yml with $tag and $commit."
    exit 0
  fi
  gh workflow run upstream-upgrade.yml --repo "$repo" --ref main \
    -f tag="$tag" -f commit="$commit"
  note "Dispatched the existing upgrade workflow. No merge or deployment requested."
  exit 0
fi

[[ "$commit" == "$baseline" ]] || fail "Selected package version does not match the recorded upstream commit."
grep -Fxq "OPENBOT_BACKEND_TAG=$tag" backend-images.env ||
  fail "backend-images.env must pin $tag."
dockerfile=examples/mde/Dockerfile
[[ "$(grep -Ec '^ENV OPENBOT_BUILD_VERSION=' "$dockerfile")" == 1 ]] ||
  fail "Expected one MDE web version pin."
[[ "$(grep -Ec '^FROM ghcr\.io/copilotkit/openbot@sha256:[a-f0-9]{64}$' "$dockerfile")" == 1 ]] ||
  fail "Expected one immutable MDE backend image pin."
if [[ "$mode" == sync ]]; then
  # Run only in the reviewed candidate worktree; never inside the privileged bundle publisher.
  sed -i -e "s|^ENV OPENBOT_BUILD_VERSION=.*$|ENV OPENBOT_BUILD_VERSION=$tag|" \
    -e "s|^FROM ghcr.io/copilotkit/openbot@sha256:.*$|FROM $image|" "$dockerfile"
  note "Updated MDE Dockerfile pins. Review and commit the diff; no deployment performed."
fi
if ! grep -Fxq "ENV OPENBOT_BUILD_VERSION=$tag" "$dockerfile" ||
   ! grep -Fxq "FROM $image" "$dockerfile"; then
  fail "MDE Dockerfile is out of sync. In the reviewed upgrade branch run: bash scripts/mde-upstream-release.sh sync"
fi
note "Source baseline, backend tag, MDE frontend version and signed backend image agree."
