# MDE task ownership

[Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) is the task system; GitHub is the implementation record. No coordinator approval, new task claim, snapshot refresh or pre-edit Linear receipt is needed. Temporary legacy inspection applies only to new reservations and handoffs during transition.

## Start or join a shared task

One Linear task can have multiple collaborating agents. Reuse its primary PR and integration branch; keep a single integration owner (the existing implementation owner unless a handoff is recorded). This is a publisher role, not an approval gate. A read-only reviewer needs no branch or claim and can comment on the existing PR immediately.

1. At start/resume, inspect the task, actual dependencies, existing branches/PRs, PR discussion and local worktrees. Check the relevant write-sets (including shared configuration, locks, migrations and external resources). Reuse your owned branch. Choose a distinct workstream from the existing task steps, not a new task or an agent-specific alias for the same work.
2. Post a concise scope note on the existing primary PR, or the Linear issue if no PR exists: workstream, agent/session label, files/resources, branch, baseline and expected proof. Check for competing scope notes/branches before edits. If overlapping or unclear, coordinate with the affected owner; continue independent work without waiting. Scope notes are visibility, not approval receipts.
3. Use the current primary PR head as the contribution baseline (for a same-repository PR). If no suitable PR or established integration branch exists, the first implementation owner reserves the primary `san-NNNN/work` branch from current main and opens its draft PR when meaningful implementation exists. If the primary branch is already reserved but its draft is not open, coordinate on the Linear issue and reuse that branch as the baseline; do not create another primary. Other agents use deterministic `san-NNNN/<workstream>` branches; preserve existing branch names. The reserved name `work` is the default primary branch, not a task-wide lock. A branch name alone does not establish exclusive ownership of arbitrary overlapping files.
4. For new workstream reservations or handoffs, perform the temporary legacy check below. Create the new branch atomically; a duplicate ref means inspect its owner, not choose a second alias. Use a separate worktree in sibling `mde-open-wt/`. Never use another agent's checkout, uncommitted changes or credentials.

Prerequisites: Bash, Git, a checkout with origin pointing to this repository, and GitHub CLI (`gh`) authenticated to github.com with repository Contents write access. For a **new contribution**, replace the example values with the verified task, canonical workstream key and current primary PR head branch; for a first primary branch use `stream=work` and `base_branch=main`. Confirm the primary PR belongs to this repository and the fetched head is the intended baseline.

```bash
(
  task=san-NNNN
  stream=regression-tests
  base_branch=san-NNNN/existing-primary
  [[ "$task" =~ ^san-[0-9]+$ && "$stream" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || { echo 'Invalid task or workstream' >&2; exit 1; }
  git check-ref-format "refs/heads/$base_branch" || exit 1
  [[ "$base_branch" == main && "$stream" == work || "$base_branch" != main && "$stream" != work ]] || { echo 'Verify primary versus contribution baseline' >&2; exit 1; }
  gh auth status --hostname github.com >/dev/null 2>&1 || { echo 'Install/authenticate gh to github.com' >&2; exit 1; }
  git fetch origin "refs/heads/$base_branch:refs/remotes/origin/$base_branch" || { echo 'Cannot fetch verified baseline' >&2; exit 1; }
  base=$(git rev-parse --verify "refs/remotes/origin/$base_branch^{commit}") || exit 1
  ref="refs/heads/$task/$stream"
  [[ "$ref" != "refs/heads/$base_branch" ]] || { echo 'Reuse existing primary branch; do not reserve it again' >&2; exit 1; }
  created=$(gh api --hostname github.com --method POST repos/amoai-tech/Open-mde/git/refs -f "ref=$ref" -f "sha=$base" --jq '.ref + " " + .object.sha') || { echo 'Reservation failed or uncertain; inspect API error and remote ownership before retrying' >&2; exit 1; }
  [[ "$created" == "$ref $base" ]] || { echo 'Unexpected reservation response; inspect remote ownership' >&2; exit 1; }
  echo "Reserved $task/$stream"
)
```

Authentication alone does not prove write access; the create-only POST is the permission and reservation check. Only a confirmed matching response reserves the workstream. If creation fails or is uncertain, inspect remote and ownership; never overwrite or create a substitute alias. A completed/stale branch requires a recorded handoff or a genuinely different slice. Do not duplicate implementation.

## Contribute to the same PR

- Contributors work and run focused tests in their own branches/worktrees; push their own commits without force. Post the exact branch/commit, baseline, changed files, test results and remaining gaps in the primary PR. Do not open a second PR for the same deliverable, push directly to another owner's branch, or merge into main. Independent reviewed migrations or separately required deliverables retain their own PRs.
- The integration owner fetches the current PR head and the offered workstream commits, verifies scope, dependencies, ownership and exact commit range, then incorporates the intended changes once (cherry-pick reviewed commits or merge when ancestry must be preserved). Run affected combined checks and inspect the diff; push a normal fast-forward update to the existing PR head. On a non-fast-forward rejection or conflict, fetch/reconcile and retest; never force-push, discard commits or silently resolve another owner's conflicting changes. A contributor can become the integration publisher through explicit handoff; never have simultaneous publishers.
- Reviewers and QA can report findings, test an exact PR revision in isolated environments and prepare independent fixes on their own workstreams. Only the integration owner consolidates shared acceptance evidence and readiness for the whole task. Required CI and human-controlled merge/deploy remain. No task is Done from a single completed slice.
- Example: SAN-1818 already has [PR #90](https://github.com/amoai-tech/Open-mde/pull/90) on `san-1818/openbot-v1214`. Keep that source-integration owner. Other agents may review the exact head, prepare non-overlapping regression work or read-only rollout evidence, and hand their changes/evidence to #90. Do not create a second v1.2.14 upgrade or mutate shared hosted resources without authorization. This illustrates the workflow, not an assignment.

Use labeled typed fixtures for unfinished integrations; join real dependencies before completion. Update the existing Linear issue with verified workstream progress, PR evidence, blocker and next action. Formal scope, priority or dependency changes still require recorded project-owner direction (or designated coordinator); coordinate affected package owners before cross-package changes. No automatic merge/deploy or destructive actions.

## Retire the old claims process

Refresh older sessions before new task selection. During transition only, before a new workstream reservation or handoff, check the legacy claims once (skip for read-only review and your already-owned work):

```bash
git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims &&
DO_NOT_TRACK=1 npx -y @tasks-md/cli@0.10.2 list --json
```

Inspect the selected issue by package ID or primary Linear link (including generated IDs), considering an assignee with an unexpired lease or legacy lease with no expiry active. Keep the raw output local; report only ownership, not claim receipts. If the check fails, continue known owned work; do not guess new ownership. Retire the temporary check in a reviewed policy update once older sessions are refreshed, the live log confirms no active legacy claims and existing owners are reconciled. Until that transition is verified, check only a new reservation or handoff, not ordinary edits, tests or pushes. Honor active legacy claims until completion or safe handoff; reconcile their actual implementation scope with the existing owner before adding a non-overlapping writing workstream. A task-wide legacy claim is not a reason to block read-only review or authorized, confirmed independent work; never infer that its unknown write-set is free. If scope cannot be confirmed, do not reserve overlapping work. Reconcile only affected ownership; do not wait for unrelated claims. The original receipt holder can use the existing pinned CLI 0.10.2 to release/complete their own lease with its original actor and fencing receipt. Do not expose receipts, override claims, create new leases or rewrite/delete the historical branch.

[TASKS.md](../../TASKS.md) is a historical generated snapshot, not a live backlog. Do not hand-edit or bulk-sync it. The existing [manual snapshot workflow](../../.github/workflows/tasks-snapshot.yml) is read-only legacy inspection with advisory drift. The path-filtered [queue-lint workflow](../../.github/workflows/tasks-claim-check.yml) validates syntax only on changes to the snapshot or its queue configuration/workflows; the optional [local hook](../../lefthook.yml) runs only for staged TASKS.md. Retain these narrow maintenance checks and their existing failure behavior; none enforces ownership or freshness. After transition ordinary development does not consult the log or install queue tooling. Preserve the pinned packages for intentional legacy inspection; retire remaining automation only in a reviewed change that preserves required check configuration. Preserve the [tasks-claims history](https://github.com/amoai-tech/Open-mde/tree/tasks-claims). Linear and PRs replace routine queue reporting; no new tracker.

If ownership is uncertain, verify existing branches/PRs or continue read-only or already-owned safe local work; do not publish competing changes. If Linear is unavailable, continue known authorized scope only.

References: [GitHub create a reference](https://docs.github.com/en/rest/git/refs#create-a-reference), [Git worktrees](https://git-scm.com/docs/git-worktree), [legacy Tasks.md spec](https://github.com/tasksmd/tasks.md/blob/main/spec.md).
