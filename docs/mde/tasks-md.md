# MDE collaboration — no task reservations

[Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) owns task scope, status and dependencies. [GitHub PRs](https://github.com/amoai-tech/Open-mde/pulls) are the implementation record. Multiple agents may work on the same task and PR. Task assignment, status, a historical claim, or a branch name never grants exclusive task ownership. No task lock, reservation, lease, claim token, coordinator approval, queue check or remote ref creation is required to begin authorized work.

## Start or join

1. Inspect the existing task, actual dependencies, primary PR, relevant changed paths/resources and local worktrees. Reuse known evidence; repeat only when relevant facts change. Read-only research/review can begin immediately.
2. Pick an independent slice and work in your own clean local branch/worktree. Share a short scope note in the existing PR (Linear if no PR exists) when collaborating; it is visibility, not permission. Coordinate actual overlapping files, lockfiles, migrations or shared test resources. If an overlap is unclear, work on independent portions without waiting.
3. Base contributions on the current primary PR head (or current main if none exists); preserve existing branch names. Use ordinary local Git branches such as `san-NNNN/regression-tests` under sibling `mde-open-wt/`. A distinct branch name does not authorize overlapping writes. No remote branch is required before edits or tests. If needed, publish your own contribution branch with an ordinary non-force Git push after verifying the target; never write another agent's branch or choose a new alias to duplicate the same work.
4. Reuse the primary PR; open a draft only when needed and authorized. Publish tested commits and their exact baseline, changed paths and test evidence in that PR. Use labeled typed fixtures for unfinished integrations; join real dependencies before completion. Separate independently required migration/release deliverables keep their own reviewed PRs.

## Integrate without a task gate

- The current PR integration publisher fetches the latest head and contribution commits, checks intended scope and incorporates the commits once (cherry-pick or merge when ancestry matters). Test combined behavior, inspect the diff and push normally. On a conflict or non-fast-forward rejection, preserve both sides, reconcile affected changes and retest; never force-push.
- If the integration publisher is unavailable, contributors continue independent work and publish their own branches. Agree a handoff with the current publisher, or record the project owner's reassignment in the existing PR when the publisher cannot respond. Verify the current head, outstanding contributions and overlapping changes before the successor publishes. This serializes shared-branch writes, not task execution; no lease, token, waiting period or new approval system.
- Example: keep [SAN-1818 / PR #90](https://github.com/amoai-tech/Open-mde/pull/90) as one upgrade candidate. Other agents may prepare independent regression tests, review or read-only rollout evidence. No duplicate upgrade, task claim or unapproved hosted mutation.

Update the existing Linear issue with concise progress, PR evidence, actual blocker and next action. Combined acceptance evidence, required CI and human-controlled merge/deploy remain mandatory. Formal scope/priority/dependency changes require recorded project-owner direction; coordinate cross-package changes with affected owners. If Linear is unavailable, continue known authorized scope; preserve security and actual technical dependencies.

## Legacy history only

[TASKS.md](../../TASKS.md) is a retirement notice. The original snapshot and [tasks-claims branch](https://github.com/amoai-tech/Open-mde/tree/tasks-claims) are historical evidence, not scheduling authority. No agent needs to consult, refresh, install or operate Tasks.md, obtain a receipt or wait for expiration. Do not create new claims, renew leases or rewrite/delete history. Existing work and explicit owner holds remain protected through actual PRs, branches and write-sets. Refresh older sessions from current main before selecting new work. Retired queue automation and configuration are removed; required engineering CI is unchanged.

Reference: [Git worktrees](https://git-scm.com/docs/git-worktree).
