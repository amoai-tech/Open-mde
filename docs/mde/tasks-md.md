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

Use the existing pinned CLI and linter (0.10.2) with DO_NOT_TRACK=1. Install/use the lockfile-backed
CLI if provided by the repository; otherwise use the existing pinned npx commands below.
Refresh the live ref without force when available. Do not bulk-sync Linear or hand-edit TASKS.md.

```bash
export DO_NOT_TRACK=1
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims
npx -y @tasks-md/cli@0.10.2 list --json
```

The 0.10.2 list flags are unreliable with the git-native backend; inspect JSON explicitly.
For an unclaimed task with a verified obsolete administrative blocker, clear only that reason
through the supported operation. Preserve actual dependency IDs, owner holds and completion evidence.

```bash
npx -y @tasks-md/cli@0.10.2 update san-1723 --as mde-queue-maintenance --blocked "" --json
```

Refresh and verify the remote log after mutations. On a conflict, refresh and reconcile; do not
force-push or use an unfenced override. For legacy active claims, the original receipt holder may
complete or unclaim using the original actor and token after checking live ownership and expiry;
keep the receipt outside the repo until confirmed. Missing receipt or changed ownership requires
safe reconciliation, never a takeover.

Generate the snapshot and lint it through the pinned commands:

```bash
npx -y @tasks-md/cli@0.10.2 render > TASKS.md
npx -y @tasks-md/lint@0.10.2 TASKS.md
```

Snapshot drift is advisory; fix it in a reviewed PR when useful. A snapshot is not a permission
check. The existing PR lint validates syntax; do not enable mandatory claim enforcement.
Agents can report verified progress directly on existing Linear issues. New scope and material
priority/dependency changes are owner decisions; proposing them does not stop existing work.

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
