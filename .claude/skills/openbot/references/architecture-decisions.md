# Architecture decisions

Use current code and verified Linear decisions, not stale legacy instructions. Inspect the pinned tenant, API and native harness before adding dependencies.

| Boundary | Canonical owner | Proof |
| --- | --- | --- |
| Workspace, chats, Bots, routines | OpenBot | Reload/restart retains same conversation and tenant |
| Accounts, roles and business records | MDE Supabase | Authorized read/write and direct cross-user denial |
| Business tools and agent execution | Native Mastra | Typed actual result and persisted receipt |
| Conversation rendering | Native CopilotKit/AG-UI | Cards and map show the same returned IDs |
| Deployment and operational storage | Railway/OpenBot | Pinned revision and recoverable volume |

Use precise domain terms from the actual database. A viewing request is not a confirmed viewing, a lead is not a booking, and a provider result is not inventory availability. Record durable decisions only when they change a contract. Preserve compatibility for released clients; migrate callers before removing an old interface.

For nontrivial architecture work, inspect caller contracts, failure and retry states, and whether deleting an abstraction would simplify rather than relocate complexity. Do not invent duplicate engines or switch providers as a shortcut.
