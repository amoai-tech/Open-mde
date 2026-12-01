---
name: tasks
description: "Use when executing a substantial MDE Linear task, coordinating dependencies or worktrees, creating a PR, or resuming multi-step delivery. Not for a focused code fix or read-only status question."
---

# Tasks — complete a real outcome

Read [AGENTS](../../../AGENTS.md) and [CONTRIBUTING](../../../CONTRIBUTING.md). Linear is the task scope, not proof of implementation.

1. Verify exact SAN title, status, dependencies, current PR/base/head, and clean or dirty worktrees. Reuse the owning branch. Do not duplicate a task or overwrite another agent's changes.
2. Follow the issue's single numbered implementation plan; if missing or conflicting, use [linear-task](../linear-task/SKILL.md) to consolidate it within authorized scope before execution. Keep step-specific references, matching Mermaid diagrams and one acceptance matrix. Define a testable user outcome, risk level and smallest deliverable. Choose native configuration or existing owner before new code. S0 is direct; S1 uses [implement](../implement/SKILL.md).
3. For S2–S4, sequence dependency-safe vertical slices. Parallelize only independent work with distinct write ownership. Read one relevant specialist for each affected contract; avoid loading the whole library.
4. For version-sensitive work, inspect manifests, lockfiles and installed types/source; verify official versioned documentation. Do not install latest to match a stale example.
5. For authenticated QA read [1Password](../1password/SKILL.md); prepare dedicated actors and verified isolated target without exposing secrets. Follow the task's real agent/tool and user journeys, using existing fixtures and real persisted read-back where relevant. Implement → focused test → read back actual result → continue. Stop expanding scope when the requirement is proven. Recommend simpler reuse or dependency-safe slices in the existing task rather than appending another plan; record tradeoffs and obtain authorization for material scope changes.
6. Run applicable [testing](../testing/SKILL.md); use [review](../review/SKILL.md) for feedback and [praudit](../praudit/SKILL.md) for merge readiness. High-risk work needs independent [task-verifier](../task-verifier/SKILL.md).
7. Reread exact diff, commit/push the requested scope, update the same PR and Linear issue with evidence. Do not merge or deploy outside authorized scope. After merge, verify current main, deployed revision if applicable, and durable outcomes.

Read [delivery and worktrees](references/delivery.md) for local commands, dependencies and handoff format. For skill maintenance, read [maintenance](../../../docs/skills-maintenance.md).

**Stop:** unsafe destructive action, unresolved security/data invariant or unavailable decisive evidence. Report a specific blocker; never manufacture success.

**Output:** outcome → changes → verified checks → remaining risks → next action.
