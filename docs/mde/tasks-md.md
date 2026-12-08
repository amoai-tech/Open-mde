# MDE development coordination

[Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) owns scope, priority, assignments,
dependencies and status. [Roadmap](roadmap.md) owns sequencing. GitHub branches and PRs establish
implementation ownership; TASKS.md is a generated advisory view of the existing git-native log.
Claude Code and Codex follow the same [AGENTS.md](../../AGENTS.md) rules.

## Start work without a coordinator

1. Choose an existing in-scope Linear task when asked to select one (or resume the requested one). Check current status,
   actual prerequisites, linked PRs, remote branches and local worktrees. A generic coordinator
   approval message, absent claim, stale snapshot or unrelated failing PR is not a blocker.
2. Declare the session and write-set in the existing Linear issue; set In Progress when starting
   implementation if appropriate. Reuse the owning branch/PR with an agreed handoff. A branch
   already owned by a different session is not available merely because its queue claim is absent.
3. For a new task with no existing implementation branch, reserve a single deterministic remote
   branch using GitHub's create-reference operation (not an upsert or force push). Example after
   verifying current scope/ownership, with the actual task ID and current main revision:

   ```bash
   task=san-1723
   branch="$task/work"
   git fetch origin main
   base=$(git rev-parse origin/main)
   gh api --method POST repos/amoai-tech/Open-mde/git/refs \
     -f "ref=refs/heads/$branch" -f "sha=$base"
   ```

   Only a successful create reserves new work. If the ref exists or the result is uncertain,
   inspect the remote, Linear and existing owner; do not overwrite or start a competing branch.
   Fetch the new branch, create an isolated worktree in sibling mde-open-wt and record the branch
   in Linear. This is an ownership mechanism, not an approval step. Preserve existing branches
   and worktrees; do not create a second reservation branch for a task with an owning PR.
4. Implement independent portions immediately. Use typed fixtures for unfinished integrations;
   keep fixture and live proof distinct. Record actual blockers and continue safe independent work within the requested scope. Select another task only when the person directing the session explicitly authorized ongoing task selection.
   A shared file needs an agreed write-set or a split; integration/security dependencies still apply.
5. Run relevant tests, commit/push the feature branch, open/update its PR and record evidence in
   Linear. Review, required CI, merge protections, applicable real-journey proof and authorized
   deployments remain unchanged. Do not mark Done from a plan, fixture or docs-only PR.

## Transition from coordinator claims

Refresh old agent sessions before they select new tasks under this policy; do not let old and new
reservation mechanisms compete. Reconcile active legacy claims for affected tasks and record their
owners in Linear and the owning PR/branch. Reconciliation of unrelated claims is not a prerequisite
for work on a verified, independently owned task.
Retain the protected tasks-claims branch and history. Do not start new queue leases as a prerequisite
or competing reservation mechanism. Existing active leases must be respected until released,
completed with evidence, or explicitly handed off through their original fencing receipt.
If an active legacy lease cannot be reconciled, avoid that task, not the entire project.

After transition, a failed queue fetch/list must not stop otherwise verified Linear/GitHub work.
When remote ownership itself cannot be verified, use an already owned, known branch for safe
local work or do read-only investigation; do not publish competing changes or claim new ownership.
If Linear is unavailable, continue only already authorized, owned scope and report the status gap;
do not guess at new scope or dependencies. Reconcile when access returns.

## Optional queue maintenance

For optional maintenance only, install the locked CLI and linter (0.10.2) once per checkout:

```bash
npm ci --prefix tools/tasks-md --ignore-scripts --no-audit --no-fund
```

Use DO_NOT_TRACK=1; the committed lockfile pins transitive dependencies and integrity hashes.
Do not install queue tooling as an implementation prerequisite.
Refresh the live ref without force when available. Do not bulk-sync Linear or hand-edit TASKS.md.

```bash
export DO_NOT_TRACK=1
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims
./tools/tasks-md/node_modules/.bin/tasks list --json
```

The 0.10.2 list flags are unreliable with the git-native backend; inspect JSON explicitly.
For an unclaimed task with a verified obsolete administrative blocker, clear only that reason
through the supported operation. Preserve actual dependency IDs, owner holds and completion evidence.

```bash
./tools/tasks-md/node_modules/.bin/tasks update san-1723 --as mde-queue-maintenance --blocked "" --json
```

Refresh and verify the remote log after mutations. On a conflict, refresh and reconcile; do not
force-push or use an unfenced override. For legacy active claims, the original receipt holder may
complete or unclaim using the original actor and token after checking live ownership and expiry;
keep the receipt outside the repo until confirmed. Missing receipt or changed ownership requires
safe reconciliation, never a takeover.

For a quick queue-only inspection, render to a private temporary file rather than hand-editing the committed snapshot:

```bash
tmp=$(mktemp -d)
./tools/tasks-md/node_modules/.bin/tasks render > "$tmp/TASKS.md"
./tools/tasks-md/node_modules/.bin/tasks-lint "$tmp/TASKS.md"
```

Snapshot drift is advisory; fix it in a reviewed PR when useful. A snapshot is not a permission
check. The existing PR lint validates syntax; do not enable mandatory claim enforcement.
Agents can report verified progress directly on existing Linear issues. New scope and material
priority/dependency changes are owner decisions; proposing them does not stop existing work.

## Optional progress reporting

[PROGRESS.md](../../PROGRESS.md) and TASKS.md are generated views, not admission or ownership gates.
Agents record verified progress in their existing Linear issue and owning PR without extra approval.
Update roadmap evidence through a focused reviewed PR, keeping the existing 0/25/50/75/100 rubric,
evidence and missing checks together. 100% requires applicable acceptance and live proof; a merged
docs PR or queue review alone never completes a feature. No hand-edited percentages in PROGRESS.md.

When maintaining the reports, generate both from the same verified queue revision with the existing
read-only snapshot script:

```bash
umask 077
tmp=$(mktemp -d /tmp/mde-tasks.XXXXXX)
DO_NOT_TRACK=1 RUNNER_TEMP="$tmp" GITHUB_STEP_SUMMARY="$tmp/summary.md" \
  bash scripts/mde-tasks-snapshot.sh
```

Use outputs only on success. The script checks the local/remote claims ref, retries transient
fetch/ref drift up to three times and rejects deterministic lint/projection errors. Review the
summary and copy both generated files into the report-maintenance PR when useful. Do not delay
feature work for volatile drift; reviewed roadmap-derived evidence must still match PROGRESS.md
when changed. Daily/manual reporting remains read-only and may fail without blocking feature work.
No scheduled writes or automatic scope changes.

For optional missing-work discovery, export the complete current Linear saved view to a private
`linear.json` file alongside the verified `queue.json`, including id, statusType, assignee and
delegate. Then run:

```bash
python3 scripts/mde-progress.py --queue-json "$tmp/queue.json" --linear-json "$tmp/linear.json"
```

Candidates are advisory, not proof of ownership, dependencies, or authorization. Check duplicates,
active/completed work and actual Linear status; propose new scope to the owner. Do not pipe
candidates into task creation or bulk-sync Linear. Keep exports private and remove them when done.
Run the existing Python and shell regression tests when changing tracker tooling.

## Example: SAN-1723

The native Records template can be built and tested against the existing typed discovery contract
while the live fetcher is being finished. Check SAN-1722, PR #47 and overlapping UI owners, reserve
the task branch, implement Rentals and Events with honest loading/error states, and verify desktop
and mobile. Real search/viewing integration remains pending until its actual dependencies pass.

References:
- [Claude Code development loop](https://code.claude.com/docs/en/how-claude-code-works)
- [GitHub create a reference](https://docs.github.com/en/rest/git/refs#create-a-reference)
- [Tasks.md spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md)
- [Git worktrees](https://git-scm.com/docs/git-worktree)
