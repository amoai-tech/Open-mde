# MDE shared agent queue

Use [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) for product work and [roadmap.md](roadmap.md) for sequencing. The git-native execution log lives on the dedicated protected branch `tasks-claims`; `TASKS.md` is a generated snapshot, not a second editable backlog. Claude Code and Codex share the same queue. CLI and linter pinned to 0.10.2.

## Initial scope

14 implementation packages and three read-only PR review packages derived from current Linear issues. The coordinator keeps implementation packages blocked until ownership and acceptance are verified. No existing Linear assignments or statuses were changed. Direct unresolved Linear prerequisites are carried as queue dependencies for SAN-1742, SAN-1762, SAN-1782 and SAN-1721. Completed Linear prerequisites (SAN-1759, SAN-1760, SAN-1717, SAN-1722, SAN-1741) were omitted as queue dependencies, but evidence must be rechecked before release. Other roadmap items remain in Linear.

## Daily workflow

Read the live queue with the pinned CLI:

```bash
export DO_NOT_TRACK=1
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims
npx -y @tasks-md/cli@0.10.2 list --json
```

Filter list output explicitly by assignee, blocked reason and open blockedBy IDs: the 0.10.2 git-native list flags returned blocked rows in the live test. Claim itself correctly rejected SAN-1762. Claim only coordinator-authorized work. Use a separate worktree per implementation package. Review packages only inspect existing PRs.

### Coordinator-owned claims and handoff

The coordinator, not the worker agent, reserves the approved task with a unique actor for that agent session. This avoids transferring a fencing token between sessions. On the coordinator's trusted local machine, use a private receipt directory outside the repository. Example (Bash; choose a fresh actor and approved task each time):

```bash
umask 077
receipt_dir=$(mktemp -d)
task=san-1766-review
actor="mde-qa-$(date +%s)-$$"
npx -y @tasks-md/cli@0.10.2 claim "$task" --as "$actor" --json > "$receipt_dir/claim.json"
```

Check the receipt locally for status `claimed`, matching task and actor, and a nonempty claimId. If the command fails or loses contention, do not dispatch; fetch again and select approved work. Keep the receipt path with the coordinator until finalization. Send the agent only the task ID, actor and current lease expiry from the refreshed live queue (not the receipt or token). The agent verifies live ownership and lease before starting and before each write, and stops if the claim expires or changes. The fencing token is a concurrency identifier, not an authentication secret: the public Git log contains claim events. Do not unnecessarily copy it into chat, PRs, reports or committed files; GitHub write permissions remain the security boundary.

At handoff, the agent reports task ID, actor, test evidence and blockers. The coordinator refreshes the queue and confirms the live actor, claimId and unexpired lease match its local receipt. Only then, after acceptance, run the following on the trusted machine (use `unclaim` instead of `complete` for unfinished or interrupted work):

```bash
token=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["claimId"])' "$receipt_dir/claim.json")
npx -y @tasks-md/cli@0.10.2 complete "$task" --as "$actor" --claim "$token" --json > "$receipt_dir/result.json"
unset token
```

Confirm status `ok` and the expected state in a refreshed live queue before removing the local receipts. If finalization fails, keep the receipt and reconcile; if the receipt is missing, lease expires or owner/token changes, stop and use normal coordinator reassignment after verifying expiry. Never use an unfenced override, force-push, or complete unfinished implementation. Do not run these commands with shell tracing.

## Linear connection and reconciliation

The native `tasks sync linear` imports titles, priorities and labels but not formal dependencies or owners. Do not run it into TASKS.md. Use the connected Linear issue view and issue relations (or Linear API with an authorized local credential) to refresh each selected issue. Read status, assignee, delegate and blockedBy relations. Keep assigned work blocked; include each unresolved dependency in the queue or retain an explicit external blocker. Never clear blockers solely because an issue says Done; verify linked evidence. Coordinator updates execution packages through pinned `tasks update` / `tasks create` after confirming current Linear state. No automated or two-way synchronization is installed.

## Snapshot and CI

After coordination, refresh the display with `tasks render` using the pinned CLI and lint it before committing to a feature branch. The manual GitHub snapshot workflow checks the live queue read-only and warns with a unified diff when the committed snapshot is stale; comparison errors fail the job. Drift is advisory because claims can change independently of a PR. The coordinator refreshes it through a reviewed PR. No scheduled push, force-push, log compaction or auto-merge. The separate PR workflow checks snapshot syntax; it is **not** a required claim enforcement gate. The claims branch ruleset blocks deletion and non-fast-forward updates; existing main rules remain untouched. Do not enable hard claim enforcement until all normal PRs and claim trailer conventions have been tested. Optional Lefthook config is provided; no existing local hooks are overwritten.

## Verification

- Two installed coding agents completed independent read-only review packages on the live shared queue: Claude Code reviewed PR #61 (open, Codacy action required, several checks pending, author-reported local PostgreSQL probes only); Codex reviewed PR #47 (open, approved, applicable checks passed, verify mergeability and skipped checks). Both review claims were completed with their original actor and token. Underlying implementation issues remain open.
- Migration preserves title, tags, details and blockers but drops standalone Acceptance metadata. The acceptance rule is in AGENTS.md and this guide; future package-specific criteria must be included in the Details body before import.

- Disposable Git remote: exactly one winner for concurrent same-task claims; dependent claim rejected.
- Open-MDE shared remote: same real review-task claim race produced one winner; dependent SAN-1762 claim rejected. Refresh a stale local ref without force before retrying.
- A queue review is not feature implementation or production acceptance. No hosted changes or deployment are authorized by this setup.

References: [official spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md), [fleet coordination](https://github.com/tasksmd/tasks.md/blob/main/spec.md#fleet-coordination), [Linear sync](https://github.com/tasksmd/tasks.md/blob/main/docs/user-stories/06-issue-tracker-flows-to-agents.md).
