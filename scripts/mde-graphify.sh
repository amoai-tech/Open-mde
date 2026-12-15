#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$root"
venv="$root/.mde-dev-tools/graphify"
cli="$venv/bin/graphify"
umask 077
export GRAPHIFY_BACKEND=none GRAPHIFY_OUT=graphify-out GRAPHIFY_QUERY_LOG_DISABLE=1
export GRAPHIFY_NO_AUTO_REFRESH=1

case "${1:-}" in
  install)
    [[ $# == 1 ]] || exit 2
    [[ ! -L "$root/.mde-dev-tools" && ! -L "$venv" ]] || { echo "Refusing symlink tool directories." >&2; exit 1; }
    command -v uv >/dev/null || { echo "Install uv first: https://docs.astral.sh/uv/getting-started/installation/" >&2; exit 1; }
    if [[ ! -x "$venv/bin/python" ]]; then
      uv venv --no-project --python 3.12 "$venv"
    fi
    uv pip install --python "$venv/bin/python" "graphifyy[sql]==0.9.123" "tree-sitter-sql==0.3.13"
    "$venv/bin/python" -c 'import tree_sitter_sql'
    "$cli" --version
    ;;
  build|query|version|status)
    [[ -x "$cli" ]] || { echo "Run bash scripts/mde-graphify.sh install first." >&2; exit 1; }
    case "$1" in
      build)
        scope=focused
        if [[ $# == 2 && "$2" == --full ]]; then scope=full
        elif [[ $# != 1 ]]; then
          echo "Usage: bash scripts/mde-graphify.sh build [--full]" >&2
          exit 2
        fi
        "$venv/bin/python" scripts/mde-graphify.py build "$scope"
        ;;
      query)
        [[ $# == 2 && -n "$2" ]] || { echo "Provide one quoted question." >&2; exit 2; }
        [[ "$2" != -* ]] || { echo "Questions must not start with a dash." >&2; exit 2; }
        "$venv/bin/python" scripts/mde-graphify.py query "$2"
        ;;
      status)
        [[ $# == 1 ]] || exit 2
        "$venv/bin/python" scripts/mde-graphify.py status
        ;;
      version)
        [[ $# == 1 ]] || exit 2
        "$cli" --version
        ;;
    esac
    ;;
  *)
    echo "Usage: bash scripts/mde-graphify.sh {install|build [--full]|status|query 'question'|version}" >&2
    exit 2
    ;;
esac
