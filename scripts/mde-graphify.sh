#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$root"
venv="$root/.mde-dev-tools/graphify"
cli="$venv/bin/graphify"
# Keep the graph private and isolated to this worktree.
umask 077
export GRAPHIFY_BACKEND=none GRAPHIFY_OUT=graphify-out GRAPHIFY_QUERY_LOG_DISABLE=1
# The pinned CLI otherwise refreshes user-scope agent skills during commands.
export GRAPHIFY_NO_AUTO_REFRESH=1

case "${1:-}" in
  install)
    [[ $# == 1 ]] || exit 2
    command -v uv >/dev/null || { echo "Install uv first: https://docs.astral.sh/uv/getting-started/installation/" >&2; exit 1; }
    if [[ ! -x "$venv/bin/python" ]]; then
      uv venv --python 3.12 "$venv"
    fi
    uv pip install --python "$venv/bin/python" "graphifyy==0.9.123"
    "$cli" --version
    ;;
  build|query|version)
    [[ -x "$cli" ]] || { echo "Run bash scripts/mde-graphify.sh install first." >&2; exit 1; }
    case "$1" in
      build)
        [[ $# == 1 ]] || exit 2
        "$cli" extract . --code-only
        test -s graphify-out/graph.json
        ;;
      query)
        [[ $# == 2 && -n "$2" ]] || { echo "Provide one quoted question." >&2; exit 2; }
        [[ "$2" != -* ]] || { echo "Questions must not start with a dash." >&2; exit 2; }
        test -s graphify-out/graph.json || { echo "Build the local graph first." >&2; exit 1; }
        "$cli" query "$2"
        ;;
      version)
        [[ $# == 1 ]] || exit 2
        "$cli" --version
        ;;
    esac
    ;;
  *)
    echo "Usage: bash scripts/mde-graphify.sh {install|build|query 'question'|version}" >&2
    exit 2
    ;;
esac
