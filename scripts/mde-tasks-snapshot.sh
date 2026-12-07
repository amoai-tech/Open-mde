#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ -z "${RUNNER_TEMP:-}" || ! -d "$RUNNER_TEMP" ]]; then
  echo "RUNNER_TEMP must point to an existing private output directory." >&2
  exit 2
fi
if [[ -z "${GITHUB_STEP_SUMMARY:-}" ]]; then
  echo "GITHUB_STEP_SUMMARY must name the output summary file." >&2
  exit 2
fi
repo_root=$(cd "$(git rev-parse --show-toplevel)" && pwd -P)
output_dir=$(cd "$RUNNER_TEMP" && pwd -P)
case "$output_dir/" in
  "$repo_root/"*) echo "RUNNER_TEMP must be outside the checkout." >&2; exit 2 ;;
esac
tool_dir="$repo_root/tools/tasks-md/node_modules/@tasks-md"
ref=refs/heads/tasks-claims
for attempt in 1 2 3; do
  if ! git fetch origin "$ref:$ref"; then
    echo "::warning::Claims fetch failed (attempt $attempt)."
    continue
  fi
  revision=$(git rev-parse "$ref")
  node "$tool_dir/cli/dist/cli.js" render > "$RUNNER_TEMP/TASKS.md"
  node "$tool_dir/lint/dist/cli.js" "$RUNNER_TEMP/TASKS.md"
  node "$tool_dir/cli/dist/cli.js" doctor
  node "$tool_dir/cli/dist/cli.js" list --json > "$RUNNER_TEMP/queue.json"
  python3 scripts/mde-progress.py --queue-json "$RUNNER_TEMP/queue.json" > "$RUNNER_TEMP/PROGRESS.md"
  if ! remote_revision=$(git ls-remote --exit-code origin "$ref" | cut -f1); then
    echo "::warning::Claims verification failed (attempt $attempt)."
    continue
  fi
  if [ "$revision" = "$remote_revision" ] && [ "$revision" = "$(git rev-parse "$ref")" ]; then
    printf "Queue revision: \`%s\` (checked %s UTC)\n\n" "$revision" "$(date -u +%Y-%m-%dT%H:%M:%S)" >> "$GITHUB_STEP_SUMMARY"
    cat "$RUNNER_TEMP/PROGRESS.md" >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  echo "Claims ref advanced; refreshing read-only snapshot."
done
echo "::error::Could not verify a stable claims ref after three attempts; no progress report published."
exit 1
