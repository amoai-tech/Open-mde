---
name: next-task
description: Select or resume one in-scope Open-MDE task independently using Linear and GitHub ownership.
---

# MDE next-task

Read [AGENTS.md](../../../AGENTS.md) and [queue operations](../../../docs/mde/tasks-md.md).

1. Use the explicitly requested Linear issue, or, when asked to select a task, choose the highest-priority actionable in-scope issue. Check its current status, dependencies, owner, open PRs, remote branches and local worktrees. The generated TASKS.md is advisory; a missing or stale claim is not an approval gate.
2. Declare the intended write-set and session in Linear. Reuse an existing owning branch/PR only with an agreed handoff. For new independent work, create the deterministic remote task ref only if absent, then create the isolated worktree as described in queue operations. If ownership conflicts, choose a non-overlapping slice within scope, or another issue only when the person directing the session has authorized task selection; otherwise report the conflict. Preserve active legacy claims and explicit owner holds.
3. Start implementation without coordinator approval. Use the matching domain skill, native components and existing tests. Unfinished technical dependencies block only the affected integration; build independent portions with clearly labeled test fixtures. Do not use fixtures as live inventory or evidence of a real transaction.
4. Run focused checks, commit/push the owning feature branch, open/update the PR and record evidence in the existing Linear issue. Follow required CI, review and high-risk verification; no automatic merge, deploy, main push or destructive hosted changes.
5. Finish the selected slice and report the outcome, tests, actual blockers and next action. If no safe work remains in it, select another independent task only when the person directing the session explicitly authorized ongoing task selection; otherwise stop after the requested task. Do not wait for a coordinator to acknowledge progress.

A read-only review assignment remains read-only. For an unavailable queue or a legacy claim, follow the documented transition/fallback; never invent ownership or steal an active reservation.
