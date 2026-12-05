# 01 — Foundation and runtime

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1729](https://linear.app/amo100/issue/SAN-1729). Proposed implementation; verify actual source before edits.

## Steps
**1.1** Read [AGENTS](../../../../AGENTS.md), [OpenBot skill](../../../../.claude/skills/openbot/SKILL.md), [API rules](../../../api-and-migrations.md) and the [tenant README](../../../../examples/mde/README.md). Check current PRs, worktree, pinned image and [Mastra manifest](../../../../agent-mastra/package.json)/[lock](../../../../agent-mastra/bun.lock). Use one Ask MDE and native managed adapter; no second chat runtime.

**1.2** Verify trusted native actor mapping, scoped organizer membership and customer account via [SAN-1719](https://linear.app/amo100/issue/SAN-1719) and [SAN-1726](https://linear.app/amo100/issue/SAN-1726). Inspect legacy event tools and tests read-only; trace actual dependencies, DTO and security decisions before adapting.

**1.3** Define discovery record ID, event/tier ownership and action receipts with [SAN-1725](https://linear.app/amo100/issue/SAN-1725); use disposable fixtures while integration contracts mature. Record exact files, versions, target, remaining gaps and owner in Linear.

Output: agreed actor, canonical event/tier contract and reuse inventory. Deny foreign organizer access; no business approval prerequisite. See [platform index](../../platform/README.md).
