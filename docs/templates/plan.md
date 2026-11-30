---
task: SAN-NNNN
objective: "Replace with measurable outcome"
wave: 1
depends_on: []
requirements: [REQ-01]
---

# Implementation plan

This is a human/agent-readable template, not an executable GSD plan.

## Context and reuse
[Read instructions, linked spec, relevant code, skills and pinned official references.]

## Execution waves
| Wave | Files / contracts | Action | Dependencies | Verification |
| --- | --- | --- | --- | --- |
| 1 | [Exact paths] | [Small change] | [Prerequisites] | [Command and expected result] |

## Must-haves and checkpoints
[Map requirement IDs to observable outcomes. Record technical compatibility decisions; no business approval gates.]

## Recovery
[Failure handling, rollback, data reconciliation and safe test environment.]

## Completion evidence
[Required tests, runtime proof and verification document. Mark unexecuted checks pending.]

## Requirement mapping and resume
For every step record requirement IDs, exact paths, test names and dependencies. Parallelize only independent steps. Record last verified commit, completed steps, dirty changes, pending checks, blockers and next command before handoff. Recheck branch and dependencies when resuming.

## Dependency diagram (illustrative)

```mermaid
flowchart TD
 A[SAN-1758 Native PostgreSQL compatibility]
 B[SAN-1759 Business inventory]
 A --> C[SAN-1760 Identity and security]
 B --> C
 B --> D[SAN-1761 Business migration]
 C --> D
 C --> E[SAN-1762 Mastra integration]
 D --> E
 D --> F[SAN-1763 Release and cutover]
 E --> F
```

Replace with the feature's actual dependencies after verifying Linear and code. Use execution waves only for meaningful parallel work; do not add business approval gates. Map positive, negative and recovery scenarios to exact test commands.
