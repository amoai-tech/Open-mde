# MDE shared agent queue

Use [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) for product work and [roadmap.md](roadmap.md) for sequencing. The git-native execution log lives on the dedicated protected branch `tasks-claims`; `TASKS.md` is a generated snapshot, not a second editable backlog. Claude Code and Codex share the same queue. CLI and linter pinned to 0.10.2.

## Initial scope

14 implementation packages and three read-only PR review packages derived from current Linear issues. The coordinator keeps implementation packages blocked until ownership and acceptance are verified. No existing Linear assignments or statuses were changed. Direct unresolved Linear prerequisites are carried as queue dependencies for SAN-1742, SAN-1762, SAN-1782 and SAN-1721. Completed Linear prerequisites (SAN-1759, SAN-1760, SAN-1717, SAN-1722, SAN-1741) were omitted as queue dependencies, but evidence must be rechecked before release. Other roadmap items remain in Linear.

## Daily workflow

```bash
export DO_NOT_TRACK=1
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims
npx -y @tasks-md/cli@0.10.2 list --json
npx -y @tasks-md/cli@0.10.2 claim san-1766-review --as <unique-session> --json
```

Filter list output explicitly by assignee, blocked reason and open blockedBy IDs: the 0.10.2 git-native list flags returned blocked rows in the live test. Claim itself correctly rejected SAN-1762. Replace the placeholder with your own unique session name. Claim only coordinator-authorized work. If a claim loses, stop, fetch again and select a different approved task. Preserve the returned claim token privately; verify ownership and lease before working or writing. Use a separate worktree per implementation package. Review packages only inspect existing PRs. Coordinator records evidence, then uses `complete <id> --as <actor> --claim <token>` or `unclaim <id> --as <actor> --claim <token>` (same pinned CLI); do not complete unfinished implementation.

## Linear connection and reconciliation

The native `tasks sync linear` imports titles, priorities and labels but not formal dependencies or owners. Do not run it into TASKS.md. Use the connected Linear issue view and issue relations (or Linear API with an authorized local credential) to refresh each selected issue. Read status, assignee, delegate and blockedBy relations. Keep assigned work blocked; include each unresolved dependency in the queue or retain an explicit external blocker. Never clear blockers solely because an issue says Done; verify linked evidence. Coordinator updates execution packages through pinned `tasks update` / `tasks create` after confirming current Linear state. No automated or two-way synchronization is installed.

## Snapshot and CI

After coordination, refresh the display with `tasks render` using the pinned CLI and lint it before committing to a feature branch. The manual GitHub snapshot workflow checks the live queue read-only. No scheduled push, force-push, log compaction or auto-merge. The separate PR workflow checks snapshot syntax; it is **not** a required claim enforcement gate. The claims branch ruleset blocks deletion and non-fast-forward updates; existing main rules remain untouched. Do not enable hard claim enforcement until all normal PRs and claim trailer conventions have been tested. Optional Lefthook config is provided; no existing local hooks are overwritten.

## Verification

- Two installed coding agents completed independent read-only review packages on the live shared queue: Claude Code reviewed PR #61 (open, Codacy action required, several checks pending, author-reported local PostgreSQL probes only); Codex reviewed PR #47 (open, approved, applicable checks passed, verify mergeability and skipped checks). Both review claims were completed with their original actor and token. Underlying implementation issues remain open.
- Migration preserves title, tags, details and blockers but drops standalone Acceptance metadata. The acceptance rule is in AGENTS.md and this guide; future package-specific criteria must be included in the Details body before import.

- Disposable Git remote: exactly one winner for concurrent same-task claims; dependent claim rejected.
- Open-MDE shared remote: same real review-task claim race produced one winner; dependent SAN-1762 claim rejected. Refresh a stale local ref without force before retrying.
- A queue review is not feature implementation or production acceptance. No hosted changes or deployment are authorized by this setup.

References: [official spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md), [fleet coordination](https://github.com/tasksmd/tasks.md/blob/main/spec.md#fleet-coordination), [Linear sync](https://github.com/tasksmd/tasks.md/blob/main/docs/user-stories/06-issue-tracker-flows-to-agents.md).
