# MDE data documentation

Start with the authoritative [business database workflow](../../../supabase/README.md) and [AGENTS.md](../../../AGENTS.md).

| Guide | Purpose |
| --- | --- |
| [SAN-1759 Rentals inventory](san-1759-rentals-inventory.md) | Source schema, dependency decisions, import reconciliation and legacy reference |
| [Machine-readable catalog](./san-1759-rentals-catalog.json) | Original read-only table metadata |
| [Evidence snapshots](./san-1759/) | Original migration coverage, keys, policies, grants, routines and aggregate evidence |
| [Desired business schema](../../../supabase/schemas/) | Declarative source of truth |
| [Business database probes](../../../supabase/probes/) | Existing isolated verification and drift checks |
| [Migration forensic review and repair plan](migrations/README.md) | Current 14-version ledger, grouped per-migration diagrams, identity correction, Railway/Mastra connections and existing CI release steps |
| [Supabase implementation plan](supabase-implementation-plan.md) | December 4 live new/legacy audit, Core/MVP/Advanced execution, task ownership, nine diagrams and acceptance tests |
| [Database architecture and diagrams](database-architecture.md) | Native PostgreSQL and independent MDE business Supabase; dated architecture evidence |
| [Legacy Supabase audit and migration design](supabase-migration.md) | Historical catalog, migration candidates, risks and dependencies |

For feature-specific data requirements, use the [feature index](../plan/README.md), [Rentals schema phase](../plan/rental/02-supabase-schema-and-storage.md) and [Events schema phase](../plan/events/02-supabase-schema-and-storage.md). The feature guides describe proposed changes; the schema source and reviewed migration workflow remain authoritative.

The original JSON evidence is stored alongside these guides. Automated tests use the canonical paths. The previous folder contains only Markdown compatibility pointers; historical evidence versions remain accessible in Git history. The evidence itself is unchanged.

**Boundaries:** use the separate fresh business Supabase, native identity mapping and actor-scoped RLS/RPC; native OpenBot PostgreSQL and the legacy business database are independent. Follow the declarative workflow (CLI 3.2.0, pg-delta, isolated staging, strict coverage, reviewed generated SQL and drift check). Do not run a hosted migration from documentation.

[Back to MDE index](../README.md)
