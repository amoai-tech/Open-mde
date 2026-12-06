#!/usr/bin/env bash
# Only a real same-repository PR integrating this upstream commit counts.
# Title and branch conventions are a search hint, not proof.
set -euo pipefail
target=${1:?expected upstream commit}
baseline=${2:?expected upstream baseline}
[[ "$target" =~ ^[0-9a-f]{40}$ && "$baseline" =~ ^[0-9a-f]{40}$ ]]
repo=${GITHUB_REPOSITORY:?}
candidates=$(gh api --paginate --slurp "repos/$repo/pulls?state=open&base=main&per_page=100" |
  jq -r --arg repo "$repo" '.[][] | select((.head.repo.full_name // "" | ascii_downcase) == ($repo | ascii_downcase)) |
  select((.head.ref | startswith("upgrade/upstream-")) or (.title | test("Integrate upstream v|Upgrade.*OpenBot"; "i"))) |
  [.number,.head.sha,.html_url] | @tsv')
while IFS=$'\t' read -r number sha url; do
  [[ -n "$number" ]] || continue
  [[ "$number" =~ ^[0-9]+$ && "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 1
  # Fetch objects only. Never check out or run a proposal's files.
  git fetch --quiet --no-tags "https://github.com/$repo.git" "refs/pull/$number/head"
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
    printf '%s\n' "$url"
    exit 0
  fi
done <<<"$candidates"
