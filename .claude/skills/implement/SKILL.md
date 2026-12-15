---
name: implement
description: "Use when making a scoped code change with a known outcome, such as a rental filter or small UI fix. Not for unknown root cause, review feedback, merge audits or multi-PR orchestration."
---

# Implement — smallest working change

1. Read [AGENTS](../../../AGENTS.md), the requested task and nearest working code. Reuse verified start/resume evidence; before edits record scope and check competing notes/branches per the collaboration guide (offline fallback allowed). Check changed head/dependencies and preserve dirty changes.
2. Find the canonical route, query, tool, RPC or component. Prefer reuse → configuration → adapter → minimal new code. Identify why existing functionality cannot solve any remaining gap.
3. For unfamiliar or version-sensitive APIs, inspect pinned package and installed types; read official guidance. Reuse applicable cited evidence; follow the AGENTS.md research rule. Load only the relevant specialist.
4. Build one observable behavior at a time. For consequential writes, validate input, authorize the verified actor, execute atomically, persist, then confirm actual result. No deferred business gate during development.
5. Run focused regression first; then applicable format/lint/types, integration and browser checks. When a failure is not understood, use [errors](../errors/SKILL.md).
6. Review the changed files for scope, failure handling, retries and compatibility. For security, money, isolation or migrations, hand exact evidence to [task-verifier](../task-verifier/SKILL.md).

Example: add an authorized rental filter at the existing search owner; assert returned IDs satisfy it, preserve map/list agreement, test empty and invalid inputs. Do not add a second search pipeline.

Commit/push only your workstream within scope; hand off exact commits to the existing primary PR integration owner using the [ownership guide](../../../docs/mde/development.md). Use the guide’s primary PR publication rule only if no suitable PR exists and authorized; no PR for explicit local-only work. Multi-step delivery and post-merge lifecycle belong to [tasks](../tasks/SKILL.md).

**Output:** change → test result → evidence gap if any.
