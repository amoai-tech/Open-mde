---
name: next-task
description: "Use only when explicitly asked to run /next-task or select a TASKS.md execution package. Delegates implementation to the existing tasks skill; no autonomous queue draining."
---

# Next task — MDE pilot

Read [AGENTS](../../../AGENTS.md), [TASKS.md](../../../TASKS.md) and the existing [tasks skill](../tasks/SKILL.md).

1. Verify the repository, clean or dirty worktrees, current Linear status, formal dependencies, existing PR and ownership. Stop on unknown ownership or dependency status.
2. Inspect the queue with `DO_NOT_TRACK=1 npx -y @tasks-md/cli@0.10.2 pick --json`. If given an exact ID, check that package and all dependencies instead; do not substitute another task. Validate with `DO_NOT_TRACK=1 npx -y @tasks-md/lint@0.10.2 TASKS.md`.
3. The file backend is not an atomic lock. Only the designated coordinator may reserve or change the queue, and only one reservation operation runs at a time. Other agents report the proposed package and wait for explicit dispatch. Never treat a local checkout as a current shared reservation.
4. Execute only the reserved scope, through the existing tasks skill or relevant review owner. Use a separate worktree, reuse the owning PR and check for overlapping changes. For these review packages, do not modify implementation.
5. Report the outcome and evidence. The coordinator alone removes a package after its acceptance is verified; a product issue stays open until its full Linear acceptance is met.

Stop after one package. Never auto-merge, close PRs, delete worktrees, roam, auto-create tasks, run production mutations or use an empty queue as authorization for unrelated work.
