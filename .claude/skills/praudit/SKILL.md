---
name: praudit
description: "Use when asked whether a specific PR is safe or ready to merge, including checking exact-head CI, reviews, task scope and regressions. Read-only by default; not for implementing review comments."
---

# PR audit — exact-head merge readiness

1. Verify repository, task title, PR base/head SHA, full diff, branch freshness, open review threads and current required checks. Review verdicts and CI from earlier commits are not proof.
2. Trace the changed user/system path, actual compatibility, authorization and persistent effects. Use [review](../review/SKILL.md) for finding-level evaluation and its blast-radius reference when needed.
3. Confirm applicable checks ran on the intended revision and skipped checks are justified by actual scope. A red or pending required check is not a pass.
4. Check branch protection, required approvals, unresolved threads, conflicts, and deployment/migration prerequisites. Do not invent task keys or relax protection to make a merge appear ready.
5. For consequential changes require independent [task-verifier](../task-verifier/SKILL.md) evidence; distinguish local proof, hosted CI, and deployed E2E.
6. Give a verdict: ready, after fixes, or not ready. Read-only unless the user separately authorizes changes; a readiness verdict is not merge permission.

Example: a browser test is green locally but hosted `verify` is pending. State local pass and hosted pending, not ready.

**Output:** verdict → exact-head evidence → blockers → smallest next action.
