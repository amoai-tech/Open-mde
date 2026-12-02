# Delivery and worktrees

Local repository: `/home/sk/mde-open/`. Worktrees: `/home/sk/mde-open-wt/`, named `san-NNNN-short-name` after a verified issue. Legacy reference: `/home/sk/mdeai/`. On hosted checkouts use the actual workspace root; do not assume local absolute paths.

- Inspect `git status --short --branch`, `git worktree list`, remote base/head and open PRs. Fetch; reuse existing worktrees where safe. Do not reset, force-push, or overwrite dirty files.
- S0 explanation: direct. S1 scoped fix: one primary skill and focused proof. S2 multi-file feature: verifiable vertical slices. S3 cross-system integration: explicit dependencies, contract and integration proof. S4 auth, isolation, payments, migrations or destructive actions: independent verification and recovery evidence.
- Run the actual test commands from the current manifest and workflows. Do not invoke the old MDE npm floor on this repo.
- Use native GitHub/Linear tooling and current PR template. Do not create duplicate issues or PRs. Commit in the owning branch. No unrelated changes.
- Handoff: task/link, exact base/head, worktree, changed paths, acceptance criteria, actual commands/results, unresolved blockers and dependency order.
- After merge verify main contains the change, run relevant regression on merged revision, verify target deployment and persisted user journey if in scope. Remove a worktree only when clean, PR merged and commits preserved. Never remove another agent's worktree.

Source-driven workflow: detect exact installed version → check local implementation/types → consult official version-specific docs → reuse supported implementation → test. For a small local logic change, skip unnecessary external research.
