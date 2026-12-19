# MDE platform and engineering

[Back to MDE](../README.md) · [Feature delivery](../plan/README.md)

Use this navigation hub; the linked documents remain the canonical guides. No platform copy or second runtime.

| Need | Canonical guide |
| --- | --- |
| Setup and tenant | [Root setup](../../../README.md#mde-local-quick-start), [MDE tenant](../../../examples/mde/README.md) |
| Architecture | [OpenBot architecture](../../architecture.md), [native features](../openbot-features.md), [database architecture](../data/database-architecture.md) |
| Mastra / AG-UI | [Mastra plan](../mastra-plan.md), [agent frameworks](../../agent-frameworks.md), [package manifest](../../../agent-mastra/package.json), [lockfile](../../../agent-mastra/bun.lock) |
| Identity and data access | [MDE data runtime](../../../examples/mde/data/README.md), [business database workflow](../../../supabase/README.md), [SAN-1719](https://linear.app/amo100/issue/SAN-1719) |
| UI and state | [Shared UI plan](../plan/uiux/08-uiux-plan.md), [app guidelines](../../app-guidelines.md), [design system](../../design-system.md) |
| Structure and upgrades | [Structure plan](openbot-structure-plan.md) · [Upgrade plan](openbot-upgrade-plan.md) · [Verified data and agent audit](data-and-agent-audit.md) · [Delivery plan review](delivery-plan-review.md) · [CopilotKit and OpenBot patterns](copilotkit-patterns-for-mde.md) |
| Deployment | [OpenBot deployment](../../deployment.md), [upstream upgrades](../../upstream-upgrades.md), [business schema activation](../../../supabase/activation.md) |
| Testing and troubleshooting | [Developer workflow](../../development.md), [testing skill](../../../.claude/skills/testing/SKILL.md), [errors skill](../../../.claude/skills/errors/SKILL.md) |
| MDE engineering companions | [PR #5](https://github.com/amoai-tech/Open-mde/pull/5) owns ARCHITECTURE, DEPLOYMENT, TESTING and TROUBLESHOOTING; use accepted relative paths after merge. |

Versions come from manifests, locks and actual deployed image/runtime evidence, not this index. Keep native OpenBot operational storage, Intelligence and MDE business Supabase separate. The engineering guides stay at their existing paths until concurrent documentation PRs merge and link consumers are reconciled.
