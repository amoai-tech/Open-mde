#!/usr/bin/env bash
# Verify the reviewed MDE pin against authenticated upstream metadata.
set -euo pipefail
manifest=${1:?usage: mde-check-upgrade-pins.sh verified-manifest.json}
root=${2:-.}
fail() { echo "::error::$*" >&2; exit 1; }
[[ -f "$root/.openbot-upstream.json" && ! -L "$root/.openbot-upstream.json" ]] || fail "Missing regular .openbot-upstream.json; restore the committed upstream record"
package_version=$(jq -er .version "$root/package.json") || fail "Missing package.json version"
[[ "$package_version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "Expected canonical package.json version X.Y.Z without v"
version="v$package_version"
commit=$(jq -er .upstreamCommit "$root/.openbot-upstream.json") || fail "Missing recorded upstream commit"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid recorded upstream commit"
repo=$(jq -er .upstreamRepository "$root/.openbot-upstream.json") || fail "Missing recorded upstream repository"
repo=${repo#https://github.com/}
repo=${repo%.git}
[[ "${repo,,}" == "copilotkit/openbot" ]] || fail "Recorded upstream repository is not CopilotKit/OpenBot"
image=$(jq -er .artifacts.images.openbot.reference "$manifest") || fail "Missing manifest backend image"
[[ "$image" =~ ^ghcr\.io/copilotkit/openbot@sha256:[a-f0-9]{64}$ ]] || fail "Invalid official image reference"
manifest_version=$(jq -er .version "$manifest") || fail "Missing manifest version"
[[ "$manifest_version" == "$version" ]] || fail "Source version differs from the verified release"
manifest_commit=$(jq -er .source.commit "$manifest") || fail "Missing manifest source commit"
[[ "$manifest_commit" == "$commit" ]] || fail "Recorded upstream commit differs from the verified release"
# Intentionally require canonical syntax used by native release tooling. Broad matching
# detects duplicate/noncanonical assignments instead of silently ignoring them.
[[ "$(grep -E '^[[:space:]]*(export[[:space:]]+)?OPENBOT_BACKEND_TAG[[:space:]]*=' "$root/backend-images.env" || true)" == "OPENBOT_BACKEND_TAG=$version" ]] || fail "Set exactly one backend-images.env tag to $version"
[[ "$(grep -Ei '^[[:space:]]*ENV[[:space:]]+OPENBOT_BUILD_VERSION([=[:space:]])' "$root/examples/mde/Dockerfile" || true)" == "ENV OPENBOT_BUILD_VERSION=$version" ]] || fail "Set exactly one MDE frontend version to $version"
[[ "$(grep -Ei '^[[:space:]]*FROM[[:space:]]+' "$root/examples/mde/Dockerfile" | tail -1)" == "FROM $image" ]] || fail "Set final MDE backend FROM to $image"
echo "MDE source, version and immutable backend image match $version."
