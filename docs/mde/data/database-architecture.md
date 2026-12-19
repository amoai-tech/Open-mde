# MDE Open — PostgreSQL and Supabase data architecture

**Original architecture snapshot:** 2026-11-29. **Documentation updated:** 2026-12-02; **code, Railway and Supabase guidance re-checked:** 2026-12-18 ([verified audit](../platform/data-and-agent-audit.md)). **Scope:** documentation and proposed design, not an applied migration. [SAN-1757 epic](https://linear.app/amo100/issue/SAN-1757) · [SAN-1758 native storage](https://linear.app/amo100/issue/SAN-1758) · [SAN-1759 inventory](https://linear.app/amo100/issue/SAN-1759).

**Migration companion:** [Legacy Supabase audit and improved migration design](supabase-migration.md) — reported historical catalog observations, 144 listed public table candidates, dependency risks and supporting diagrams. The companion contains the sole Rentals ERD, aligned to merged PR #17. Historical observations are not current deployment claims.

## 1. Native OpenBot PostgreSQL setup — historical snapshot and current pin

Source snapshot: [main at 63fe505](https://github.com/amoai-tech/Open-mde/tree/63fe50536c93fcf272b8bd2f378e71fd570a2968). That snapshot pinned OpenBot v1.2.2 by image digest. Main now pins **v1.2.22**: `backend-images.env` supplies the tag, and `examples/mde/Dockerfile` supplies the version plus the immutable image digest. The table and native FK diagram below describe the earlier verified snapshot, not a new physical-schema inspection of v1.2.22. SAN-1716/SAN-1758 own current-image runtime, migration and rollback certification.

| Component | Source-backed finding |
| --- | --- |
| Server | Published Hono binary; owns native product data and migrations |
| Local database | PostgreSQL 17 via `pgvector/pgvector:pg17`, port 5432 |
| Local persistence | `postgres-data:/var/lib/postgresql/data`; loopback port binding |
| Connection | `DATABASE_URL`; Compose server uses the internal postgres hostname |
| Native data | Organizations, roles, channels, bots, policies, grants, audit, credentials, components, routines and work queue |
| Threads | CopilotKit Intelligence owns durable thread events and replay |
| Memory | Team edition uses Intelligence when entitled; native rows retain provenance/review and provide fallback; personal edition has no memory feature |
| Realtime | PostgreSQL LISTEN/NOTIFY; notifications prompt rereads, not authoritative data |
| Scheduled work | Server startup applies migrations and server schedules work in current Compose; legacy worker/migrate entries retained for compatibility |
| Security | Database on data network; server bridges data and default networks; computer has no database credentials; stored credentials protected by KEY_ENCRYPTION_KEY |
| MDE QA | examples/mde/.env.example uses embedded PostgreSQL and single-user mode; not public deployment configuration |

```mermaid
flowchart LR
    U[React Vite app] --> H[Hono API server]
    subgraph DATA[Private data network]
      P[(Native PostgreSQL)]
    end
    H -->|DATABASE_URL| P
    H -->|AG-UI| B[Managed Bot harness]
    H --> I[CopilotKit Intelligence]
    I -->|Realtime replay| U
    H -->|Authorized actions| C[Isolated computer]
    P -->|LISTEN NOTIFY| H
    P --> V[(Persistent volume)]
```

The computer and harness must not receive database credentials. The diagram is a service-level view, not an assertion about physical table names or foreign keys.

**Observed on Railway `mde-openbot-dev` / `development` (18 Dec, read-only inventory).** Services: `mde-openbot` (1 replica), `mde-mastra` (2 replicas, regions `iad` and `us-west2`), `mde-profile`, `mde-ingress`. There is **no separate Postgres service**: `mde-openbot` mounts a 500 MB volume at `/var/lib/postgresql`, which fits the embedded database in `examples/mde/.env.example`. No storage bucket exists, so native Artifacts are not enabled. An unmounted `openbot-fintech-data` volume is present and must be preserved. Embedded Postgres is acceptable for isolated development; SAN-1758 owns the decision to move to an isolated Postgres service and to prove one backup restore. Which image digest each service runs was not read.

**Connection budget.** Since OpenBot v1.2.23 each server budgets 11 connections: 5 request, 2 cross-organization, 2 of its own and up to 2 for one-at-a-time work (`lockMax`, `OPENBOT_DATABASE_LOCK_POOL_MAX`). A v1.2.22 server budgets 16 (10 + 4 + 2, no lock pool). A rolling upgrade between two v1.2.23-or-later releases needs `servers × (2 × 11 − 1)`: 21 for one server, 42 for two. The **first** step, from v1.2.22, is larger: old servers still hold 16 each beside the new ones, so 27 for one server and 54 for two. Mastra opens 4 business connections per replica, and 4 more per replica for workflow storage when it is enabled. Check `max_connections` on the native database before each upgrade. The business pool must use the project's direct host (IPv6 or add-on) or the **session** pooler on port 5432 (`examples/mde/rentals/db.ts`). Workflow storage applies the same host and port check only when `MDE_MASTRA_STORAGE_TARGET=supabase`; the default `dedicated` target uses its own database. The transaction pooler on 6543 is refused in code because it does not support prepared statements.

## 2. New Supabase project: observed state

Read-only catalog query on 2026-11-29 against [mdeai open](https://supabase.com/dashboard/project/gczueoawsjyockieqqqg): PostgreSQL 17.12, zero public tables. Installed extensions: pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp. The vector extension was not installed. Read-only recheck on 2026-12-01 returned PostgreSQL 17.12, zero public tables and one migration receipt (security baseline). No DDL was executed. Zero public tables does not mean managed Auth/Storage schemas are absent.

Reproduce with a read-only connection to the **new business project only**:

```sql
select current_setting('server_version') as version,
       (select count(*) from pg_tables where schemaname = 'public') as public_tables,
       (select json_agg(extname order by extname) from pg_extension) as extensions;
```

## 3. Target architecture — approved direction, runtime integration pending

Keep the existing OpenBot Drizzle ORM and automatic startup migrations unchanged. **Do not introduce Drizzle ORM or Drizzle Kit into the MDE business backend.** Use restricted PostgreSQL connections and typed SQL/RPCs for business data; use Supabase SDK for supported scoped services such as Storage. Use declarative schema management and CLI-generated migrations established by merged PR #17. One migration owner per database.

The historical v1.2.2 image inspection found 184 SQL migration files and 177 tables in the final Drizzle snapshot. Migration 0000 creates vector, 0010 drops it and 0146 creates pg_trgm. Never run these migrations against either MDE business database. OpenBot's official deployment guide supports embedded or external PostgreSQL; isolated Railway PostgreSQL is the MDE-specific recommendation.

```mermaid
flowchart TD
    U[Customer or business user] --> A[Native OpenBot workspace]
    A --> H[Hono server and verified session]
    H --> N[Existing native Drizzle]
    N --> P[(Isolated Railway PostgreSQL)]
    H --> I[CopilotKit Intelligence]
    H --> M[Managed Mastra]
    M --> W[(Private workflow storage)]
    H --> S[Shared authenticated MDE business service]
    M -->|Verified server actor context| S
    S --> R[Restricted SQL roles and typed RPCs]
    R --> D[(Fresh Supabase business PostgreSQL)]
    D -.-> V[Later pgvector and hybrid search]
    D --> B[Business tables and RLS]
    S -.-> O[Scoped Storage integration pending]
    C[Reviewed declarative CLI migrations] --> D
    L[(Legacy MDE database)] -.->|Selective authorized import| D
```

| Owner | Technology | Responsibility |
| --- | --- | --- |
| Native OpenBot | Bundled Drizzle + Railway PostgreSQL | All native platform tables; automatic startup migrations |
| Intelligence | Dedicated project | Conversation events, replay and entitled memory |
| Mastra | Private workflow storage | Required execution state and checkpoints |
| MDE business service | Restricted SQL roles + typed RPCs | Business queries, transactions, RLS and Storage |
| Business schema | Supabase CLI | Declarative desired state and one versioned migration ledger; no second ORM runner |
| Legacy MDE | Independent old database | Read-only inventory and authorized selective import |

PR #7 has merged: [AGENTS.md](../../../AGENTS.md) selects native OpenBot Google/Better Auth and a verified issuer/subject mapped to one stable business profile UUID. PR #13 merged the candidate restricted profile adapter; its live entry point and two-real-user proof remain SAN-1760 work. A native session is not automatically a Supabase JWT. Never pass a model-supplied actor ID as trusted identity. Validate native identity on the server, bind actor context transaction-locally only through a restricted authorized role, and enforce ownership and membership in SQL. A shared Mastra service token authenticates the service, not the customer.

Supabase secret/service-role keys bypass RLS; never use them for direct business table reads/writes or a generic privileged proxy. Any exceptional privileged operation must be a narrowly granted, reviewed RPC with server-verified actor binding and explicit ownership/membership checks, not a user-supplied identity parameter. Prefer invoker SQL and restricted roles without BYPASSRLS. The reviewed migration pair from merged PR #17 is active in hosted Supabase as of December 2, 2026; hosted actor binding, permission behavior and workflow proof remain separate work. Schema activation is not a proven authorization interface. No commercial approval gates during development.

**Integration status:** the existing native Mastra harness and OpenBot CopilotKit/AG-UI transport are the reuse points, not a new runtime. The current tenant rentals skill exposes external research tools, while viewing has no registered tools. SAN-1762 must bind canonical structured search and a transactional viewing tool to verified actor context. SAN-1742 owns supported native result rendering (cards, maps, typed actions); render only returned listing facts and persisted receipts. External results do not establish MDE inventory or availability. Private workflow checkpoints are separate from native conversation history.

**Search status.** The only search function, `mde_private.search_rentals`, filters by neighbourhood, minimum bedrooms and furnished (each optional, and by currency and maximum price when a maximum is given), and orders by requested-currency match, currency, price and ID. There is no text, location or vector ranking, and the `vector` extension is not declared (`supabase/schemas/_cluster/extensions/` holds only `pgcrypto` and `uuid-ossp`). pgvector is proposed under SAN-1814. The design rule is to filter first, then reorder: a missing or stale embedding must never remove a listing. The query shape, the Supabase HNSW filtering caveat and the Laureles example are in the [audit, section 6](../platform/data-and-agent-audit.md#6-search-and-pgvector-filter-first-rank-second).

### Selected native relationships

The following FK edges are taken from the packaged final Drizzle snapshot; cardinalities are simplified, and the full native schema is owned by OpenBot, not hand-created in Supabase.

```mermaid
flowchart LR
    accounts --> users
    sessions --> users
    user_roles --> users
    members --> organizations
    members --> users
    agent_profiles --> agents
    agent_profiles --> users
    skills --> users
    skill_tools --> skills
    channel_agents --> channels
    channel_agents --> agents
    channel_memberships --> channels
    channel_memberships --> users
    intelligence_channel_mappings --> channels
    routine_runs --> routines
```

Official references: [OpenBot v1.2.7 deployment](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/deployment.md), [historical OpenBot v1.2.2 deployment](https://github.com/CopilotKit/OpenBot/blob/v1.2.2/docs/deployment.md), [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase Drizzle integration (supported but not required)](https://supabase.com/docs/guides/database/drizzle).

## 4. Rentals business schema — one reference

Use the [sole Rentals ERD in the migration companion](supabase-migration.md#identity-rental-crm-and-partners). It reflects the 12-table design in merged PR #17. [PR #23](https://github.com/amoai-tech/Open-mde/pull/23) promoted the reviewed migration pair into the active ledger; read-only hosted verification on December 2, 2026 confirmed both migration receipts (20261202041647 and 20261202041853). This establishes schema activation, not end-to-end deployment or certification of the full Rentals package. Hosted identity mapping, scoped permission behavior and transactional workflow proof remain SAN-1760/SAN-1762 work. See the [activation guide](../../../supabase/activation.md). It supersedes the older conceptual RENTAL_LISTING/ACTOR_IDENTITY model. PR #13 maps issuer and subject directly on profiles; no duplicate identity table. The SQL declarations and reviewed migrations in [PR #17](https://github.com/amoai-tech/Open-mde/pull/17) take precedence over diagrams.

## 5. Rental viewing data flow — required SAN-1762 contract, not implemented

```mermaid
flowchart TD
    A[Customer chooses listing and confirms request] --> B[Verify native actor and authorize listing action]
    B --> C{Authorized?}
    C -->|No| X[Safe error without writes]
    C -->|Yes| D[Begin transaction and claim unique actor operation key]
    D --> E{Claim outcome}
    E -->|Existing same payload| F[Read committed receipt]
    E -->|Different payload| R
    E -->|New claim| G[Insert lead for listing owner or broker and one showing]
    G --> H[Finalize receipt with persisted IDs and status]
    H --> J{Commit succeeds?}
    J -->|No| R[Rollback all writes and return error]
    J -->|Yes| I[Return committed receipt]
    F --> I
    I --> K[Render requested status in native chat or workspace]
```

Use the unique key (actor_id, operation, key) in idempotency_keys and compare a canonical request hash. Concurrent requests must serialize at the unique claim; after waiting for the winner, read the committed result in a fresh statement or retry the transaction as appropriate. Do not use check-then-insert. A failed claim or write rolls back the whole transaction; no success before commit. Reusing a key with changed input is a conflict. PR #17 requires a canonical landlord/owner and matching assigned agent on each lead; optional partner affiliation is not a commercial broker certification gate. Agency staff delegation and general or unassigned inquiries need a separate reviewed workflow, not fabricated identities. One showing per viewing lead; status requested is not confirmed availability. The schema tests prove constraints, not the live atomic RPC or concurrent viewing replay.

## 6. Migration execution order

```mermaid
flowchart TD
    A[SAN-1758 Native PostgreSQL] --> C[SAN-1760 Identity and RLS]
    B[SAN-1759 Legacy inventory] --> C
    C --> D[SAN-1761 Clean business baseline]
    C --> L[SAN-1719 Native login]
    A --> W[SAN-1740 Private workflow state]
    H[SAN-1741 Mastra harness] --> W
    W --> I[SAN-1742 Integration contract]
    L --> I
    I --> M[SAN-1720 Managed Mastra]
    D --> E[SAN-1762 Shared business workflows]
    M --> E
    D --> F[SAN-1765 Embeddings]
    E --> G[SAN-1721 Rentals proof]
    G --> J[Remaining domain features and hosted QA]
    F --> K[SAN-1734 Hosted verification]
    J --> K
    K --> Z[SAN-1763 Authorized cutover]
```

Simplified dependency flow; consult actual Linear edges for UI, maps, deployment and QA tasks. Structured search remains available while embeddings build.

## 7. Verification and migration safety

- [ ] Inspect exact pinned migration SQL and actual native catalog in disposable PostgreSQL; generate a physical native ERD only from verified tables and FKs. The published binary is not editable server source in this checkout.
- [ ] Prove native bootstrap/reseed, upgrade compatibility, restart, two replicas, persistent listener reconnect, backup and restore. Do not run native migration experiments on either business Supabase project; database-wide extensions are not isolated by schema.
- [ ] Keep separate migration ledgers; never edit merged native migrations. Use expand/contract, timeouts and backup-first forward recovery per upstream policy.
- [ ] Inventory legacy tables, FKs, functions, RLS, grants, triggers, indexes, storage, cron and Edge Function callers. Do not blindly replay the historical migration ledger.
- [ ] Establish a single trusted identity authority and test cross-user/org denial, role revocation and admin authorization.
- [ ] Enable RLS on exposed business tables and explicit least-privilege grants; protect private tables and privileged functions.
- [ ] Run actual rental search, map and viewing flow; confirm atomic persistence, idempotency, rollback and structured fallback.
- [ ] Verify embeddings by model/dimension/hash and keep canonical structured filters accurate.
- [ ] Record runtime evidence before marking tasks done; public cutover needs explicit owner authorization.

## 8. Source and reference index

- [Architecture](../../architecture.md), [configuration](../../configuration.md), [API and migration rules](../../api-and-migrations.md), [Compose](../../../docker-compose.yml), [pinned images](../../../backend-images.env).
- [MDE tenant](../../../examples/mde/README.md), [Dockerfile](../../../examples/mde/Dockerfile), [QA environment template](../../../examples/mde/.env.example).
- [Mermaid ER syntax](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [flowchart syntax](https://mermaid.js.org/syntax/flowchart.html).
- [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [hybrid search](https://supabase.com/docs/guides/ai/hybrid-search).

**Documentation verification (2026-12-01):** All 12 Mermaid fences across these two documents rendered locally with Mermaid CLI 12.2.0 and Chrome; the legacy inventory contains exactly 144 distinct candidates with matching category totals. Historical catalog observations are reported in the companion; the original full catalog query output is not retained here. Native physical schema, hosted Railway runtime and actual identity/agent integration were not tested by this documentation change. No migrations, credentials or deployment settings changed.

- [Supabase declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas), [Postgres roles](https://supabase.com/docs/guides/database/postgres/roles), [Mastra tools](https://mastra.ai/docs/agents/tools), [CopilotKit AG-UI](https://docs.copilotkit.ai/mastra/ag-ui).
