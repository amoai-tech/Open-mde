#!/usr/bin/env bash
# Authenticate official stable OpenBot metadata; never execute downloaded code.
set -euo pipefail
helpers=$(cd "$(dirname "$0")" && pwd)
repo=CopilotKit/OpenBot
tag=${1:?usage: mde-upstream-release.sh vX.Y.Z [expected-commit]}
expected=${2:-}
fail() { echo "::error::$*" >&2; exit 1; }
[[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "Expected a stable vX.Y.Z release tag"
[[ -z "$expected" || "$expected" =~ ^[0-9a-f]{40}$ ]] || fail "Expected an exact 40-character commit"
metadata=$(bash "$helpers/gh.sh" release view "$tag" -R "$repo" --json tagName,isDraft,isPrerelease)
jq -e --arg tag "$tag" '.tagName == $tag and (.isDraft | not) and (.isPrerelease | not)' <<<"$metadata" >/dev/null || fail "Release is not the requested official stable tag"
refs=$(bash "$helpers/retry.sh" git ls-remote --exit-code "https://github.com/$repo.git" "refs/tags/$tag" "refs/tags/$tag^{}")
commit=$(awk -v ref="refs/tags/$tag^{}" '$2 == ref {print $1}' <<<"$refs")
if [[ -z "$commit" ]]; then
  commit=$(awk -v ref="refs/tags/$tag" '$2 == ref {print $1}' <<<"$refs")
fi
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "Cannot resolve release tag commit"
[[ -z "$expected" || "$expected" == "$commit" ]] || fail "Official tag commit differs from requested commit"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
bash "$helpers/retry.sh" gh release download --clobber "$tag" -R "$repo" -p release-manifest.json -p release-provenance.sigstore.json -D "$tmp"
bash "$helpers/gh.sh" attestation verify "$tmp/release-manifest.json" --repo "$repo" \
  --signer-workflow "$repo/.github/workflows/publish-release.yml" \
  --bundle "$tmp/release-provenance.sigstore.json" >&2 || fail "Official release attestation could not be verified"
jq -e --arg tag "$tag" --arg commit "$commit" --arg repo "$repo" '
  .version == $tag and .source.commit == $commit and
  .distribution.repository == $repo and .distribution.id == $repo and
  .distribution.channel == "stable" and
  (.artifacts.images.openbot.reference | test("^ghcr\\.io/copilotkit/openbot@sha256:[a-f0-9]{64}$"))
' "$tmp/release-manifest.json" >/dev/null || fail "Authenticated manifest has inconsistent release, repository, channel, commit or image identity"
cat "$tmp/release-manifest.json"
