---
name: errors
description: "Use when a concrete failure, failed CI job, runtime error, flake, or unexpected behavior has an unknown root cause. Not for generic explanations or review-only findings."
---

# Errors — root-cause debugging

1. Identify exact environment, revision, affected workflow and first meaningful failure. Inspect the real error/log/test, not a wrapper failure or prior summary. Redact tokens and private payloads.
2. Create the tightest repeatable signal: failing test, safe HTTP replay, CLI fixture or browser trace. Prefer existing QA harnesses; no uncontrolled production mutations.
3. Form one falsifiable hypothesis; run the cheapest discriminating check. Reject disproven hypotheses; don't stack speculative fixes.
4. Trace only the load-bearing boundary: UI → API/tool → trusted actor → data/provider → actual response. Verify installed versions and exact source when libraries are involved.
5. With authorization, fix the responsible owner. No retry-only mask, broad timeout increase, disabled tests, fabricated availability or extra business restriction.
6. Re-run the original signal and affected regressions. Check normal and denied paths, refresh/retry and persistence if relevant. Use [testing](../testing/SKILL.md) for execution and [task-verifier](../task-verifier/SKILL.md) for high-risk proof.

Read [debugging feedback loops](references/debugging.md) for flaky CI, concurrency and differential checks.

**Output:** observed failure → cause (or hypothesis if unproven) → exact fix → measured result → unresolved evidence.
