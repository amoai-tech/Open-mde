---
name: openbot
description: "Use when designing MDE architecture, configuring OpenBot tenants, evaluating a new subsystem, or planning a pinned upstream upgrade. Not for scoped implementation, UI copy, or routine CI fixes."
---

# OpenBot — native platform first

## Source and boundaries

Read [tenant notes](../../../examples/mde/README.md), [architecture](../../../docs/architecture.md), [configuration](../../../docs/configuration.md), and [AGENTS](../../../AGENTS.md). Inspect the current checkout and exact Linear decision. The released backend image is not editable server source here; verify the actual extension point before proposing a patch.

- OpenBot owns the workspace, conversation history, bots, skills, apps, channels, memory and routines.
- Configure `examples/mde/` before modifying shared code. Preserve original examples, pinned images and upstream compatibility.
- Seed one Ask MDE bot with the existing ten customer skills. Coding skills in this directory are never customer tools.
- Supabase owns canonical MDE identity, business data and authorization. Operational storage and new agent storage stay separate.
- Native Mastra executes proven business functions. The old MDE Next.js/Vercel runtime is reference material, not a dependency.
- Use the native CopilotKit/AG-UI and renderer. Never install a second chatbot/runtime to solve a local gap.

## Workflow

1. State the requested user outcome and canonical owner. Inspect existing contracts, modules and callers.
2. Compare configure/reuse, minimal adapter, and custom implementation. Choose the smallest compatible option.
3. Define trusted identity, data ownership, failure and retry behavior at boundaries; use domain vocabulary from current schema and contracts.
4. Record a material architectural decision only if needed. Keep the existing public API/version contract.
5. For upgrades, read [upstream upgrades](../../../docs/upstream-upgrades.md) and [migration rules](../../../docs/api-and-migrations.md). Pin source/image, test separate-volume upgrade and restoration, preserve Fintech.
6. Hand a bounded implementation plan to the requested execution owner. Evidence, not an architecture diagram alone, proves compatibility.

See [architecture and domain decisions](references/architecture-decisions.md) for boundary checks and examples.

**Output:** owner → reuse decision → exact affected contracts → risks → proof required.
