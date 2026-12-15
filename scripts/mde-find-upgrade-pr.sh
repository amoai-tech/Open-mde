#!/usr/bin/env bash
# Only a real same-repository PR integrating this upstream commit counts.
# Title and branch conventions are a search hint, not proof.
set -euo pipefail
target=${1:?expected upstream commit}
baseline=${2:?expected upstream baseline}
fail() { echo "::error::$*" >&2; exit 1; }
[[ "$target" =~ ^[0-9a-f]{40}$ && "$baseline" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid target or baseline commit SHA"
repo=${GITHUB_REPOSITORY:?}
# This workflow is for GitHub.com and the official CopilotKit distribution.
[[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || fail "Invalid GitHub repository name"
candidates=$(bash "$(dirname "$0")/gh.sh" api --paginate --slurp "repos/$repo/pulls?state=open&base=main&per_page=100" |
  jq -r --arg repo "$repo" '.[][] | select((.head.repo.full_name // "" | ascii_downcase) == ($repo | ascii_downcase)) |
  select((.head.ref | startswith("upgrade/upstream-")) or (.title | test("Integrate upstream v|Upgrade.*OpenBot"; "i"))) |
  [.number,.head.sha,.html_url] | @tsv')
while IFS=$'\t' read -r number sha url; do
  [[ -n "$number" ]] || continue
  [[ "$number" =~ ^[0-9]+$ && "$sha" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid proposal number or head SHA; cannot safely deduplicate"
  # Fetch objects only. Never check out or run a proposal's files.
  bash "$(dirname "$0")/retry.sh" git -c credential.helper= -c 'credential.helper=!gh auth git-credential' fetch --quiet --no-tags "https://github.com/$repo.git" "refs/pull/$number/head" || fail "Cannot inspect proposal $number"
  [[ "$(git rev-parse FETCH_HEAD)" == "$sha" ]] || {
    echo "::error::Upgrade proposal changed during inspection; retry." >&2
    exit 1
  }
  [[ "$(git ls-tree "$sha" -- .openbot-upstream.json | cut -d' ' -f1)" == 100644 ]] || continue
  if ! record=$(git show "$sha:.openbot-upstream.json" 2>/dev/null); then continue; fi
  if jq -e --arg target "$target" --arg baseline "$baseline" '
    (.upstreamRepository | ascii_downcase | sub("^https://github.com/"; "") | sub("\\.git$"; "")) == "copilotkit/openbot" and
    .upstreamCommit == $target and .previousUpstreamCommit == $baseline
  ' <<<"$record" >/dev/null 2>&1 && git merge-base --is-ancestor "$target" "$sha"; then
    # Ancestry alone survives a complete revert. Compare paths changed upstream
    # with the proposal/main common ancestor (which includes fork customizations).
    proposal_base=$(git merge-base HEAD "$sha") || fail "Cannot resolve proposal base"
    paths=$(mktemp)
    trap 'rm -f -- "$paths"' EXIT
    git diff --name-only --no-renames -z "$baseline" "$target" > "$paths" || { rm -f "$paths"; fail "Cannot compare upstream delta"; }
    changed=false
    while IFS= read -r -d '' path; do
      status=0
      git diff --quiet "$proposal_base" "$sha" -- ":(literal)$path" || status=$?
      case "$status" in
        0) ;;
        1) changed=true; break ;;
        *) fail "Cannot compare proposal delta" ;;
      esac
    done < "$paths"
    rm -f "$paths"
    [[ "$changed" == true ]] || fail "Proposal $number records target ancestry but contains no upstream delta; review the existing PR manually"
    printf '%s\n' "$url"
    exit 0
  fi
done <<<"$candidates"
