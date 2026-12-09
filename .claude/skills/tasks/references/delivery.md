# Delivery and worktrees

Local repository: `/home/sk/mde-open/`. Worktrees: `/home/sk/mde-open-wt/`, named `san-NNNN-short-name` after a verified issue. Legacy reference: `/home/sk/mdeai/`. On hosted checkouts use the actual workspace root; do not assume local absolute paths.

- Inspect `git status --short --branch`, `git worktree list`, remote base/head and open PRs at start/resume. Fetch and reuse existing worktrees; recheck affected facts at handoff, integration, changed head or ownership. Do not reset, force-push or overwrite dirty files.

Use the existing risk levels (highest affected risk wins); the applicable required CI always remains:

| Level | Example | Focused evidence |
| --- | --- | --- |
| S0 | Explain an issue | Direct answer, no mutation |
| S1 | Correct rental price formatting | Reproduce, focused regression and affected lint/types |
| S2 | Add comparison cards | Vertical slice, relevant UI/interaction, mobile and regression proof |
| S3 | Connect Mastra rental search to Supabase | Typed contract, actual agent/API/database integration and failure/retry proof |
| S4 | Auth, RLS, payments, migrations or destructive actions | Independent verification, real allow/deny, isolation, transaction/retry and recovery proof for affected invariants |

An unavailable dependency permits labeled fixture work, not a claim of integrated completion.
- Run the actual test commands from the current manifest and workflows. Do not invoke the old MDE npm floor on this repo.
- Use native GitHub/Linear tooling and current PR template, including Changelog. Follow the [shared PR ownership guide](../../../../docs/mde/development.md): one primary PR, distinct local workstream branches/worktrees, one integration publisher at a time; no task reservation or remote branch prerequisite. Open a draft only when needed and authorized. Contribute exact commits and evidence; keep unrelated changes out.
- Handoff: task/primary PR, workstream, exact base/head, worktree, changed paths/resources, acceptance criteria, actual commands/results, unresolved blockers and dependency order. Integration owner verifies current head, incorporates intended commits once and checks combined behavior before non-force push.
- After authorized merge verify main contains the change, run relevant regression on the merged revision, verify target deployment and persisted user journey if in scope. With cleanup authorization, remove only your clean, unused worktree after confirming PR merge and preserved commits; retain it if ownership or cleanup safety is uncertain. Never remove another agent's worktree.

Source-driven workflow: check local implementation/types → detect exact installed version → consult official version-specific docs for unfamiliar APIs → reuse supported implementation → test. Reuse previously cited research only while version, source and assumptions remain valid; apply the AGENTS.md proof exception only to MDE work.

For a routine progress update, use the existing Linear issue: outcome, PR link, focused evidence, blocker/next action. Use the full plan template only for a substantial new or materially changed plan.

After policy adoption, use two real authorized tasks, including a task with two agents contributing to the same PR, to compare observed start friction, time to draft PR, focused checks, CI attempts/minutes and delivered acceptance evidence. Use existing Linear/GitHub history or session evidence; note missing timestamps and scope differences. Do not introduce a tracker or invent time/token savings.
