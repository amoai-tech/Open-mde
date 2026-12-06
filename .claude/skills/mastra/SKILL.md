---
name: mastra
description: "Use for native OpenBot Mastra harness, agents, tools, workflows, RequestContext, memory/storage, models, streaming, recovery, runtime skills, MCP, observability, evaluations and Mastra-specific errors. Supplement the execution owner; conceptual questions need no workflow."
---

# Mastra — native MDE agent backend

Read [AGENTS](../../../AGENTS.md), [native integration contract](../../../docs/agent-frameworks.md), [MDE plan](../../../docs/mde/mastra-plan.md) and exact Linear scope. Inspect the owning manifest, lockfile, installed docs/types and actual code before implementing. Use [reference index](references/index.md) on demand. For verification questions, actually read the relevant source/lockfile before giving a verdict; if unavailable, label the evidence gap instead of repeating a documented snapshot as verified fact.

## Pinned official engineering reference

Use the [official Core 1.87.0 tag](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.87.0) as the primary engineering reference. A matching local read-only snapshot (for example, `/home/sk/github-repos/mastra--mastra-core-1.87.0/` on the owner workstation) is optional. Verify `packages/core/package.json` and `packages/cli/package.json` in either source. Read relevant `AGENTS.md`, `docs/src/content/en/docs/`, package types/source, `examples/`, and `templates/`. For regressions read `.agents/skills/real-world-testing/SKILL.md` and `packages/core/src/loop/test-utils/aimock/scenarios/`. Adapt only useful patterns into the existing MDE worktree; do not build or modify the whole reference monorepo. Core 1.87.0 is the selected target, CLI 1.41.0 is the matching source snapshot; verify installed versions, native bridge and lockfile. Core 1.82.0 is comparison/rollback only. Studio is optional, local/restricted developer tooling; no managed token in a browser. Do not import additional runtimes or activate unrelated storage.

## Boundaries

- Reuse [agent-mastra](../../../agent-mastra/src/mastra/index.ts), the managed Mastra HTTP server. OpenBot owns native AG-UI translation. [examples/mastra-bot](../../../examples/mastra-bot/src/index.ts) is a separate protocol example, not the managed runtime. [examples/mde](../../../examples/mde/README.md) is the native tenant, not a second Mastra app.
- Derive resolved versions separately from each owning lockfile; compare installed packages and deployed revision when relevant. Follow [version and migration guidance](references/versions-and-migrations.md) and SAN-1803 for reviewed runtime upgrades. Never assume a target version is installed. Use reviewed Renovate PRs for managed updates; no unreviewed or agent-initiated automatic package upgrades or scaffolding.
- One Ask MDE and ten native customer skills; developer skills are not customer instructions. Do not copy legacy Next.js/Vercel bridge, add a second CopilotKit route, gateway, history store, scheduler or runtime skill registry.
- Native Google/Better Auth and verified server actor/membership govern business access. Preserve fresh Supabase as canonical business truth, native PostgreSQL separately, OpenBot Intelligence history and optional private Mastra checkpoints. Service token/model arguments alone are not customer authority.
- Search canonical inventory first, preserve returned IDs, typed results, provenance and structured fallback; never invent availability or actions. Verify actual tool bindings; viewing/bookings instructions alone do not execute transactions.
- Use atomic canonical transactions, actor-scoped idempotency and persisted receipts. Handle stop, retry, cancellation, stream order and resume; prove unauthorized denial and two-user isolation. No commercial development gates; retain technical auth, privacy, consent and integrity.
- Keep OpenBot gateway and Railway. Do not activate Mastra Platform/Factory, execute imported scripts, transmit external feedback or private data without explicit authorization.

## Read only relevant references

| Work | Start here |
| --- | --- |
| Native vs standalone vs MDE tenant | [Integration](references/integration.md) |
| Installed APIs, upgrade | [Embedded docs](references/embedded-docs.md), [Versions](references/versions-and-migrations.md) |
| Agents, search, UI outputs | [Agents](references/agents.md), [Tools](references/tools.md), [Structured output](references/structured-output.md) |
| Workflow writes, recovery | [Workflows](references/workflows.md), [Idempotency](references/idempotency.md), [Durability](references/durable-execution.md) |
| Actor, permissions, state | [Request context](references/request-context.md), [Authentication](references/authentication.md), [Memory](references/memory.md) |
| Provider/transport | [Provider routing](references/provider-routing.md), [Gemini](references/gemini.md), [Streaming](references/streaming.md) |
| Runtime skills, extensions | [Skill boundaries](references/skills-and-sandboxes.md), [Tool selection](references/runtime-tool-selection.md) |
| Errors, traces, quality, release | [Common errors](references/common-errors.md), [Observability](references/observability.md), [Testing gates](references/testing-gates.md) |

Use [Supabase](../supabase/SKILL.md) for business SQL/RLS, [CopilotKit](../copilotkit/SKILL.md) for rendering, [Railway](../railway/SKILL.md) for deployment and [task verifier](../task-verifier/SKILL.md) for independent high-risk proof. Use installed docs/source, Mastra docs MCP or Context7, and [official docs](https://mastra.ai/llms.txt) as appropriate. Do not run diagnostics against an implicit hosted target.

**Output:** actual version/owner → minimal change → verified tool/run/receipt evidence → remaining gap.
