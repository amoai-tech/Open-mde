# MDE data documentation

Start with the authoritative [business database workflow](../../../supabase/README.md) and [AGENTS.md](../../../AGENTS.md).

| Guide | Purpose |
| --- | --- |
| [SAN-1759 Rentals inventory](san-1759-rentals-inventory.md) | Source schema, dependency decisions, import reconciliation and legacy reference |
| [Machine-readable catalog](../../mde-open/data/san-1759-rentals-catalog.json) | Original read-only table metadata |
| [Evidence snapshots](../../mde-open/data/san-1759/) | Original migration coverage, keys, policies, grants, routines and aggregate evidence |
| [Desired business schema](../../../supabase/schemas/) | Declarative source of truth |
| [Business database probes](../../../supabase/probes/) | Existing isolated verification and drift checks |
| [Database architecture diagrams — PR #11](https://github.com/amoai-tech/Open-mde/pull/11) | Separate architecture documentation; review its merge status before relying on it |

The JSON evidence stays in `docs/mde-open/data/` because existing tests import it directly. Do not copy or relocate it merely to tidy navigation. Before PR #11 merges, its owner should move the canonical diagrams to `docs/mde/data/`, integrate its proposed README into this index without overwriting the existing entries, and update relative links. Preserve compatibility pointers at any published old Markdown paths. The old directory is not a destination for new human-readable guides.

**Boundaries:** use the separate fresh business Supabase, native identity mapping and actor-scoped RLS/RPC; native OpenBot PostgreSQL and the legacy business database are independent. Follow the declarative workflow (CLI 3.2.0, pg-delta, isolated staging, strict coverage, reviewed generated SQL and drift check). Do not run a hosted migration from documentation.

[Back to MDE index](../README.md)
