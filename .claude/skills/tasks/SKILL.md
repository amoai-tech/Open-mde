---
name: tasks
description: "Use when executing a substantial MDE Linear task, coordinating dependencies or worktrees, creating a PR, or resuming multi-step delivery. Not for a focused code fix or read-only status question."
---

# Tasks — complete a real outcome

Read [AGENTS](../../../AGENTS.md) and [CONTRIBUTING](../../../CONTRIBUTING.md). Linear is the task scope, not proof of implementation.

1. Verify exact SAN title, status, dependencies, PR/base/head and worktree once at start/resume; identify the primary PR and integration owner; reuse your branch or join a distinct workstream using the [ownership guide](../../../docs/mde/development.md). Reuse that evidence in this session unless ownership, head or dependencies change.
2. Use the existing plan and acceptance criteria; choose a testable outcome and the smallest delivery slice. Correct only implementation-blocking ambiguity with [linear-task](../linear-task/SKILL.md); do not rewrite a usable issue before coding. S0 is direct; S1 uses [implement](../implement/SKILL.md); S2–S4 use the existing delivery risk levels.
3. For S2–S4, sequence dependency-safe vertical slices. Multiple agents may share one task and PR: declare distinct write-sets, post scope and check competing notes/branches before edits (guide’s offline fallback), use separate branches/worktrees and coordinate actual overlaps. No task reservation, queue inspection or remote branch creation is required to start independent work; read-only collaborators can begin immediately. Read one relevant specialist for each affected contract; avoid loading the whole library.
4. For version-sensitive work, inspect manifests, lockfiles and installed types/source; verify official versioned documentation. Do not install latest to match a stale example.
5. For authenticated QA read [1Password](../1password/SKILL.md); prepare dedicated actors and verified isolated target without exposing secrets. Follow the task's real agent/tool and user journeys, using existing fixtures and real persisted read-back where relevant. Implement → focused test → read back actual result → continue. Stop expanding scope when the requirement is proven. Recommend simpler reuse or dependency-safe slices in the existing task rather than appending another plan; record tradeoffs and obtain authorization for material scope changes.
6. Run applicable [testing](../testing/SKILL.md); use [review](../review/SKILL.md) for feedback and [praudit](../praudit/SKILL.md) for merge readiness. High-risk work needs independent [task-verifier](../task-verifier/SKILL.md).
7. Publish tested workstream commits and handoff evidence to the primary PR; one integration publisher at a time incorporates them, tests the combined revision and pushes without force. If unavailable, follow the documented handoff while contributors continue independently. Use the guide’s canonical primary PR publication rule when no PR exists and authorized; do not wait for all CI to open it. Batch related verified fixes. Record concise Linear progress; only combined acceptance evidence supports task completion. Mark ready with applicable proof; merge remains human-controlled after required CI/review. After authorized merge, verify main and the deployed outcome if in scope.

Read [delivery and worktrees](references/delivery.md) for local commands, dependencies and handoff format. For skill maintenance, read [maintenance](../../../docs/skills-maintenance.md).

**Stop:** unsafe destructive action, unresolved security/data invariant or unavailable decisive evidence. Report a specific blocker; never manufacture success.

**Output:** outcome → changes → verified checks → remaining risks → next action.
