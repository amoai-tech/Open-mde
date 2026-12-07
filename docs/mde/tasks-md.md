# MDE shared agent queue

Use [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) for product work and [roadmap.md](roadmap.md) for sequencing. The git-native execution log lives on the dedicated protected branch `tasks-claims`; `TASKS.md` is a generated snapshot, not a second editable backlog. Claude Code and Codex share the same queue. CLI and linter pinned to 0.10.2. From the repository root, install once per checkout with `npm ci --prefix tools/tasks-md --ignore-scripts --no-audit --no-fund`. The committed lockfile pins the resolved transitive dependencies and tarball integrity hashes; review lockfile changes before upgrades. npm retries registry fetch failures during installation; deterministic lint/projection errors fail closed. Do not invoke unpinned or remote-executed queue tools.

## Initial scope

The native queue contains selected implementation and read-only review packages derived from current Linear issues; consult the generated snapshot for the count. The coordinator keeps implementation packages blocked until ownership and acceptance are verified. No existing Linear assignments or statuses were changed. Direct unresolved Linear prerequisites are reconciled against the current roadmap, including SAN-1763 and SAN-1809; preserve explicit ownership holds. Completed Linear prerequisites (SAN-1759, SAN-1760, SAN-1717, SAN-1722, SAN-1741) were omitted as queue dependencies, but evidence must be rechecked before release. Other roadmap items remain in Linear. Every coding agent reads TASKS.md and [PROGRESS.md](../../PROGRESS.md) before substantial work; the live queue and Linear take precedence over both snapshots.

## Daily workflow

Read the live queue with the pinned CLI:

```bash
export DO_NOT_TRACK=1
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims
./tools/tasks-md/node_modules/.bin/tasks list --json
```

Filter list output explicitly by assignee, blocked reason and open blockedBy IDs: the 0.10.2 git-native list flags returned blocked rows in the live test. Claim itself correctly rejected SAN-1762. Claim only coordinator-authorized work. Use a separate worktree per implementation package. Review packages only inspect existing PRs.

### Coordinator-owned claims and handoff

The coordinator, not the worker agent, reserves the approved task with a unique actor for that agent session. This avoids transferring a fencing token between sessions. On the coordinator's trusted local machine, use a private receipt directory outside the repository. Example (Bash; choose a fresh actor and approved task each time):

```bash
umask 077
receipt_dir=$(mktemp -d /tmp/mde-claim.XXXXXX)
task=san-1766-review
actor="mde-qa-$(date +%s)-$$"
./tools/tasks-md/node_modules/.bin/tasks claim "$task" --as "$actor" --json > "$receipt_dir/claim.json"
```

Check the receipt locally for status `claimed`, matching task and actor, and a nonempty claimId. If the command fails or loses contention, do not dispatch; fetch again and select approved work. Keep the receipt path with the coordinator until finalization. Send the agent only the task ID, actor and current lease expiry from the refreshed live queue (not the receipt or token). The agent verifies live ownership and lease before starting and before each write, and stops if the claim expires or changes. The fencing token is a concurrency identifier, not an authentication secret: the public Git log contains claim events. Do not unnecessarily copy it into chat, PRs, reports or committed files; GitHub write permissions remain the security boundary.

At handoff, the agent reports task ID, actor, test evidence and blockers. The coordinator refreshes the queue and confirms the live actor, claimId and unexpired lease match its local receipt. Only then, after acceptance, run the following on the trusted machine (use `unclaim` instead of `complete` for unfinished or interrupted work):

```bash
token=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["claimId"])' "$receipt_dir/claim.json")
./tools/tasks-md/node_modules/.bin/tasks complete "$task" --as "$actor" --claim "$token" --json > "$receipt_dir/result.json"
unset token
```

Confirm status `ok` and the expected state in a refreshed live queue before removing the local receipts. If finalization fails, keep the receipt and reconcile; if the receipt is missing, lease expires or owner/token changes, stop and use normal coordinator reassignment after verifying expiry. Never use an unfenced override, force-push, or complete unfinished implementation. Do not run these commands with shell tracing.

## Linear connection and reconciliation

The native `./tools/tasks-md/node_modules/.bin/tasks sync linear` imports titles, priorities and labels but not formal dependencies or owners. Do not run it into TASKS.md. Use the connected Linear issue view and issue relations (or Linear API with an authorized local credential) to refresh each selected issue. Read status, assignee, delegate and blockedBy relations. Keep assigned work blocked; include each unresolved dependency in the queue or retain an explicit external blocker. Never clear blockers solely because an issue says Done; verify linked evidence. Coordinator updates execution packages through pinned `./tools/tasks-md/node_modules/.bin/tasks update` / `./tools/tasks-md/node_modules/.bin/tasks create` after confirming current Linear state. No automated or two-way synchronization is installed.

### Propose missing work and approve additions

Any worker may submit a proposal in its handoff (or the existing Linear issue/PR if authorized). Include:

- Existing Linear issue link, or proposed title if none exists; intended user outcome and why current work does not cover it.
- Evidence and exact source/PR; priority suggestion; direct blockers and existing owner; intended write-set and measurable acceptance checks.
- For new scope, coordinator searches Linear and existing PRs first, then creates or updates the canonical Linear issue if approved. Never create parallel tickets for the same outcome.

The coordinator refreshes the saved view, individual issue relations, queue and claims history; checks completion/cancellation history (do not re-add closed packages), active and completed work, existing PRs and owner/delegate; resolves duplicate scope; retains unresolved dependencies as queue IDs or explicit external blockers. Admission is separate from starting work. Use the pinned native `./tools/tasks-md/node_modules/.bin/tasks create` / `./tools/tasks-md/node_modules/.bin/tasks update` only after approval; for a new package include exactly one canonical primary Linear issue URL in its body (the native create command generates a queue ID). Put dependency IDs in `--blocked-by` and explicit external/approval holds in `--blocked`. Do not bulk-import or automatically remove blockers. Refresh and inspect the result before generating snapshots.

To find potential additions without changing the remote queue or Linear (the fetch refreshes a local Git ref), use a fresh private directory outside Git. From the repository root, run this Bash sequence:

```bash
umask 077
tmp=$(mktemp -d /tmp/mde-tasks.XXXXXX) &&
DO_NOT_TRACK=1 RUNNER_TEMP="$tmp" GITHUB_STEP_SUMMARY="$tmp/summary.md" \
  bash scripts/mde-tasks-snapshot.sh &&
printf 'Verified queue export: %s/queue.json\nSave the Linear export to: %s/linear.json\n' "$tmp" "$tmp"
```

Continue only after the command succeeds. Using the authorized Linear connector/API, export the **complete current saved-view issue array** with id (SAN identifier), statusType (API categories `unstarted` / `backlog`, not display names such as Todo), assignee and delegate fields. Save that JSON array to the printed `linear.json` path; the queue file was generated by the snapshot script. Do not include credentials or private issue descriptions. In the same shell, run:

```bash
test -n "${tmp:-}" &&
test -s "$tmp/queue.json" &&
test -s "$tmp/linear.json" &&
python3 scripts/mde-progress.py --queue-json "$tmp/queue.json" --linear-json "$tmp/linear.json"
```

Refresh the exports before each reconciliation; keep the private temporary directory out of Git and remove it when finished.

This lists unassigned/undelegated Todo/Backlog issues not already represented by an implementation package, excluding known non-delivery and verified-complete roadmap records. It is a candidate list, not an authorization or dependency/closed-history check. Unknown roadmap issues need manual scope classification. Never pipe results into a create command.

### Evidence-based progress and handoff

Report: Linear issue, existing PR/revision, completed acceptance checks, actual test commands/results, missing checks/blockers, suggested stage (0/25/50/75/100), and next action. Include no secret, claim receipt or private customer data. A review task does not advance product completion.

Only the coordinator approves evidence corrections in the roadmap execution register through a reviewed PR. Keep the existing stage rubric and update the evidence and missing-check columns together; do not infer a score from Linear status or PR merge alone. 100% requires all applicable acceptance checks, including independent review and live proof where required. Correct a score downward if evidence regresses. Epics, canceled and reference records are not counted again.

Generate the two GitHub snapshots from one refreshed local queue view (no write to claims). Use the same fail-closed script as CI; run from the repository root in Bash:

```bash
umask 077
tmp=$(mktemp -d /tmp/mde-tasks.XXXXXX) &&
DO_NOT_TRACK=1 RUNNER_TEMP="$tmp" GITHUB_STEP_SUMMARY="$tmp/summary.md" \
  bash scripts/mde-tasks-snapshot.sh &&
printf 'Verified snapshots are in %s\n' "$tmp"
```

Proceed only on exit status zero. The script stops on render, lint, doctor, list or progress failure; it verifies the local and remote claims revision and retries up to three times for fetch/remote-ref failures or drift. Do not use files from a failed attempt. Review `summary.md` for the checked revision; refresh if it has advanced.

Compare both generated files with the committed snapshots, then copy the reviewed results to TASKS.md and PROGRESS.md on a feature branch and commit via PR. The report derives scores from roadmap rows, never guesses unknown scores, separates review packages, shows active claims independently of blockers (a blocked package can still have a live claim), and calculates an unweighted delivery average and separately reports the percentage of fully verified delivery tasks. Its checked-in status reflects the reviewed roadmap, not current Linear state. Run `python3 scripts/test_mde_progress.py` and `bash scripts/test-mde-tasks-snapshot.sh` before submitting a tracker change.

## Snapshot and CI

After coordination, refresh the display with `./tools/tasks-md/node_modules/.bin/tasks render` using the pinned CLI and lint it before committing to a feature branch. The manual GitHub snapshot workflow checks the live queue read-only and warns with a unified diff when the committed snapshot is stale; comparison errors fail the job. Drift is advisory because claims can change independently of a PR. The coordinator refreshes it through a reviewed PR. The same read-only workflow runs daily and publishes a progress report labeled with the checked claims revision and UTC timestamp. It checks that the claims ref has not advanced during generation, retries up to three times (including failed claims fetch or remote-ref verification), and fails without publishing if a stable snapshot cannot be obtained. The lockfile installation runs before the snapshot and retries registry fetches (bounded by the job timeout). No registry downloads occur during queue commands. Deterministic lint or projection errors still fail immediately; do not retry validation failures. It warns on committed progress drift. PR validation fails on stale roadmap-derived sections (including the headline and delivery tables); volatile queue state remains advisory. Run `python3 scripts/mde-progress.py --check-progress PROGRESS.md` locally. Both workflows use the pinned setup-python action with Python 3.12 and cancel overlapping runs. It never pushes, changes Linear, refreshes evidence automatically, compacts logs or auto-merges. A coordinator reviews and commits snapshot changes through a PR. The separate PR workflow checks snapshot syntax; it is **not** a required claim enforcement gate. The claims branch ruleset blocks deletion and non-fast-forward updates; existing main rules remain untouched. Do not enable hard claim enforcement until all normal PRs and claim trailer conventions have been tested. Optional Lefthook config is provided; no existing local hooks are overwritten.

## Verification

- Two installed coding agents completed independent read-only review packages on the live shared queue: Claude Code reviewed PR #61 (open, Codacy action required, several checks pending, author-reported local PostgreSQL probes only); Codex reviewed PR #47 (open, approved, applicable checks passed, verify mergeability and skipped checks). Both review claims were completed with their original actor and token. Underlying implementation issues remain open.
- Migration preserves title, tags, details and blockers but drops standalone Acceptance metadata. The acceptance rule is in AGENTS.md and this guide; future package-specific criteria must be included in the Details body before import.

- Disposable Git remote: exactly one winner for concurrent same-task claims; dependent claim rejected.
- Open-MDE shared remote: same real review-task claim race produced one winner; dependent SAN-1762 claim rejected. Refresh a stale local ref without force before retrying.
- A queue review is not feature implementation or production acceptance. No hosted changes or deployment are authorized by this setup.

References: [official spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md), [fleet coordination](https://github.com/tasksmd/tasks.md/blob/main/spec.md#fleet-coordination), [Linear sync](https://github.com/tasksmd/tasks.md/blob/main/docs/user-stories/06-issue-tracker-flows-to-agents.md).
