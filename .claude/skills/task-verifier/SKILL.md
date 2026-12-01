---
name: task-verifier
description: "Use when independently challenging a Done claim, verifying a consequential user journey, certifying a deployed revision, or checking high-risk security, payments, migrations and isolation. Not for routine implementation."
---

# Task verifier — independent evidence

Read [AGENTS](../../../AGENTS.md). Verify the exact current revision independently of the implementer's summary.

1. State the requested outcome, scope, environment and acceptance criteria. Identify evidence that could disprove completion.
2. Inspect current source, actual CI and deployed revision when applicable. A merged PR, clean typecheck or healthy HTTP endpoint is not a complete user journey.
3. Prove the real path: authorized UI/API → tool/provider → persisted state → read-back after refresh/restart. Prove unauthorized direct requests fail and repeated actions do not duplicate consequential records.
4. For S4 verify with a separate read-only verifier/agent when supported. Keep actor and data isolation, audit, atomicity, rollback and recovery evidence explicit. If independent execution is unavailable, label that gap rather than self-certifying.
5. Use synthetic authorized development records and safe test payments. Public launch certification requires explicit owner authorization; no business gate during development.
6. Compare observed behavior with each acceptance criterion; distinguish pass, fail, blocked, not run. Do not claim Done, merged, deployed or launch-ready without evidence.

Read [journey proof](references/journeys.md) for rental, event, auth and deployment test patterns.

**Output:** verdict → exact revision/environment → independent evidence → defects/risks/unknowns → next action.
