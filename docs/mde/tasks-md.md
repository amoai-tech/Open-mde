# MDE task ownership

[Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) is the task system; GitHub is the implementation record. No coordinator approval, task claim, queue installation or pre-edit Linear receipt is needed.

## Start or resume

Check the exact issue, actual dependencies, existing branches/PRs and local worktrees once before editing. Reuse your owning branch; agree handoff before taking over existing work. For a genuinely new task, apply the temporary transition check below before reserving; after fetching current main, reserve a deterministic branch with GitHub's create-only API (replace the example task ID):

```bash
task=san-NNNN # Replace NNNN with the selected issue number.
[[ "$task" =~ ^san-[0-9]+$ ]] && git fetch origin main && gh api --method POST repos/amoai-tech/Open-mde/git/refs -f "ref=refs/heads/$task/work" -f sha="$(git rev-parse origin/main)"
```

Only a confirmed successful creation reserves new work; if creation fails or is uncertain, inspect the remote and existing owner, never overwrite. A branch may be stale/completed: reconcile ownership before resuming; do not automatically take it over. Use a separate worktree under sibling `mde-open-wt/`. Keep write-sets distinct and avoid competing PRs. Update Linear when reporting progress, not as permission to start.

Implement independent parts now using clearly labeled typed fixtures; join real dependencies before completion. Run focused checks and applicable CI/real journeys; open/update the owning PR and report verified progress in Linear. New scope and priority changes require owner direction; no automatic merge/deploy or destructive actions.

## Retire the old claims process

Refresh older sessions before new task selection. During transition only, before a new reservation or handoff, check the legacy claims once (skip for your already-owned work):

```bash
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims &&
DO_NOT_TRACK=1 npx -y @tasks-md/cli@0.10.2 list --json
```

Inspect the selected issue by package ID or primary Linear link (including generated IDs), considering an assignee with an unexpired lease or legacy lease with no expiry active. Keep the raw output local; report only ownership, not claim receipts. If the check fails, continue known owned work; do not guess new ownership. Stop consulting the log once old sessions are refreshed and all legacy claims are resolved. Existing active legacy claims (including SAN-1723 at the transition check on 8 December 2026) must be honored until completion or safe handoff. Reconcile only affected ownership; do not wait for unrelated claims. The original receipt holder can use the existing pinned CLI 0.10.2 to release/complete their own lease with its original actor and fencing receipt. Do not expose receipts, override claims, create new leases or rewrite/delete the historical branch.

[TASKS.md](../../TASKS.md) is a historical generated snapshot, not a live backlog. Do not hand-edit or bulk-sync it. Existing manual snapshot tooling is for legacy inspection; PR lint checks snapshot syntax only, not ownership or freshness. After transition ordinary development does not consult the log or install queue tooling. Preserve the [tasks-claims history](https://github.com/amoai-tech/Open-mde/tree/tasks-claims). Linear and PRs replace routine queue reporting; no new tracker.

If ownership is uncertain, verify existing branches/PRs or continue already-owned safe local work; do not publish competing changes. If Linear is unavailable, continue known authorized scope only.

References: [GitHub create a reference](https://docs.github.com/en/rest/git/refs#create-a-reference), [Git worktrees](https://git-scm.com/docs/git-worktree), [legacy Tasks.md spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md).
