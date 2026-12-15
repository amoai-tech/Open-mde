# MDE database architecture — OpenBot, PostgreSQL, Railway and Supabase

Read this reference when a task crosses runtime, database, identity or migration boundaries. Start with [OpenBot architecture](../../../../docs/architecture.md) and the [MDE data index](../../../../docs/mde/data/README.md). The existing [database architecture](../../../../docs/mde/data/database-architecture.md) contains historical evidence and native relationships; this reference is a practical connection/ownership guide, not a second schema plan. [AGENTS](../../../../AGENTS.md), [business DB workflow](../../../../supabase/README.md), [SAN-1757](https://linear.app/amo100/issue/SAN-1757) and [SAN-1760](https://linear.app/amo100/issue/SAN-1760) govern this architecture.

## 1. Understand the system and its data owners

OpenBot's native architecture uses React/Vite, Hono, PostgreSQL, CopilotKit Intelligence and AG-UI Bot endpoints. The native server resolves the signed-in actor, governs its server/browser tools, writes audit and sends turns to the configured Bot. Intelligence persists thread events and streams/replays them to clients. Native PostgreSQL owns product state, policy, credentials, audit and work queue. The native server applies its own migrations on startup. Keep database credentials out of browser computers. A shared computer is not a customer isolation boundary; prove per-user computer, artifact, file and tool isolation before exposing those capabilities to unrelated customers. The MDE-specific adapters below are **project decisions**, not an upstream Supabase integration template.

```mermaid
flowchart TD
    U["Customer browser"] --> O["OpenBot React app and Hono"]
    subgraph R["Railway MDE services"]
        O <--> N[("Native operational PostgreSQL")]
        O <-->|"Native AG-UI"| M["Existing Mastra"]
        O -.->|"Same-origin profile route"| P["Private MDE Profile"]
    end
    O <--> I["CopilotKit Intelligence"]
    I -->|"Realtime and replay"| U
    subgraph S["Approved business Supabase project"]
        D[("Business PostgreSQL")]
        W[("Optional shared mastra_private")]
        F["Private listing Storage"]
    end
    P -.->|"Restricted provisioning"| D
    M -.->|"Restricted typed business tools"| D
    M -.->|"Opt-in shared target"| W
    M -.->|"Default dedicated target, when enabled"| K[("Private mde_mastra database")]
    D --- F
    L[("Legacy MDE Supabase")] -.->|"Reviewed selective import only"| D
```

Solid native paths represent established design; dotted integration paths require task-specific runtime proof. Storage is linked logically by object references, not a cross-service foreign key. Mastra storage defaults to disabled. The dedicated private database is the default target when enabled; the shared business Supabase profile is an explicitly authorized opt-in alternative, not a second simultaneous store or a default deployment. Neither dotted path certifies active workflow persistence.

| Authority | Data / purpose | Migration owner |
| --- | --- | --- |
| Native OpenBot Google/Better Auth | Verified session, identity and organization scope | Native runtime |
| Native PostgreSQL on Railway | Accounts, workspace configuration, roles, policy, audit, native operational state | Native OpenBot Drizzle/startup |
| CopilotKit Intelligence | Durable native conversation events, replay and entitled memory | Native/Intelligence service |
| MDE business Supabase | Profiles, business roles, apartments, events, customer transactions and canonical receipts | One protected business SQL writer |
| Private Mastra checkpoints | Only required workflow state; never canonical booking or chat history | Supported private store, separate owner/runtime grants |
| Legacy MDE | Independently operational; authorized read-only source for selective import | Existing legacy application |

Do not use native DATABASE_URL for business queries, run native Drizzle migrations on Supabase, or expose privileged SQL/MCP to the customer Bot. Official Supabase management MCP is a developer inspection tool, not customer authorization. Do not put credentials in a browser, model context, computer container, logs or docs. Keep existing native conversation recovery; do not recreate it in business tables.

## 2. Identity and database connection through MDE Profile

One native login, one stable business UUID. Native actor issuer + subject is the identity key; do not link by email or assume native claims are Supabase Auth claims. Use current authorized native membership and session verification. A user-supplied UUID, service credential or model input is not user authority.

```mermaid
sequenceDiagram
    actor U as Customer
    participant O as OpenBot
    participant N as Native PostgreSQL
    participant P as Private MDE Profile
    participant S as Business Supabase
    U->>O: Native sign-in
    O->>N: Resolve native account and session
    O->>P: Same-origin profile POST
    P->>O: Verify native people/me and membership
    O-->>P: Verified issuer and subject
    P->>S: Restricted role calls ensure_profile
    S->>S: Write profile provision audit receipt
    S-->>P: Stable profile UUID only
    P-->>O: Authorized result
    Note over O,S: Repeat sign-in maps to same profile
```

Reuse [existing profile adapter](../../../../examples/mde/data/README.md), [runtime contract](../../../../examples/mde/data/runtime.md), [identity.ts](../../../../examples/mde/data/identity.ts), [provision.ts](../../../../examples/mde/data/provision.ts), [profile-http.ts](../../../../examples/mde/data/profile-http.ts), [server.ts](../../../../examples/mde/data/server.ts). The adapter verifies the exact expected owner and callable RPCs before provisioning. Profile service login assumes only its profile capability; `ensure_profile(text,text,text,text)` maps issuer/subject and audits. The public same-origin route is distinct from private readiness. Preserve secure cookie/origin/request validation, bounded transactions and restricted TLS. Verify routing first, enable the existing Vite build-time sync flag only in isolated QA, then enable it for shared users only after both genuine QA accounts pass. Do not make business authorization depend on a browser effect.

Railway profile configuration names: `MDE_PROFILE_DATABASE_URL`, `MDE_PROFILE_CA_PEM`, `MDE_IDENTITY_ISSUER`, `MDE_OPENBOT_ORGANIZATION_ID`, `MDE_OPENBOT_ORIGIN`, `PORT`, `RAILWAY_DOCKERFILE_PATH`; check actual private service and target. Keep credential values in approved secret management. [SAN-1816](https://linear.app/amo100/issue/SAN-1816) owns readiness, routing and two-user profile proof.

## 3. Business data connection through Mastra

Use native AG-UI and the existing managed Ask MDE runtime. The service token authenticates a service, not the customer. Use native signed actor context only after verifying the actual pinned transport, signature, scope, freshness and run binding; resolve the verified subject to the canonical profile through a restricted server-only lookup. A model must never supply trusted actor/role/token fields. The DB actor token is separate from the native signed run assertion. Check exact current verifier contract and key lifecycle.

```mermaid
flowchart TD
    O["Native Ask MDE run"] --> M["Mastra typed tools"]
    M -->|"Inventory request"| B["Business login"]
    B -->|"SET LOCAL ROLE rental reader"| Q["search_rentals / get_rental_details"]
    M -->|"Verified native actor"| A["Dedicated resolver login"]
    A -->|"Restricted resolver capability"| R["resolve_profile_actor(text)"]
    R --> P[("Profiles")]
    R --> T["Trusted server mints scoped DB actor token"]
    T -->|"Explicitly consented viewing or own history"| B
    B -->|"Allowed direct private RPC"| V["request_viewing / list_my_viewings"]
    Q --> D[("Rentals")]
    V --> E[("Leads, showings and receipts")]
    V -.->|"Invalid or expired actor"| X["Deny without writes"]
```

This is the **target permission model**, not a claim every tool is registered or every role is correctly configured today. The resolver declaration [resolve_profile_actor.sql](../../../../supabase/schemas/mde_private/functions/resolve_profile_actor.sql) and isolated resolver owner/login permissions are present on main after [PR #86](https://github.com/amoai-tech/Open-mde/pull/86). This is a lookup, not the same operation as verify_actor_token or business_actor_id. A database declaration does not prove the deployed Mastra caller uses it. Three independent business connections: profile provisioning, actor resolution and business reads/writes. The resolver capability cannot provision or directly query profile tables. The profile runtime must not acquire the resolver permission; the existing readiness allowlist detects it. Separate restricted function owners/policies where necessary, keep schema CREATE and PUBLIC EXECUTE denied, verify actual caller role and every affected allowlist before new grants. No arbitrary SQL tools. The read-only inventory path can be implemented and tested independently of private actions; never remove user authorization to make a transaction work. [PR #78](https://github.com/amoai-tech/Open-mde/pull/78) owns the four rental tools. Its original description explicitly fails closed for private actions without a verified actor; recheck actual head and pinned native transport. Separate authenticated service ingress from per-customer authority, verify actual actor binding on initial runs, tool-result continuations and resumes, and use one existing run-guidance receiver. If trusted transport is absent, continue independent structured search and isolated tests; private actions must fail closed.

Reuse [agent-mastra/src/mastra/index.ts](../../../../agent-mastra/src/mastra/index.ts), [tenant agents](../../../../examples/mde/agents.yaml), [tenant skills](../../../../examples/mde/skills.yaml), [canonical private functions](../../../../supabase/schemas/mde_private/functions/) and [public schema](../../../../supabase/schemas/public/tables/). Verify actual adapter paths before adding code; avoid a second harness, native guidance receiver, schema or transaction implementation. Parameterized bounded SQL, exact IDs, prices and nulls; private image paths are not public URLs. A viewing transaction creates one lead, showing and actor-scoped receipt; same-key retry returns the committed result. No model-generated booking confirmation. See [identity and transactions](identity-and-transactions.md) and [security and RLS](security-rls.md).

Existing configuration families to verify privately: native `MDE_ASK_MDE_AGENT_TYPE`, `PICKED_HARNESS_URL`, `MANAGED_AGENT_TOKEN`; Mastra `MDE_ASK_MDE_ENABLED`, `MDE_BUSINESS_DATABASE_URL`, `MDE_BUSINESS_CA_PEM`, actor verification and resolver settings. Verify exact deployed names and credential roles; do not reuse a provisioner login for resolver or add speculative configuration. [SAN-1817](https://linear.app/amo100/issue/SAN-1817), [SAN-1780](https://linear.app/amo100/issue/SAN-1780) and [SAN-1766](https://linear.app/amo100/issue/SAN-1766) own business integration, verified transport and independent customer proof.

## 4. Private workflow storage is not business data

Reuse [private workflow storage design](../../../../docs/mde/mastra-storage.md) and [adapter](../../../../agent-mastra/src/mastra/private-workflow-storage.ts). Storage defaults to disabled (`MDE_MASTRA_STORAGE_ENABLED` unset/false); keep it disabled until the canonical storage review and actual actor-aware workflow integration are ready. Dedicated `mde_mastra` is the default target; explicitly authorized shared Supabase requires `MDE_MASTRA_STORAGE_TARGET=supabase` and isolated `mastra_private`. Both use separate owner/runtime roles and no unrelated application table grants. The migration operator alone uses `MDE_MASTRA_STORAGE_OWNER_URL` for explicit initialization; never set it on the runtime service. Runtime uses `MDE_MASTRA_STORAGE_URL` and trusted `MDE_MASTRA_STORAGE_CA` when needed. Verify target, role, TLS and activation evidence; do not create a service or change storage target by default.

```mermaid
flowchart LR
    M["Existing Mastra"] -->|"Only durable workflow state"| W[("Private checkpoint schema")]
    M -->|"Authorized business action"| R["Canonical SQL transaction"]
    R --> B[("Business receipt")]
    W --> A["Resume and reauthorize actor"]
    A --> M
    B --> C["Reconcile committed result"]
    C --> M
```

A checkpoint does not prove authorization, successful payment, ticket or viewing. Reauthorize actor, resource, permissions and consent on resume; use stable operation keys. A simple read or atomic RPC needs no durable workflow. Never enable generic resume/checkpoint endpoints merely because tables exist.

## 5. Migration and release boundaries

```mermaid
flowchart TD
    A["Read-only target and ledger preflight"] --> B{"Correct target and history?"}
    B -->|No| X["Reconcile exact historical files"]
    X --> A
    B -->|Yes| C["One outcome in declarative schemas"]
    C --> D["Pinned CLI strict-coverage generation"]
    D --> E["Disposable upgrade and clean rebuild"]
    E --> F["Runtime roles, types, RLS and advisors"]
    F --> G["Reviewed focused PR and required CI"]
    G --> H["Protected development release"]
    H --> I["Read back ledger and grants"]
    I --> J["Verify Railway readiness and real journey"]
```

Before any schema change, confirm target project/host and database through trusted configuration and read-only identity/catalog query. Compare repository migrations and hosted ledger and compare recorded SQL if drift exists. Recover exact applied history before generating new corrections; never delete a receipt, reapply old SQL or reset hosted. The [incremental migration reference](incremental-migrations.md) owns exact generation/probe instructions. Inspect existing runtime permission contracts and callers before changing EXECUTE, role memberships or RLS; test managed operator SET vs INHERIT and real restricted logins. Keep one protected migration writer, one coherent outcome per migration, small reviewable PRs. Native startup migrations, private checkpoint setup and business CLI migration history are distinct. Do not activate from a skill or documentation alone.

## 6. Dated MDE evidence and troubleshooting

**Latest recorded rollout evidence (December 9, 2026):** [PR #90 deployment report](https://github.com/amoai-tech/Open-mde/pull/90#issuecomment-7568694258) records v1.2.14 on Railway development, native migration 0241 and 232 migration records, three healthy services, real Ask MDE response, conversation refresh and anonymous access denial. Profile readiness returned 200; that does not certify the same-origin provisioning route or two independent users. The rental query reported inventory unavailable because the deployed tools were not connected. [PR #78](https://github.com/amoai-tech/Open-mde/pull/78) remains the integration workstream. Do not interpret these dated results as a new live test or proof of all authorization, recovery or workflow storage activation.

| Evidence category | Status at recorded rollout |
| --- | --- |
| Native OpenBot, Intelligence history and basic Mastra response | Verified in development |
| Profile private readiness | Verified; real same-origin provisioning and two-customer mapping need separate proof |
| Business RPCs and resolver declaration | Present in main; actual restricted caller and live tool execution need proof |
| Rental search/details/viewings through Ask MDE | Integration pending |
| Mastra private checkpoint activation, two-user isolation and computer isolation | Not certified |

Execution order: reuse the existing profile proof [SAN-1816](https://linear.app/amo100/issue/SAN-1816); integrate real structured search/details [SAN-1817](https://linear.app/amo100/issue/SAN-1817) / [SAN-1762](https://linear.app/amo100/issue/SAN-1762) while verifying trusted actor transport [SAN-1780](https://linear.app/amo100/issue/SAN-1780); then prove an atomic consented viewing and customer history [SAN-1782](https://linear.app/amo100/issue/SAN-1782), retry, two-user denial and browser acceptance [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Work in parallel where dependencies allow. Do not block structured inventory on embeddings, workflow storage or commercial launch certification. Activate checkpoint storage only for a real suspend/resume requirement under the canonical storage contract.

Previous read-only development audit (December 7, 2026, Colombia; main f690426c9): native OpenBot v1.2.12 and Ask MDE's native Mastra stream/refresh worked; profile liveness 200, private readiness 503, same-origin profile POST 404. Hosted business ledger had 14 versions while main held nine; five already-applied files recovered in the audit. The extra resolver EXECUTE on the profile runtime reproduced the readiness failure in disposable PostgreSQL; targeted revocation restored local readiness. Full managed rebuild, hosted repair and two-real-customer acceptance remained unproven at that audit. Recheck current source, deployment, role permissions and ledger; these are not permanent conditions or a current readiness assertion. The historical architecture and implementation guides remain dated, not competing truth.

- 503: verify exact target, TLS, role flags, expected function ownership and effective callable grants; never bypass readiness.
- 404: verify the actual method/path and trusted same-origin routing separately; liveness and readiness do not prove the public path.
- SQLSTATE 42501: verify intended role, column/function grants, role membership and policy in actual runtime; no blanket service role.
- Empty results: distinguish actual filters, missing records and denial; compare canonical SQL as the intended caller.
- Drift: recover/verify historical SQL and forward-fix declarations; do not widen scope to unrelated domains.

See [testing and debugging](testing-and-debugging.md). Verify real two-user isolation, refresh, revoked identity, exact property IDs, consented request and persisted receipt before claiming complete integration. No commercial development approval gates; preserve actual auth, privacy, lawful provenance, consent, ownership/membership, idempotency and atomicity.

## 7. Official sources and exact reuse

- [OpenBot architecture v1.2.14](https://github.com/CopilotKit/OpenBot/blob/v1.2.14/docs/architecture.md) and [agent frameworks](https://github.com/CopilotKit/OpenBot/blob/v1.2.14/docs/agent-frameworks.md): REFERENCE native server ownership, AG-UI and governed tool contracts; destination existing native integration, verify pinned release and native run. Do not infer the upstream local Compose ports are Railway service ports.
- [Supabase connecting to PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres) and [Railway private networking](https://docs.railway.com/networking/private-networking): MODEL existing service config and scoped TLS/session pooling; verify actual connection role, target and safe routing.
- [Supabase Server SDK](https://supabase.com/docs/reference/server/introduction): REFERENCE ONLY for comparison. Its JWT-scoped clients need a verified caller token; they do not automatically convey native OpenBot actor identity or replace MDE custom restricted roles. Keep the current adapter and private RPCs; investigate only a demonstrated gap, with pinned compatibility and actual role/identity tests.
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [PostgreSQL 17 role membership](https://www.postgresql.org/docs/17/role-membership.html): MODEL narrow capabilities and policy tests, not generic auth.uid() for native identity.
- [Supabase declarative schema workflow](https://supabase.com/docs/guides/local-development/declarative-database-schemas): REFERENCE the existing business CLI workflow; verify strict coverage, no drift and upgrade before release.
- [Mastra tools](https://mastra.ai/docs/agents/tools) and [request context](https://mastra.ai/docs/server/request-context): ADAPT supported typed tool and verified server-context patterns only after checking installed versions/types. Use existing native agent and role-specific allow/deny tests.

A live development URL is not public-launch authorization. Do not cut over legacy Vercel, touch Fintech volumes or create additional databases merely to test this skill.
