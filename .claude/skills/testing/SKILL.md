---
name: testing
description: "Use when designing and executing focused regression, Bun, real browser, integration or CI tests; including test-first fixes. Not for unknown root-cause diagnosis or independent release certification."
---

# Testing — prove behavior

Read [CONTRIBUTING](../../../CONTRIBUTING.md) and [development](../../../docs/development.md). Discover existing tests and pinned Bun/browser versions from current workflows. No legacy npm/Vitest floor assumptions.

1. Define expected observable behavior and the smallest meaningful public interface. Prefer existing tests and fixtures; reproduce a defect with RED before GREEN when practical.
2. Test useful happy, empty, denied, retry and recovery paths. Keep assertions independent of implementation; include real persistence read-back for writes.
3. Run focused tests first, then applicable repository checks using the [delivery risk levels](../tasks/references/delivery.md). Reuse test evidence only for the same tested inputs, contracts and environment; rerun affected checks when these change. Required CI decides remote proof. Preserve the existing browser and native coverage; never weaken a timing/authorization assertion to make CI green.
4. Real browser proof: use the existing fixture/harness, Chromium and requested WebKit, desktop and 390px mobile when relevant. Test clicks, map/card state, refresh, Stop/Retry and error recovery as applicable.
5. Distinguish mocked fixtures, local live QA, hosted CI and deployed user journey. Smoke requires authorized target and explicit safe fixtures; do not use production accounts for mutation tests.
6. Report exact command, revision/environment, pass/fail/skip counts and why any check is unavailable.

See [test commands and browser proof](references/test-commands.md). Unknown failure belongs to [errors](../errors/SKILL.md); independent completion belongs to [task-verifier](../task-verifier/SKILL.md).

**Output:** test matrix → commands → actual results → coverage gaps.
