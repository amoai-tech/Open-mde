---
name: mastra
description: "Use when implementing or debugging the OpenBot-native Mastra harness, agent tools, workflows, model routing, memory, streaming or agent-specific integration failures."
---

# Mastra — one native agent backend

Read [native agent framework integration](../../../docs/agent-frameworks.md), [harness entry](../../../agent-mastra/src/mastra/index.ts), [manifest](../../../agent-mastra/package.json), lockfile and exact Linear scope.

- SAN-1720 and SAN-1741 target a clean Mastra 1.86 runtime with compatible pins; this is a target, not installed-version proof. Inspect installed exports/types and lockfile before changing anything; current harness manifest may use wildcards.
- OpenBot is the native AG-UI owner. Preserve its Mastra transport; do not add a parallel `registerCopilotKit` route or require the legacy Vercel API.
- Adapt proven MDE business logic and typed contracts, not old Next.js UI or a duplicate search/booking engine. Search canonical inventory first, external discovery only with truthful provenance.
- Resolve verified actor on the server, scope tools and memory to actual user/thread/business, and enforce authorization at the canonical data/action owner. Model messages are not trusted identity.
- Validate tool inputs/outputs. Use persisted receipts for writes; handle retry, partial errors, cancellation, streaming order and resume without duplicate actions.
- Use [Mastra docs](https://mastra.ai/docs), installed source and the AG-UI receiver contract. Verify role/tool guidance on each continuation and an actual read-only round trip before writes.
- Tests: real tool return IDs, unauthorized rejection, two-user isolation, memory refresh/restart, provider errors, idempotent actions; no mock response as real success.

See [integration and proof](references/integration.md). Use [supabase](../supabase/SKILL.md) for data boundaries; [copilotkit](../copilotkit/SKILL.md) for browser transport/rendering.

**Output:** pinned contract → implementation → actual tool/run evidence → remaining gap.
