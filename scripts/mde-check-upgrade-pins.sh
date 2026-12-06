#!/usr/bin/env bash
# Verify the reviewed MDE pin against authenticated upstream metadata.
set -euo pipefail
manifest=${1:?usage: mde-check-upgrade-pins.sh verified-manifest.json}
root=${2:-.}
version="v$(jq -er .version "$root/package.json")"
commit=$(jq -er .upstreamCommit "$root/.openbot-upstream.json")
image=$(jq -er .artifacts.images.openbot.reference "$manifest")
fail() { echo "::error::$*" >&2; exit 1; }
[[ "$image" =~ ^ghcr\.io/copilotkit/openbot@sha256:[a-f0-9]{64}$ ]] || fail "Invalid official image reference"
[[ "$(jq -er .version "$manifest")" == "$version" ]] || fail "Source version differs from the verified release"
[[ "$(jq -er .source.commit "$manifest")" == "$commit" ]] || fail "Recorded upstream commit differs from the verified release"
[[ "$(grep -E '^[[:space:]]*(export[[:space:]]+)?OPENBOT_BACKEND_TAG[[:space:]]*=' "$root/backend-images.env" || true)" == "OPENBOT_BACKEND_TAG=$version" ]] || fail "Set exactly one backend-images.env tag to $version"
[[ "$(grep -Ei '^[[:space:]]*ENV[[:space:]]+OPENBOT_BUILD_VERSION([=[:space:]])' "$root/examples/mde/Dockerfile" || true)" == "ENV OPENBOT_BUILD_VERSION=$version" ]] || fail "Set exactly one MDE frontend version to $version"
[[ "$(grep -Ei '^[[:space:]]*FROM[[:space:]]+' "$root/examples/mde/Dockerfile" | tail -1)" == "FROM $image" ]] || fail "Set final MDE backend FROM to $image"
echo "MDE source, version and immutable backend image match $version."
