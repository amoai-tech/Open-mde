# MDE task ownership

[Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) is the task system; GitHub is the implementation record. No coordinator approval, new task claim, snapshot refresh or pre-edit Linear receipt is needed. Temporary legacy inspection applies only to new reservations and handoffs during transition.

## Start or resume

Check the exact issue, actual dependencies, existing branches/PRs and local worktrees once before editing. Reuse your owning branch; agree handoff before taking over existing work. For a genuinely new task, apply the temporary transition check below before reserving; reserve a deterministic branch with GitHub's create-only API. Prerequisites: Bash, Git, a checkout with origin pointing to this repository, and GitHub CLI (`gh`) authenticated to github.com with repository Contents write access. Replace the example task ID:

```bash
(
  task=san-NNNN # Replace NNNN with the selected issue number.
  [[ "$task" =~ ^san-[0-9]+$ ]] || { echo 'Invalid task ID' >&2; exit 1; }
  gh auth status --hostname github.com >/dev/null 2>&1 || { echo 'Install/authenticate gh to github.com' >&2; exit 1; }
  git fetch origin refs/heads/main:refs/remotes/origin/main || { echo 'Cannot fetch main' >&2; exit 1; }
  base=$(git rev-parse --verify 'refs/remotes/origin/main^{commit}') || exit 1
  ref="refs/heads/$task/work"
  created=$(gh api --hostname github.com --method POST repos/amoai-tech/Open-mde/git/refs -f "ref=$ref" -f "sha=$base" --jq '.ref + " " + .object.sha') || { echo 'Reservation failed or uncertain; inspect API error (including write access) and remote ownership before retrying' >&2; exit 1; }
  [[ "$created" == "$ref $base" ]] || { echo 'Unexpected reservation response; inspect remote ownership' >&2; exit 1; }
  echo "Reserved $task/work"
)
```

Authentication alone does not prove write access; the create-only POST is the permission and reservation check. Only a confirmed successful creation reserves new work; if creation fails or is uncertain, inspect the remote and existing owner, never overwrite. A branch may be stale/completed: reconcile ownership before resuming; do not automatically take it over. Use a separate worktree under sibling `mde-open-wt/`. Keep write-sets distinct and avoid competing PRs. Update Linear with the owning PR, verified progress, blocker and next action, not as permission to start.

Implement independent parts now using clearly labeled typed fixtures; join real dependencies before completion. Run focused checks and applicable CI/real journeys; open/update the owning PR and report verified progress in Linear. New scope, priority and formal dependency changes require recorded project-owner direction (or their designated coordinator); coordinate affected package owners before cross-package dependency changes. Propose changes without blocking independent work. No automatic merge/deploy or destructive actions.

## Retire the old claims process

Refresh older sessions before new task selection. During transition only, before a new reservation or handoff, check the legacy claims once (skip for your already-owned work):

```bash
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims &&
DO_NOT_TRACK=1 npx -y @tasks-md/cli@0.10.2 list --json
```

Inspect the selected issue by package ID or primary Linear link (including generated IDs), considering an assignee with an unexpired lease or legacy lease with no expiry active. Keep the raw output local; report only ownership, not claim receipts. If the check fails, continue known owned work; do not guess new ownership. Retire the temporary check in a reviewed policy update once older sessions are refreshed, the live log confirms no active legacy claims and existing owners are reconciled. Until that transition is verified, check only a new reservation or handoff, not ordinary edits, tests or pushes. Existing active legacy claims must be honored until completion or safe handoff; inspect the live log rather than rely on a dated example. Reconcile only affected ownership; do not wait for unrelated claims. The original receipt holder can use the existing pinned CLI 0.10.2 to release/complete their own lease with its original actor and fencing receipt. Do not expose receipts, override claims, create new leases or rewrite/delete the historical branch.

[TASKS.md](../../TASKS.md) is a historical generated snapshot, not a live backlog. Do not hand-edit or bulk-sync it. The existing [manual snapshot workflow](../../.github/workflows/tasks-snapshot.yml) is read-only legacy inspection with advisory drift. The path-filtered [queue-lint workflow](../../.github/workflows/tasks-claim-check.yml) validates syntax only on changes to the snapshot or its queue configuration/workflows; the optional [local hook](../../lefthook.yml) runs only for staged TASKS.md. Retain these narrow maintenance checks and their existing failure behavior; none enforces ownership or freshness. After transition ordinary development does not consult the log or install queue tooling. Preserve the pinned packages for intentional legacy inspection; retire remaining automation only in a reviewed change that preserves required check configuration. Preserve the [tasks-claims history](https://github.com/amoai-tech/Open-mde/tree/tasks-claims). Linear and PRs replace routine queue reporting; no new tracker.

If ownership is uncertain, verify existing branches/PRs or continue already-owned safe local work; do not publish competing changes. If Linear is unavailable, continue known authorized scope only.

References: [GitHub create a reference](https://docs.github.com/en/rest/git/refs#create-a-reference), [Git worktrees](https://git-scm.com/docs/git-worktree), [legacy Tasks.md spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md).
