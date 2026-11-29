# MDE architecture

See [current transition and target diagrams](../README.md#current-transition-architecture) and [migration roadmap](../README.md#new-supabase-migration-roadmap). Preserve [upstream architecture](architecture.md).

| Domain | Current / transition | Target |
| --- | --- | --- |
| Identity | Existing Supabase; shared login unproven | One canonical identity with verified server actor mapping |
| Operations | Native OpenBot PostgreSQL | New Supabase hosting only if SAN-1758 proves compatibility; separate PostgreSQL fallback |
| Conversations | Native OpenBot and Intelligence | Native conversation and supported memory; no competing chat store |
| Workflows | Managed Mastra integration pending | Private workflow state only as needed |
| Business data | Existing MDE Supabase authoritative | Selective dependency-complete new Supabase after authorized cutover |

Verify pinned managed transport, actor claims, roles, RLS, tool contracts, connection modes and migration owners before implementation. Keep legacy and Fintech services intact. No business approval gates during development; preserve technical security. See [SAN-1757](https://linear.app/amo100/issue/SAN-1757).
