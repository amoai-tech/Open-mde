# Automation — routines and channels (later scope)

[Feature index](../README.md) · [Master roadmap](../../roadmap.md)

Starter implementation guide; not a completed feature or new task. Read live Linear, relevant [skills](../../../../.claude/skills/INDEX.md) and actual source before expanding.

Owners: [SAN-1733](https://linear.app/amo100/issue/SAN-1733), [SAN-1735](https://linear.app/amo100/issue/SAN-1735), [SAN-1736](https://linear.app/amo100/issue/SAN-1736).

Example: notify a customer when new apartments match their saved preferences.

Reuse [native routines](../../../routines.md), channels and bot collaboration only within existing scope. Explicit opt-in, per-user schedule/timezone, authorized tools, deduped delivery, retry/backoff, stop/unsubscribe and audit. WhatsApp messages must preserve consent and channel identity. Test two-user isolation, duplicate schedules, failed delivery and cancellation. Do not delay first domain transactions for automation.

## Handoff

Use [shared UI](../uiux/08-uiux-plan.md), [platform](../../platform/README.md), [data workflow](../../data/README.md) and existing authenticated QA under [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Record actual revision, target, commands, positive/negative/retry evidence and remaining gaps in the existing task. No commercial development gates; retain authorization and consent. For QA use actual owned development records with separate authorized actors on the verified development target, never production customer data or live payment credentials. See the [master test strategy](../../plan.md).
