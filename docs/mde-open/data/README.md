# MDE Open — PostgreSQL and Supabase data architecture

**Reviewed:** 2026-11-29. **Scope:** documentation and proposed design, not an applied migration. [SAN-1757 epic](https://linear.app/amo100/issue/SAN-1757) · [SAN-1758 native storage](https://linear.app/amo100/issue/SAN-1758) · [SAN-1759 inventory](https://linear.app/amo100/issue/SAN-1759).

**Migration companion:** [Legacy Supabase audit and improved migration design](supabase-migration.md) — live catalog comparison, all 144 public table candidates, verified dependency risks and seven additional diagrams. The companion's Rentals ERD refines the earlier conceptual model below.

## 1. Current native OpenBot PostgreSQL setup

Source snapshot: [main at 63fe505](https://github.com/amoai-tech/Open-mde/tree/63fe50536c93fcf272b8bd2f378e71fd570a2968). The MDE Dockerfile pins OpenBot v1.2.2 by image digest. Main documentation and Compose describe the following architecture; verify the actual pinned binary before treating it as a runtime contract.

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

## 2. New Supabase project: observed state

Read-only catalog query on 2026-11-29 against [mdeai open](https://supabase.com/dashboard/project/gczueoawsjyockieqqqg): PostgreSQL 17.12, zero public tables. Installed extensions: pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp. The vector extension was not installed. No DDL was executed. Zero public tables does not mean managed Auth/Storage schemas are absent.

Reproduce with a read-only connection to the **new business project only**:

```sql
select current_setting('server_version') as version,
       (select count(*) from pg_tables where schemaname = 'public') as public_tables,
       (select json_agg(extname order by extname) from pg_extension) as extensions;
```

## 3. Target architecture — recommended, not deployed

Keep the existing OpenBot Drizzle ORM and automatic startup migrations unchanged. **Do not introduce Drizzle ORM or Drizzle Kit into the MDE business backend.** Use Supabase JS, proven SQL/RPCs and Supabase CLI versioned business migrations instead. One migration owner per database.

The pinned v1.2.2 image inspection found 184 SQL migration files and 177 tables in the final Drizzle snapshot. Migration 0000 creates vector, 0010 drops it and 0146 creates pg_trgm. Never run these migrations against either MDE business database. OpenBot's official deployment guide supports embedded or external PostgreSQL; isolated Railway PostgreSQL is the MDE-specific recommendation.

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
    M --> S
    S --> R[Supabase SDK and SQL RPCs]
    R --> D[(Fresh Supabase business PostgreSQL)]
    D --> V[pgvector and hybrid search]
    D --> B[Business tables and RLS]
    S --> O[Supabase Storage]
    C[Supabase CLI versioned migrations] --> D
    L[(Legacy MDE database)] -.->|Selective authorized import| D
```

| Owner | Technology | Responsibility |
| --- | --- | --- |
| Native OpenBot | Bundled Drizzle + Railway PostgreSQL | All native platform tables; automatic startup migrations |
| Intelligence | Dedicated project | Conversation events, replay and entitled memory |
| Mastra | Private workflow storage | Required execution state and checkpoints |
| MDE business service | Supabase SDK + typed SQL RPCs | Business queries, transactions, RLS and Storage |
| Business schema | Supabase CLI | One versioned SQL migration ledger; no second ORM runner |
| Legacy MDE | Independent old database | Read-only inventory and authorized selective import |

Single trusted identity authority is resolved under SAN-1760. A native session is not automatically a Supabase JWT: prove supported delegation or narrowly authorized server operations. Keep browser publishable keys separate from server credentials. No shared business approval gates during development.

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

Official references: [OpenBot v1.2.2 deployment](https://github.com/CopilotKit/OpenBot/blob/v1.2.2/docs/deployment.md), [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [Supabase Drizzle integration (supported but not required)](https://supabase.com/docs/guides/database/drizzle).

## 4. Proposed business ER diagram — Rentals first

This is a logical design for SAN-1759/1760/1761, not a verified physical schema. Entity names, columns, cardinalities and constraints must be reconciled with the legacy dependency inventory and the eventual new migrations. No cross-database FK to OpenBot; map trusted issuer and subject to the business profile in the service. Broker assignment and viewing transaction rules require verification.

```mermaid
erDiagram
    PROFILE ||--o{ ACTOR_IDENTITY : maps
    PROFILE ||--o{ ROLE_ASSIGNMENT : holds
    PROFILE ||--o{ RENTAL_LISTING : manages
    RENTAL_LISTING ||--o{ LISTING_PHOTO : includes
    RENTAL_LISTING ||--o{ RENTAL_LEAD : receives
    PROFILE ||--o{ RENTAL_LEAD : requests
    PROFILE o|--o{ RENTAL_LEAD : assigned_broker
    RENTAL_LEAD ||--o{ SHOWING : schedules
    RENTAL_LISTING ||--o{ LISTING_EMBEDDING : indexes
    PROFILE {
        uuid id PK
    }
    ACTOR_IDENTITY {
        uuid id PK
        uuid profile_id FK
        string issuer
        string subject
    }
    ROLE_ASSIGNMENT {
        uuid id PK
        uuid profile_id FK
        string role
    }
    RENTAL_LISTING {
        uuid id PK
        uuid manager_id FK
        numeric monthly_price
        string provenance
    }
    LISTING_PHOTO {
        uuid id PK
        uuid listing_id FK
        string object_path
    }
    RENTAL_LEAD {
        uuid id PK
        uuid listing_id FK
        uuid customer_id FK
        uuid broker_id FK
    }
    SHOWING {
        uuid id PK
        uuid lead_id FK
        string status
    }
    LISTING_EMBEDDING {
        uuid id PK
        uuid listing_id FK
        string model_version
        string content_hash
        vector embedding
    }
```

A lead may have multiple showing records over its lifecycle; a retried identical viewing request must not create duplicates. Proposed uniqueness: issuer+subject for actor mapping, actor+operation+idempotency key for receipts, and appropriate listing/model/version uniqueness for embeddings. Exact FK nullability, RLS predicates, vector dimensions and broker rules belong to the implementation migrations. Historical SAN-1759 reports 768-dimensional vectors; verify model and dimensions before selecting the new baseline.

Events, venues, orders, tickets, payment records, restaurant requests and trips are later domain-owned extensions, not prerequisites for first Rentals proof. Do not introduce business approval gates during development; maintain server authorization and real transactions.

## 5. Rental viewing data flow

```mermaid
flowchart TD
    A[User requests viewing] --> B[Verify trusted actor and listing]
    B --> C{Authorized request?}
    C -->|No| X[Return safe error]
    C -->|Yes| D[Shared atomic RPC or transaction]
    D --> E{Existing idempotency receipt?}
    E -->|Yes| F[Return existing receipt]
    E -->|No| G[Persist lead and showing with broker]
    G --> H{Commit succeeds?}
    H -->|Yes| F
    H -->|No| R[Rollback and return error]
    F --> I[Show persisted status in chat or workspace]
```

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
- [Mermaid ER syntax](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [flowchart syntax](https://mermaid.ai/open-source/syntax/flowchart.html).
- [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [hybrid search](https://supabase.com/docs/guides/ai/hybrid-search).

**Evidence limit:** Source and read-only Supabase catalog inspected. Native physical schema, hosted Railway runtime and actual identity/agent integration were not tested by this documentation change. No migrations, credentials or deployment settings changed.
