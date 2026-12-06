#!/usr/bin/env bash
set -euo pipefail
ref=refs/heads/tasks-claims
for attempt in 1 2 3; do
  if ! git fetch origin "$ref:$ref"; then
    echo "::warning::Claims fetch failed (attempt $attempt)."
    continue
  fi
  revision=$(git rev-parse "$ref")
  npx -y @tasks-md/cli@0.10.2 render > "$RUNNER_TEMP/TASKS.md"
  npx -y @tasks-md/lint@0.10.2 "$RUNNER_TEMP/TASKS.md"
  npx -y @tasks-md/cli@0.10.2 doctor
  npx -y @tasks-md/cli@0.10.2 list --json > "$RUNNER_TEMP/queue.json"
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
